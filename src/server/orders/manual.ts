import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
import { orderItemsSignature } from "@/commerce/manual-order";
import { loadStoreConfig } from "@/server/settings/load";

/** Admin manual-order helpers: variant search + pre-save warnings. */

export interface ManualVariantHit {
  variantId: string; productId: string; name: string; sku: string;
  size: string | null; colour: string | null; price: number;
  stockQty: number; stockTracked: boolean; inStock: boolean; image: string | null;
}
type Row = Record<string, unknown>;
const rowsOf = (r: unknown): Row[] => (r as [Row[]])[0] ?? [];

/** Search published variants by product name / SKU (exact SKU first). */
export async function searchManualVariants(q: string, limit = 20): Promise<ManualVariantHit[]> {
  const term = q.trim().slice(0, 80);
  if (term.length < 2) return [];
  const like = `%${term.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = rowsOf(await getDb().execute(sql`
    SELECT v.id AS variant_id, v.product_id, v.sku, v.size, v.colour, v.price,
      v.stock_qty, v.stock_tracked, v.stock_status, p.name,
      (SELECT m.url FROM media m WHERE m.product_id = p.id
         AND (m.colour IS NULL OR m.colour = v.colour)
       ORDER BY (m.colour IS NULL) ASC, m.sort_order ASC LIMIT 1) AS image
    FROM variants v JOIN products p ON p.id = v.product_id
    WHERE p.status = 'published'
      AND (p.name LIKE ${like} OR v.sku LIKE ${like} OR p.sku LIKE ${like})
    ORDER BY (v.sku = ${term}) DESC, p.name ASC, v.size ASC, v.colour ASC
    LIMIT ${Math.min(50, Math.max(1, limit))}`));
  return rows.map((r) => ({
    variantId: String(r.variant_id), productId: String(r.product_id),
    name: String(r.name), sku: String(r.sku),
    size: r.size ? String(r.size) : null, colour: r.colour ? String(r.colour) : null,
    price: Number(r.price), stockQty: Number(r.stock_qty),
    stockTracked: Boolean(r.stock_tracked),
    inStock: String(r.stock_status) === "in_stock"
      && (!Boolean(r.stock_tracked) || Number(r.stock_qty) > 0),
    image: r.image ? String(r.image) : null,
  }));
}

export interface ManualOrderWarnings {
  phoneValid: boolean;
  blocked: boolean;
  blockedReason: string | null;
  /** Recent orders from this phone (duplicate warning + repeat customer). */
  recentOrders: { number: string; total: number; status: string; createdAt: string; sameItems: boolean }[];
  /** Same phone + same items within 24h (likely double-taken order). */
  duplicateOf: string | null;
  customer: { name: string; district: string | null; thana: string | null; addressLine: string | null } | null;
}

/**
 * Pre-save checks for the manual form: blocked list (local + EcoMate when
 * connected), recent orders from the same phone (same item set flagged as
 * a likely duplicate), and the last known name/address to prefill.
 */
export async function manualOrderWarnings(
  rawPhone: string, items: { variantId: string; qty: number }[],
): Promise<ManualOrderWarnings> {
  const empty: ManualOrderWarnings = {
    phoneValid: false, blocked: false, blockedReason: null, recentOrders: [], duplicateOf: null, customer: null,
  };
  if (!isValidBdPhone(rawPhone ?? "")) return empty;
  const phone = normalizePhone(rawPhone);
  const db = getDb();
  const [blockedRows, recent, lastOrder] = await Promise.all([
    db.execute(sql`SELECT reason FROM blocked_contacts WHERE phone = ${phone} LIMIT 1`).then(rowsOf),
    db.execute(sql`SELECT o.number, o.total, o.status, o.created_at,
        GROUP_CONCAT(CONCAT(i.variant_id, 'x', i.qty) ORDER BY i.variant_id SEPARATOR '|') AS sig
      FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
      WHERE o.phone = ${phone} AND o.created_at >= ${new Date(Date.now() - 7 * 24 * 3600_000)}
      GROUP BY o.id ORDER BY o.created_at DESC LIMIT 5`).then(rowsOf),
    db.execute(sql`SELECT customer_name, district, thana, address_line FROM orders
      WHERE phone = ${phone} ORDER BY created_at DESC LIMIT 1`).then(rowsOf),
  ]);
  let blocked = blockedRows.length > 0;
  let blockedReason = blocked ? String(blockedRows[0]!.reason ?? "On the blocked list") : null;
  const config = await loadStoreConfig().catch(() => null);
  if (!blocked && config?.ecomateConnected) {
    const { ecomateContactCheck } = await import("@/bridge/outbound");
    const check = await ecomateContactCheck(phone, null).catch(() => ({ blocked: false, reasons: [] as string[] }));
    if (check.blocked) { blocked = true; blockedReason = "EcoMate reports this number as blocked"; }
  }
  const signature = items.length ? orderItemsSignature(items) : "";
  // GROUP_CONCAT signature aggregates per row; normalise qty merging the
  // same way orderItemsSignature does before comparing.
  const normaliseSig = (sig: string) => orderItemsSignature(
    sig.split("|").filter(Boolean).map((part) => {
      const at = part.lastIndexOf("x");
      return { variantId: part.slice(0, at), qty: Number(part.slice(at + 1)) || 0 };
    }));
  const last = lastOrder[0];
  const recentOrders = recent.map((r) => ({
      number: String(r.number), total: Number(r.total), status: String(r.status),
      createdAt: new Date(r.created_at as string).toISOString(),
      sameItems: Boolean(signature && r.sig && normaliseSig(String(r.sig)) === signature),
    }));
  return {
    phoneValid: true, blocked, blockedReason, recentOrders,
    duplicateOf: recentOrders.find((o) => o.sameItems && o.status !== "cancelled"
      && Date.now() - new Date(o.createdAt).getTime() < 24 * 3600_000)?.number ?? null,
    customer: last ? {
      name: String(last.customer_name),
      district: last.district ? String(last.district) : null,
      thana: last.thana ? String(last.thana) : null,
      addressLine: last.address_line ? String(last.address_line) : null,
    } : null,
  };
}
