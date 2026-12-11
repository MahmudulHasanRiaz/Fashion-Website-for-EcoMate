import type { Poisha } from "@/lib/money";
/** EcoMate-parity shipping: two settings-driven modes. */
export type ShippingMode = "options" | "auto_district";
export interface ShippingOption { id: string; label: string; charge: Poisha; }
export interface ShippingConfig {
  mode: ShippingMode;
  options: ShippingOption[];
  districtCharges: Record<string, Poisha>;
  defaultCharge: Poisha;
  freeDeliveryMin: Poisha; // 0 = disabled
  districtEnabled: boolean;
  districtRequired: boolean;
  thanaEnabled: boolean;
  thanaRequired: boolean;
}
export const DEFAULT_SHIPPING: ShippingConfig = {
  mode: "auto_district",
  options: [
    { id: "inside-dhaka", label: "Inside Dhaka", charge: 6000 },
    { id: "outside-dhaka", label: "Outside Dhaka", charge: 12000 },
  ],
  districtCharges: { Dhaka: 6000 },
  defaultCharge: 12000,
  freeDeliveryMin: 200000,
  districtEnabled: true, districtRequired: true, thanaEnabled: true, thanaRequired: false,
};
/** Case/space-insensitive district lookup: "dhaka " matches "Dhaka". */
export function normalizeDistrictName(cfg: ShippingConfig, district?: string, known?: readonly string[]): string | null {
  const wanted = district?.trim().toLowerCase();
  if (!wanted) return null;
  for (const key of Object.keys(cfg.districtCharges)) if (key.trim().toLowerCase() === wanted) return key;
  for (const key of known ?? []) if (key.trim().toLowerCase() === wanted) return key;
  return null;
}
export function shippingCharge(cfg: ShippingConfig, input: { subtotal: Poisha; optionId?: string; district?: string }): Poisha {
  if (cfg.freeDeliveryMin > 0 && input.subtotal >= cfg.freeDeliveryMin) return 0;
  if (cfg.mode === "options") {
    const opt = cfg.options.find((o) => o.id === input.optionId) ?? cfg.options[0];
    return opt ? opt.charge : cfg.defaultCharge;
  }
  const key = normalizeDistrictName(cfg, input.district);
  if (key) return cfg.districtCharges[key] ?? cfg.defaultCharge;
  return cfg.defaultCharge;
}
/** Server-side strict charge: unknown option/district is an error, never a
 *  silent fallback to a (possibly cheaper) charge. */
export function shippingChargeStrict(
  cfg: ShippingConfig,
  input: { subtotal: Poisha; optionId?: string; district?: string; knownDistricts?: readonly string[] },
): { ok: true; charge: Poisha; district: string | null } | { ok: false; error: string } {
  const district = input.district?.trim()
    ? normalizeDistrictName(cfg, input.district, input.knownDistricts) : null;
  if (input.district?.trim() && cfg.districtEnabled && !district)
    return { ok: false, error: "Please select a valid district" };
  if (cfg.mode === "options") {
    if (!input.optionId || !cfg.options.some((o) => o.id === input.optionId))
      return { ok: false, error: "Please select a delivery option" };
  }
  return { ok: true, charge: shippingCharge(cfg, { ...input, district: district ?? input.district }), district };
}

const isNonNegInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
/** Schema-validate a shipping config (bridge push / settings load).
 *  Returns a normalized config or null when malformed. */
export function validateShippingConfig(raw: unknown): ShippingConfig | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  if (c.mode !== "options" && c.mode !== "auto_district") return null;
  if (!Array.isArray(c.options) || c.options.length > 50) return null;
  const options: ShippingOption[] = [];
  for (const o of c.options as Record<string, unknown>[]) {
    if (!o || typeof o !== "object" || typeof o.id !== "string" || !o.id.trim() ||
        typeof o.label !== "string" || !o.label.trim() || !isNonNegInt(o.charge)) return null;
    options.push({ id: o.id.trim().slice(0, 128), label: o.label.trim().slice(0, 128), charge: o.charge });
  }
  if (c.mode === "options" && options.length === 0) return null;
  if (!c.districtCharges || typeof c.districtCharges !== "object" || Array.isArray(c.districtCharges)) return null;
  const districtCharges: Record<string, Poisha> = {};
  for (const [k, v] of Object.entries(c.districtCharges as Record<string, unknown>)) {
    if (!k.trim() || k.length > 128 || !isNonNegInt(v)) return null;
    districtCharges[k.trim()] = v;
  }
  if (!isNonNegInt(c.defaultCharge) || !isNonNegInt(c.freeDeliveryMin)) return null;
  for (const k of ["districtEnabled", "districtRequired", "thanaEnabled", "thanaRequired"])
    if (typeof c[k] !== "boolean") return null;
  return {
    mode: c.mode, options, districtCharges,
    defaultCharge: c.defaultCharge, freeDeliveryMin: c.freeDeliveryMin,
    districtEnabled: c.districtEnabled as boolean, districtRequired: c.districtRequired as boolean,
    thanaEnabled: c.thanaEnabled as boolean, thanaRequired: c.thanaRequired as boolean,
  };
}
export function validateCurrency(raw: unknown): { code: string; symbol: string } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.code !== "string" || !/^[A-Z]{3}$/.test(c.code)) return null;
  if (typeof c.symbol !== "string" || !c.symbol.trim() || c.symbol.length > 8) return null;
  return { code: c.code, symbol: c.symbol.trim() };
}
