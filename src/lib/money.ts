/**
 * Money convention: ALL amounts are integer poisha (1 BDT = 100 poisha).
 * Never use floats for money anywhere in this codebase.
 */
export type Poisha = number;
/** Hard bound for any single money input (10 lakh taka in poisha):
 *  keeps form/bridge values inside int columns and sane commerce. */
export const MAX_MONEY_POISHA = 100_000_000;
export const MAX_MONEY_TAKA = MAX_MONEY_POISHA / 100;
/** Taka form value -> poisha, bounded: non-finite/negative -> 0,
 *  anything above the cap clamps to the cap (never overflows int). */
export function takaToPoisha(value: unknown): Poisha {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_MONEY_POISHA, Math.round(n * 100));
}
export function formatMoney(poisha: Poisha, symbol = "\u09F3"): string {
  const taka = Math.trunc(poisha / 100);
  const rem = Math.abs(poisha % 100);
  const grouped = taka.toLocaleString("en-IN");
  return rem === 0 ? `${symbol}${grouped}` : `${symbol}${grouped}.${String(rem).padStart(2, "0")}`;
}
export function discountPercent(price: Poisha, compareAt?: Poisha | null): number | null {
  if (!compareAt || compareAt <= price) return null;
  return Math.round(((compareAt - price) / compareAt) * 100);
}
