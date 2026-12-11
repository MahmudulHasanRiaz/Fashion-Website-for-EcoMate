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
/** Product grid breakpoints everywhere: 2 / 3 / 4 / 5. Mobile is
 *  full-bleed fashion: the grid cancels the container's 16px gutter
 *  (-mx-4, every consumer sits in containerWide) with a 4px column gap
 *  so images are as large as possible; card info carries its own small
 *  inset. From sm up the sensible container/gaps return. */
export const PRODUCT_GRID = "-mx-4 grid grid-cols-2 gap-x-1 gap-y-5 sm:mx-0 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-7 lg:grid-cols-4 xl:grid-cols-5";
