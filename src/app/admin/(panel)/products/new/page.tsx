import { requireStaffPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { brands, categories, tags } from "@/server/db/schema";
import { PageHeader } from "@/components/admin/ui";
import { ProductForm } from "@/components/admin/ProductForm";
import { loadStoreConfig } from "@/server/settings/load";
export const dynamic = "force-dynamic";
export const metadata = { title: "New product" };
export default async function NewProductPage() {
  await requireStaffPage("manager");
  const db = getDb();
  const [cats, brs, tgs, config] = await Promise.all([db.select().from(categories).limit(1000), db.select().from(brands).limit(1000), db.select().from(tags).limit(1000), loadStoreConfig()]);
  return <div><PageHeader title="New product" />
    <ProductForm currencySymbol={config.currency.symbol} data={{ name: "", slug: "", sku: "", description: "", categoryId: "", brandId: "", status: "draft", price: 0, compareAtPrice: null, sizes: "S, M, L, XL", colours: "", stockQty: 0, isFeatured: false, tagIds: [], seoTitle: "", seoDescription: "" }}
      categories={cats.map((c) => ({ value: c.id, label: c.name }))} brands={brs.map((b) => ({ value: b.id, label: b.name }))} tags={tgs.map((t) => ({ value: t.id, label: t.name }))} /></div>;
}
