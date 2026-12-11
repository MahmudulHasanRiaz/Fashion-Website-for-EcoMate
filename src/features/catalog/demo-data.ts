import type { CategorySummary, ProductSummary } from "./types";
/** Demo/seed placeholders (Boss decision: demo data included, one-click removable later).
 *  Images are gradient placeholders rendered by the card when image is empty. */
export const demoCategories: CategorySummary[] = [
  { id: "c1", slug: "women", name: "Women", image: "" },
  { id: "c2", slug: "men", name: "Men", image: "" },
  { id: "c3", slug: "kids", name: "Kids", image: "" },
  { id: "c4", slug: "sale", name: "Sale", image: "" },
];
export const demoProducts: ProductSummary[] = [
  { id: "p1", slug: "cotton-kurti", name: "Cotton Kurti", sku: "DEMO-001", price: 145000, compareAtPrice: 189000, image: "", category: "Women", inStock: true },
  { id: "p2", slug: "linen-shirt", name: "Linen Shirt", sku: "DEMO-002", price: 125000, image: "", category: "Men", inStock: true },
  { id: "p3", slug: "summer-dress", name: "Summer Dress", sku: "DEMO-003", price: 210000, compareAtPrice: 260000, image: "", category: "Women", inStock: true },
  { id: "p4", slug: "kids-tee", name: "Kids Graphic Tee", sku: "DEMO-004", price: 55000, image: "", category: "Kids", inStock: false },
];
