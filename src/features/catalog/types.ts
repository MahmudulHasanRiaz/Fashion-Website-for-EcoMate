import type { Poisha } from "@/lib/money";
export interface ProductSummary {
  id: string; slug: string; name: string; sku: string;
  price: Poisha; compareAtPrice?: Poisha | null;
  image: string; category: string; inStock: boolean;
  defaultVariantId?: string | null;
  /** Total variants — quick-add is only safe when this is exactly 1. */
  variantCount?: number;
  defaultVariantSize?: string | null;
  defaultVariantColour?: string | null;
  defaultVariantSku?: string | null;
  defaultVariantPrice?: Poisha | null;
  /** Card decision info — optional because not every surface loads it
   *  (e.g. the wishlist API). Cards omit each piece when absent, never
   *  invent it. Populated by the shop/search archive queries. */
  brand?: string | null;
  /** Average approved-review rating (1–5) + count; both absent at 0 reviews. */
  rating?: number | null;
  ratingCount?: number;
  /** In-stock sizes, pre-sorted with sortSizes, for the "S–XL" card label. */
  sizes?: string[];
  /** Variant price span; card shows a range only when max > min. */
  priceMin?: Poisha | null;
  priceMax?: Poisha | null;
}
export interface CategorySummary { id: string; slug: string; name: string; image: string; }
/** Product grid breakpoints everywhere: 2 / 3 / 4 / 5. Mobile: one
 *  small uniform 6px gap all around — sides and middle alike (Boss
 *  2026-12-11): -mx-2.5 pulls the grid 10px into the container's 16px
 *  gutter leaving a 6px side gap, gap-x-1.5 is the same 6px between
 *  columns, so images stay near-maximum with a light frame on every
 *  side. Row gap is a touch larger (12px) only so card info breathes
 *  before the next row's image. From sm up container gutters return. */
export const PRODUCT_GRID = "-mx-2.5 grid grid-cols-2 gap-x-1.5 gap-y-3 sm:mx-0 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-7 lg:grid-cols-4 xl:grid-cols-5";
