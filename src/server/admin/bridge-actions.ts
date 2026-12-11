"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { requireStaff } from "@/server/auth/session";
import { loadBridgeConfig, newStoreId, saveBridgeConfig } from "@/bridge/config";
import { generateBridgeSecret } from "@/bridge/crypto";
import { drainOutbox } from "@/bridge/outbound";
import { saveSetting } from "@/server/settings/load";

async function guard() { const s = await requireStaff("owner"); if (!s) redirect("/admin/login"); }
const done = () => { revalidatePath("/admin/connection"); redirect("/admin/connection?saved=1"); };

/** Generate bridge key + webhook secret together — secret is mandatory, never optional. */
export async function generateBridgeKeys() {
  await guard();
  const existing = await loadBridgeConfig();
  await saveBridgeConfig({
    storeId: existing?.storeId ?? newStoreId(),
    bridgeKey: generateBridgeSecret(), webhookSecret: generateBridgeSecret(),
    webhookUrl: existing?.webhookUrl ?? "", webhookTopics: existing?.webhookTopics ?? [],
    ecomateApiBase: existing?.ecomateApiBase ?? "", storeKey: existing?.storeKey ?? "",
    connectedAt: existing?.connectedAt ?? null,
  });
  done();
}
export async function saveBridgeConnection(f: FormData) {
  await guard();
  const existing = await loadBridgeConfig();
  if (!existing) redirect("/admin/connection?error=generate-first");
  await saveBridgeConfig({ ...existing!,
    ecomateApiBase: String(f.get("ecomateApiBase") ?? "").trim().replace(/\/$/, ""),
    storeKey: String(f.get("storeKey") ?? "").trim() });
  done();
}
export async function disconnectBridge() {
  await guard();
  await saveSetting("ecomate_connected", false);
  const existing = await loadBridgeConfig();
  if (existing) await saveBridgeConfig({ ...existing, webhookUrl: "", webhookTopics: [], connectedAt: null });
  await saveSetting("ecomate_connected", false);
  done();
}
export async function retryOutbox() {
  await guard();
  await getDb().execute(sql`UPDATE outbox SET status='pending', next_attempt_at=${new Date()} WHERE status IN ('dead','failed')`);
  await drainOutbox();
  done();
}
