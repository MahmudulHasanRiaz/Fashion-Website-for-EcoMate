import { randomUUID } from "node:crypto";
import { loadRawSetting, saveSetting } from "@/server/settings/load";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { ORDER_STATUS_UPDATE_TARGETS, WEBHOOK_TOPICS } from "./extensions";

/**
 * Bridge connection config. Secrets encrypted at rest (APP_SECRET).
 * Webhook secret is MANDATORY in starter setup — generated together with the
 * bridge key, never optional (missing secret = EcoMate rejects webhooks).
 */
export interface BridgeConfig {
  storeId: string;               // manifest storeId (identity fingerprint input)
  bridgeKey: string;             // EcoMate -> bridge bearer key
  webhookSecret: string;         // HMAC shared secret, mandatory
  webhookUrl: string;            // registered EcoMate callback URL (.../custom/:storeKey)
  webhookTopics: string[];
  ecomateApiBase: string;        // e.g. https://api.staging.ecomate.bd (contact-check)
  storeKey: string;              // EcoMate Store.id UUID for contact-check
  connectedAt: string | null;
}
interface StoredBridge { storeId: string; bridgeKeyEnc: string; webhookSecretEnc: string; webhookUrl: string; webhookTopics: string[]; ecomateApiBase: string; storeKey: string; connectedAt: string | null }

export async function loadBridgeConfig(): Promise<BridgeConfig | null> {
  const raw = await loadRawSetting<StoredBridge>("bridge_config").catch(() => null);
  if (!raw) return null;
  try {
    return { storeId: raw.storeId, bridgeKey: decryptSecret(raw.bridgeKeyEnc), webhookSecret: decryptSecret(raw.webhookSecretEnc),
      webhookUrl: raw.webhookUrl ?? "", webhookTopics: raw.webhookTopics ?? [], ecomateApiBase: raw.ecomateApiBase ?? "",
      storeKey: raw.storeKey ?? "", connectedAt: raw.connectedAt ?? null };
  } catch { return null; }
}
export async function saveBridgeConfig(c: BridgeConfig): Promise<void> {
  const stored: StoredBridge = { storeId: c.storeId, bridgeKeyEnc: encryptSecret(c.bridgeKey), webhookSecretEnc: encryptSecret(c.webhookSecret),
    webhookUrl: c.webhookUrl, webhookTopics: c.webhookTopics, ecomateApiBase: c.ecomateApiBase, storeKey: c.storeKey, connectedAt: c.connectedAt };
  await saveSetting("bridge_config", stored);
  await saveSetting("ecomate_connected", Boolean(c.webhookUrl && c.webhookTopics.length > 0));
}
export const newStoreId = () => `bridge-store-${randomUUID().slice(0, 8)}`;

export function manifest(storeId: string, displayName: string) {
  return {
    bridge: "ecomate-bridge/1.0",
    storeId,
    displayName,
    capabilities: {
      products: true, variations: true, variantDelete: true, categories: true,
      media: true, mediaReuse: true, delete: true, seo: true, costPrice: false,
      weight: true, dimensions: true, slug: true, orders: true, webhooks: true,
      orderStatusUpdate: true,
      orderStatusUpdateTargets: [...ORDER_STATUS_UPDATE_TARGETS],
      stockStatusFidelity: "faithful", contactCheckExposure: true, combos: false,
      reviews: true, checkoutLeads: true,
    },
    categoryModel: "custom", seoModel: "native", mediaModel: "url-fetch",
    webhookTopics: [...WEBHOOK_TOPICS],
    // Inbound signing: EcoMate should sign every mutating bridge call
    // (x-ecomate-signature over "{deliveryId}.{timestamp}.{rawBody}").
    // Unsigned calls are accepted during grace and logged; enforcement
    // is one env flag (BRIDGE_REQUIRE_HMAC=true) once EcoMate signs.
    inboundHmac: {
      scheme: "hmac-sha256:{deliveryId}.{timestamp}.{rawBody}",
      required: process.env.BRIDGE_REQUIRE_HMAC === "true",
      grace: process.env.BRIDGE_REQUIRE_HMAC !== "true",
      replayWindowSec: 300,
    },
  };
}
export const err = (status: number, code: string, message: string) => ({ status, body: { error: { code, message } } });
