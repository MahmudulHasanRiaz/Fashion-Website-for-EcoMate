/** Pure shop filter-param logic: price validation, active-filter chips,
 *  pagination window. Kept out of the page so it is unit-testable. */
export type SearchParams = Record<string, string | string[] | undefined>;

export interface PriceRange { min?: number; max?: number; adjusted: boolean }
/** Taka inputs → poisha. Invalid/negative values are ignored; a reversed
 *  range is swapped and flagged so the page can tell the customer. */
export function parsePriceRange(minRaw: unknown, maxRaw: unknown): PriceRange {
  const parse = (v: unknown): number | undefined => {
    if (typeof v !== "string" || !v.trim()) return undefined;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.round(n * 100);
  };
  let min = parse(minRaw); let max = parse(maxRaw);
  let adjusted = false;
  if (min !== undefined && max !== undefined && min > max) {
    [min, max] = [max, min]; adjusted = true;
  }
  return { min, max, adjusted };
}

export interface FilterChip { key: string; label: string; href: string }
function hrefWithout(sp: SearchParams, key: string, value?: string): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (k === "page") continue;
    const values = Array.isArray(v) ? v : v ? [v] : [];
    for (const x of values) {
      if (k === key && (value === undefined || x === value)) continue;
      params.append(k, x);
    }
  }
  const qs = params.toString();
  return qs ? `/shop?${qs}` : "/shop";
}
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const all = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

/** Chips for every active filter, each linking to the same view minus that
 *  filter. Facet name maps turn slugs into customer-readable labels. */
export function activeFilterChips(
  sp: SearchParams,
  names: { categories: Map<string, string>; brands: Map<string, string>; tags: Map<string, string> },
  formatPrice: (poisha: number) => string,
): FilterChip[] {
  const chips: FilterChip[] = [];
  const category = first(sp.category);
  if (category) chips.push({ key: `category:${category}`, label: names.categories.get(category) ?? category, href: hrefWithout(sp, "category") });
  for (const b of all(sp.brand)) chips.push({ key: `brand:${b}`, label: names.brands.get(b) ?? b, href: hrefWithout(sp, "brand", b) });
  for (const t of all(sp.tag)) chips.push({ key: `tag:${t}`, label: names.tags.get(t) ?? t, href: hrefWithout(sp, "tag", t) });
  const q = first(sp.q);
  if (q) chips.push({ key: "q", label: `“${q}”`, href: hrefWithout(sp, "q") });
  const { min, max } = parsePriceRange(sp.min, sp.max);
  if (min !== undefined || max !== undefined) {
    const label = min !== undefined && max !== undefined
      ? `${formatPrice(min)} – ${formatPrice(max)}`
      : min !== undefined ? `From ${formatPrice(min)}` : `Up to ${formatPrice(max!)}`;
    // Removing price drops both bounds.
    const noMin: SearchParams = { ...sp }; delete noMin.min; delete noMin.max;
    chips.push({ key: "price", label, href: hrefWithout(noMin, "__none__") });
  }
  if (first(sp.sale) === "1") chips.push({ key: "sale", label: "On sale", href: hrefWithout(sp, "sale") });
  return chips;
}

/** Numbered pagination window with ellipses: [1, "…", 4, 5, 6, "…", 12]. */
export function paginationWindow(page: number, pages: number): (number | "…")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const wanted = new Set([1, 2, page - 1, page, page + 1, pages - 1, pages]);
  const nums = [...wanted].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  for (const n of nums) {
    if (out.length && typeof out[out.length - 1] === "number" && n - (out[out.length - 1] as number) > 1) out.push("…");
    out.push(n);
  }
  return out;
}
