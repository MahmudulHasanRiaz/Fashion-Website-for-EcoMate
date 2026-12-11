/** Pure shop filter-param logic: price validation + preset bands, active-
 *  filter chips, clear-all context, facet shaping, sort labels, load-more
 *  maths, pagination window. Kept out of the page so it is unit-testable. */
import { compareSizes } from "@/features/catalog/size-order";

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

/** Preset price bands (taka) — most shoppers think in bands, not typed
 *  numbers (audit). `band` param value is the id; custom min/max inputs
 *  still exist and win over a band when either is filled. */
export interface PriceBand { id: string; label: string; min?: number; max?: number }
export const PRICE_BANDS: PriceBand[] = [
  { id: "under-500", label: "Under 500", max: 500 },
  { id: "500-1000", label: "500 – 1,000", min: 500, max: 1000 },
  { id: "1000-2000", label: "1,000 – 2,000", min: 1000, max: 2000 },
  { id: "2000-5000", label: "2,000 – 5,000", min: 2000, max: 5000 },
  { id: "over-5000", label: "5,000+", min: 5000 },
];
/** Band label in the store's currency symbol (from settings at call sites;
 *  default only for pure-logic tests). Generated, never hardcoded in UI. */
export function priceBandLabel(band: PriceBand, symbol = "\u09F3"): string {
  const n = (v: number) => `${symbol}${v.toLocaleString("en-IN")}`;
  if (band.min !== undefined && band.max !== undefined) return `${n(band.min)} – ${n(band.max)}`;
  if (band.max !== undefined) return `Under ${n(band.max)}`;
  return `${n(band.min ?? 0)}+`;
}
export function priceBand(id: unknown): PriceBand | null {
  return PRICE_BANDS.find((b) => b.id === id) ?? null;
}
/** Effective price filter: explicit custom min/max beats the preset band. */
export function effectivePriceRange(sp: SearchParams): PriceRange & { band: PriceBand | null } {
  const custom = parsePriceRange(sp.min, sp.max);
  if (custom.min !== undefined || custom.max !== undefined) return { ...custom, band: null };
  const band = priceBand(Array.isArray(sp.band) ? sp.band[0] : sp.band);
  if (!band) return { ...custom, band: null };
  return {
    min: band.min === undefined ? undefined : band.min * 100,
    max: band.max === undefined ? undefined : band.max * 100,
    adjusted: false, band,
  };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const all = (v: string | string[] | undefined) =>
  [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((x) => x.trim()).filter(Boolean))];

export interface FilterChip { key: string; label: string; href: string }
function hrefWithout(sp: SearchParams, key: string, value?: string): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (k === "page") continue;
    const values = [...new Set(Array.isArray(v) ? v : v ? [v] : [])];
    for (const x of values) {
      if (k === key && (value === undefined || x === value)) continue;
      params.append(k, x);
    }
  }
  const qs = params.toString();
  return qs ? `/shop?${qs}` : "/shop";
}

/** Chips for every active filter, each linking to the same view minus that
 *  filter. Facet name maps turn slugs into customer-readable labels; size
 *  and colour values are already readable. The page hides the category
 *  chip (it duplicates the H1) but it stays here for counting/tests. */
export function activeFilterChips(
  sp: SearchParams,
  names: { categories: Map<string, string>; brands: Map<string, string>; tags: Map<string, string> },
  formatPrice: (poisha: number) => string,
): FilterChip[] {
  const chips: FilterChip[] = [];
  const category = first(sp.category);
  if (category) chips.push({ key: `category:${category}`, label: names.categories.get(category) ?? category, href: hrefWithout(sp, "category") });
  for (const s of all(sp.size)) chips.push({ key: `size:${s}`, label: `Size ${s}`, href: hrefWithout(sp, "size", s) });
  for (const c of all(sp.colour)) chips.push({ key: `colour:${c}`, label: c, href: hrefWithout(sp, "colour", c) });
  for (const b of all(sp.brand)) chips.push({ key: `brand:${b}`, label: names.brands.get(b) ?? b, href: hrefWithout(sp, "brand", b) });
  const { min, max, band } = effectivePriceRange(sp);
  if (band) {
    const label = band.min !== undefined && band.max !== undefined
      ? `${formatPrice(band.min * 100)} – ${formatPrice(band.max * 100)}`
      : band.max !== undefined ? `Under ${formatPrice(band.max * 100)}` : `${formatPrice(band.min! * 100)}+`;
    chips.push({ key: "price", label, href: hrefWithout(sp, "band") });
  } else if (min !== undefined || max !== undefined) {
    const label = min !== undefined && max !== undefined
      ? `${formatPrice(min)} – ${formatPrice(max)}`
      : min !== undefined ? `From ${formatPrice(min)}` : `Up to ${formatPrice(max!)}`;
    // Removing price drops both bounds (and any stale band).
    const noPrice: SearchParams = { ...sp }; delete noPrice.min; delete noPrice.max; delete noPrice.band;
    chips.push({ key: "price", label, href: hrefWithout(noPrice, "__none__") });
  }
  if (first(sp.stock) === "1") chips.push({ key: "stock", label: "In stock only", href: hrefWithout(sp, "stock") });
  for (const t of all(sp.tag)) chips.push({ key: `tag:${t}`, label: names.tags.get(t) ?? t, href: hrefWithout(sp, "tag", t) });
  const q = first(sp.q);
  if (q) chips.push({ key: "q", label: `“${q}”`, href: hrefWithout(sp, "q") });
  if (first(sp.sale) === "1") chips.push({ key: "sale", label: "On sale", href: hrefWithout(sp, "sale") });
  return chips;
}

/** Clear-all keeps the browsing context the shopper chose deliberately —
 *  category (and the Sale landing), plus sort/view — and drops only the
 *  narrowing filters. Audit: clear-all used to dump shoppers out of their
 *  category back to the full shop. */
export function clearAllHref(sp: SearchParams): string {
  const params = new URLSearchParams();
  for (const k of ["category", "sale", "sort", "view"]) {
    const v = first(sp[k]);
    if (v) params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `/shop?${qs}` : "/shop";
}

/** Shopper-language sort labels (audit: Default/Popularity/Featured are
 *  jargon). Values stay stable for URLs; only the words change. */
const SORT_LABELS: Record<string, string> = {
  default: "Recommended",
  popularity: "Most viewed",
  "best-selling": "Best selling",
  "price-low": "Price: low to high",
  "price-high": "Price: high to low",
  newest: "Newest first",
  featured: "Handpicked",
  relevance: "Best match",
};
export function sortLabel(value: string, fallback: string): string {
  return SORT_LABELS[value] ?? fallback;
}

export interface VariantFacet { value: string; count: number; image?: string | null }
/** Shape raw size/colour facet rows: drop blanks/zero counts, merge
 *  case/whitespace duplicates (variant data is merchant-typed), sort sizes
 *  in wearing order and colours A–Z. First-seen casing wins for display. */
export function shapeVariantFacets(
  rows: { value: string | null; count: number; image?: string | null }[],
  kind: "size" | "colour",
): VariantFacet[] {
  const byKey = new Map<string, VariantFacet>();
  for (const r of rows) {
    const value = (r.value ?? "").trim().replace(/\s+/g, " ");
    if (!value || !(r.count > 0)) continue;
    const key = value.toLowerCase();
    const existing = byKey.get(key);
    if (existing) {
      existing.count += r.count;
      if (!existing.image && r.image) existing.image = r.image;
    } else byKey.set(key, r.image ? { value, count: r.count, image: r.image } : { value, count: r.count });
  }
  const out = [...byKey.values()];
  out.sort((a, b) => kind === "size" ? compareSizes(a.value, b.value) : a.value.localeCompare(b.value));
  return out;
}

/** Load-more maths: `page` = how many pages are loaded cumulatively, so
 *  Load more grows the same list instead of replacing it (scroll and
 *  context preserved, back button still works). Capped so a crafted URL
 *  cannot ask for an unbounded render. */
export const LOAD_MORE_PER_PAGE = 24;
export const LOAD_MORE_MAX_PAGES = 20;
export function loadedPages(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(LOAD_MORE_MAX_PAGES, Math.floor(n));
}
export function loadMoreState(total: number, pagesLoaded: number, perPage = LOAD_MORE_PER_PAGE) {
  const showing = Math.min(total, pagesLoaded * perPage);
  return { showing, hasMore: showing < total, nextPage: pagesLoaded + 1 };
}

/** Numbered pagination window with ellipses: [1, "…", 4, 5, 6, "…", 12].
 *  Kept for surfaces that still page by number. */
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
