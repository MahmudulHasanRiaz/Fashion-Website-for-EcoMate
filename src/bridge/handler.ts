import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { loadStoreConfig, saveSetting } from "@/server/settings/load";
import { bearerOk, poishaToPrice, priceToPoisha, scrubSecretText, verifyDelivery } from "./crypto";
import { assertPublicUrl, privateOutboundAllowed } from "@/server/ssrf";
import { err, loadBridgeConfig, manifest } from "./config";
import { ORDER_STATUS_UPDATE_TARGETS, sanitizeCourier, sanitizeStatusNote, validateReviewInput } from "./extensions";

/**
 * Bridge v1 inbound handler (EcoMate -> starter). Pure dispatch over
 * (method, path, headers, body) so conformance tests can drive it directly;
 * Next route files are thin adapters. Protocol: BRIDGE-V1-PROTOCOL.md (staging).
 */
export interface BridgeResult { status: number; body: unknown }
const ok = (body: unknown, status = 200): BridgeResult => ({ status, body });
type Row = Record<string, unknown>;
const rows = async (q: ReturnType<typeof sql>): Promise<Row[]> => {
  const [r] = await getDb().execute(q); return r as unknown as Row[];
};
const exec = async (q: ReturnType<typeof sql>) => { await getDb().execute(q); };
export async function bridgeLog(direction: "inbound" | "outbound", topic: string, status: "ok" | "error", detail?: string) {
  try { await exec(sql`INSERT INTO bridge_logs (direction,topic,status,detail,created_at) VALUES (${direction},${topic},${status},${detail ? scrubSecretText(detail).slice(0, 500) : null},${new Date()})`); } catch { /* log must never break flow */ }
}
const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || randomUUID().slice(0, 8);
const CUSTOM_FIELD_ALLOW = ["material", "care", "fit", "origin", "warranty", "purchaseNote", "visibility", "taxClass", "taxStatus", "size_chart"];

async function upsertBrand(name?: string): Promise<string | null> {
  if (!name?.trim()) return null;
  const slug = slugify(name);
  const found = await rows(sql`SELECT id FROM brands WHERE slug=${slug} LIMIT 1`);
  if (found[0]) return String(found[0].id);
  const id = randomUUID(); const now = new Date();
  await exec(sql`INSERT INTO brands (id,name,slug,is_demo,source,created_at,updated_at) VALUES (${id},${name.trim()},${slug},0,'ecomate',${now},${now})`);
  return id;
}
async function upsertTag(name: string): Promise<string> {
  const slug = slugify(name);
  const found = await rows(sql`SELECT id FROM tags WHERE slug=${slug} LIMIT 1`);
  if (found[0]) return String(found[0].id);
  const id = randomUUID(); const now = new Date();
  await exec(sql`INSERT INTO tags (id,name,slug,is_demo,source,created_at,updated_at) VALUES (${id},${name},${slug},0,'ecomate',${now},${now})`);
  return id;
}
async function resolveCategory(extId: string): Promise<string | null> {
  const r = await rows(sql`SELECT id FROM categories WHERE external_id=${extId} OR id=${extId} LIMIT 1`);
  return r[0] ? String(r[0].id) : null;
}

async function productShape(p: Row): Promise<Row> {
  const vars = await rows(sql`SELECT * FROM variants WHERE product_id=${String(p.id)} ORDER BY created_at`);
  const imgs = await rows(sql`SELECT url FROM media WHERE product_id=${String(p.id)} ORDER BY sort_order`);
  const tagRows = await rows(sql`SELECT t.name FROM product_tags pt JOIN tags t ON t.id=pt.tag_id WHERE pt.product_id=${String(p.id)}`);
  const brand = p.brand_id ? (await rows(sql`SELECT name FROM brands WHERE id=${String(p.brand_id)} LIMIT 1`))[0] : null;
  return {
    id: String(p.external_id ?? p.id), name: p.name, slug: p.slug, sku: p.sku,
    short_description: p.short_description ?? null, description: p.description ?? null,
    price: poishaToPrice(Number(p.price)), sale_price: p.compare_at_price ? poishaToPrice(Number(p.price)) : null,
    status: p.status, brand: brand?.name ?? null, tags: tagRows.map((t) => t.name),
    category_ids: p.category_id ? [String(p.category_id)] : [],
    images: imgs.map((i) => ({ src: i.url })),
    seo_title: p.seo_title ?? null, seo_description: p.seo_description ?? null,
    variants: vars.map(variantShape),
  };
}
const variantShape = (v: Row): Row => ({
  id: String(v.external_id ?? v.id), sku: v.sku, size: v.size ?? null, colour: v.colour ?? null,
  price: poishaToPrice(Number(v.price)),
  sale_price: v.compare_at_price ? poishaToPrice(Number(v.price)) : null,
  stock_status: v.stock_status,
});

async function upsertProduct(body: Row, existingId?: string): Promise<BridgeResult> {
  const now = new Date();
  const sku = String(body.sku ?? "").trim();
  let existing: Row | undefined;
  if (existingId) existing = (await rows(sql`SELECT * FROM products WHERE external_id=${existingId} OR id=${existingId} LIMIT 1`))[0];
  if (!existing && sku) existing = (await rows(sql`SELECT * FROM products WHERE sku=${sku} LIMIT 1`))[0];
  if (!existing && !sku) return err(422, "validation_failed", "sku is required");
  const price = body.price !== undefined ? priceToPoisha(body.sale_price ?? body.price) : undefined;
  const compareAt = body.sale_price ? priceToPoisha(body.price) : null;
  const brandId = body.brand !== undefined ? await upsertBrand(String(body.brand ?? "")) : undefined;
  let categoryId: string | null | undefined;
  if (Array.isArray(body.category_ids)) categoryId = body.category_ids[0] ? await resolveCategory(String(body.category_ids[0])) : null;
  const custom: Row = {};
  if (body.custom_fields && typeof body.custom_fields === "object")
    for (const k of CUSTOM_FIELD_ALLOW) if (k in (body.custom_fields as Row)) custom[k] = (body.custom_fields as Row)[k];
  const searchText = [body.name, sku, body.brand, ...(Array.isArray(body.tags) ? body.tags : [])].filter(Boolean).join(" ");

  let id: string;
  if (existing) {
    id = String(existing.id);
    await exec(sql`UPDATE products SET
      name=${body.name !== undefined ? String(body.name) : existing.name},
      slug=${body.slug !== undefined ? slugify(String(body.slug)) : existing.slug},
      description=${body.description !== undefined ? String(body.description ?? "") : existing.description},
      short_description=${body.short_description !== undefined ? String(body.short_description ?? "") : existing.short_description},
      price=${price ?? existing.price}, compare_at_price=${body.price !== undefined ? compareAt : existing.compare_at_price},
      status=${body.status === "draft" ? "draft" : body.status === "published" ? "published" : existing.status},
      brand_id=${brandId !== undefined ? brandId : existing.brand_id},
      category_id=${categoryId !== undefined ? categoryId : existing.category_id},
      seo_title=${body.seo_title !== undefined ? String(body.seo_title ?? "") : existing.seo_title},
      seo_description=${body.seo_description !== undefined ? String(body.seo_description ?? "") : existing.seo_description},
      weight=${body.weight !== undefined ? String(body.weight) : existing.weight},
      dimensions=${body.dimensions !== undefined ? JSON.stringify(body.dimensions) : existing.dimensions ? JSON.stringify(existing.dimensions) : null},
      custom_fields=${Object.keys(custom).length ? JSON.stringify(custom) : existing.custom_fields ? JSON.stringify(existing.custom_fields) : null},
      search_text=${searchText || existing.search_text}, source='ecomate',
      external_id=${body.id ? String(body.id) : existing.external_id}, updated_at=${now}
      WHERE id=${id}`);
  } else {
    id = randomUUID();
    const slugBase = slugify(String(body.slug ?? body.name ?? sku));
    const clash = await rows(sql`SELECT id FROM products WHERE slug=${slugBase} LIMIT 1`);
    await exec(sql`INSERT INTO products (id,name,slug,sku,description,short_description,category_id,brand_id,status,price,compare_at_price,in_stock,seo_title,seo_description,search_text,is_demo,source,external_id,weight,dimensions,custom_fields,created_at,updated_at)
      VALUES (${id},${String(body.name ?? sku)},${clash.length ? `${slugBase}-${sku.toLowerCase()}` : slugBase},${sku},
      ${body.description ? String(body.description) : null},${body.short_description ? String(body.short_description) : null},
      ${categoryId ?? null},${brandId ?? null},${body.status === "draft" ? "draft" : "published"},
      ${price ?? 0},${compareAt},1,${body.seo_title ? String(body.seo_title) : null},${body.seo_description ? String(body.seo_description) : null},
      ${searchText},0,'ecomate',${body.id ? String(body.id) : null},${body.weight !== undefined ? String(body.weight) : null},
      ${body.dimensions ? JSON.stringify(body.dimensions) : null},${Object.keys(custom).length ? JSON.stringify(custom) : null},${now},${now})`);
    // Default variant so the product is purchasable before variant sync.
    await exec(sql`INSERT INTO variants (id,product_id,sku,price,compare_at_price,stock_qty,stock_status,created_at,updated_at)
      VALUES (${randomUUID()},${id},${sku},${price ?? 0},${compareAt},0,'in_stock',${now},${now})
      ON DUPLICATE KEY UPDATE price=VALUES(price)`);
  }
  if (Array.isArray(body.tags)) {
    await exec(sql`DELETE FROM product_tags WHERE product_id=${id}`);
    for (const t of body.tags) { const tagId = await upsertTag(String(t)); await exec(sql`INSERT IGNORE INTO product_tags (product_id,tag_id) VALUES (${id},${tagId})`); }
  }
  if (Array.isArray(body.images)) {
    await exec(sql`DELETE FROM media WHERE product_id=${id}`);
    let i = 0;
    for (const img of body.images as Row[]) if (img?.src)
      await exec(sql`INSERT INTO media (id,product_id,url,sort_order,is_demo,created_at,updated_at) VALUES (${randomUUID()},${id},${String(img.src)},${i++},0,${now},${now})`);
  }
  const saved = (await rows(sql`SELECT * FROM products WHERE id=${id} LIMIT 1`))[0]!;
  return ok(await productShape(saved), existing ? 200 : 201);
}

async function upsertVariant(productExtId: string, body: Row, variantExtId?: string): Promise<BridgeResult> {
  const product = (await rows(sql`SELECT * FROM products WHERE external_id=${productExtId} OR id=${productExtId} LIMIT 1`))[0];
  if (!product) return err(404, "not_found", "product not found");
  const now = new Date(); const sku = String(body.sku ?? "").trim();
  let existing: Row | undefined;
  if (variantExtId) existing = (await rows(sql`SELECT * FROM variants WHERE external_id=${variantExtId} OR id=${variantExtId} LIMIT 1`))[0];
  if (!existing && sku) existing = (await rows(sql`SELECT * FROM variants WHERE sku=${sku} LIMIT 1`))[0];
  const price = body.price !== undefined ? priceToPoisha(body.sale_price ?? body.price) : undefined;
  const compareAt = body.sale_price ? priceToPoisha(body.price) : null;
  const attrs = (body.attributes ?? {}) as Row;
  const size = body.size ?? attrs.size ?? attrs.Size ?? null;
  const colour = body.colour ?? body.color ?? attrs.colour ?? attrs.color ?? attrs.Colour ?? null;
  let id: string;
  if (existing) {
    id = String(existing.id);
    await exec(sql`UPDATE variants SET price=${price ?? existing.price},
      compare_at_price=${body.price !== undefined ? compareAt : existing.compare_at_price},
      size=${size !== null ? String(size) : existing.size}, colour=${colour !== null ? String(colour) : existing.colour},
      stock_status=${body.stock_status === "out_of_stock" ? "out_of_stock" : body.stock_status === "in_stock" ? "in_stock" : existing.stock_status},
      external_id=${body.id ? String(body.id) : existing.external_id}, updated_at=${now} WHERE id=${id}`);
  } else {
    if (!sku) return err(422, "validation_failed", "variant sku is required");
    id = randomUUID();
    await exec(sql`INSERT INTO variants (id,external_id,product_id,sku,size,colour,price,compare_at_price,stock_qty,stock_status,created_at,updated_at)
      VALUES (${id},${body.id ? String(body.id) : null},${String(product.id)},${sku},${size ? String(size) : null},${colour ? String(colour) : null},
      ${price ?? Number(product.price)},${compareAt},0,${body.stock_status === "out_of_stock" ? "out_of_stock" : "in_stock"},${now},${now})`);
  }
  await refreshProductDenorm(String(product.id));
  const saved = (await rows(sql`SELECT * FROM variants WHERE id=${id} LIMIT 1`))[0]!;
  return ok(variantShape(saved), existing ? 200 : 201);
}
async function refreshProductDenorm(productId: string) {
  await exec(sql`UPDATE products p SET
    price=(SELECT MIN(price) FROM variants WHERE product_id=p.id),
    in_stock=EXISTS(SELECT 1 FROM variants WHERE product_id=p.id AND stock_status='in_stock')
    WHERE p.id=${productId}`);
}

export async function orderShape(order: Row): Promise<Row> {
  const items = await rows(sql`SELECT * FROM order_items WHERE order_id=${Number(order.id)}`);
  const cfg = await loadStoreConfig();
  const attribution = typeof order.attribution === "string" ? JSON.parse(order.attribution || "{}") : (order.attribution ?? {});
  return {
    id: order.number, status: String(order.status).replace("_", "-"),
    total: poishaToPrice(Number(order.total)), currency: cfg.currency.code,
    subtotal: poishaToPrice(Number(order.subtotal)), discount: poishaToPrice(Number(order.discount)),
    delivery_charge: poishaToPrice(Number(order.delivery_charge)), coupon_code: order.coupon_code ?? null,
    created_at: new Date(order.created_at as string).toISOString(), updated_at: new Date(order.updated_at as string).toISOString(),
    customer: { name: order.customer_name, phone: order.phone, email: order.email ?? null },
    billing: { phone: order.phone, email: order.email ?? null },
    shipping: { city: order.district ?? null, district: order.district ?? null, thana: order.thana ?? null, address: order.address_line, country: "BD" },
    payment: { method: order.payment_method, status: order.payment_status, gateway: order.manual_gateway_name ?? null,
      transaction_id: order.transaction_id ?? null, sender_number: order.sender_number ?? null },
    attribution,
    courier: order.courier_name || order.courier_tracking_id || order.courier_tracking_url
      ? { name: order.courier_name ?? null, tracking_id: order.courier_tracking_id ?? null, tracking_url: order.courier_tracking_url ?? null }
      : null,
    status_note: order.status_note ?? null,
    line_items: items.map((i) => ({ sku: i.sku, name: i.name, quantity: Number(i.qty), price: poishaToPrice(Number(i.price)), size: i.size ?? null, colour: i.colour ?? null })),
  };
}

export async function handleBridgeRequest(method: string, path: string, query: URLSearchParams, headers: Headers, body: Row, rawBody = ""): Promise<BridgeResult> {
  const config = await loadBridgeConfig();
  const seg = path.split("/").filter(Boolean); // e.g. bridge/v1/products/...
  const isManifest = path === "/.well-known/ecomate-bridge";
  if (!config) return err(401, "unauthorized", "bridge not configured");
  if (!bearerOk(headers.get("authorization"), config.bridgeKey)) return err(401, "unauthorized", "invalid bridge key");
  // Optional inbound HMAC (protocol-compatible): bearer-only still accepted,
  // but when EcoMate signs, the signature MUST verify — a bad/stale signature
  // is rejected even with a valid bearer key. Same scheme as outbound
  // webhooks: hex HMAC-SHA256 over "{deliveryId}.{timestamp}.{rawBody}"
  // with the webhook secret, 5-minute replay window.
  const signature = headers.get("x-ecomate-signature");
  const timestamp = headers.get("x-ecomate-timestamp");
  if (signature) {
    const verdict = verifyDelivery(config.webhookSecret,
      { signature, deliveryId: headers.get("x-ecomate-delivery-id"), timestamp }, rawBody);
    if (verdict !== "ok") return err(401, "unauthorized", `invalid bridge signature (${verdict})`);
  } else if (timestamp) {
    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > 300)
      return err(401, "unauthorized", "stale bridge timestamp");
  }
  const store = await loadStoreConfig();
  try {
    if (isManifest && method === "GET") return ok(manifest(config.storeId, store.storeName));
    if (seg[0] !== "bridge" || seg[1] !== "v1") return err(404, "not_found", "unknown bridge path");
    const r = seg.slice(2);

    // Products
    if (r[0] === "products" && r.length === 1) {
      if (method === "POST") return await upsertProduct(body);
      if (method === "GET") {
        const sku = query.get("sku");
        const found = sku ? await rows(sql`SELECT * FROM products WHERE sku=${sku} LIMIT 1`) : [];
        return ok({ products: found.length ? [await productShape(found[0]!)] : [] });
      }
    }
    if (r[0] === "products" && r[1]) {
      const pid = decodeURIComponent(r[1]);
      if (r.length === 2 && method === "PUT") return await upsertProduct(body, pid);
      if (r.length === 2 && method === "DELETE") {
        const p = (await rows(sql`SELECT id FROM products WHERE external_id=${pid} OR id=${pid} LIMIT 1`))[0];
        if (!p) return err(404, "not_found", "product not found");
        await exec(sql`DELETE FROM products WHERE id=${String(p.id)}`);
        return ok({ ok: true, deleted: true });
      }
      if (r[2] === "publication" && method === "POST") {
        const state = body.state === "draft" ? "draft" : body.state === "published" ? "published" : null;
        if (!state) return err(422, "validation_failed", "state must be published|draft");
        const res = await rows(sql`SELECT id FROM products WHERE external_id=${pid} OR id=${pid} LIMIT 1`);
        if (!res[0]) return err(404, "not_found", "product not found");
        await exec(sql`UPDATE products SET status=${state}, updated_at=${new Date()} WHERE id=${String(res[0].id)}`);
        return ok({ ok: true, status: state });
      }
      if (r[2] === "stock" && r.length === 3) {
        const p = (await rows(sql`SELECT * FROM products WHERE external_id=${pid} OR id=${pid} LIMIT 1`))[0];
        if (!p) return err(404, "not_found", "product not found");
        if (method === "GET") return ok({ status: p.in_stock ? "in_stock" : "out_of_stock" });
        if (method === "PUT") {
          const status = body.status === "out_of_stock" ? "out_of_stock" : body.status === "in_stock" ? "in_stock" : null;
          if (!status) return err(422, "validation_failed", "status must be in_stock|out_of_stock");
          await exec(sql`UPDATE variants SET stock_status=${status}, updated_at=${new Date()} WHERE product_id=${String(p.id)}`);
          await refreshProductDenorm(String(p.id));
          return ok({ status });
        }
      }
      if (r[2] === "variants" && r.length === 3) {
        if (method === "POST") return await upsertVariant(pid, body);
        if (method === "GET") {
          const p = (await rows(sql`SELECT id FROM products WHERE external_id=${pid} OR id=${pid} LIMIT 1`))[0];
          if (!p) return err(404, "not_found", "product not found");
          const limit = Math.min(250, Math.max(1, Number(query.get("limit") ?? 250)));
          const vars = await rows(sql`SELECT * FROM variants WHERE product_id=${String(p.id)} LIMIT ${limit}`);
          return ok({ variants: vars.map(variantShape) });
        }
      }
      if (r[2] === "variants" && r[3] && r[4] === "stock") {
        const vid = decodeURIComponent(r[3]);
        const v = (await rows(sql`SELECT * FROM variants WHERE external_id=${vid} OR id=${vid} LIMIT 1`))[0];
        if (!v) return err(404, "not_found", "variant not found");
        if (method === "GET") return ok({ status: v.stock_status });
        if (method === "PUT") {
          const status = body.status === "out_of_stock" ? "out_of_stock" : body.status === "in_stock" ? "in_stock" : null;
          if (!status) return err(422, "validation_failed", "status must be in_stock|out_of_stock");
          await exec(sql`UPDATE variants SET stock_status=${status}, updated_at=${new Date()} WHERE id=${String(v.id)}`);
          await refreshProductDenorm(String(v.product_id));
          return ok({ status });
        }
      }
    }
    if (r[0] === "variants" && r[1] && method === "PUT") {
      const v = (await rows(sql`SELECT product_id FROM variants WHERE external_id=${decodeURIComponent(r[1])} OR id=${decodeURIComponent(r[1])} LIMIT 1`))[0];
      if (!v) return err(404, "not_found", "variant not found");
      return await upsertVariant(String(v.product_id), body, decodeURIComponent(r[1]));
    }
    // Categories
    if (r[0] === "categories") {
      if (method === "GET") {
        const slug = query.get("slug"); const parent = query.get("parent");
        const parentId = parent ? await resolveCategory(parent) : null;
        const found = slug
          ? await rows(sql`SELECT * FROM categories WHERE slug=${slug} AND (parent_id <=> ${parentId}) LIMIT 1`)
          : await rows(sql`SELECT * FROM categories ORDER BY sort_order LIMIT 250`);
        return ok({ categories: found.map((c) => ({ id: String(c.external_id ?? c.id), name: c.name, slug: c.slug, parent_id: c.parent_id ?? null })) });
      }
      if (method === "POST") {
        const name = String(body.name ?? "").trim(); if (!name) return err(422, "validation_failed", "name required");
        const slug = slugify(String(body.slug ?? name));
        const parentId = body.parent_id ? await resolveCategory(String(body.parent_id)) : null;
        const existing = (await rows(sql`SELECT * FROM categories WHERE slug=${slug} AND (parent_id <=> ${parentId}) LIMIT 1`))[0];
        if (existing) return ok({ id: String(existing.external_id ?? existing.id), name: existing.name, slug: existing.slug, parent_id: existing.parent_id ?? null });
        const id = randomUUID(); const now = new Date();
        await exec(sql`INSERT INTO categories (id,external_id,parent_id,name,slug,is_demo,source,created_at,updated_at)
          VALUES (${id},${body.id ? String(body.id) : null},${parentId},${name},${slug},0,'ecomate',${now},${now})`);
        return ok({ id: body.id ? String(body.id) : id, name, slug, parent_id: parentId }, 201);
      }
      if (method === "PUT" && r[1]) {
        const c = (await rows(sql`SELECT * FROM categories WHERE external_id=${decodeURIComponent(r[1])} OR id=${decodeURIComponent(r[1])} LIMIT 1`))[0];
        if (!c) return err(404, "not_found", "category not found");
        const parentId = body.parent_id !== undefined ? (body.parent_id ? await resolveCategory(String(body.parent_id)) : null) : c.parent_id;
        await exec(sql`UPDATE categories SET name=${body.name ? String(body.name) : c.name},
          slug=${body.slug ? slugify(String(body.slug)) : c.slug}, parent_id=${parentId}, updated_at=${new Date()} WHERE id=${String(c.id)}`);
        return ok({ id: String(c.external_id ?? c.id), name: body.name ?? c.name, slug: body.slug ?? c.slug, parent_id: parentId });
      }
    }
    // Media (url-fetch + hash reuse)
    if (r[0] === "media") {
      if (method === "GET") {
        const hash = query.get("hash");
        const found = hash ? await rows(sql`SELECT * FROM media WHERE hash=${hash} LIMIT 1`) : [];
        return ok({ media: found.map((m) => ({ id: String(m.external_id ?? m.id), src: m.url, hash: m.hash })) });
      }
      if (method === "POST") {
        if (!body.src) return err(422, "validation_failed", "src required");
        try { await assertPublicUrl(String(body.src)); }
        catch { return err(422, "validation_failed", "src must be a public http(s) URL"); }
        if (body.hash) {
          const existing = (await rows(sql`SELECT * FROM media WHERE hash=${String(body.hash)} LIMIT 1`))[0];
          if (existing) return ok({ id: String(existing.external_id ?? existing.id), src: existing.url, reused: true });
        }
        const id = randomUUID(); const now = new Date();
        await exec(sql`INSERT INTO media (id,url,hash,is_demo,created_at,updated_at) VALUES (${id},${String(body.src)},${body.hash ? String(body.hash) : null},0,${now},${now})`);
        return ok({ id, src: String(body.src) }, 201);
      }
    }
    // Orders pull / read-back / status push
    if (r[0] === "orders" && r.length === 1 && method === "GET") {
      const since = query.get("since"); const until = query.get("until");
      const statusCsv = query.get("status");
      const page = Math.max(1, Number(query.get("page") ?? 1));
      const pageSize = Math.min(100, Math.max(1, Number(query.get("page_size") ?? 50)));
      const statuses = statusCsv ? statusCsv.split(",").map((s) => s.trim().replace("-", "_")) : null;
      const all = await rows(sql`SELECT * FROM orders
        WHERE (${since ? sql`created_at >= ${new Date(since)}` : sql`1=1`})
          AND (${until ? sql`created_at <= ${new Date(until)}` : sql`1=1`})
          ${statuses?.length ? sql`AND status IN (${sql.join(statuses.map((s) => sql`${s}`), sql`, `)})` : sql``}
        ORDER BY created_at ASC LIMIT ${pageSize + 1} OFFSET ${(page - 1) * pageSize}`);
      const hasMore = all.length > pageSize;
      const slice = all.slice(0, pageSize);
      return ok({ orders: await Promise.all(slice.map(orderShape)), has_more: hasMore });
    }
    if (r[0] === "orders" && r[1]) {
      const oid = decodeURIComponent(r[1]);
      const order = (await rows(sql`SELECT * FROM orders WHERE number=${oid} LIMIT 1`))[0];
      if (!order) return err(404, "not_found", "order not found");
      if (r.length === 2 && method === "GET") return ok(await orderShape(order));
      if (r[2] === "status" && method === "POST") {
        const target = String(body.target ?? "");
        if (!(ORDER_STATUS_UPDATE_TARGETS as readonly string[]).includes(target))
          return err(422, "capability_unsupported", `ORDER_STATUS_TARGET_UNSUPPORTED: ${target}`);
        const mapped = target.replace("-", "_");
        const courier = sanitizeCourier(body.courier);
        const note = sanitizeStatusNote(body.note);
        const unchanged = order.last_pushed_status === target
          && (order.courier_name ?? null) === (courier.name ?? order.courier_name ?? null)
          && (order.courier_tracking_id ?? null) === (courier.trackingId ?? order.courier_tracking_id ?? null)
          && (order.courier_tracking_url ?? null) === (courier.trackingUrl ?? order.courier_tracking_url ?? null)
          && (order.status_note ?? null) === (note ?? order.status_note ?? null);
        if (!unchanged)
          await exec(sql`UPDATE orders SET status=${mapped}, last_pushed_status=${target},
            courier_name=${courier.name ?? order.courier_name ?? null},
            courier_tracking_id=${courier.trackingId ?? order.courier_tracking_id ?? null},
            courier_tracking_url=${courier.trackingUrl ?? order.courier_tracking_url ?? null},
            status_note=${note ?? order.status_note ?? null},
            updated_at=${new Date()} WHERE id=${Number(order.id)}`);
        return ok({ ok: true, status: target });
      }
      // Extension: payment verification sync-back (see docs/ecomate-bridge-extensions.md)
      if (r[2] === "payment" && method === "POST") {
        const status = String(body.status ?? "");
        if (!["paid", "rejected", "pending_verification"].includes(status)) return err(422, "validation_failed", "invalid payment status");
        await exec(sql`UPDATE orders SET payment_status=${status}, payment_verified_at=${status === "paid" ? new Date() : null}, updated_at=${new Date()} WHERE id=${Number(order.id)}`);
        return ok({ ok: true, payment_status: status });
      }
    }
    // Extension: reviews push (EcoMate -> starter), upsert by external_id.
    if (r[0] === "reviews" && r.length === 1 && method === "POST") {
      const v = validateReviewInput(body);
      if (!v.ok) return err(422, "validation_failed", v.message);
      const product = (await rows(sql`SELECT id FROM products WHERE sku=${v.value.productSku} LIMIT 1`))[0]
        ?? (await rows(sql`SELECT product_id AS id FROM variants WHERE sku=${v.value.productSku} LIMIT 1`))[0];
      if (!product) return err(404, "not_found", "product not found for product_sku");
      const existing = (await rows(sql`SELECT id FROM reviews WHERE external_id=${v.value.externalId} LIMIT 1`))[0];
      const now = new Date();
      if (existing) {
        await exec(sql`UPDATE reviews SET product_id=${String(product.id)}, author_name=${v.value.authorName},
          rating=${v.value.rating}, title=${v.value.title}, body=${v.value.body}, status=${v.value.status},
          source='ecomate', updated_at=${now} WHERE id=${String(existing.id)}`);
        return ok({ ok: true, id: v.value.externalId, status: v.value.status });
      }
      await exec(sql`INSERT INTO reviews (id,product_id,author_name,phone,rating,title,body,status,external_id,source,is_demo,created_at,updated_at)
        VALUES (${randomUUID()},${String(product.id)},${v.value.authorName},NULL,${v.value.rating},${v.value.title},
        ${v.value.body},${v.value.status},${v.value.externalId},'ecomate',0,${now},${now})`);
      await bridgeLog("inbound", "reviews.push", "ok", v.value.status);
      return ok({ ok: true, id: v.value.externalId, status: v.value.status }, 201);
    }
    // Webhook registration
    if (r[0] === "webhooks") {
      if (method === "GET") return ok({ webhooks: config.webhookTopics.map((topic) => ({ topic, url: config.webhookUrl })) });
      if (method === "POST") {
        const url = String(body.url ?? ""); const topics = Array.isArray(body.topics) ? body.topics.map(String) : [];
        if (!url.startsWith("https://") && !privateOutboundAllowed())
          return err(422, "validation_failed", "webhook url must be https");
        try { await assertPublicUrl(url); }
        catch { return err(422, "validation_failed", "webhook url must resolve to a public address"); }
        const merged = [...new Set([...config.webhookTopics, ...topics])];
        const { saveBridgeConfig } = await import("./config");
        await saveBridgeConfig({ ...config, webhookUrl: url, webhookTopics: merged, connectedAt: config.connectedAt ?? new Date().toISOString() });
        await bridgeLog("inbound", "webhooks.register", "ok", topics.join(","));
        return ok({ ok: true });
      }
    }
    // Extension: config receive (currency/delivery/coupons) — spec in docs/ecomate-bridge-extensions.md
    if (r[0] === "config" && method === "POST") {
      if (body.currency && typeof body.currency === "object") await saveSetting("currency", body.currency);
      if (body.shipping && typeof body.shipping === "object") await saveSetting("shipping", body.shipping);
      if (Array.isArray(body.coupons)) {
        for (const c of body.coupons as Row[]) {
          if (!c.code) continue;
          await exec(sql`INSERT INTO coupons (id,code,type,value,min_subtotal,max_discount,active,usage_limit,used_count,is_demo,created_at,updated_at)
            VALUES (${randomUUID()},${String(c.code).toUpperCase()},${c.type === "fixed" ? "fixed" : "percent"},${Number(c.value ?? 0)},
            ${Number(c.min_subtotal ?? 0)},${c.max_discount === undefined || c.max_discount === null ? null : Number(c.max_discount)},
            ${c.active === false ? 0 : 1},${c.usage_limit === undefined || c.usage_limit === null ? null : Number(c.usage_limit)},0,0,${new Date()},${new Date()})
            ON DUPLICATE KEY UPDATE type=VALUES(type),value=VALUES(value),min_subtotal=VALUES(min_subtotal),max_discount=VALUES(max_discount),active=VALUES(active),usage_limit=VALUES(usage_limit),updated_at=VALUES(updated_at)`);
        }
      }
      await bridgeLog("inbound", "config.receive", "ok");
      return ok({ ok: true });
    }
    return err(404, "not_found", "unknown bridge path");
  } catch (e) {
    await bridgeLog("inbound", `${method} ${path}`, "error", e instanceof Error ? e.message : "unknown");
    return err(500, "internal", "bridge internal error");
  }
}
