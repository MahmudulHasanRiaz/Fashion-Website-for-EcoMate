/**
 * Money convention: ALL amounts are integer poisha (1 BDT = 100 poisha).
 * Never use floats for money anywhere in this codebase.
 */
export type Poisha = number;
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
