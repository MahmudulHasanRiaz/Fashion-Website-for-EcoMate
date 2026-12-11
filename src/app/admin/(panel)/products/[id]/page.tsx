import { requireStaffPage } from "@/server/auth/session";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db";
import { asc, eq } from "drizzle-orm";
import { brands, categories, media, productTags, products, tags, variants } from "@/server/db/schema";
import { PageHeader } from "@/components/admin/ui";
import { ProductForm } from "@/components/admin/ProductForm";
import { loadStoreConfig } from "@/server/settings/load";
export const dynamic = "force-dynamic";
export const metadata = { title: "Edit product" };
export default async function EditProductPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }>;
}) {
  await requireStaffPage("manager");
  const { id } = await params; const { error } = await searchParams; const db = getDb();
  const [rows, cats, brs, tgs, vars, pts, imgs, config] = await Promise.all([
    db.select().from(products).where(eq(products.id, id)).limit(1),
    db.select().from(categories).limit(1000), db.select().from(brands).limit(1000), db.select().from(tags).limit(1000),
    db.select().from(variants).where(eq(variants.productId, id)),
    db.select().from(productTags).where(eq(productTags.productId, id)),
    db.select().from(media).where(eq(media.productId, id)).orderBy(asc(media.sortOrder)), loadStoreConfig(),
  ]);
  const p = rows[0]; if (!p) notFound();
  const sizes = [...new Set(vars.map((v) => v.size).filter(Boolean))].join(", ");
  const colours = [...new Set(vars.map((v) => v.colour).filter(Boolean))].join(", ");
  return <div><PageHeader title={`Edit: ${p.name}`} />
    <ProductForm currencySymbol={config.currency.symbol} data={{ id: p.id, name: p.name, slug: p.slug, sku: p.sku, description: p.description ?? "", categoryId: p.categoryId ?? "", brandId: p.brandId ?? "", status: p.status, price: p.price, compareAtPrice: p.compareAtPrice, costPrice: p.costPrice, sizes, colours, stockQty: vars[0]?.stockQty ?? 0, isFeatured: p.isFeatured, tagIds: pts.map((x) => x.tagId), seoTitle: p.seoTitle ?? "", seoDescription: p.seoDescription ?? "", source: p.source, variants: vars.map((v) => ({ id: v.id, size: v.size, colour: v.colour, price: v.price, stockQty: v.stockQty })) }}
      categories={cats.map((c) => ({ value: c.id, label: c.name }))} brands={brs.map((b) => ({ value: b.id, label: b.name }))} tags={tgs.map((t) => ({ value: t.id, label: t.name }))} images={imgs.map((m) => ({ id: m.id, url: m.url, colour: m.colour, variantId: m.variantId }))} error={error} /></div>;
}
