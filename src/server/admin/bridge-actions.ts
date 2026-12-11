"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { getSession, requireStaff } from "@/server/auth/session";
import { rateLimitDb } from "@/server/rate-limit";
import { loadBridgeConfig, newStoreId, saveBridgeConfig } from "@/bridge/config";
import { generateBridgeSecret } from "@/bridge/crypto";
import { bridgeLog } from "@/bridge/handler";
import { drainOutbox } from "@/bridge/outbound";
import { saveSetting } from "@/server/settings/load";
import { runConnectionTest, type ConnectionTestResult } from "@/bridge/connection-test";
import { auditLog } from "./audit";
import { verifyStepUp, verifyStepUpOrFreshSession } from "./step-up";

/**
 * Every action re-checks owner role server-side (page guard is not enough).
 * Next.js server actions are POST-only with built-in Origin/Host CSRF check;
 * no allowedOrigins weakening is configured. Sensitive actions are
 * rate-limited per owner account. Secret values are never logged.
 */
async function guard() {
  const s = await requireStaff("owner");
  if (!s) redirect("/admin/login");
  return s!;
}
const done = () => { revalidatePath("/admin/connection"); redirect("/admin/connection?saved=1"); };
const limited = async (bucket: string, userId: string, limit: number, windowMs: number) =>
  !(await rateLimitDb(`bridge-${bucket}`, userId, limit, windowMs));
const sessionCreatedAt = async () =>
  (await getSession().catch(() => null))?.session?.createdAt ?? null;

/** Generate/regenerate bridge key + webhook secret together — secret is
 *  mandatory, never optional. Step-up password required (audit M9);
 *  first-time generation (form has no password field yet) requires a
 *  freshly-authenticated session instead, so a stolen old session cannot
 *  mint bridge credentials. */
export async function generateBridgeKeys(f?: FormData) {
  const user = await guard();
  const existingFirst = await loadBridgeConfig();
  const stepUp = existingFirst
    ? await verifyStepUp(user, String(f?.get("stepUpPassword") ?? ""))
    : await verifyStepUpOrFreshSession(user, String(f?.get("stepUpPassword") ?? ""), await sessionCreatedAt());
  if (!stepUp.ok) redirect(`/admin/connection?error=${encodeURIComponent(stepUp.error)}`);
  if (await limited("generate", user.id, 5, 60 * 60 * 1000)) redirect("/admin/connection?error=rate-limited");
  const existing = existingFirst;
  await saveBridgeConfig({
    storeId: existing?.storeId ?? newStoreId(),
    bridgeKey: generateBridgeSecret(), webhookSecret: generateBridgeSecret(),
    webhookUrl: existing?.webhookUrl ?? "", webhookTopics: existing?.webhookTopics ?? [],
    ecomateApiBase: existing?.ecomateApiBase ?? "", storeKey: existing?.storeKey ?? "",
    connectedAt: existing?.connectedAt ?? null,
  });
  await bridgeLog("outbound", "admin.keys-regenerated", "ok", existing ? "regenerated" : "generated");
  await auditLog(user, "bridge.keys", undefined, existing ? "regenerated" : "generated");
  done();
}

export type BridgeSecretKind = "bridgeKey" | "webhookSecret";
/**
 * Reveal one secret on explicit owner action. The value is never embedded in
 * the page payload — it is fetched only here, rate-limited, and audited in
 * bridge_logs by kind + purpose only (never the value).
 */
export async function revealBridgeSecret(
  kind: BridgeSecretKind, purpose: "reveal" | "copy", password?: string,
): Promise<{ value: string } | { error: string }> {
  const user = await guard();
  const stepUp = await verifyStepUp(user, password);
  if (!stepUp.ok) return { error: stepUp.error };
  if (kind !== "bridgeKey" && kind !== "webhookSecret") return { error: "Unknown secret." };
  if (await limited("reveal", user.id, 10, 5 * 60 * 1000)) return { error: "Too many reveals. Wait a few minutes." };
  const config = await loadBridgeConfig();
  if (!config) return { error: "No keys generated yet." };
  await bridgeLog("outbound", "admin.secret-reveal", "ok", `${kind}:${purpose}`);
  await auditLog(user, "bridge.secret-reveal", kind, purpose);
  return { value: config[kind] };
}

export async function saveBridgeConnection(f: FormData) {
  const user = await guard();
  const stepUp = await verifyStepUpOrFreshSession(
    user, String(f.get("stepUpPassword") ?? ""), await sessionCreatedAt());
  if (!stepUp.ok) redirect(`/admin/connection?error=${encodeURIComponent(stepUp.error)}`);
  const existing = await loadBridgeConfig();
  if (!existing) redirect("/admin/connection?error=generate-first");
  const ecomateApiBase = String(f.get("ecomateApiBase") ?? "").trim().replace(/\/$/, "");
  if (ecomateApiBase) {
    let url: URL;
    try { url = new URL(ecomateApiBase); } catch { redirect("/admin/connection?error=bad-url"); }
    const localDev = ["localhost", "127.0.0.1"].includes(url!.hostname);
    if (url!.protocol !== "https:" && !(localDev && process.env.NODE_ENV !== "production"))
      redirect("/admin/connection?error=https-required");
    if (url!.username || url!.password) redirect("/admin/connection?error=bad-url");
  }
  await saveBridgeConfig({ ...existing!,
    ecomateApiBase,
    storeKey: String(f.get("storeKey") ?? "").trim() });
  done();
}
export async function disconnectBridge(f?: FormData) {
  const user = await guard();
  const stepUp = await verifyStepUp(user, String(f?.get("stepUpPassword") ?? ""));
  if (!stepUp.ok) redirect(`/admin/connection?error=${encodeURIComponent(stepUp.error)}`);
  if (await limited("disconnect", user.id, 5, 60 * 60 * 1000)) redirect("/admin/connection?error=rate-limited");
  const existing = await loadBridgeConfig();
  if (existing) {
    // Revoke inbound credentials IMMEDIATELY: rotate bridge key + webhook
    // secret to fresh values EcoMate has never seen, so the old bearer key
    // and HMAC secret stop working the moment disconnect saves — clearing
    // only the webhook registration left them valid. Outbound target
    // (EcoMate API base + store key) is cleared too. Reconnecting means
    // pasting the new values into EcoMate (reveal is step-up gated).
    await saveBridgeConfig({
      ...existing,
      bridgeKey: generateBridgeSecret(), webhookSecret: generateBridgeSecret(),
      webhookUrl: "", webhookTopics: [], connectedAt: null,
      ecomateApiBase: "", storeKey: "",
    });
  }
  await saveSetting("ecomate_connected", false);
  await bridgeLog("outbound", "admin.disconnected", "ok");
  await auditLog(user, "bridge.disconnect");
  done();
}
/** Guided-flow test: keys, webhook registration, EcoMate API, recent sync. */
export async function testBridgeConnection(): Promise<ConnectionTestResult> {
  const user = await guard();
  if (await limited("test", user.id, 10, 5 * 60 * 1000)) {
    return { ok: false, checkedAt: new Date().toISOString(), checks: [
      { id: "rate", label: "Test connection", ok: false, detail: "Too many tests. Wait a few minutes and try again." },
    ] };
  }
  const config = await loadBridgeConfig();
  let lastOkLogAt: string | null = null;
  try {
    const [r] = await getDb().execute(sql`SELECT created_at FROM bridge_logs WHERE status='ok' AND topic NOT LIKE 'admin.%' ORDER BY id DESC LIMIT 1`);
    const row = (r as unknown as Record<string, unknown>[])[0];
    if (row?.created_at) lastOkLogAt = new Date(row.created_at as string).toISOString();
  } catch { /* log table unavailable — check reports it plainly */ }
  return runConnectionTest({ config, lastOkLogAt });
}
export async function retryOutbox() {
  await guard();
  // Reset attempts too, or one more failure re-deads the row immediately.
  // Stale `sending` rows (crashed claim) are included; fresh ones are not.
  await getDb().execute(sql`UPDATE outbox SET status='pending', attempts=0, next_attempt_at=${new Date()}
    WHERE status IN ('dead','failed') OR (status='sending' AND updated_at < ${new Date(Date.now() - 5 * 60_000)})`);
  await drainOutbox();
  done();
}
