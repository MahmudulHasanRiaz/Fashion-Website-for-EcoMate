import type { Poisha } from "@/lib/money";
/** EcoMate-parity shipping: two settings-driven modes. */
export type ShippingMode = "options" | "auto_district";
export type EtaUnit = "days" | "hours";
export interface DeliveryEta { min: number; max: number; unit: EtaUnit }
export interface ShippingOption {
  id: string; label: string; charge: Poisha;
  eta?: DeliveryEta; freeMin?: Poisha; // 0/undefined = global freeDeliveryMin
}
export interface ShippingConfig {
  mode: ShippingMode;
  options: ShippingOption[];
  districtCharges: Record<string, Poisha>;
  /** Per-district ETA / free threshold / display area label overrides. */
  districtEtas: Record<string, DeliveryEta>;
  districtFreeMins: Record<string, Poisha>;
  districtLabels: Record<string, string>;
  defaultCharge: Poisha;
  defaultEta: DeliveryEta;
  otherAreaLabel: string;
  freeDeliveryMin: Poisha; // 0 = disabled
  districtEnabled: boolean;
  districtRequired: boolean;
  thanaEnabled: boolean;
  thanaRequired: boolean;
}
export const DEFAULT_SHIPPING: ShippingConfig = {
  mode: "auto_district",
  options: [
    { id: "inside-dhaka", label: "Inside Dhaka", charge: 6000, eta: { min: 1, max: 2, unit: "days" } },
    { id: "outside-dhaka", label: "Outside Dhaka", charge: 12000, eta: { min: 2, max: 4, unit: "days" } },
  ],
  districtCharges: { Dhaka: 6000 },
  districtEtas: { Dhaka: { min: 1, max: 2, unit: "days" } },
  districtFreeMins: {},
  districtLabels: {},
  defaultCharge: 12000,
  defaultEta: { min: 2, max: 4, unit: "days" },
  otherAreaLabel: "Other areas",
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
/** Free-delivery threshold that applies to this area (per-zone/district
 *  override wins over the global threshold; 0 = no free delivery). */
export function freeDeliveryThreshold(cfg: ShippingConfig, input: { optionId?: string; district?: string }): Poisha {
  if (cfg.mode === "options") {
    const opt = cfg.options.find((o) => o.id === input.optionId) ?? cfg.options[0];
    return opt?.freeMin && opt.freeMin > 0 ? opt.freeMin : cfg.freeDeliveryMin;
  }
  const key = normalizeDistrictName(cfg, input.district);
  const per = key ? cfg.districtFreeMins[key] : undefined;
  return per && per > 0 ? per : cfg.freeDeliveryMin;
}
/** Lowest free threshold anywhere (footer/trust headline); 0 = none. */
export function lowestFreeThreshold(cfg: ShippingConfig): Poisha {
  const all = [cfg.freeDeliveryMin,
    ...cfg.options.map((o) => o.freeMin ?? 0),
    ...Object.values(cfg.districtFreeMins)].filter((v) => v > 0);
  return all.length ? Math.min(...all) : 0;
}
export function etaFor(cfg: ShippingConfig, input: { optionId?: string; district?: string }): DeliveryEta {
  if (cfg.mode === "options") {
    const opt = cfg.options.find((o) => o.id === input.optionId) ?? cfg.options[0];
    return opt?.eta ?? cfg.defaultEta;
  }
  const key = normalizeDistrictName(cfg, input.district);
  return (key ? cfg.districtEtas[key] : undefined) ?? cfg.defaultEta;
}
export function formatEta(eta: DeliveryEta): string {
  const unit = eta.unit === "hours" ? (eta.max === 1 ? "hour" : "hours") : (eta.max === 1 ? "day" : "days");
  return eta.min === eta.max ? `${eta.min} ${unit}` : `${eta.min}–${eta.max} ${unit}`;
}
export function shippingCharge(cfg: ShippingConfig, input: { subtotal: Poisha; optionId?: string; district?: string }): Poisha {
  const threshold = freeDeliveryThreshold(cfg, input);
  if (threshold > 0 && input.subtotal >= threshold) return 0;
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

export function parseEta(v: unknown): DeliveryEta | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Record<string, unknown>;
  if (!Number.isInteger(e.min) || !Number.isInteger(e.max)) return null;
  const min = e.min as number, max = e.max as number;
  if (min < 0 || max < min || max > 365) return null;
  if (e.unit !== "days" && e.unit !== "hours") return null;
  return { min, max, unit: e.unit };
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
    const eta = parseEta(o.eta); if (o.eta !== undefined && !eta) return null;
    if (o.freeMin !== undefined && !isNonNegInt(o.freeMin)) return null;
    options.push({ id: o.id.trim().slice(0, 128), label: o.label.trim().slice(0, 128), charge: o.charge,
      ...(eta ? { eta } : {}), ...(o.freeMin ? { freeMin: o.freeMin as Poisha } : {}) });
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
  const districtEtas: Record<string, DeliveryEta> = {};
  if (c.districtEtas && typeof c.districtEtas === "object" && !Array.isArray(c.districtEtas)) {
    for (const [k, v] of Object.entries(c.districtEtas as Record<string, unknown>)) {
      const eta = parseEta(v); if (!eta) return null; districtEtas[k.trim()] = eta;
    }
  }
  const districtFreeMins: Record<string, Poisha> = {};
  if (c.districtFreeMins && typeof c.districtFreeMins === "object" && !Array.isArray(c.districtFreeMins)) {
    for (const [k, v] of Object.entries(c.districtFreeMins as Record<string, unknown>)) {
      if (!isNonNegInt(v)) return null; if (v > 0) districtFreeMins[k.trim()] = v;
    }
  }
  const districtLabels: Record<string, string> = {};
  if (c.districtLabels && typeof c.districtLabels === "object" && !Array.isArray(c.districtLabels)) {
    for (const [k, v] of Object.entries(c.districtLabels as Record<string, unknown>)) {
      if (typeof v !== "string") return null;
      if (v.trim()) districtLabels[k.trim()] = v.trim().slice(0, 128);
    }
  }
  const defaultEta = parseEta(c.defaultEta) ?? DEFAULT_SHIPPING.defaultEta;
  return {
    mode: c.mode, options, districtCharges, districtEtas, districtFreeMins, districtLabels,
    defaultCharge: c.defaultCharge, defaultEta,
    otherAreaLabel: typeof c.otherAreaLabel === "string" && c.otherAreaLabel.trim()
      ? c.otherAreaLabel.trim().slice(0, 128) : DEFAULT_SHIPPING.otherAreaLabel,
    freeDeliveryMin: c.freeDeliveryMin,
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
