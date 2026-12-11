/** Default store settings. Admin-editable values live in the `settings` table. */
export const DEFAULT_SETTINGS = {
  storeName: "Fashion Store",
  currency: { code: "BDT", symbol: "\u09F3" },
  theme: { brandColor: "#111111", accentColor: "#b91c1c", mode: "system" as "light" | "dark" | "system", productImageRatio: "3 / 4" },
  ecomateConnected: false,
} as const;
export type StoreSettings = typeof DEFAULT_SETTINGS;
