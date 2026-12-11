import type { Poisha } from "@/lib/money";
export interface ProductSummary {
  id: string; slug: string; name: string; sku: string;
  price: Poisha; compareAtPrice?: Poisha | null;
  image: string; category: string; inStock: boolean;
  defaultVariantId?: string | null;
}
export interface CategorySummary { id: string; slug: string; name: string; image: string; }
