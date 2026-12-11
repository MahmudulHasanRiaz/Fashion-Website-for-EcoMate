import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 100);
  if (!ids.length || !isDbConfigured()) return Response.json({ items: [] });
  const [rows] = await getDb().execute(sql`
    SELECT p.id, p.slug, p.name, p.sku, p.price, p.compare_at_price, p.in_stock,
      (SELECT m.url FROM media m WHERE m.product_id=p.id ORDER BY m.sort_order LIMIT 1) AS image,
      (SELECT v.id FROM variants v WHERE v.product_id=p.id AND v.stock_status='in_stock' ORDER BY v.price LIMIT 1) AS default_variant_id
    FROM products p WHERE p.id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) AND p.status='published'`);
  const items = (rows as unknown as Record<string, unknown>[]).map((r) => ({
    id: String(r.id), slug: String(r.slug), name: String(r.name), sku: String(r.sku),
    price: Number(r.price), compareAtPrice: r.compare_at_price === null ? null : Number(r.compare_at_price),
    image: r.image ? String(r.image) : "", category: "", inStock: Boolean(r.in_stock),
    defaultVariantId: r.default_variant_id ? String(r.default_variant_id) : null,
  }));
  return Response.json({ items });
}
