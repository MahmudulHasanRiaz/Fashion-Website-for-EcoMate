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
export type ShippingValidation =
  | { ok: true; config: ShippingConfig }
  | { ok: false; error: string };
/**
 * Schema-validate a shipping config, fail-loud with a reason.
 * Save paths (admin settings, bridge config push) MUST use this with the
 * district whitelist: unknown/non-canonical district keys, duplicate
 * option ids, duplicate districts (case variants) and negative charges
 * are rejected instead of being silently dropped/normalised into a
 * different charge than the merchant/EcoMate intended. Without a
 * whitelist (settings load of a legacy stored config) single
 * case/space-variant keys still normalise, but ambiguity (duplicates)
 * and negative charges are still refused.
 */
export function validateShippingConfigDetailed(
  raw: unknown, opts: { knownDistricts?: readonly string[] } = {},
): ShippingValidation {
  const bad = (error: string): ShippingValidation => ({ ok: false, error });
  const strict = Boolean(opts.knownDistricts?.length);
  const known = new Map((opts.knownDistricts ?? []).map((d) => [d.toLowerCase(), d]));
  // Returns the canonical district key, or null when invalid.
  const districtKey = (k: string, seen: Set<string>): string | null => {
    const trimmed = k.trim();
    if (!trimmed || trimmed.length > 128) return null;
    if (strict) {
      // Canonical keys only on save: exact whitelist spelling, no padding.
      if (k !== trimmed || known.get(trimmed.toLowerCase()) !== trimmed) return null;
    }
    const canon = trimmed.toLowerCase();
    if (seen.has(canon)) return null; // duplicate district (case variant)
    seen.add(canon);
    return trimmed;
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad("Shipping config is malformed.");
  const c = raw as Record<string, unknown>;
  if (c.mode !== "options" && c.mode !== "auto_district")
    return bad("Delivery mode must be options or auto-district.");
  if (!Array.isArray(c.options) || c.options.length > 50)
    return bad("Delivery options are malformed.");
  const options: ShippingOption[] = [];
  const optionIds = new Set<string>();
  for (const o of c.options as Record<string, unknown>[]) {
    if (!o || typeof o !== "object" || typeof o.id !== "string" || !o.id.trim() ||
        typeof o.label !== "string" || !o.label.trim())
      return bad("Every delivery option needs an id and a label.");
    if (!isNonNegInt(o.charge))
      return bad(`Delivery option "${o.label.trim()}" has an invalid (negative) charge.`);
    const id = o.id.trim();
    if (optionIds.has(id)) return bad(`Duplicate delivery option id: ${id}.`);
    optionIds.add(id);
    const eta = parseEta(o.eta); if (o.eta !== undefined && !eta)
      return bad(`Delivery option "${o.label.trim()}" has an invalid ETA.`);
    if (o.freeMin !== undefined && !isNonNegInt(o.freeMin))
      return bad(`Delivery option "${o.label.trim()}" has an invalid free-delivery threshold.`);
    options.push({ id: id.slice(0, 128), label: o.label.trim().slice(0, 128), charge: o.charge,
      ...(eta ? { eta } : {}), ...(o.freeMin ? { freeMin: o.freeMin as Poisha } : {}) });
  }
  if (c.mode === "options" && options.length === 0)
    return bad("Add at least one delivery option, or switch delivery mode.");
  if (!c.districtCharges || typeof c.districtCharges !== "object" || Array.isArray(c.districtCharges))
    return bad("District charges are malformed.");
  const districtCharges: Record<string, Poisha> = {};
  {
    const seen = new Set<string>();
    for (const [k, v] of Object.entries(c.districtCharges as Record<string, unknown>)) {
      const key = districtKey(k, seen);
      if (!key) return bad(strict
        ? `Unknown or duplicate district in delivery charges: "${k}". Use the exact district name.`
        : `Duplicate or invalid district in delivery charges: "${k}".`);
      if (!isNonNegInt(v)) return bad(`Delivery charge for ${key} cannot be negative.`);
      districtCharges[key] = v;
    }
  }
  if (!isNonNegInt(c.defaultCharge)) return bad("Default delivery charge cannot be negative.");
  if (!isNonNegInt(c.freeDeliveryMin)) return bad("Free-delivery threshold cannot be negative.");
  for (const k of ["districtEnabled", "districtRequired", "thanaEnabled", "thanaRequired"])
    if (typeof c[k] !== "boolean") return bad(`Shipping setting ${k} is malformed.`);
  const districtMap = <T,>(field: string, parse: (v: unknown) => T | null): Record<string, T> | string => {
    const rawMap = c[field];
    if (rawMap === undefined) return {};
    if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap))
      return `Shipping setting ${field} is malformed.`;
    const out: Record<string, T> = {};
    const seen = new Set<string>();
    for (const [k, v] of Object.entries(rawMap as Record<string, unknown>)) {
      const key = districtKey(k, seen);
      if (!key) return `Unknown or duplicate district in ${field}: "${k}".`;
      const value = parse(v);
      if (value === null) return `Invalid value for ${key} in ${field}.`;
      out[key] = value;
    }
    return out;
  };
  const districtEtas = districtMap("districtEtas", parseEta);
  if (typeof districtEtas === "string") return bad(districtEtas);
  const districtFreeMins = districtMap("districtFreeMins",
    (v) => (isNonNegInt(v) && v > 0 ? v : isNonNegInt(v) ? 0 : null));
  if (typeof districtFreeMins === "string") return bad(districtFreeMins);
  for (const k of Object.keys(districtFreeMins))
    if (!districtFreeMins[k]) delete districtFreeMins[k];
  const districtLabels = districtMap("districtLabels",
    (v) => (typeof v === "string" ? v.trim().slice(0, 128) : null));
  if (typeof districtLabels === "string") return bad(districtLabels);
  for (const k of Object.keys(districtLabels))
    if (!districtLabels[k]) delete districtLabels[k];
  if (c.defaultEta !== undefined && !parseEta(c.defaultEta))
    return bad("Default delivery ETA is invalid.");
  const defaultEta = parseEta(c.defaultEta) ?? DEFAULT_SHIPPING.defaultEta;
  return { ok: true, config: {
    mode: c.mode, options, districtCharges, districtEtas, districtFreeMins, districtLabels,
    defaultCharge: c.defaultCharge, defaultEta,
    otherAreaLabel: typeof c.otherAreaLabel === "string" && c.otherAreaLabel.trim()
      ? c.otherAreaLabel.trim().slice(0, 128) : DEFAULT_SHIPPING.otherAreaLabel,
    freeDeliveryMin: c.freeDeliveryMin,
    districtEnabled: c.districtEnabled as boolean, districtRequired: c.districtRequired as boolean,
    thanaEnabled: c.thanaEnabled as boolean, thanaRequired: c.thanaRequired as boolean,
  } };
}
/** Back-compat wrapper (settings load / bridge): config or null. */
export function validateShippingConfig(raw: unknown): ShippingConfig | null {
  const r = validateShippingConfigDetailed(raw);
  return r.ok ? r.config : null;
}
/**
 * Merge delivery-zone options into the stored config (zone save/delete,
 * demo-data removal). NEVER produces options: [] — demo-zone filtering
 * used to store an empty list, which then failed validation at load and
 * silently replaced the merchant's whole shipping config with
 * DEFAULT_SHIPPING (silent repricing). When no zones remain the previous
 * merchant options are kept: in options mode that is a clear error the
 * merchant must resolve; in auto-district mode the kept options are
 * unused, so it is not an error. The merged config is fully validated
 * before it may be stored.
 */
export function withDeliveryZoneOptions(
  prev: unknown, zoneOptions: ShippingOption[],
): ShippingValidation {
  if (!prev || typeof prev !== "object" || Array.isArray(prev))
    return { ok: false, error: "Stored delivery settings are malformed; save delivery settings again." };
  const prevConfig = prev as Record<string, unknown>;
  if (zoneOptions.length === 0) {
    const kept = validateShippingConfigDetailed(prevConfig);
    if (kept.ok && kept.config.options.length > 0) {
      if (kept.config.mode === "options")
        return { ok: false, error: "No delivery zones remain, so your previous delivery options were kept unchanged. Add a delivery zone or switch delivery mode in Settings, Delivery." };
      return kept; // auto-district: kept options unused, prices unchanged
    }
    return { ok: false, error: "Add at least one delivery zone, or switch delivery mode in Settings, Delivery." };
  }
  return validateShippingConfigDetailed({ ...prevConfig, options: zoneOptions });
}
/**
 * Resolve the stored shipping setting at load. A legacy stored
 * options: [] (see withDeliveryZoneOptions) must not silently replace
 * the merchant's whole config with DEFAULT_SHIPPING: their district
 * charges/defaults are kept and only the missing options are restored.
 * Genuinely malformed configs still fall back to defaults rather than
 * crashing checkout.
 */
export function resolveStoredShippingConfig(stored: unknown): ShippingConfig {
  if (!stored || typeof stored !== "object" || Array.isArray(stored))
    return DEFAULT_SHIPPING;
  const merged = { ...DEFAULT_SHIPPING, ...(stored as Record<string, unknown>) };
  const valid = validateShippingConfig(merged);
  if (valid) return valid;
  if (Array.isArray(merged.options) && merged.options.length === 0) {
    const salvaged = validateShippingConfig({ ...merged, options: DEFAULT_SHIPPING.options });
    if (salvaged) return salvaged;
  }
  return DEFAULT_SHIPPING;
}
/**
 * Strict district-charge form parsing (admin delivery settings): blank
 * rows are dropped, but a named row with a missing/negative/non-numeric
 * charge, an unknown district, or a duplicate district is an error the
 * merchant sees — never a silently ignored row. Keys are canonicalised
 * to the whitelist spelling. Legacy "District=charge" text is held to
 * the same rules when the structured rows are empty.
 */
export function parseDistrictChargesStrict(
  names: string[], chargesTaka: string[], knownDistricts: readonly string[], legacyText = "",
): { ok: true; charges: Record<string, Poisha> } | { ok: false; error: string } {
  const known = new Map(knownDistricts.map((d) => [d.toLowerCase(), d]));
  const out: Record<string, Poisha> = {};
  const add = (rawName: string, rawCharge: string): string | null => {
    const name = rawName.trim(), chargeText = rawCharge.trim();
    if (!name && !chargeText) return null;
    if (!name) return "A delivery charge row is missing its district.";
    const canonical = known.get(name.toLowerCase());
    if (!canonical) return `Unknown district "${name}" in delivery charges.`;
    if (canonical in out) return `Duplicate delivery charge for ${canonical}.`;
    if (!chargeText || !Number.isFinite(Number(chargeText)))
      return `Enter a delivery charge for ${canonical}.`;
    const charge = Number(chargeText);
    if (charge < 0) return `Delivery charge for ${canonical} cannot be negative.`;
    out[canonical] = Math.round(charge * 100);
    return null;
  };
  for (let i = 0; i < Math.max(names.length, chargesTaka.length); i++) {
    const error = add(names[i] ?? "", chargesTaka[i] ?? "");
    if (error) return { ok: false, error };
  }
  if (Object.keys(out).length === 0 && legacyText.trim()) {
    for (const line of legacyText.split("\n")) {
      if (!line.trim()) continue;
      const at = line.indexOf("=");
      if (at === -1) return { ok: false, error: `Delivery charge line is malformed: "${line.trim()}".` };
      const error = add(line.slice(0, at), line.slice(at + 1));
      if (error) return { ok: false, error };
    }
  }
  return { ok: true, charges: out };
}
export function validateCurrency(raw: unknown): { code: string; symbol: string } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.code !== "string" || !/^[A-Z]{3}$/.test(c.code)) return null;
  if (typeof c.symbol !== "string" || !c.symbol.trim() || c.symbol.length > 8) return null;
  return { code: c.code, symbol: c.symbol.trim() };
}
