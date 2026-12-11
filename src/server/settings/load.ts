import { eq } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { settings as settingsTable } from "@/server/db/schema";
import { DEFAULT_SETTINGS } from "./defaults";
import { DEFAULT_SHIPPING, validateCurrency, validateShippingConfig, type ShippingConfig } from "@/commerce/shipping";
import { normalizeFont, type FontId } from "@/theme/fonts";

export interface ThemeSettings { brandColor: string; accentColor: string; mode: "light" | "dark" | "system"; productImageRatio: string; font: FontId; logo: string; favicon: string }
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
}
const FALLBACK: StoreConfig = {
  storeName: DEFAULT_SETTINGS.storeName, storeEmail: "", storePhone: "", storeAddress: "",
  currency: { ...DEFAULT_SETTINGS.currency },
  theme: { ...DEFAULT_SETTINGS.theme, font: "inter", logo: "", favicon: "" },
  shipping: DEFAULT_SHIPPING, codEnabled: true, ecomateConnected: false,
  seo: { title: "", description: "" },
  social: { facebook: "", instagram: "", tiktok: "", youtube: "" }, openingHours: "",
  tracking: { metaPixelId: "", tiktokPixelId: "", ga4Id: "" },
};
/** Settings from DB merged over defaults; safe fallback when DB is not configured (build/preview). */
export async function loadStoreConfig(): Promise<StoreConfig> {
  if (!isDbConfigured()) return FALLBACK;
  try {
    const rows = await getDb().select().from(settingsTable);
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const get = <T,>(key: string, fallback: T): T => (map.has(key) ? (map.get(key) as T) : fallback);
    return {
      storeName: get("store_name", FALLBACK.storeName),
      storeEmail: get("store_email", ""), storePhone: get("store_phone", ""), storeAddress: get("store_address", ""),
      currency: validateCurrency(get("currency", FALLBACK.currency)) ?? FALLBACK.currency,
      theme: (() => { const t = { ...FALLBACK.theme, ...get("theme", {}) }; return { ...t, font: normalizeFont(t.font) }; })(),
      // Malformed stored shipping (legacy/bad push) falls back to defaults
      // instead of crashing checkout.
      shipping: validateShippingConfig({ ...DEFAULT_SHIPPING, ...get("shipping", {}) }) ?? DEFAULT_SHIPPING,
      codEnabled: get("cod_enabled", true),
      ecomateConnected: get("ecomate_connected", false),
      seo: { ...FALLBACK.seo, ...get("seo", {}) },
      tracking: { ...FALLBACK.tracking, ...get("tracking", {}) },
      social: { ...FALLBACK.social, ...get("social", {}) },
      openingHours: get("opening_hours", ""),
    };
  } catch { return FALLBACK; }
}
/** Raw setting incl. encrypted-secret containers (server-only). */
export async function loadRawSetting<T>(key: string): Promise<T | null> {
  if (!isDbConfigured()) return null;
  const rows = await getDb().select().from(settingsTable).where(eq(settingsTable.key, key)).limit(1);
  return rows.length ? (rows[0]!.value as T) : null;
}
export async function saveSetting(key: string, value: unknown): Promise<void> {
  const db = getDb(); const now = new Date();
  const existing = await db.select().from(settingsTable).where(eq(settingsTable.key, key)).limit(1);
  if (existing.length) await db.update(settingsTable).set({ value, updatedAt: now }).where(eq(settingsTable.key, key));
  else await db.insert(settingsTable).values({ key, value, updatedAt: now });
}
