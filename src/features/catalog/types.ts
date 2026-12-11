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
}
export interface CategorySummary { id: string; slug: string; name: string; image: string; }
/** Product grid breakpoints everywhere: 2 / 3 / 4 / 5. */
export const PRODUCT_GRID = "grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 xl:grid-cols-5";
