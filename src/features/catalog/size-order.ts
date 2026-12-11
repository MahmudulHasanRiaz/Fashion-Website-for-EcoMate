/**
 * Canonical size ordering for storefront option lists. Variant rows arrive
 * alphabetically from SQL (L, M, S, XL), which reads wrong and also made the
 * PDP default-select "L". Sort with this everywhere sizes are shown/picked.
 * Lives in features/catalog so pure filter logic can use it without
 * importing from components; components/storefront/size-order re-exports it.
 */
const SIZE_ORDER = [
  "XXXS", "XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "XXXL", "3XL", "4XL", "5XL",
  "FREE", "FREE SIZE", "ONESIZE", "ONE SIZE",
];

function sizeRank(size: string): number {
  const key = size.trim().toUpperCase();
  const idx = SIZE_ORDER.indexOf(key);
  if (idx >= 0) return idx;
  // Numeric sizes (shoes, kids ages like 4Y, waist 32) sort by their number.
  const num = Number.parseFloat(key);
  if (Number.isFinite(num)) return 100 + num;
  return 1000;
}

export function compareSizes(a: string, b: string): number {
  const diff = sizeRank(a) - sizeRank(b);
  return diff !== 0 ? diff : a.localeCompare(b);
}

export function sortSizes(sizes: string[]): string[] {
  return [...sizes].sort(compareSizes);
}

/** Variants in display/pick order: size order first, then colour A–Z. */
export function sortVariantsBySize<T extends { size: string | null; colour: string | null }>(
  variants: T[],
): T[] {
  return [...variants].sort((a, b) => {
    const bySize = compareSizes(a.size ?? "", b.size ?? "");
    return bySize !== 0 ? bySize : (a.colour ?? "").localeCompare(b.colour ?? "");
  });
}

/** Compact size-range label for cards: "M", "S–XL", or null when unknown.
 *  Input is expected pre-sorted (sortSizes); duplicates are ignored. */
export function sizeRangeLabel(sizes: string[] | null | undefined): string | null {
  const unique = [...new Set((sizes ?? []).map((s) => s.trim()).filter(Boolean))];
  if (unique.length === 0) return null;
  if (unique.length === 1) return unique[0]!;
  return `${unique[0]}–${unique[unique.length - 1]}`;
}
