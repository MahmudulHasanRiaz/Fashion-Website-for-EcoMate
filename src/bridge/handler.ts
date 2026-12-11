import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { loadStoreConfig } from "@/server/settings/load";
import { bearerOk, poishaToPrice, priceToPoisha, scrubSecretText, verifyDelivery } from "./crypto";
import { assertPublicUrl, privateOutboundAllowed } from "@/server/ssrf";
import { err, loadBridgeConfig, manifest } from "./config";
import { ORDER_STATUS_UPDATE_TARGETS, WEBHOOK_TOPICS, sanitizeCourier, sanitizeStatusNote, validateReviewInput } from "./extensions";
import { slugify } from "@/lib/slug";
import { validateCouponRule } from "@/commerce/coupon";
import { validateCurrency, validateShippingConfigDetailed } from "@/commerce/shipping";
import { DISTRICTS } from "@/features/checkout/districts";
import { pickAttribution } from "./tracking";
import { transitionOrder, applyPaymentVerdict } from "@/server/orders/transition";
import { refreshProductDenorm } from "@/server/catalog/denorm";

/**
 * Bridge v1 inbound handler (EcoMate -> starter). Pure dispatch over
 * (method, path, headers, body) so conformance tests can drive it directly;
 * Next route files are thin adapters. Protocol: BRIDGE-V1-PROTOCOL.md (staging).
 */
export interface BridgeResult { status: number; body: unknown }
const ok = (body: unknown, status = 200): BridgeResult => ({ status, body });
type Row = Record<string, unknown>;
type Exec = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };
const rows = async (q: ReturnType<typeof sql>, execDb: Exec = getDb()): Promise<Row[]> => {
  const [r] = await execDb.execute(q) as [Row[]]; return r;
};
const exec = async (q: ReturnType<typeof sql>, execDb: Exec = getDb()) => { await execDb.execute(q); };
class BridgeError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }
const fail = (status: number, code: string, message: string): never => { throw new BridgeError(status, code, message); };
export async function bridgeLog(direction: "inbound" | "outbound", topic: string, status: "ok" | "error", detail?: string) {
  try { await exec(sql`INSERT INTO bridge_logs (direction,topic,status,detail,created_at) VALUES (${direction},${topic},${status},${detail ? scrubSecretText(detail).slice(0, 500) : null},${new Date()})`); } catch { /* log must never break flow */ }
}
// slugify: stable hash fallback for Bangla-only names (see @/lib/slug).
const CUSTOM_FIELD_ALLOW = ["material", "care", "fit", "origin", "warranty", "purchaseNote", "visibility", "taxClass", "taxStatus", "size_chart"];

async function upsertBrand(name: string | undefined, db: Exec): Promise<string | null> {
  if (!name?.trim()) return null;
  const slug = slugify(name);
  const found = await rows(sql`SELECT id FROM brands WHERE slug=${slug} OR LOWER(name)=LOWER(${name.trim()}) LIMIT 1`, db);
  if (found[0]) return String(found[0].id);
  const id = randomUUID(); const now = new Date();
  await exec(sql`INSERT INTO brands (id,name,slug,is_demo,source,created_at,updated_at) VALUES (${id},${name.trim()},${slug},0,'ecomate',${now},${now})`, db);
  return id;
}
async function upsertTag(name: string, db: Exec): Promise<string> {
  const slug = slugify(name);
  const found = await rows(sql`SELECT id FROM tags WHERE slug=${slug} OR LOWER(name)=LOWER(${name.trim()}) LIMIT 1`, db);
  if (found[0]) return String(found[0].id);
  const id = randomUUID(); const now = new Date();
  await exec(sql`INSERT INTO tags (id,name,slug,is_demo,source,created_at,updated_at) VALUES (${id},${name},${slug},0,'ecomate',${now},${now})`, db);
  return id;
}
async function resolveCategory(extId: string, db: Exec = getDb()): Promise<string | null> {
  const r = await rows(sql`SELECT id FROM categories WHERE external_id=${extId} OR id=${extId} LIMIT 1`, db);
  return r[0] ? String(r[0].id) : null;
}
async function externalCategoryId(localId: unknown, db: Exec = getDb()): Promise<string | null> {
  if (!localId) return null;
  const r = await rows(sql`SELECT external_id FROM categories WHERE id=${String(localId)} LIMIT 1`, db);
  return r[0]?.external_id ? String(r[0].external_id) : String(localId);
}
/** Parse regular/sale price pair strictly. sale_price 0 = no sale.
 *  Returns undefined price when the payload carries no price at all. */
function parsePrices(body: Row): { price?: number; compareAt: number | null } {
  try {
    if (body.price === undefined && body.sale_price === undefined) return { compareAt: null };
    const regular = body.price !== undefined ? priceToPoisha(body.price) : undefined;
    const sale = body.sale_price !== undefined && body.sale_price !== null && body.sale_price !== ""
      ? priceToPoisha(body.sale_price) : 0;
    if (sale > 0) {
      if (regular !== undefined && sale >= regular)
        fail(422, "validation_failed", "sale_price must be below price");
      return { price: sale, compareAt: regular ?? null };
    }
    // Zero-price variants/products are rejected at save, never sellable.
    if (regular !== undefined && regular <= 0)
      fail(422, "validation_failed", "price must be above 0");
    return { price: regular, compareAt: null };
  } catch (e) {
    if (e instanceof BridgeError) throw e;
    return fail(422, "validation_failed", e instanceof Error ? e.message : "invalid price");
  }
}

export async function productShape(p: Row): Promise<Row> {
  const vars = await rows(sql`SELECT * FROM variants WHERE product_id=${String(p.id)} ORDER BY created_at`);
  const imgs = await rows(sql`SELECT url, external_id, alt, hash, colour, variant_id FROM media WHERE product_id=${String(p.id)} ORDER BY sort_order`);
  const tagRows = await rows(sql`SELECT t.name FROM product_tags pt JOIN tags t ON t.id=pt.tag_id WHERE pt.product_id=${String(p.id)}`);
  const brand = p.brand_id ? (await rows(sql`SELECT name FROM brands WHERE id=${String(p.brand_id)} LIMIT 1`))[0] : null;
  return {
    id: String(p.external_id ?? p.id), name: p.name, slug: p.slug, sku: p.sku,
    short_description: p.short_description ?? null, description: p.description ?? null,
    // price = regular, sale_price = sale (round-trip safe)
    price: poishaToPrice(Number(p.compare_at_price ?? p.price)),
    sale_price: p.compare_at_price ? poishaToPrice(Number(p.price)) : null,
    status: p.status, brand: brand?.name ?? null, tags: tagRows.map((t) => t.name),
    category_ids: p.category_id ? [await externalCategoryId(p.category_id)] : [],
    images: imgs.map((i) => ({ id: i.external_id ? String(i.external_id) : null, src: i.url, alt: i.alt ?? null, hash: i.hash ?? null, colour: i.colour ?? null, variant_id: i.variant_id ?? null })),
    seo_title: p.seo_title ?? null, seo_description: p.seo_description ?? null,
    variants: vars.map(variantShape),
  };
}
const variantShape = (v: Row): Row => ({
  id: String(v.external_id ?? v.id), sku: v.sku, size: v.size ?? null, colour: v.colour ?? null,
  price: poishaToPrice(Number(v.compare_at_price ?? v.price)),
  sale_price: v.compare_at_price ? poishaToPrice(Number(v.price)) : null,
  stock_status: v.stock_status,
});

async function upsertProduct(body: Row, existingId?: string): Promise<BridgeResult> {
  const now = new Date();
  const sku = String(body.sku ?? "").trim();
  const { price, compareAt } = parsePrices(body);
  // Validate image srcs before any write (SSRF/scheme).
  const images = Array.isArray(body.images) ? (body.images as Row[]) : null;
  if (images) {
    if (images.length > 50) return err(422, "validation_failed", "too many images");
    for (const img of images) {
      if (!img?.src) continue;
      try { await assertPublicUrl(String(img.src)); }
      catch { return err(422, "validation_failed", "image src must be a public http(s) URL"); }
    }
  }
  let savedId = ""; let created = false;
  try {
    await getDb().transaction(async (tx) => {
      let existing: Row | undefined;
      if (existingId) existing = (await rows(sql`SELECT * FROM products WHERE external_id=${existingId} OR id=${existingId} LIMIT 1 FOR UPDATE`, tx))[0];
      if (!existing && sku) existing = (await rows(sql`SELECT * FROM products WHERE sku=${sku} LIMIT 1 FOR UPDATE`, tx))[0];
      if (!existing && !sku) fail(422, "validation_failed", "sku is required");
      if (existing) {
        // No silent adoption: a local product, or one owned by another
        // external id, is a conflict — EcoMate must resolve it explicitly.
        if (existing.source !== "ecomate" && !existingId)
          fail(409, "sku_conflict", `sku ${sku} belongs to a local product`);
        if (body.id && existing.external_id && String(existing.external_id) !== String(body.id))
          fail(409, "sku_conflict", `sku ${sku} belongs to a different EcoMate product`);
        // SKU change: apply when free, 409 when taken by product/variant.
        let nextSku = String(existing.sku);
        if (sku && sku !== nextSku) {
          const clashP = await rows(sql`SELECT id FROM products WHERE sku=${sku} AND id<>${String(existing.id)} LIMIT 1`, tx);
          const clashV = await rows(sql`SELECT id FROM variants WHERE sku=${sku} AND product_id<>${String(existing.id)} LIMIT 1`, tx);
          if (clashP.length || clashV.length) fail(409, "sku_conflict", `sku ${sku} is already in use`);
          nextSku = sku;
          await exec(sql`UPDATE variants SET sku=${sku}, updated_at=${now} WHERE product_id=${String(existing.id)} AND is_default=1`, tx);
        }
        let nextSlug = String(existing.slug);
        if (body.slug !== undefined) {
          const slugBase = slugify(String(body.slug));
          const clash = await rows(sql`SELECT id FROM products WHERE slug=${slugBase} AND id<>${String(existing.id)} LIMIT 1`, tx);
          nextSlug = clash.length ? `${slugBase}-${nextSku.toLowerCase()}` : slugBase;
        }
        const brandId = body.brand !== undefined ? await upsertBrand(String(body.brand ?? ""), tx) : undefined;
        let categoryId: string | null | undefined;
        if (Array.isArray(body.category_ids))
          categoryId = body.category_ids[0] ? await resolveCategory(String(body.category_ids[0]), tx) : null;
        const custom: Row = {};
        if (body.custom_fields && typeof body.custom_fields === "object")
          for (const k of CUSTOM_FIELD_ALLOW) if (k in (body.custom_fields as Row)) custom[k] = (body.custom_fields as Row)[k];
        savedId = String(existing.id);
        await exec(sql`UPDATE products SET
          name=${body.name !== undefined ? String(body.name) : existing.name},
          slug=${nextSlug}, sku=${nextSku},
          description=${body.description !== undefined ? String(body.description ?? "") : existing.description},
          short_description=${body.short_description !== undefined ? String(body.short_description ?? "") : existing.short_description},
          price=${price ?? existing.price}, compare_at_price=${body.price !== undefined || body.sale_price !== undefined ? compareAt : existing.compare_at_price},
          status=${body.status === "draft" ? "draft" : body.status === "published" ? "published" : existing.status},
          brand_id=${brandId !== undefined ? brandId : existing.brand_id},
          category_id=${categoryId !== undefined ? categoryId : existing.category_id},
          seo_title=${body.seo_title !== undefined ? String(body.seo_title ?? "") : existing.seo_title},
          seo_description=${body.seo_description !== undefined ? String(body.seo_description ?? "") : existing.seo_description},
          weight=${body.weight !== undefined ? String(body.weight) : existing.weight},
          dimensions=${body.dimensions !== undefined ? JSON.stringify(body.dimensions) : existing.dimensions ? JSON.stringify(existing.dimensions) : null},
          custom_fields=${Object.keys(custom).length ? JSON.stringify(custom) : existing.custom_fields ? JSON.stringify(existing.custom_fields) : null},
          source='ecomate',
          external_id=${body.id ? String(body.id) : existing.external_id}, updated_at=${now}
          WHERE id=${savedId}`, tx);
        // Keep the placeholder default variant priced with the product.
        if (price !== undefined)
          await exec(sql`UPDATE variants SET price=${price}, compare_at_price=${compareAt}, updated_at=${now}
            WHERE product_id=${savedId} AND is_default=1`, tx);
      } else {
        if (price === undefined || price <= 0)
          fail(422, "validation_failed", "price must be above 0 for a new product");
        created = true;
        savedId = randomUUID();
        const brandId = body.brand !== undefined ? await upsertBrand(String(body.brand ?? ""), tx) : null;
        let categoryId: string | null = null;
        if (Array.isArray(body.category_ids) && body.category_ids[0])
          categoryId = await resolveCategory(String(body.category_ids[0]), tx);
        const custom: Row = {};
        if (body.custom_fields && typeof body.custom_fields === "object")
          for (const k of CUSTOM_FIELD_ALLOW) if (k in (body.custom_fields as Row)) custom[k] = (body.custom_fields as Row)[k];
        const slugBase = slugify(String(body.slug ?? body.name ?? sku));
        const clash = await rows(sql`SELECT id FROM products WHERE slug=${slugBase} LIMIT 1`, tx);
        await exec(sql`INSERT INTO products (id,name,slug,sku,description,short_description,category_id,brand_id,status,price,compare_at_price,in_stock,seo_title,seo_description,search_text,is_demo,source,external_id,weight,dimensions,custom_fields,created_at,updated_at)
          VALUES (${savedId},${String(body.name ?? sku)},${clash.length ? `${slugBase}-${sku.toLowerCase()}` : slugBase},${sku},
          ${body.description ? String(body.description) : null},${body.short_description ? String(body.short_description) : null},
          ${categoryId},${brandId},${body.status === "draft" ? "draft" : "published"},
          ${price ?? 0},${compareAt},1,${body.seo_title ? String(body.seo_title) : null},${body.seo_description ? String(body.seo_description) : null},
          ${""},0,'ecomate',${body.id ? String(body.id) : null},${body.weight !== undefined ? String(body.weight) : null},
          ${body.dimensions ? JSON.stringify(body.dimensions) : null},${Object.keys(custom).length ? JSON.stringify(custom) : null},${now},${now})`, tx);
        // Default variant so the product is purchasable before variant sync.
        // Scoped insert (no ON DUPLICATE reprice of another product's variant):
        // a SKU already owned elsewhere was rejected above / by unique index.
        const variantClash = await rows(sql`SELECT id FROM variants WHERE sku=${sku} LIMIT 1`, tx);
        if (!variantClash.length)
          await exec(sql`INSERT INTO variants (id,product_id,sku,price,compare_at_price,stock_qty,stock_status,stock_tracked,is_default,created_at,updated_at)
            VALUES (${randomUUID()},${savedId},${sku},${price ?? 0},${compareAt},0,'in_stock',0,1,${now},${now})`, tx);
      }
      if (Array.isArray(body.tags)) {
        if (body.tags.length > 50) fail(422, "validation_failed", "too many tags");
        await exec(sql`DELETE FROM product_tags WHERE product_id=${savedId}`, tx);
        for (const t of body.tags) {
          const tagId = await upsertTag(String(t), tx);
          await exec(sql`INSERT IGNORE INTO product_tags (product_id,tag_id) VALUES (${savedId},${tagId})`, tx);
        }
      }
      if (images) {
        // Diff/upsert bridge media by external id or URL; locally uploaded
        // media (source='local') is preserved, never destructively replaced.
        const current = await rows(sql`SELECT * FROM media WHERE product_id=${savedId} AND source='ecomate'`, tx);
        const keep = new Set<string>();
        let i = 0;
        for (const img of images) {
          if (!img?.src) continue;
          const extId = img.id ? String(img.id) : null;
          const imgColour = img.colour !== undefined ? img.colour : img.color;
          const imgVariant = img.variant_id !== undefined ? img.variant_id : img.variantId;
          const linkColour = imgColour === undefined ? undefined
            : imgColour ? String(imgColour).trim().slice(0, 64) || null : null;
          const linkVariant = imgVariant === undefined ? undefined
            : imgVariant ? String(imgVariant).trim().slice(0, 128) || null : null;
          const match = current.find((m) =>
            (extId && String(m.external_id ?? "") === extId) || String(m.url) === String(img.src));
          if (match) {
            keep.add(String(match.id));
            await exec(sql`UPDATE media SET url=${String(img.src)}, external_id=${extId ?? (match.external_id as string | null)},
              alt=${img.alt ? String(img.alt).slice(0, 255) : (match.alt as string | null)},
              hash=${img.hash ? String(img.hash) : (match.hash as string | null)},
              colour=${linkColour === undefined ? (match.colour as string | null) : linkColour},
              variant_id=${linkVariant === undefined ? (match.variant_id as string | null) : linkVariant},
              sort_order=${i++}, updated_at=${now} WHERE id=${String(match.id)}`, tx);
          } else {
            const id = randomUUID(); keep.add(id);
            await exec(sql`INSERT INTO media (id,external_id,hash,product_id,url,alt,colour,variant_id,sort_order,is_demo,source,created_at,updated_at)
              VALUES (${id},${extId},${img.hash ? String(img.hash) : null},${savedId},${String(img.src)},
              ${img.alt ? String(img.alt).slice(0, 255) : null},${linkColour ?? null},${linkVariant ?? null},${i++},0,'ecomate',${now},${now})`, tx);
          }
        }
        for (const m of current)
          if (!keep.has(String(m.id))) await exec(sql`DELETE FROM media WHERE id=${String(m.id)}`, tx);
      }
      await refreshProductDenorm(savedId, tx);
    });
  } catch (e) {
    if (e instanceof BridgeError) return err(e.status, e.code, e.message);
    throw e;
  }
  const saved = (await rows(sql`SELECT * FROM products WHERE id=${savedId} LIMIT 1`))[0]!;
  return ok(await productShape(saved), created ? 201 : 200);
}

async function upsertVariant(productExtId: string, body: Row, variantExtId?: string): Promise<BridgeResult> {
  const product = (await rows(sql`SELECT * FROM products WHERE external_id=${productExtId} OR id=${productExtId} LIMIT 1`))[0];
  if (!product) return err(404, "not_found", "product not found");
  const now = new Date(); const sku = String(body.sku ?? "").trim();
  let price: number | undefined; let compareAt: number | null;
  try { ({ price, compareAt } = parsePrices(body)); }
  catch (e) { if (e instanceof BridgeError) return err(e.status, e.code, e.message); throw e; }
  const variantImageSrcs: string[] = [];
  const collectSrc = (v: unknown) => {
    const src = typeof v === "string" ? v : v && typeof v === "object" ? String((v as Row).src ?? "") : "";
    if (src && !variantImageSrcs.includes(src)) variantImageSrcs.push(src);
  };
  collectSrc(body.image);
  if (Array.isArray(body.images)) for (const v of body.images.slice(0, 20)) collectSrc(v);
  for (const src of variantImageSrcs) {
    try { await assertPublicUrl(src); }
    catch { return err(422, "validation_failed", "variant image src must be a public http(s) URL"); }
  }
  const attrs = (body.attributes ?? {}) as Row;
  const size = body.size ?? attrs.size ?? attrs.Size ?? null;
  const colour = body.colour ?? body.color ?? attrs.colour ?? attrs.color ?? attrs.Colour ?? null;
  let savedId = ""; let created = false;
  try {
    await getDb().transaction(async (tx) => {
      let existing: Row | undefined;
      if (variantExtId) existing = (await rows(sql`SELECT * FROM variants WHERE external_id=${variantExtId} OR id=${variantExtId} LIMIT 1 FOR UPDATE`, tx))[0];
      if (!existing && sku) existing = (await rows(sql`SELECT * FROM variants WHERE sku=${sku} LIMIT 1 FOR UPDATE`, tx))[0];
      if (!existing && body.id)
        existing = (await rows(sql`SELECT * FROM variants WHERE external_id=${String(body.id)} LIMIT 1 FOR UPDATE`, tx))[0];
      // Scoping: a variant owned by another product is a conflict, never a hijack.
      if (existing && String(existing.product_id) !== String(product.id))
        fail(409, "sku_conflict", `variant sku ${sku || variantExtId} belongs to a different product`);
      if (existing) {
        savedId = String(existing.id);
        let nextSku = String(existing.sku);
        if (sku && sku !== nextSku) {
          const clash = await rows(sql`SELECT id FROM variants WHERE sku=${sku} AND id<>${savedId} LIMIT 1`, tx);
          if (clash.length) fail(409, "sku_conflict", `variant sku ${sku} is already in use`);
          nextSku = sku;
        }
        await exec(sql`UPDATE variants SET sku=${nextSku}, price=${price ?? existing.price},
          compare_at_price=${body.price !== undefined || body.sale_price !== undefined ? compareAt : existing.compare_at_price},
          size=${size !== null ? String(size) : existing.size}, colour=${colour !== null ? String(colour) : existing.colour},
          stock_status=${body.stock_status === "out_of_stock" ? "out_of_stock" : body.stock_status === "in_stock" ? "in_stock" : existing.stock_status},
          external_id=${body.id ? String(body.id) : existing.external_id}, updated_at=${now} WHERE id=${savedId}`, tx);
      } else {
        if (!sku) fail(422, "validation_failed", "variant sku is required");
        if ((price ?? Number(product.price)) <= 0)
          fail(422, "validation_failed", "variant price must be above 0");
        created = true;
        savedId = randomUUID();
        await exec(sql`INSERT INTO variants (id,external_id,product_id,sku,size,colour,price,compare_at_price,stock_qty,stock_status,stock_tracked,is_default,created_at,updated_at)
          VALUES (${savedId},${body.id ? String(body.id) : null},${String(product.id)},${sku},${size ? String(size) : null},${colour ? String(colour) : null},
          ${price ?? Number(product.price)},${compareAt},0,${body.stock_status === "out_of_stock" ? "out_of_stock" : "in_stock"},0,0,${now},${now})`, tx);
      }
      // Variant-linked images (smart PDP gallery): upsert by URL within
      // the product, tagged with this variant (external id when known so
      // it matches before/after local id assignment) and its colour.
      if (variantImageSrcs.length) {
        const linkId = body.id ? String(body.id) : variantExtId ? String(variantExtId) : savedId;
        const linkColour = colour ? String(colour).slice(0, 64) : null;
        const existingImgs = await rows(sql`SELECT * FROM media WHERE product_id=${String(product.id)}`, tx);
        let nextSort = existingImgs.reduce((max, m) => Math.max(max, Number(m.sort_order) + 1), 0);
        for (const src of variantImageSrcs) {
          const match = existingImgs.find((m) => String(m.url) === src);
          if (match)
            await exec(sql`UPDATE media SET colour=${linkColour ?? (match.colour as string | null)},
              variant_id=${linkId}, updated_at=${now} WHERE id=${String(match.id)}`, tx);
          else
            await exec(sql`INSERT INTO media (id,product_id,url,colour,variant_id,sort_order,is_demo,source,created_at,updated_at)
              VALUES (${randomUUID()},${String(product.id)},${src},${linkColour},${linkId},${nextSort++},0,'ecomate',${now},${now})`, tx);
        }
      }
      // Retire the placeholder default variant once a real variant exists.
      const isReal = !(existing?.is_default) && savedId !== undefined;
      if (isReal)
        await exec(sql`DELETE FROM variants WHERE product_id=${String(product.id)} AND is_default=1 AND id<>${savedId}`, tx);
      await refreshProductDenorm(String(product.id), tx);
    });
  } catch (e) {
    if (e instanceof BridgeError) return err(e.status, e.code, e.message);
    throw e;
  }
  const saved = (await rows(sql`SELECT * FROM variants WHERE id=${savedId} LIMIT 1`))[0]!;
  return ok(variantShape(saved), created ? 201 : 200);
}

export async function orderShape(order: Row): Promise<Row> {
  const items = await rows(sql`SELECT * FROM order_items WHERE order_id=${Number(order.id)}`);
  const cfg = await loadStoreConfig();
  const rawAttribution = typeof order.attribution === "string" ? JSON.parse(order.attribution || "{}") : (order.attribution ?? {});
  const attribution = pickAttribution(rawAttribution as Record<string, string | undefined>);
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
    ip_address: order.ip_address ?? null,
    user_agent: order.user_agent ?? null,
    event_time: Math.floor(new Date(order.created_at as string).getTime() / 1000),
    purchase_owner: order.purchase_owner ?? null,
    courier: order.courier_name || order.courier_tracking_id || order.courier_tracking_url
      ? { name: order.courier_name ?? null, tracking_id: order.courier_tracking_id ?? null, tracking_url: order.courier_tracking_url ?? null }
      : null,
    status_note: order.status_note ?? null,
    // Admin manual orders: where it came from + staff note + by-hand
    // discount part (discount above stays the total). Website orders
    // send source "website".
    source: order.source ?? "website",
    note: order.note ?? null,
    manual_discount: poishaToPrice(Number(order.manual_discount ?? 0)),
    line_items: items.map((i) => ({ sku: i.sku, name: i.name, quantity: Number(i.qty), price: poishaToPrice(Number(i.price)), size: i.size ?? null, colour: i.colour ?? null })),
  };
}

/** Inbound bridge credentials are scoped to bridge routes only: the key is
 *  never even checked (and can never authenticate) outside the manifest and
 *  /bridge/v1/* surface. */
export function isBridgeRoute(path: string): boolean {
  return path === "/.well-known/ecomate-bridge" ||
    path === "/bridge/v1" || path.startsWith("/bridge/v1/");
}

async function dispatchBridgeRequest(method: string, path: string, query: URLSearchParams, headers: Headers, body: Row, rawBody = ""): Promise<BridgeResult> {
  const seg = path.split("/").filter(Boolean); // e.g. bridge/v1/products/...
  const isManifest = path === "/.well-known/ecomate-bridge";
  if (!isBridgeRoute(path)) return err(404, "not_found", "unknown bridge path");
  const config = await loadBridgeConfig();
  if (!config) return err(401, "unauthorized", "bridge not configured");
  if (!bearerOk(headers.get("authorization"), config.bridgeKey)) return err(401, "unauthorized", "invalid bridge key");
  // Inbound HMAC (audit M4): the webhook secret is always configured
  // (generated with the bridge key), so a present signature MUST verify —
  // bad/stale is rejected even with a valid bearer. Scheme: hex
  // HMAC-SHA256 over "{deliveryId}.{timestamp}.{rawBody}", 5-min window,
  // delivery-id dedupe below (replay). Unsigned mutating calls are in a
  // GRACE period for protocol compatibility (EcoMate may not sign inbound
  // yet): accepted, logged as auth.unsigned, advertised in the manifest;
  // set BRIDGE_REQUIRE_HMAC=true to enforce signing now. Manifest/health
  // reads stay bearer-only during grace.
  const signature = headers.get("x-ecomate-signature");
  const timestamp = headers.get("x-ecomate-timestamp");
  if (signature) {
    const verdict = verifyDelivery(config.webhookSecret,
      { signature, deliveryId: headers.get("x-ecomate-delivery-id"), timestamp }, rawBody);
    if (verdict !== "ok") return err(401, "unauthorized", `invalid bridge signature (${verdict})`);
  } else if (method !== "GET" && config.webhookSecret) {
    if (process.env.BRIDGE_REQUIRE_HMAC === "true")
      return err(401, "unauthorized", "bridge signature required (missing-signature)");
    await bridgeLog("inbound", "auth.unsigned", "ok",
      `${method} ${path} accepted unsigned during HMAC grace`);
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
      if (r[2] === "variants" && r[3] && r.length === 4 && method === "DELETE") {
        const prod = (await rows(sql`SELECT id FROM products WHERE external_id=${pid} OR id=${pid} LIMIT 1`))[0];
        if (!prod) return err(404, "not_found", "product not found");
        const vid = decodeURIComponent(r[3]);
        const v = (await rows(sql`SELECT * FROM variants WHERE (external_id=${vid} OR id=${vid}) AND product_id=${String(prod.id)} LIMIT 1`))[0];
        if (!v) return err(404, "not_found", "variant not found");
        await exec(sql`DELETE FROM variants WHERE id=${String(v.id)}`);
        await refreshProductDenorm(String(prod.id));
        return ok({ ok: true, deleted: true });
      }
      if (r[2] === "variants" && r[3] && r[4] === "stock") {
        const prod = (await rows(sql`SELECT id FROM products WHERE external_id=${pid} OR id=${pid} LIMIT 1`))[0];
        if (!prod) return err(404, "not_found", "product not found");
        const vid = decodeURIComponent(r[3]);
        const v = (await rows(sql`SELECT * FROM variants WHERE (external_id=${vid} OR id=${vid}) AND product_id=${String(prod.id)} LIMIT 1`))[0];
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
    if (r[0] === "variants" && r[1] && method === "DELETE") {
      const v = (await rows(sql`SELECT * FROM variants WHERE external_id=${decodeURIComponent(r[1])} OR id=${decodeURIComponent(r[1])} LIMIT 1`))[0];
      if (!v) return err(404, "not_found", "variant not found");
      await exec(sql`DELETE FROM variants WHERE id=${String(v.id)}`);
      await refreshProductDenorm(String(v.product_id));
      return ok({ ok: true, deleted: true });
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
        const cats = await Promise.all(found.map(async (c) => ({
          id: String(c.external_id ?? c.id), name: c.name, slug: c.slug,
          parent_id: await externalCategoryId(c.parent_id),
        })));
        return ok({ categories: cats });
      }
      if (method === "POST") {
        const name = String(body.name ?? "").trim(); if (!name) return err(422, "validation_failed", "name required");
        const slug = slugify(String(body.slug ?? name));
        const parentId = body.parent_id ? await resolveCategory(String(body.parent_id)) : null;
        let existing = body.id
          ? (await rows(sql`SELECT * FROM categories WHERE external_id=${String(body.id)} LIMIT 1`))[0] : undefined;
        if (!existing)
          existing = (await rows(sql`SELECT * FROM categories WHERE slug=${slug} AND (parent_id <=> ${parentId}) LIMIT 1`))[0];
        if (existing) {
          if (body.id && !existing.external_id)
            await exec(sql`UPDATE categories SET external_id=${String(body.id)}, updated_at=${new Date()} WHERE id=${String(existing.id)}`);
          return ok({ id: String(body.id ?? existing.external_id ?? existing.id), name: existing.name, slug: existing.slug, parent_id: await externalCategoryId(existing.parent_id) });
        }
        const id = randomUUID(); const now = new Date();
        await exec(sql`INSERT INTO categories (id,external_id,parent_id,name,slug,is_demo,source,created_at,updated_at)
          VALUES (${id},${body.id ? String(body.id) : null},${parentId},${name},${slug},0,'ecomate',${now},${now})`);
        return ok({ id: body.id ? String(body.id) : id, name, slug, parent_id: body.parent_id ? String(body.parent_id) : null }, 201);
      }
      if (method === "PUT" && r[1]) {
        const c = (await rows(sql`SELECT * FROM categories WHERE external_id=${decodeURIComponent(r[1])} OR id=${decodeURIComponent(r[1])} LIMIT 1`))[0];
        if (!c) return err(404, "not_found", "category not found");
        const parentId = body.parent_id !== undefined ? (body.parent_id ? await resolveCategory(String(body.parent_id)) : null) : c.parent_id;
        let nextSlug = String(c.slug);
        if (body.slug) {
          const slugBase = slugify(String(body.slug));
          const clash = await rows(sql`SELECT id FROM categories WHERE slug=${slugBase} AND id<>${String(c.id)} LIMIT 1`);
          nextSlug = clash.length ? `${slugBase}-${String(c.id).slice(0, 6)}` : slugBase;
        }
        await exec(sql`UPDATE categories SET name=${body.name ? String(body.name) : c.name},
          slug=${nextSlug}, parent_id=${parentId}, updated_at=${new Date()} WHERE id=${String(c.id)}`);
        return ok({ id: String(c.external_id ?? c.id), name: body.name ?? c.name, slug: nextSlug, parent_id: await externalCategoryId(parentId) });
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
        const extId = body.id ? String(body.id) : null;
        let existing = extId
          ? (await rows(sql`SELECT * FROM media WHERE external_id=${extId} LIMIT 1`))[0] : undefined;
        if (!existing && body.hash)
          existing = (await rows(sql`SELECT * FROM media WHERE hash=${String(body.hash)} LIMIT 1`))[0];
        if (existing) {
          await exec(sql`UPDATE media SET url=${String(body.src)},
            external_id=${extId ?? (existing.external_id as string | null)},
            alt=${body.alt ? String(body.alt).slice(0, 255) : (existing.alt as string | null)},
            hash=${body.hash ? String(body.hash) : (existing.hash as string | null)},
            source='ecomate', updated_at=${new Date()} WHERE id=${String(existing.id)}`);
          return ok({ id: String(extId ?? existing.external_id ?? existing.id), src: String(body.src), reused: true });
        }
        const id = randomUUID(); const now = new Date();
        await exec(sql`INSERT INTO media (id,external_id,url,alt,hash,is_demo,source,created_at,updated_at)
          VALUES (${id},${extId},${String(body.src)},${body.alt ? String(body.alt).slice(0, 255) : null},${body.hash ? String(body.hash) : null},0,'ecomate',${now},${now})`);
        return ok({ id: extId ?? id, src: String(body.src) }, 201);
      }
    }
    // Orders pull / read-back / status push
    if (r[0] === "orders" && r.length === 1 && method === "GET") {
      const intParam = (name: string, dflt: number, max: number): number | null => {
        const raw = query.get(name);
        if (raw === null) return dflt;
        const n = Number(raw);
        return Number.isInteger(n) && n >= 1 ? Math.min(max, n) : null;
      };
      const dateParam = (name: string): Date | null | "invalid" => {
        const raw = query.get(name);
        if (!raw) return null;
        const d = new Date(raw);
        return Number.isNaN(d.getTime()) ? "invalid" : d;
      };
      const page = intParam("page", 1, 100000);
      const pageSize = intParam("page_size", 50, 100);
      const since = dateParam("since"); const until = dateParam("until");
      const updatedSince = dateParam("updated_since");
      if (page === null || pageSize === null)
        return err(422, "validation_failed", "page and page_size must be positive integers");
      if (since === "invalid" || until === "invalid" || updatedSince === "invalid")
        return err(422, "validation_failed", "since/until/updated_since must be valid dates");
      const statusCsv = query.get("status");
      const statuses = statusCsv ? statusCsv.split(",").map((x) => x.trim().replaceAll("-", "_")) : null;
      const { ORDER_STATUSES } = await import("@/commerce/order-status");
      if (statuses?.some((x) => !(ORDER_STATUSES as readonly string[]).includes(x)))
        return err(422, "validation_failed", "unknown order status filter");
      // Cursor mode (updated_at,id) for incremental sync; offset otherwise.
      const cursorRaw = query.get("cursor");
      let cursor: { at: Date; id: number } | null = null;
      if (cursorRaw) {
        const [at, idRaw] = cursorRaw.split("|");
        const d = new Date(at ?? ""); const idNum = Number(idRaw);
        if (Number.isNaN(d.getTime()) || !Number.isInteger(idNum))
          return err(422, "validation_failed", "invalid cursor");
        cursor = { at: d, id: idNum };
      }
      const cursorMode = Boolean(cursor || updatedSince);
      const all = await rows(sql`SELECT * FROM orders
        WHERE is_demo = 0 AND (${since ? sql`created_at >= ${since}` : sql`1=1`})
          AND (${until ? sql`created_at <= ${until}` : sql`1=1`})
          AND (${updatedSince ? sql`updated_at >= ${updatedSince}` : sql`1=1`})
          AND (${cursor ? sql`(updated_at > ${cursor.at} OR (updated_at = ${cursor.at} AND id > ${cursor.id}))` : sql`1=1`})
          ${statuses?.length ? sql`AND status IN (${sql.join(statuses.map((x) => sql`${x}`), sql`, `)})` : sql``}
        ORDER BY ${cursorMode ? sql`updated_at ASC, id ASC` : sql`created_at ASC, id ASC`}
        LIMIT ${pageSize + 1} OFFSET ${cursorMode ? 0 : (page - 1) * pageSize}`);
      const hasMore = all.length > pageSize;
      const slice = all.slice(0, pageSize);
      const last = slice[slice.length - 1];
      return ok({
        orders: await Promise.all(slice.map(orderShape)), has_more: hasMore,
        next_cursor: hasMore && last
          ? `${new Date(last.updated_at as string).toISOString()}|${Number(last.id)}` : null,
      });
    }
    if (r[0] === "orders" && r[1]) {
      const oid = decodeURIComponent(r[1]);
      const order = (await rows(sql`SELECT * FROM orders WHERE number=${oid} AND is_demo = 0 LIMIT 1`))[0];
      if (!order) return err(404, "not_found", "order not found");
      if (r.length === 2 && method === "GET") return ok(await orderShape(order));
      if (r[2] === "status" && method === "POST") {
        const target = String(body.target ?? "");
        if (!(ORDER_STATUS_UPDATE_TARGETS as readonly string[]).includes(target))
          return err(422, "capability_unsupported", `ORDER_STATUS_TARGET_UNSUPPORTED: ${target}`);
        const mapped = target.replaceAll("-", "_");
        // Explicit null clears courier/note; absent keys keep current values.
        const courierRaw = (body.courier && typeof body.courier === "object" ? body.courier : null) as Row | null;
        const sanitized = sanitizeCourier(body.courier);
        const courier: { name?: string | null; trackingId?: string | null; trackingUrl?: string | null } = {};
        if (courierRaw) {
          if ("name" in courierRaw) courier.name = sanitized.name;
          if ("tracking_id" in courierRaw) courier.trackingId = sanitized.trackingId;
          if ("tracking_url" in courierRaw) courier.trackingUrl = sanitized.trackingUrl;
        }
        const note = "note" in body ? sanitizeStatusNote(body.note) : undefined;
        const result = await transitionOrder(String(order.number), mapped, {
          source: "bridge", courier, note, lastPushedStatus: target,
          // Connected mode: EcoMate is the payment-verification authority
          // (local verify buttons are disabled), so its shipped/delivered
          // push must not be rejected just because the local copy still
          // says manual + pending_verification — verification may have
          // happened in EcoMate and syncs back separately.
          allowUnpaidManual: true,
        });
        if (!result.ok) return err(result.status, "invalid_transition", result.error);
        return ok({ ok: true, status: target, unchanged: result.unchanged });
      }
      // Extension: payment verification sync-back (see docs/ecomate-bridge-extensions.md)
      if (r[2] === "payment" && method === "POST") {
        const status = String(body.status ?? "");
        if (!["paid", "rejected", "pending_verification", "refunded"].includes(status)) return err(422, "validation_failed", "invalid payment status");
        const result = await applyPaymentVerdict(
          String(order.number), status as "paid" | "rejected" | "pending_verification" | "refunded", "bridge");
        if (!result.ok) return err(result.status, "invalid_payment_transition", result.error);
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
    // Webhook registration: topic set REPLACES (never merges forever),
    // unknown topics are rejected, backfill runs for unsynced orders/leads.
    if (r[0] === "webhooks") {
      if (method === "GET") return ok({ webhooks: config.webhookTopics.map((topic) => ({ topic, url: config.webhookUrl })) });
      if (method === "POST") {
        const url = String(body.url ?? "");
        const topics = Array.isArray(body.topics) ? [...new Set(body.topics.slice(0, 50).map(String))] : [];
        const unknown = topics.filter((t) => !(WEBHOOK_TOPICS as readonly string[]).includes(t));
        if (unknown.length) return err(422, "validation_failed", `unknown webhook topics: ${unknown.join(", ")}`);
        if (!url.startsWith("https://") && !privateOutboundAllowed())
          return err(422, "validation_failed", "webhook url must be https");
        try { await assertPublicUrl(url); }
        catch { return err(422, "validation_failed", "webhook url must resolve to a public address"); }
        const { saveBridgeConfig } = await import("./config");
        await saveBridgeConfig({ ...config, webhookUrl: url, webhookTopics: topics, connectedAt: config.connectedAt ?? new Date().toISOString() });
        await bridgeLog("inbound", "webhooks.register", "ok", topics.join(","));
        const { backfillBridgeSync } = await import("./outbound");
        const backfill = await backfillBridgeSync().catch(() => ({ orders: 0, leads: 0 }));
        return ok({ ok: true, topics, backfilled: backfill });
      }
    }
    // Extension: config receive (currency/delivery/coupons) — validated as a
    // whole BEFORE any write, then applied in one transaction. Coupons are
    // full-list: EcoMate-sourced coupons absent from the list deactivate.
    if (r[0] === "config" && method === "POST") {
      const currency = body.currency !== undefined ? validateCurrency(body.currency) : undefined;
      if (body.currency !== undefined && !currency)
        return err(422, "validation_failed", "currency must be {code: AAA, symbol}");
      const shippingResult = body.shipping !== undefined
        ? validateShippingConfigDetailed(body.shipping, { knownDistricts: DISTRICTS })
        : undefined;
      if (shippingResult && !shippingResult.ok)
        return err(422, "validation_failed", shippingResult.error);
      const shipping = shippingResult?.config;
      type CouponIn = { code: string; type: string; value: number; minSubtotal: number;
        maxDiscount: number | null; active: boolean; usageLimit: number | null;
        startsAt: Date | null; endsAt: Date | null };
      let coupons: CouponIn[] | undefined;
      if (body.coupons !== undefined) {
        if (!Array.isArray(body.coupons) || body.coupons.length > 500)
          return err(422, "validation_failed", "coupons must be an array");
        coupons = [];
        for (const c of body.coupons as Row[]) {
          const parsed: CouponIn = {
            code: String(c.code ?? "").trim().toUpperCase(),
            type: c.type === "fixed" ? "fixed" : c.type === "percent" ? "percent" : String(c.type ?? ""),
            value: Number(c.value), minSubtotal: Number(c.min_subtotal ?? 0),
            maxDiscount: c.max_discount === undefined || c.max_discount === null ? null : Number(c.max_discount),
            active: c.active !== false,
            usageLimit: c.usage_limit === undefined || c.usage_limit === null ? null : Number(c.usage_limit),
            startsAt: c.starts_at ? new Date(String(c.starts_at)) : null,
            endsAt: c.ends_at ? new Date(String(c.ends_at)) : null,
          };
          const invalid = validateCouponRule(parsed);
          if (invalid) return err(422, "validation_failed", `coupon ${parsed.code || "?"}: ${invalid}`);
          coupons.push(parsed);
        }
      }
      const now = new Date();
      await getDb().transaction(async (tx) => {
        const save = async (key: string, value: unknown) => {
          await exec(sql`INSERT INTO settings (\`key\`, value, updated_at)
            VALUES (${key}, ${JSON.stringify(value)}, ${now})
            ON DUPLICATE KEY UPDATE value=VALUES(value), updated_at=VALUES(updated_at)`, tx);
        };
        if (currency) await save("currency", currency);
        if (shipping) await save("shipping", shipping);
        if (coupons) {
          for (const c of coupons) {
            await exec(sql`INSERT INTO coupons (id,code,type,value,min_subtotal,max_discount,active,starts_at,ends_at,usage_limit,used_count,source,is_demo,created_at,updated_at)
              VALUES (${randomUUID()},${c.code},${c.type},${c.value},${c.minSubtotal},${c.maxDiscount},
              ${c.active ? 1 : 0},${c.startsAt},${c.endsAt},${c.usageLimit},0,'ecomate',0,${now},${now})
              ON DUPLICATE KEY UPDATE type=VALUES(type),value=VALUES(value),min_subtotal=VALUES(min_subtotal),
              max_discount=VALUES(max_discount),active=VALUES(active),starts_at=VALUES(starts_at),
              ends_at=VALUES(ends_at),usage_limit=VALUES(usage_limit),source='ecomate',is_demo=0,updated_at=VALUES(updated_at)`, tx);
          }
          // Full-list replace: absent EcoMate coupons deactivate (local
          // coupons are the merchant's own and are left alone).
          if (coupons.length) {
            await exec(sql`UPDATE coupons SET active=0, updated_at=${now}
              WHERE source='ecomate' AND code NOT IN (${sql.join(coupons.map((c) => sql`${c.code}`), sql`, `)})`, tx);
          } else {
            await exec(sql`UPDATE coupons SET active=0, updated_at=${now} WHERE source='ecomate'`, tx);
          }
        }
      });
      await bridgeLog("inbound", "config.receive", "ok");
      return ok({ ok: true });
    }
    return err(404, "not_found", "unknown bridge path");
  } catch (e) {
    await bridgeLog("inbound", `${method} ${path}`, "error", e instanceof Error ? e.message : "unknown");
    return err(500, "internal", "bridge internal error");
  }
}

/**
 * Public entry: auth/signature inside dispatch; here we add inbound
 * delivery dedupe (bridge_deliveries). A repeated x-ecomate-delivery-id on
 * a mutating request short-circuits as a duplicate instead of re-executing;
 * the row is removed again if dispatch fails, so a genuine retry can run.
 */
export async function handleBridgeRequest(
  method: string, path: string, query: URLSearchParams, headers: Headers, body: Row, rawBody = "",
): Promise<BridgeResult> {
  const deliveryId = headers.get("x-ecomate-delivery-id");
  // Only record deliveries from an authenticated caller (no id poisoning).
  // Dedupe only after BOTH bearer and (when present) HMAC verify: a
  // bad-signature call must not poison a delivery id for the genuine retry.
  const authed = isBridgeRoute(path) && await loadBridgeConfig()
    .then((c) => {
      if (!c || !bearerOk(headers.get("authorization"), c.bridgeKey)) return false;
      const signature = headers.get("x-ecomate-signature");
      if (signature) return verifyDelivery(c.webhookSecret,
        { signature, deliveryId: headers.get("x-ecomate-delivery-id"),
          timestamp: headers.get("x-ecomate-timestamp") }, rawBody) === "ok";
      return !(method !== "GET" && c.webhookSecret &&
        process.env.BRIDGE_REQUIRE_HMAC === "true");
    })
    .catch(() => false);
  const mutating = method !== "GET" && authed;
  if (deliveryId && mutating) {
    try {
      await exec(sql`INSERT INTO bridge_deliveries (delivery_id, topic, received_at)
        VALUES (${deliveryId.slice(0, 128)}, ${`${method} ${path}`.slice(0, 64)}, ${new Date()})`);
    } catch (e) {
      if (/duplicate entry/i.test(e instanceof Error ? e.message : ""))
        return ok({ ok: true, duplicate: true });
      // Dedupe table unavailable (pre-migration): fall through, auth still gates.
    }
  }
  const result = await dispatchBridgeRequest(method, path, query, headers, body, rawBody);
  if (deliveryId && mutating && result.status >= 400)
    await exec(sql`DELETE FROM bridge_deliveries WHERE delivery_id=${deliveryId.slice(0, 128)}`).catch(() => {});
  return result;
}
