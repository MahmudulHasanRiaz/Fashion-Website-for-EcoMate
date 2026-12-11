import { eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { getDb, isDbConfigured } from "@/server/db";
import { settings as settingsTable } from "@/server/db/schema";
import { DEFAULT_SETTINGS } from "./defaults";
import { DEFAULT_SHIPPING, resolveStoredShippingConfig, validateCurrency, type ShippingConfig } from "@/commerce/shipping";
import { normalizeFont, type FontId } from "@/theme/fonts";
import { normalizeBrandLogo, type BrandLogoSettings } from "@/theme/logo";
import { DEFAULT_SITE_CONTENT, mergeSiteContent, type SiteContent } from "@/features/content/site-content";
import { DEFAULT_CHECKOUT_FIELD_ORDER, normalizeCheckoutFieldOrder, type CheckoutFieldKey } from "@/features/checkout/field-order";
import { sanitizeTrackingIds } from "@/lib/validate";

export interface ThemeSettings extends BrandLogoSettings { brandColor: string; accentColor: string; mode: "light" | "dark" | "system"; productImageRatio: string; font: FontId }
export interface StoreConfig {
  storeName: string; storeEmail: string; storePhone: string; storeAddress: string;
  currency: { code: string; symbol: string };
  theme: ThemeSettings;
  shipping: ShippingConfig;
  codEnabled: boolean;
  ecomateConnected: boolean;
  seo: { title: string; description: string };
  social: { facebook: string; instagram: string; tiktok: string; youtube: string };
  openingHours: string;
  tracking: { metaPixelId: string; tiktokPixelId: string; ga4Id: string };
  /** Admin-editable merchant copy (Admin → Content → Site copy). */
  content: SiteContent;
  checkoutFieldOrder: CheckoutFieldKey[];
  /** Optional order-number prefix; empty = plain 261212-0001. */
  orderPrefix: string;
  /** Merchant-enabled trust claims; never assumed. */
  trust: { exchange: boolean; inspect: boolean; delivery: boolean };
}
const FALLBACK: StoreConfig = {
  storeName: DEFAULT_SETTINGS.storeName, storeEmail: "", storePhone: "", storeAddress: "",
  currency: { ...DEFAULT_SETTINGS.currency },
  theme: { ...DEFAULT_SETTINGS.theme, font: "inter", logo: "", logoDark: "", favicon: "", faviconDark: "", logoMode: "name" },
  shipping: DEFAULT_SHIPPING, codEnabled: true, ecomateConnected: false,
  seo: { title: "", description: "" },
  social: { facebook: "", instagram: "", tiktok: "", youtube: "" }, openingHours: "",
  tracking: { metaPixelId: "", tiktokPixelId: "", ga4Id: "" },
  content: { ...DEFAULT_SITE_CONTENT },
  checkoutFieldOrder: [...DEFAULT_CHECKOUT_FIELD_ORDER],
  trust: { exchange: false, inspect: false, delivery: false }, orderPrefix: "",
};
/* Config is read on nearly every request (root layout, storefront layout,
 * page, metadata). Memoise per request with React cache() and keep a short
 * in-process TTL so repeat requests skip the settings query entirely.
 * saveSetting() invalidates immediately in this process; other processes
 * converge within the TTL. */
let configCache: { value: StoreConfig; at: number } | null = null;
const CONFIG_TTL_MS = 10_000;
export function invalidateStoreConfig(): void { configCache = null; }

/** Settings from DB merged over defaults; safe fallback when DB is not configured (build/preview). */
export const loadStoreConfig = cache(async (): Promise<StoreConfig> => {
  if (configCache && Date.now() - configCache.at < CONFIG_TTL_MS) return configCache.value;
  const value = await loadStoreConfigUncached();
  // Never cache the outage fallback for the full TTL.
  configCache = { value, at: value === FALLBACK ? Date.now() - CONFIG_TTL_MS + 2_000 : Date.now() };
  return value;
});

/** Only the keys StoreConfig actually reads. Secret-bearing rows
 *  (bridge_config, smtp, storage, security, ...) are never loaded on
 *  storefront paths — they are fetched one at a time via loadRawSetting
 *  by the server code that needs (and decrypts) them. */
export const STORE_CONFIG_KEYS = [
  "store_name", "store_email", "store_phone", "store_address", "currency",
  "theme", "shipping", "cod_enabled", "ecomate_connected", "seo", "tracking",
  "social", "opening_hours", "site_content", "checkout_field_order",
  "order_prefix", "trust_claims",
] as const;

async function loadStoreConfigUncached(): Promise<StoreConfig> {
  if (!isDbConfigured()) return FALLBACK;
  try {
    const rows = await getDb().select().from(settingsTable)
      .where(inArray(settingsTable.key, [...STORE_CONFIG_KEYS]));
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const get = <T,>(key: string, fallback: T): T => (map.has(key) ? (map.get(key) as T) : fallback);
    return {
      storeName: get("store_name", FALLBACK.storeName),
      storeEmail: get("store_email", ""), storePhone: get("store_phone", ""), storeAddress: get("store_address", ""),
      currency: validateCurrency(get("currency", FALLBACK.currency)) ?? FALLBACK.currency,
      theme: (() => { const raw = get<Record<string, unknown>>("theme", {}); const t = { ...FALLBACK.theme, ...raw }; return { ...t, font: normalizeFont(t.font), ...normalizeBrandLogo(raw) }; })(),
      // Stored shipping is resolved without silent repricing: a legacy
      // options: [] keeps the merchant's charges/defaults (only the
      // missing options are restored, with a loud log); genuinely
      // malformed configs fall back to defaults instead of crashing.
      shipping: (() => {
        const stored = get<Record<string, unknown>>("shipping", {});
        if (Array.isArray(stored?.options) && stored.options.length === 0)
          console.warn("[settings] stored shipping has empty delivery options; merchant charges kept, options restored. Save delivery settings to fix.");
        return resolveStoredShippingConfig(stored);
      })(),
      codEnabled: get("cod_enabled", true),
      ecomateConnected: get("ecomate_connected", false),
      seo: { ...FALLBACK.seo, ...get("seo", {}) },
      tracking: sanitizeTrackingIds(get("tracking", {})),
      social: { ...FALLBACK.social, ...get("social", {}) },
      openingHours: get("opening_hours", ""),
      // Stored copy wins per-field (incl. deliberately emptied); defaults
      // only seed fields the merchant has never saved.
      content: mergeSiteContent(map.get("site_content")),
      checkoutFieldOrder: normalizeCheckoutFieldOrder(map.get("checkout_field_order")),
      orderPrefix: (() => { const v = get<unknown>("order_prefix", "");
        const clean = typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) : "";
        return clean === "NONE" ? "" : clean; })(),
      trust: (() => { const t = get<Record<string, unknown>>("trust_claims", {});
        return { exchange: t.exchange === true, inspect: t.inspect === true, delivery: t.delivery === true }; })(),
    };
  } catch (e) {
    // Fail loud in logs (audit O4): silent defaults would change prices/
    // shipping and re-enable standalone Purchase. The fallback still
    // renders the storefront during a DB outage instead of 500ing.
    const { logEvent } = await import("@/server/http");
    logEvent("error", "settings.load_failed", {
      message: e instanceof Error ? e.message.slice(0, 200) : "unknown",
    });
    return FALLBACK;
  }
}
/** Raw setting incl. encrypted-secret containers (server-only). */
export async function loadRawSetting<T>(key: string): Promise<T | null> {
  if (!isDbConfigured()) return null;
  const rows = await getDb().select().from(settingsTable).where(eq(settingsTable.key, key)).limit(1);
  return rows.length ? (rows[0]!.value as T) : null;
}
export async function saveSetting(key: string, value: unknown): Promise<void> {
  const { sql } = await import("drizzle-orm");
  await getDb().execute(sql`INSERT INTO settings (\`key\`, value, updated_at)
    VALUES (${key}, ${JSON.stringify(value)}, ${new Date()})
    ON DUPLICATE KEY UPDATE value=VALUES(value), updated_at=VALUES(updated_at)`);
  invalidateStoreConfig();
}
