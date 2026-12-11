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
