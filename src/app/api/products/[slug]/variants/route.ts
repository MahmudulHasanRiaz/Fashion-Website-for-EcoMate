import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
export const dynamic = "force-dynamic";
/** Public variant list for the quick-add size-picker sheet. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isDbConfigured()) return Response.json({ variants: [] });
  const [rows] = await getDb().execute(sql`
    SELECT v.id, v.sku, v.size, v.colour, v.price, v.stock_status, v.stock_qty, v.stock_tracked,
      (SELECT m.url FROM media m WHERE m.product_id = v.product_id AND (
         m.variant_id = v.id OR (v.external_id IS NOT NULL AND m.variant_id = v.external_id)
         OR (v.colour IS NOT NULL AND LOWER(m.colour) = LOWER(v.colour)))
       ORDER BY (m.variant_id IS NOT NULL) DESC, m.sort_order LIMIT 1) AS image
    FROM variants v JOIN products p ON p.id = v.product_id
    WHERE p.slug = ${slug} AND p.status = 'published' ORDER BY v.created_at LIMIT 100`);
  const variants = (rows as unknown as Record<string, unknown>[]).map((v) => ({
    id: String(v.id), sku: String(v.sku),
    size: v.size ? String(v.size) : null, colour: v.colour ? String(v.colour) : null,
    price: Number(v.price), image: v.image ? String(v.image) : null,
    inStock: String(v.stock_status) === "in_stock" && (!v.stock_tracked || Number(v.stock_qty) > 0),
  }));
  return Response.json({ variants });
}
