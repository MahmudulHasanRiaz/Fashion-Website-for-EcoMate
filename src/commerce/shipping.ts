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
export function shippingCharge(cfg: ShippingConfig, input: { subtotal: Poisha; optionId?: string; district?: string }): Poisha {
  if (cfg.freeDeliveryMin > 0 && input.subtotal >= cfg.freeDeliveryMin) return 0;
  if (cfg.mode === "options") {
    const opt = cfg.options.find((o) => o.id === input.optionId) ?? cfg.options[0];
    return opt ? opt.charge : cfg.defaultCharge;
  }
  if (input.district && cfg.districtCharges[input.district] !== undefined) return cfg.districtCharges[input.district] ?? cfg.defaultCharge;
  return cfg.defaultCharge;
}
