/** Shared (server+client) settings tab definitions. Must NOT live in a
 * "use client" module: the server settings page reads this value, and
 * calling/reading a client-module export from the server crashes at
 * runtime (same root cause as the homepage hero crash). */
export const SETTINGS_TABS = [
  ["store", "Store", "name phone email address currency cod exchange tracking pixel social hours seo"],
  ["theme", "Theme", "logo favicon colour color font dark light brand"],
  ["delivery", "Delivery", "charge zone eta free shipping district thana checkout fields"],
  ["payment", "Payment", "bkash nagad gateway manual cod"],
  ["storage", "Storage", "r2 s3 upload image media"],
  ["email", "Email (SMTP)", "smtp mail password reset"],
  ["data", "Data", "demo sample remove import export backup"],
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number][0];
export function resolveSettingsTab(tab?: string): SettingsTab {
  return SETTINGS_TABS.some(([t]) => t === tab) ? (tab as SettingsTab) : "store";
}
