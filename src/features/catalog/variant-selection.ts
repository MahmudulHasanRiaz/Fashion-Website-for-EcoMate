/** Pure variant-selection rules for the PDP and quick-add.
 *  Core correctness rule: a size x colour combination that does not exist
 *  (or is out of stock) must NEVER silently resolve to a different variant. */
export interface VariantLike {
  id: string;
  size: string | null;
  colour: string | null;
  stockQty: number;
  stockStatus: string;
}

/**
 * Sellable = in-stock status. Quantity is NOT checked: EcoMate-synced
 * products arrive with stock_qty 0 and an in-stock status (Boss 2026-12-11),
 * and standalone admin saves derive status from quantity, so status is the
 * single source of truth in both modes.
 */
export function variantInStock(v: VariantLike): boolean {
  return v.stockStatus === "in_stock";
}
/** Quantity cap for the PDP stepper: tracked stock caps, untracked/synced
 *  (qty 0 + in stock) allows up to the order limit. */
export function maxBuyQty(v: VariantLike): number {
  if (!variantInStock(v)) return 1;
  return v.stockQty > 0 ? v.stockQty : 99;
}

/** Exact match only — returns null for a non-existent combination. */
export function findVariant<T extends VariantLike>(
  variants: T[],
  size: string | null,
  colour: string | null,
): T | null {
  return variants.find((v) => (v.size ?? null) === size && (v.colour ?? null) === colour) ?? null;
}

export type OptionState = "available" | "out-of-stock" | "unavailable";

/**
 * State of one size/colour option across all variants of that option.
 * An option is only disabled when NO variant carrying it can be bought;
 * a combination that merely does not pair with the other selected option
 * stays clickable and the PDP explains the combination is unavailable
 * (disabling it would trap the customer between the two dimensions).
 */
export function optionState<T extends VariantLike>(
  variants: T[],
  dimension: "size" | "colour",
  value: string,
): OptionState {
  const carrying = variants.filter((v) => v[dimension] === value);
  if (carrying.length === 0) return "unavailable";
  return carrying.some(variantInStock) ? "available" : "out-of-stock";
}

/** First buyable variant — the only safe initial PDP selection. */
export function firstInStockVariant<T extends VariantLike>(variants: T[]): T | null {
  return variants.find(variantInStock) ?? variants[0] ?? null;
}

/**
 * Quick-add may only add directly when the product has exactly one variant
 * (so there is no size/colour choice to get wrong). Otherwise the customer
 * must choose on the product page.
 */
export function canQuickAdd(variantCount: number | null | undefined): boolean {
  return variantCount === 1;
}
