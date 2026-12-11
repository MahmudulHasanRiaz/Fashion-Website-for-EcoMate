import type { BridgeConfig } from "./config";
import { formatDhakaDateTime } from "@/lib/date";
import { signContactCheck } from "./crypto";
import { assertPublicUrl } from "@/server/ssrf";

/** Guided-flow "Test connection": per-check pass/fail with plain reasons. */
export interface ConnectionCheck { id: string; label: string; ok: boolean; detail: string }
export interface ConnectionTestResult { ok: boolean; checkedAt: string; checks: ConnectionCheck[] }

export interface ConnectionTestDeps {
  config: BridgeConfig | null;
  /** Most recent successful bridge log time (ISO), or null. */
  lastOkLogAt: string | null;
  fetchFn?: typeof fetch;
  assertUrl?: (url: string) => Promise<unknown>;
  now?: () => number;
}

export async function runConnectionTest(deps: ConnectionTestDeps): Promise<ConnectionTestResult> {
  const { config, lastOkLogAt } = deps;
  const fetchFn = deps.fetchFn ?? fetch;
  const assertUrl = deps.assertUrl ?? assertPublicUrl;
  const now = deps.now ?? Date.now;
  const checks: ConnectionCheck[] = [];

  const hasKeys = Boolean(config?.bridgeKey && config?.webhookSecret);
  checks.push({
    id: "keys", label: "Bridge key + webhook secret", ok: hasKeys,
    detail: hasKeys ? "Generated and stored encrypted." : "Not generated yet — do Step 1 first.",
  });

  const hasWebhook = Boolean(config?.webhookUrl && config.webhookTopics.includes("order.created"));
  checks.push({
    id: "webhook", label: "Webhook registered by EcoMate", ok: hasWebhook,
    detail: hasWebhook
      ? `Orders are sent to EcoMate (${config!.webhookTopics.join(", ")}).`
      : config?.webhookUrl
        ? "A webhook URL is registered but order.created is not in its topics — orders will NOT reach EcoMate. Re-register from EcoMate."
        : "EcoMate has not registered yet — finish Step 2 in EcoMate tenant admin, then refresh.",
  });

  checks.push(await checkApi(config, fetchFn, assertUrl, now));

  checks.push({
    id: "activity", label: "Recent successful sync", ok: Boolean(lastOkLogAt),
    detail: lastOkLogAt
      ? `Last successful bridge activity: ${formatDhakaDateTime(lastOkLogAt)}.`
      : "No successful bridge activity yet. It appears after EcoMate's first sync or your first order.",
  });

  return { ok: checks.every((c) => c.ok), checkedAt: new Date(now()).toISOString(), checks };
}

async function checkApi(
  config: BridgeConfig | null,
  fetchFn: typeof fetch,
  assertUrl: (url: string) => Promise<unknown>,
  now: () => number,
): Promise<ConnectionCheck> {
  const base = { id: "api", label: "EcoMate API reachable (contact-check)" };
  if (!config?.ecomateApiBase || !config.storeKey)
    return { ...base, ok: false, detail: "EcoMate API base URL and store key are not saved yet (Step 4)." };
  if (!config.webhookSecret)
    return { ...base, ok: false, detail: "Webhook secret missing — generate keys first (Step 1)." };
  // Signed requests only ever go to the configured EcoMate base, over https
  // in production (http allowed only for localhost development).
  let baseUrl: URL;
  try { baseUrl = new URL(config.ecomateApiBase); } catch { return { ...base, ok: false, detail: "EcoMate API base URL is not a valid URL." }; }
  const localDev = ["localhost", "127.0.0.1"].includes(baseUrl.hostname);
  if (baseUrl.protocol !== "https:" && !(localDev && process.env.NODE_ENV !== "production"))
    return { ...base, ok: false, detail: "EcoMate API base must use https. Update it in Step 4 — signed requests are never sent over plain http." };
  const phone = "01000000000";
  const ts = Math.floor(now() / 1000);
  const signature = signContactCheck(config.webhookSecret, phone, "", ts);
  const url = `${config.ecomateApiBase.replace(/\/$/, "")}/api/store-bridge/v1/contact-check?storeId=${encodeURIComponent(config.storeKey)}&phone=${phone}&ip=&timestamp=${ts}&signature=${signature}`;
  try {
    await assertUrl(url);
    const res = await fetchFn(url, { redirect: "error", signal: AbortSignal.timeout(8000) });
    if (res.ok) return { ...base, ok: true, detail: "EcoMate answered the signed contact-check. Blocked-contact enforcement is live." };
    if (res.status === 401 || res.status === 403)
      return { ...base, ok: false, detail: `EcoMate rejected the request (${res.status}). Check the store key and that the webhook secret in EcoMate matches this store.` };
    if (res.status === 404)
      return { ...base, ok: false, detail: "EcoMate answered 404 — the API base URL is probably wrong." };
    return { ...base, ok: false, detail: `EcoMate answered ${res.status}. Try again in a moment.` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "network error";
    const timeout = /timeout|abort/i.test(msg);
    return { ...base, ok: false, detail: timeout ? "EcoMate did not answer within 8 seconds. Check the API base URL." : `Could not reach EcoMate: ${msg}` };
  }
}
