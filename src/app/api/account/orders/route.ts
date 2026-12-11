import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { getSession } from "@/server/auth/session";
import { createOrderAccessToken } from "@/server/orders/order-access";
export const dynamic = "force-dynamic";

/**
 * Signed-in customer's orders, enriched for the account hub:
 * courier/tracking fields plus reorder lines resolved against the CURRENT
 * catalogue. A reorder line is `available` only when its exact variant
 * still exists on a published product and is in stock (tracked qty or
 * status-only) — the client never guesses a substitute size/colour.
 */
export async function GET() {
  const session = await getSession().catch(() => null);
  if (!session?.user) return Response.json({ orders: [] }, { status: 401 });
  if (!isDbConfigured()) return Response.json({ orders: [] });
  const db = getDb();
  const [rows] = await db.execute(sql`
    SELECT id,number,status,total,phone,created_at,
      courier_name,courier_tracking_id,courier_tracking_url
    FROM orders WHERE user_id = ${session.user.id}
    ORDER BY created_at DESC LIMIT 50`);
  const orderRows = rows as unknown as Record<string, unknown>[];
  const itemsByOrder = new Map<number, Record<string, unknown>[]>();
  if (orderRows.length) {
    const ids = orderRows.map((o) => Number(o.id));
    const [itemRows] = await db.execute(sql`
      SELECT oi.order_id, oi.product_id, oi.variant_id, oi.name, oi.sku,
        oi.size, oi.colour, oi.qty,
        v.id AS cur_variant_id, v.price AS cur_price, v.sku AS cur_sku,
        v.size AS cur_size, v.colour AS cur_colour,
        v.stock_qty, v.stock_status, v.stock_tracked,
        p.slug AS slug, p.status AS product_status, p.name AS product_name,
        (SELECT m.url FROM media m WHERE m.product_id = oi.product_id
          ORDER BY m.sort_order LIMIT 1) AS image
      FROM order_items oi
      LEFT JOIN variants v ON v.id = oi.variant_id
      LEFT JOIN products p ON p.id = oi.product_id
      WHERE oi.order_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})
      ORDER BY oi.id`);
    for (const item of itemRows as unknown as Record<string, unknown>[]) {
      const key = Number(item.order_id);
      const list = itemsByOrder.get(key) ?? [];
      list.push(item);
      itemsByOrder.set(key, list);
    }
  }
  const orders = orderRows.map((o) => {
    const items = (itemsByOrder.get(Number(o.id)) ?? []).map((i) => {
      const qty = Math.max(1, Math.floor(Number(i.qty) || 1));
      const variantLive = Boolean(i.cur_variant_id) && String(i.product_status) === "published";
      const inStock = variantLive && String(i.stock_status) === "in_stock" &&
        (!i.stock_tracked || Number(i.stock_qty) >= qty);
      return {
        variantId: variantLive ? String(i.cur_variant_id) : null,
        productId: i.product_id ? String(i.product_id) : null,
        slug: variantLive && i.slug ? String(i.slug) : null,
        name: i.product_name ? String(i.product_name) : String(i.name),
        sku: i.cur_sku ? String(i.cur_sku) : String(i.sku),
        size: (i.cur_size ?? i.size) ? String(i.cur_size ?? i.size) : null,
        colour: (i.cur_colour ?? i.colour) ? String(i.cur_colour ?? i.colour) : null,
        price: Number(i.cur_price ?? 0),
        qty,
        image: i.image ? String(i.image) : "",
        available: inStock,
      };
    });
    return {
      number: String(o.number), status: String(o.status), total: Number(o.total),
      phone: String(o.phone),
      accessToken: createOrderAccessToken(String(o.number), String(o.phone)),
      createdAt: new Date(String(o.created_at)).toISOString(),
      courierName: o.courier_name ? String(o.courier_name) : null,
      courierTrackingId: o.courier_tracking_id ? String(o.courier_tracking_id) : null,
      courierTrackingUrl: o.courier_tracking_url ? String(o.courier_tracking_url) : null,
      itemCount: items.reduce((n, i) => n + i.qty, 0),
      items,
    };
  });
  return Response.json({ orders }, { headers: { "Cache-Control": "no-store" } });
}
