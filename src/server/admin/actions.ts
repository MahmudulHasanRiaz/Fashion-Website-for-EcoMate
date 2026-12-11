"use server";
import { parseDhakaDateTimeLocal } from "@/lib/date";
import { takaToPoisha } from "@/lib/money";
import { formatBdPhoneNational, isValidBdPhone, normalizePhone } from "@/lib/phone";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import * as t from "@/server/db/schema";
import { getSession, requireStaff } from "@/server/auth/session";
import { saveSetting, loadRawSetting } from "@/server/settings/load";
import { normalizeFont } from "@/theme/fonts";
import { normalizeLogoMode, stripDemoBrand } from "@/theme/logo";
import { encryptSecret } from "@/lib/crypto";
import { storeUpload, testStorage, type StorageConfig } from "@/server/storage";
import { registerUploadedAsset } from "@/server/media/service";
import { sendStoreEmail, type SmtpConfig } from "@/server/mail";
import { DEFAULT_SHIPPING, parseDistrictChargesStrict, validateShippingConfigDetailed, withDeliveryZoneOptions, type ShippingOption } from "@/commerce/shipping";
import { settlePaymentDecision } from "@/commerce/order-status";
import { DISTRICTS } from "@/features/checkout/districts";
import { canRemoveDemoRow, isFakeGatewayAccount } from "@/commerce/demo";
import { normalizeCheckoutFieldOrder } from "@/features/checkout/field-order";
import { validateCouponRule } from "@/commerce/coupon";
import { slugify } from "@/lib/slug";
import { transitionOrder, applyPaymentVerdict } from "@/server/orders/transition";
import { refreshProductDenorm, refreshAllSearchText } from "@/server/catalog/denorm";
import { auditLog } from "./audit";
import { verifyStepUp, verifyStepUpOrFreshSession } from "./step-up";
import { sanitizeImageUrl, validTrackingId } from "@/lib/validate";
import { normalizeContentLink } from "@/lib/admin-list";
import { parseImageAssignment } from "@/features/catalog/variant-images";
import { SITE_CONTENT_FIELDS, type SiteContent } from "@/features/content/site-content";

/**
 * Role matrix (audit M7, decided Phase 3):
 * - owner: settings, users, bridge, manual gateways (payment destination),
 *   storage/SMTP secrets, demo data.
 * - manager (audited): products/taxonomy/content, coupons, payment
 *   verification, blocked contacts, customers/reports/export, size charts,
 *   delivery zones.
 * - staff: order status transitions + review moderation only; customer
 *   PII is masked in lists/detail (see orders pages), invoice is manager+.
 * Sensitive actions write admin_audit_log; secret-changing owner actions
 * additionally require step-up password (audit M9).
 */

export type { SmtpConfig };

const now = () => new Date();
// slugify from @/lib/slug: stable hash for Bangla-only names.
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string, d = 0) => { const n = Number(f.get(k)); return Number.isFinite(n) ? Math.round(n) : d; };
const taka = (f: FormData, k: string) => takaToPoisha(f.get(k)); // bounded form taka -> poisha
async function guard(min: "staff" | "manager" | "owner" = "manager") {
  const staff = await requireStaff(min);
  if (!staff) redirect("/admin/login");
  return staff;
}
const actorOf = (s: { id: string; email?: string | null; role?: string | null; twoFactorEnabled?: boolean | null }) =>
  ({ id: s.id, email: s.email ?? undefined, role: s.role ?? undefined,
     twoFactorEnabled: s.twoFactorEnabled ?? undefined });
/** Sensitive-action re-auth: step-up password when the form carries one,
 *  otherwise a freshly-authenticated session (see step-up.ts). */
async function requireRecentAuth(
  actor: { id: string; email?: string | null; role?: string | null; twoFactorEnabled?: boolean | null },
  f: FormData,
) {
  const session = await getSession().catch(() => null);
  return verifyStepUpOrFreshSession(
    actorOf(actor), str(f, "stepUpPassword"),
    session?.session?.createdAt ?? null);
}
function done(path: string): never {
  revalidatePath(path.split("?")[0]!); revalidatePath("/", "layout");
  redirect(`${path}${path.includes("?") ? "&" : "?"}saved=1`);
}
function fail(path: string, error: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(error)}`);
}

/* ---------- Products ---------- */
export async function saveProduct(f: FormData) {
  const actor = await guard();
  const db = getDb(); const id = str(f, "id") || randomUUID();
  const name = str(f, "name"); const price = taka(f, "price");
  const compare = f.get("compareAtPrice") ? taka(f, "compareAtPrice") : null;
  const dedupe = (xs: string[]) => [...new Map(xs.map((x) => [x.toLowerCase(), x])).values()];
  const sizes = dedupe(str(f, "sizes").split(",").map((x) => x.trim().slice(0, 64)).filter(Boolean)).slice(0, 50);
  const colours = dedupe(str(f, "colours").split(",").map((x) => x.trim().slice(0, 64)).filter(Boolean)).slice(0, 50);
  const stock = num(f, "stockQty");
  if (!name) fail("/admin/products", "Product name is required.");
  if (price <= 0)
    fail("/admin/products", "Price must be above 0 — zero-price variants cannot be saved or sold.");
  if ((compare !== null && compare < 0) || stock < 0)
    fail("/admin/products", "Compare-at price and stock cannot be negative.");
  for (const [k, v] of f.entries())
    if (k.startsWith("variantPrice_") && String(v).trim() !== "" &&
        !(Number(v) > 0))
      fail("/admin/products", "Every variant price must be above 0.");
  if (compare !== null && compare > 0 && compare <= price)
    fail("/admin/products", "Compare-at price must be higher than the price.");
  const combos = (sizes.length ? sizes : [null]).flatMap((size) =>
    (colours.length ? colours : [null]).map((colour) => ({ size, colour })));
  if (combos.length > 100) fail("/admin/products", "Too many size/colour combinations (max 100).");
  const statusRaw = str(f, "status");
  if (!["published", "draft", "archived"].includes(statusRaw))
    fail("/admin/products", "Status must be published, draft or archived.");
  const values = {
    name, slug: str(f, "slug") ? slugify(str(f, "slug")) : slugify(name),
    sku: str(f, "sku") || slugify(name).toUpperCase(),
    description: str(f, "description") || null,
    categoryId: str(f, "categoryId") || null, brandId: str(f, "brandId") || null,
    status: statusRaw, price, compareAtPrice: compare,
    costPrice: f.get("costPrice") ? Math.max(0, taka(f, "costPrice")) : null,
    inStock: stock > 0, isFeatured: f.get("isFeatured") === "on",
    seoTitle: str(f, "seoTitle") || null, seoDescription: str(f, "seoDescription") || null,
    searchText: [name, str(f, "sku")].join(" "), updatedAt: now(),
    isDemo: false, // merchant saving it = real use, survives demo removal
  };
  const existing = await db.select().from(t.products).where(eq(t.products.id, id)).limit(1);
  // Resulting variant prices (kept variants may carry a legacy ৳0): reject.
  if (existing.length) {
    const currentVars = await db.select().from(t.variants).where(eq(t.variants.productId, id));
    const keyOf0 = (size: string | null, colour: string | null) =>
      `${(size ?? "").toLowerCase()}|${(colour ?? "").toLowerCase()}`;
    const byKey0 = new Map(currentVars.map((v) => [keyOf0(v.size, v.colour), v]));
    for (const c of combos) {
      const found = byKey0.get(keyOf0(c.size, c.colour));
      const field = found ? f.get(`variantPrice_${found.id}`) : null;
      const resulting = field !== null && String(field) !== ""
        ? takaToPoisha(field) : found ? found.price : price;
      if (resulting <= 0)
        fail("/admin/products", "Every variant price must be above 0.");
    }
  }
  if (existing.length && existing[0]!.source === "ecomate") redirect("/admin/products?error=synced-readonly");
  // Slug/SKU clash on create AND edit: suffix slug, reject taken SKU.
  const slugClash = await db.select({ id: t.products.id }).from(t.products)
    .where(eq(t.products.slug, values.slug)).limit(1);
  if (slugClash.length && slugClash[0]!.id !== id)
    values.slug = `${values.slug}-${randomUUID().slice(0, 6)}`;
  const skuClash = await db.select({ id: t.products.id }).from(t.products)
    .where(eq(t.products.sku, values.sku)).limit(1);
  if (skuClash.length && skuClash[0]!.id !== id) {
    if (existing.length) fail("/admin/products", `SKU ${values.sku} is already used by another product.`);
    values.sku = `${values.sku}-${randomUUID().slice(0, 6).toUpperCase()}`;
  }
  const files = f.getAll("image").filter((x): x is File => x instanceof File && x.size > 0).slice(0, 10);
  const uploaded: string[] = [];
  for (const file of files) {
    const url = await storeUpload(file);
    uploaded.push(url);
    await registerUploadedAsset(url, file, actor.id);
  }

  await db.transaction(async (tx) => {
    if (existing.length) await tx.update(t.products).set(values).where(eq(t.products.id, id));
    else await tx.insert(t.products).values({ id, ...values, createdAt: now() });
    // Variant UPSERT by (size, colour): existing variants keep id (carts
    // stay valid) and their own price/stock unless the per-variant fields
    // say otherwise; removed combos are deleted; new combos get form values.
    const current = await tx.select().from(t.variants).where(eq(t.variants.productId, id));
    const keyOf = (size: string | null, colour: string | null) =>
      `${(size ?? "").toLowerCase()}|${(colour ?? "").toLowerCase()}`;
    const byKey = new Map(current.map((v) => [keyOf(v.size, v.colour), v]));
    const keep = new Set<string>();
    for (const [i, c] of combos.entries()) {
      const found = byKey.get(keyOf(c.size, c.colour));
      if (found) {
        keep.add(found.id);
        const priceField = f.get(`variantPrice_${found.id}`);
        const stockField = f.get(`variantStock_${found.id}`);
        const vPrice = priceField !== null && String(priceField) !== ""
          ? takaToPoisha(priceField) : found.price;
        const vStock = stockField !== null && String(stockField) !== ""
          ? Math.max(0, Math.round(Number(stockField) || 0)) : found.stockQty;
        await tx.update(t.variants).set({
          size: c.size, colour: c.colour, price: Math.max(0, vPrice),
          compareAtPrice: compare, stockQty: vStock,
          stockStatus: vStock > 0 ? "in_stock" : "out_of_stock",
          stockTracked: true, updatedAt: now(),
        }).where(eq(t.variants.id, found.id));
      } else {
        let vSku = `${values.sku}-${i + 1}`;
        const clash = await tx.select({ id: t.variants.id }).from(t.variants)
          .where(eq(t.variants.sku, vSku)).limit(1);
        if (clash.length) vSku = `${vSku}-${randomUUID().slice(0, 6).toUpperCase()}`;
        const vid = randomUUID(); keep.add(vid);
        await tx.insert(t.variants).values({
          id: vid, productId: id, sku: vSku, size: c.size, colour: c.colour,
          price, compareAtPrice: compare, stockQty: stock,
          stockStatus: stock > 0 ? "in_stock" : "out_of_stock",
          stockTracked: true, createdAt: now(), updatedAt: now(),
        });
      }
    }
    for (const v of current)
      if (!keep.has(v.id)) await tx.delete(t.variants).where(eq(t.variants.id, v.id));
    await tx.delete(t.productTags).where(eq(t.productTags.productId, id));
    for (const tagId of [...new Set(f.getAll("tagIds").map(String).filter(Boolean))].slice(0, 100))
      await tx.insert(t.productTags).values({ productId: id, tagId });
    for (const mediaId of f.getAll("removeMediaIds").map(String).filter(Boolean))
      await tx.delete(t.media).where(and(eq(t.media.id, mediaId), eq(t.media.productId, id)));
    // Smart variant images: resolve an assignment select to stored links.
    // Colour must be one of this product's colours (canonical spelling);
    // variant must survive this save; anything else falls back to shared.
    // Variant links also denormalise the variant's colour.
    const surviving = await tx.select().from(t.variants).where(eq(t.variants.productId, id));
    const resolveAssign = (raw: FormDataEntryValue | null) => {
      const a = parseImageAssignment(raw === null ? null : String(raw));
      if (a.kind === "colour") {
        const canonical = colours.find((c) => c.toLowerCase() === a.colour.toLowerCase());
        return { colour: canonical ?? null, variantId: null };
      }
      if (a.kind === "variant") {
        const v = surviving.find((x) => x.id === a.variantId);
        return v ? { colour: v.colour, variantId: v.id } : { colour: null, variantId: null };
      }
      return { colour: null, variantId: null };
    };
    const existingMedia = await tx.select().from(t.media).where(eq(t.media.productId, id));
    for (const m of existingMedia) {
      const field = f.get(`imageAssign_${m.id}`);
      if (field === null) continue; // not in the form: keep stored link
      const link = resolveAssign(field);
      if (link.colour !== m.colour || link.variantId !== m.variantId)
        await tx.update(t.media).set({ ...link, updatedAt: now() }).where(eq(t.media.id, m.id));
    }
    const newLink = resolveAssign(f.get("newImageAssign"));
    let nextSort = existingMedia.reduce((max, m) => Math.max(max, m.sortOrder + 1), 0);
    for (const url of uploaded)
      await tx.insert(t.media).values({ id: randomUUID(), productId: id, url, alt: name, ...newLink, sortOrder: nextSort++, createdAt: now(), updatedAt: now() });
    // Media-picker picks + manual URL(s): dedupe, skip already-attached.
    const pickedUrls = [...new Set(f.getAll("imageUrl").map((v) => sanitizeImageUrl(String(v))).filter(Boolean))]
      .filter((url) => !existingMedia.some((m) => m.url === url)).slice(0, 20);
    for (const url of pickedUrls)
      await tx.insert(t.media).values({ id: randomUUID(), productId: id, url, alt: name, ...newLink, sortOrder: nextSort++, createdAt: now(), updatedAt: now() });
    await refreshProductDenorm(id, tx);
  });
  const { enqueueProductUpdated } = await import("@/bridge/outbound");
  await enqueueProductUpdated(id, values.sku).catch(() => false);
  done("/admin/products");
}
export async function deleteProduct(f: FormData) {
  await guard(); const db = getDb();
  const existing = await db.select().from(t.products).where(eq(t.products.id, str(f, "id"))).limit(1);
  // EcoMate-synced products are managed in EcoMate (they stay sellable here).
  if (existing[0]?.source === "ecomate") fail("/admin/products", "synced-readonly");
  const sku = existing[0]?.sku;
  await db.delete(t.products).where(eq(t.products.id, str(f, "id")));
  const { enqueueProductUpdated } = await import("@/bridge/outbound");
  await enqueueProductUpdated(str(f, "id"), sku).catch(() => false);
  done("/admin/products");
}
export async function duplicateProduct(f: FormData) {
  await guard(); const db = getDb(); const srcId = str(f, "id");
  const [src] = await db.select().from(t.products).where(eq(t.products.id, srcId)).limit(1);
  if (!src) fail("/admin/products", "Product not found.");
  const id = randomUUID(); const suffix = randomUUID().slice(0, 6);
  const [vars, pts, imgs] = await Promise.all([
    db.select().from(t.variants).where(eq(t.variants.productId, srcId)),
    db.select().from(t.productTags).where(eq(t.productTags.productId, srcId)),
    db.select().from(t.media).where(eq(t.media.productId, srcId)),
  ]);
  await db.transaction(async (tx) => {
    await tx.insert(t.products).values({
      ...src, id, name: `${src.name} (copy)`.slice(0, 255),
      slug: `${src.slug}-copy-${suffix}`.slice(0, 255),
      sku: `${src.sku}-COPY-${suffix.toUpperCase()}`.slice(0, 64),
      status: "draft", source: "local", externalId: null, isDemo: false,
      soldCount: 0, viewCount: 0, createdAt: now(), updatedAt: now(),
    });
    const variantMap = new Map<string, string>();
    for (const [i, v] of vars.entries()) {
      const vid = randomUUID(); variantMap.set(v.id, vid);
      await tx.insert(t.variants).values({ ...v, id: vid, productId: id,
        sku: `${src.sku}-COPY-${suffix.toUpperCase()}-${i + 1}`.slice(0, 64),
        externalId: null, createdAt: now(), updatedAt: now() });
    }
    for (const pt of pts) await tx.insert(t.productTags).values({ productId: id, tagId: pt.tagId });
    for (const m of imgs) await tx.insert(t.media).values({ ...m, id: randomUUID(), productId: id,
      variantId: m.variantId ? variantMap.get(m.variantId) ?? null : null, externalId: null, source: "local", isDemo: false, createdAt: now(), updatedAt: now() });
  });
  redirect(`/admin/products/${id}?saved=1`);
}
export async function setProductStatus(f: FormData) {
  await guard(); const db = getDb(); const id = str(f, "id"); const status = str(f, "status");
  if (!["published", "draft", "archived"].includes(status)) fail("/admin/products", "Invalid status.");
  const [existing] = await db.select().from(t.products).where(eq(t.products.id, id)).limit(1);
  if (!existing) fail("/admin/products", "Product not found.");
  if (existing.source === "ecomate") fail("/admin/products", "synced-readonly");
  if (status === "published") {
    const vars = await db.select({ price: t.variants.price }).from(t.variants)
      .where(eq(t.variants.productId, id));
    if (existing.price <= 0 || vars.some((v) => v.price <= 0))
      fail("/admin/products", "price-needed");
  }
  await db.update(t.products).set({ status, updatedAt: now() }).where(eq(t.products.id, id));
  done("/admin/products");
}
export async function addDemoData() {
  await guard("owner");
  const returnTo = "/admin/settings?tab=data";
  let demo = "added";
  try {
    const { seedDemoData } = await import("@/server/demo/seed-demo");
    const result = await seedDemoData();
    demo = result.status === "already-present" ? "exists" : "added";
  } catch {
    demo = "failed";
  }
  revalidatePath(returnTo);
  revalidatePath("/", "layout");
  redirect(`${returnTo}?demo=${demo}`);
}
/**
 * Remove demo data in ONE transaction, skipping (never deleting) any
 * demo row that real data now references — a demo product a real
 * customer bought, a coupon a real order used, a category holding real
 * products, etc. Such rows have effectively become real; is_demo is
 * also cleared on real use (checkout/admin save), this is the backstop.
 */
export async function removeDemoData() {
  await guard("owner"); const db = getDb();
  await db.transaction(async (tx) => {
    const rowsOf = (r: unknown) => ((r as [Record<string, unknown>[]])[0] ?? []);
    const idSet = async (q: ReturnType<typeof sql>, col: string) =>
      new Set(rowsOf(await tx.execute(q)).map((r) => String(r[col])));
    // Pending bridge rows for demo orders die with them (never sync).
    const demoNumbers = await idSet(sql`SELECT number FROM orders WHERE is_demo = 1`, "number");
    if (demoNumbers.size) {
      const pending = rowsOf(await tx.execute(
        sql`SELECT id, payload FROM outbox WHERE status IN ('pending','sending')`));
      const deadIds = pending.filter((r) => {
        const payload = typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload;
        return payload?.number && demoNumbers.has(String(payload.number));
      }).map((r) => Number(r.id));
      if (deadIds.length) await tx.delete(t.outbox).where(inArray(t.outbox.id, deadIds));
    }
    await tx.delete(t.orders).where(eq(t.orders.isDemo, true)); // items cascade
    // Customers: keep any claimed by an account or used by a real order.
    const realPhones = await idSet(sql`SELECT DISTINCT phone FROM orders WHERE is_demo = 0`, "phone");
    const demoCustomers = await tx.select().from(t.customers).where(eq(t.customers.isDemo, true));
    const removableCustomers = demoCustomers.filter((c) => canRemoveDemoRow({
      hasUser: Boolean(c.userId), realOrders: realPhones.has(c.phone) ? 1 : 0,
    })).map((c) => c.id);
    if (removableCustomers.length)
      await tx.delete(t.customers).where(inArray(t.customers.id, removableCustomers));
    await tx.delete(t.reviews).where(eq(t.reviews.isDemo, true));
    // Size charts linked to real products/categories stay.
    const realProductIds = await idSet(sql`SELECT id FROM products WHERE is_demo = 0`, "id");
    const realCategoryIds = await idSet(sql`SELECT id FROM categories WHERE is_demo = 0`, "id");
    const demoCharts = await tx.select().from(t.sizeCharts).where(eq(t.sizeCharts.isDemo, true));
    const removableCharts = demoCharts.filter((c) => canRemoveDemoRow({
      realProducts: c.productId && realProductIds.has(c.productId) ? 1 : 0,
      realRows: c.categoryId && realCategoryIds.has(c.categoryId) ? 1 : 0,
    })).map((c) => c.id);
    if (removableCharts.length)
      await tx.delete(t.sizeCharts).where(inArray(t.sizeCharts.id, removableCharts));
    // Products referenced by real orders/wishlist/reviews/charts/media stay
    // (deleting would cascade real reviews/media away).
    const orderedProductIds = await idSet(sql`SELECT DISTINCT oi.product_id AS pid
      FROM order_items oi JOIN orders o ON o.id = oi.order_id
      WHERE o.is_demo = 0 AND oi.product_id IS NOT NULL`, "pid");
    const wishlistProductIds = await idSet(sql`SELECT DISTINCT product_id AS pid FROM wishlist_items`, "pid");
    const reviewedProductIds = await idSet(
      sql`SELECT DISTINCT product_id AS pid FROM reviews WHERE is_demo = 0`, "pid");
    const chartProductIds = await idSet(sql`SELECT DISTINCT product_id AS pid
      FROM size_charts WHERE is_demo = 0 AND product_id IS NOT NULL`, "pid");
    const mediaProductIds = await idSet(sql`SELECT DISTINCT product_id AS pid
      FROM media WHERE is_demo = 0 AND product_id IS NOT NULL`, "pid");
    const demoProducts = await tx.select({ id: t.products.id }).from(t.products)
      .where(eq(t.products.isDemo, true));
    const removableProducts = demoProducts.filter((p) => canRemoveDemoRow({
      realOrders: orderedProductIds.has(p.id) ? 1 : 0,
      realRows: [wishlistProductIds, reviewedProductIds, chartProductIds, mediaProductIds]
        .some((set) => set.has(p.id)) ? 1 : 0,
    })).map((p) => p.id);
    if (removableProducts.length)
      await tx.delete(t.products).where(inArray(t.products.id, removableProducts));
    // Orphan demo media (product gone or never attached).
    const remainingProductIds = await idSet(sql`SELECT id FROM products`, "id");
    const demoMedia = await tx.select().from(t.media).where(eq(t.media.isDemo, true));
    const removableMedia = demoMedia
      .filter((m) => !m.productId || !remainingProductIds.has(m.productId))
      .map((m) => m.id);
    if (removableMedia.length)
      await tx.delete(t.media).where(inArray(t.media.id, removableMedia));
    // Taxonomy referenced by remaining (real or kept) products stays.
    const usedCategoryIds = await idSet(sql`SELECT DISTINCT category_id AS pid
      FROM products WHERE is_demo = 0 AND category_id IS NOT NULL`, "pid");
    const usedBrandIds = await idSet(sql`SELECT DISTINCT brand_id AS pid
      FROM products WHERE is_demo = 0 AND brand_id IS NOT NULL`, "pid");
    const usedTagIds = await idSet(sql`SELECT DISTINCT pt.tag_id AS pid
      FROM product_tags pt JOIN products p ON p.id = pt.product_id WHERE p.is_demo = 0`, "pid");
    const realChildParentIds = await idSet(sql`SELECT DISTINCT parent_id AS pid
      FROM categories WHERE is_demo = 0 AND parent_id IS NOT NULL`, "pid");
    const demoCategories = await tx.select({ id: t.categories.id }).from(t.categories)
      .where(eq(t.categories.isDemo, true));
    const removableCategories = demoCategories.filter((c) => canRemoveDemoRow({
      realProducts: usedCategoryIds.has(c.id) ? 1 : 0,
      realRows: realChildParentIds.has(c.id) ? 1 : 0,
    })).map((c) => c.id);
    if (removableCategories.length)
      await tx.delete(t.categories).where(inArray(t.categories.id, removableCategories));
    const demoBrands = await tx.select({ id: t.brands.id }).from(t.brands)
      .where(eq(t.brands.isDemo, true));
    const removableBrands = demoBrands
      .filter((b) => canRemoveDemoRow({ realProducts: usedBrandIds.has(b.id) ? 1 : 0 }))
      .map((b) => b.id);
    if (removableBrands.length)
      await tx.delete(t.brands).where(inArray(t.brands.id, removableBrands));
    const demoTags = await tx.select({ id: t.tags.id }).from(t.tags)
      .where(eq(t.tags.isDemo, true));
    const removableTags = demoTags
      .filter((tag) => canRemoveDemoRow({ realProducts: usedTagIds.has(tag.id) ? 1 : 0 }))
      .map((tag) => tag.id);
    if (removableTags.length)
      await tx.delete(t.tags).where(inArray(t.tags.id, removableTags));
    // Coupons/gateways used by real orders (or redeemed) stay.
    const usedCouponCodes = await idSet(sql`SELECT DISTINCT coupon_code AS pid
      FROM orders WHERE is_demo = 0 AND coupon_code IS NOT NULL`, "pid");
    const demoCoupons = await tx.select().from(t.coupons).where(eq(t.coupons.isDemo, true));
    const removableCoupons = demoCoupons.filter((c) => canRemoveDemoRow({
      realOrders: usedCouponCodes.has(c.code) ? 1 : 0, usedCount: c.usedCount,
    })).map((c) => c.id);
    if (removableCoupons.length)
      await tx.delete(t.coupons).where(inArray(t.coupons.id, removableCoupons));
    const usedGatewayIds = await idSet(sql`SELECT DISTINCT manual_gateway_id AS pid
      FROM orders WHERE is_demo = 0 AND manual_gateway_id IS NOT NULL`, "pid");
    const demoGateways = await tx.select({ id: t.manualGateways.id }).from(t.manualGateways)
      .where(eq(t.manualGateways.isDemo, true));
    const removableGateways = demoGateways
      .filter((g) => canRemoveDemoRow({ realOrders: usedGatewayIds.has(g.id) ? 1 : 0 }))
      .map((g) => g.id);
    if (removableGateways.length)
      await tx.delete(t.manualGateways).where(inArray(t.manualGateways.id, removableGateways));
    // Demo library assets not referenced by any remaining row.
    const referencedUrls = await idSet(sql`SELECT url AS pid FROM media
      UNION SELECT image FROM categories WHERE image IS NOT NULL
      UNION SELECT image FROM content_blocks WHERE image IS NOT NULL
      UNION SELECT image FROM size_charts WHERE image IS NOT NULL`, "pid");
    const demoAssets = await tx.select().from(t.mediaAssets).where(eq(t.mediaAssets.isDemo, true));
    const removableAssets = demoAssets.filter((a) => !referencedUrls.has(a.url)).map((a) => a.id);
    if (removableAssets.length)
      await tx.delete(t.mediaAssets).where(inArray(t.mediaAssets.id, removableAssets));
    await tx.delete(t.contentBlocks).where(eq(t.contentBlocks.isDemo, true));
    await tx.delete(t.cmsPages).where(eq(t.cmsPages.isDemo, true));
    await tx.delete(t.deliveryZones).where(eq(t.deliveryZones.isDemo, true));
  });
  // Demo zones are gone: if no real zones remain in options mode the
  // previous merchant options are kept (never options: [] -> silent
  // DEFAULT_SHIPPING repricing) and the merchant is told clearly.
  const syncError = await syncShippingOptions().catch(() => null);
  const stripped = stripDemoBrand(await loadRawSetting<Record<string, unknown>>("theme"));
  if (stripped) await saveSetting("theme", stripped);
  if (syncError) fail("/admin/settings?tab=data", `Demo data removed. ${syncError}`);
  done("/admin/settings?tab=data");
}

/* ---------- Taxonomy ---------- */
export async function saveTaxonomy(f: FormData) {
  await guard(); const db = getDb(); const kind = str(f, "kind"); const id = str(f, "id") || randomUUID();
  const name = str(f, "name"); const slug = str(f, "slug") || slugify(name);
  if (kind === "category") {
    let parentId = str(f, "parentId") || null;
    if (parentId === id) parentId = null;
    if (parentId) {
      // Reject cycles: walking up from the chosen parent must not reach self.
      const all = await db.select({ id: t.categories.id, parentId: t.categories.parentId }).from(t.categories).limit(2000);
      const parentOf = new Map(all.map((c) => [c.id, c.parentId]));
      let cursor: string | null = parentId;
      const seen = new Set<string>();
      while (cursor && !seen.has(cursor)) {
        if (cursor === id) { parentId = null; break; }
        seen.add(cursor); cursor = parentOf.get(cursor) ?? null;
      }
    }
    const v = { name, slug, parentId, image: sanitizeImageUrl(str(f, "image")) || null, sortOrder: num(f, "sortOrder"), updatedAt: now(), isDemo: false };
    const ex = await db.select().from(t.categories).where(eq(t.categories.id, id)).limit(1);
    if (ex.length) await db.update(t.categories).set(v).where(eq(t.categories.id, id));
    else await db.insert(t.categories).values({ id, ...v, createdAt: now() });
  } else if (kind === "brand") {
    const ex = await db.select().from(t.brands).where(eq(t.brands.id, id)).limit(1);
    if (ex.length) await db.update(t.brands).set({ name, slug, updatedAt: now(), isDemo: false }).where(eq(t.brands.id, id));
    else await db.insert(t.brands).values({ id, name, slug, createdAt: now(), updatedAt: now() });
  } else {
    const ex = await db.select().from(t.tags).where(eq(t.tags.id, id)).limit(1);
    if (ex.length) await db.update(t.tags).set({ name, slug, updatedAt: now(), isDemo: false }).where(eq(t.tags.id, id));
    else await db.insert(t.tags).values({ id, name, slug, createdAt: now(), updatedAt: now() });
  }
  await refreshAllSearchText().catch(() => {});
  done("/admin/taxonomy");
}
export async function deleteTaxonomy(f: FormData) {
  await guard(); const db = getDb(); const kind = str(f, "kind"); const id = str(f, "id");
  await db.transaction(async (tx) => {
    if (kind === "category") {
      // Sub-categories become top level instead of pointing at a deleted parent.
      await tx.update(t.categories).set({ parentId: null, updatedAt: now() }).where(eq(t.categories.parentId, id));
      await tx.delete(t.categories).where(eq(t.categories.id, id));
    }
    else if (kind === "brand") await tx.delete(t.brands).where(eq(t.brands.id, id));
    else await tx.delete(t.tags).where(eq(t.tags.id, id));
  });
  // Deleted taxonomy names must leave product search_text (denorm drift).
  await refreshAllSearchText().catch(() => {});
  done("/admin/taxonomy");
}

/* ---------- Orders ---------- */
export async function updateOrderStatus(f: FormData) {
  const actor = await guard("staff");
  const allowUnpaidManual = f.get("allowUnpaidManual") === "on";
  const result = await transitionOrder(str(f, "number"), str(f, "status"), {
    source: "admin",
    actorRole: (actor as { role?: string }).role,
    allowUnpaidManual,
  });
  if (!result.ok) fail(`/admin/orders/${str(f, "number")}`, result.error);
  await auditLog(actorOf(actor), "order.status", str(f, "number"),
    `-> ${str(f, "status")}${allowUnpaidManual ? " (unpaid-manual override)" : ""}`);
  done(`/admin/orders/${str(f, "number")}`);
}
export async function verifyManualPayment(f: FormData) {
  const actor = await guard(); // manager+, audited (role matrix)
  // Money decision: re-authentication required (step-up password or a
  // freshly signed-in session) — a stolen old session cannot approve.
  const stepUp = await requireRecentAuth(actor, f);
  if (!stepUp.ok) fail(`/admin/orders/${str(f, "number")}`, stepUp.error);
  // Connected mode: verification happens in EcoMate and syncs back — the
  // local buttons are hidden, and the action refuses as a second line.
  if (await loadRawSetting<boolean>("ecomate_connected")) {
    fail(`/admin/orders/${str(f, "number")}`, "verify-in-ecomate");
  }
  const decision = str(f, "decision");
  if (decision !== "approve" && decision !== "reject")
    fail(`/admin/orders/${str(f, "number")}`, "Invalid payment decision.");
  const result = await applyPaymentVerdict(
    str(f, "number"), decision === "approve" ? "paid" : "rejected", "admin");
  if (!result.ok) fail(`/admin/orders/${str(f, "number")}`, result.error);
  await auditLog(actorOf(actor), "payment.verify", str(f, "number"), decision);
  done(`/admin/orders/${str(f, "number")}`);
}

/** Courier details + customer-facing status note from order detail.
 *  Same-status transition so courier/note writes share the transition
 *  service (outbox sync to EcoMate included). */
export async function saveOrderCourierNote(f: FormData) {
  const actor = await guard("staff");
  const number = str(f, "number");
  const rows = await getDb().select({ status: t.orders.status }).from(t.orders)
    .where(eq(t.orders.number, number)).limit(1);
  if (!rows[0]) fail(`/admin/orders/${number}`, "Order not found.");
  const trackingUrl = str(f, "courierTrackingUrl");
  if (trackingUrl && !/^https:\/\/[^\s]+$/i.test(trackingUrl))
    fail(`/admin/orders/${number}`, "Courier tracking link must be a full https:// address.");
  const result = await transitionOrder(number, rows[0]!.status, {
    source: "admin",
    courier: {
      name: str(f, "courierName").slice(0, 128) || null,
      trackingId: str(f, "courierTrackingId").slice(0, 128) || null,
      trackingUrl: trackingUrl.slice(0, 512) || null,
    },
    note: str(f, "statusNote").slice(0, 500) || null,
  });
  if (!result.ok) fail(`/admin/orders/${number}`, result.error);
  await auditLog(actorOf(actor), "order.courier", number,
    [str(f, "courierName"), str(f, "courierTrackingId")].filter(Boolean).join(" ") || "courier/note updated");
  done(`/admin/orders/${number}`);
}

/** COD cash collected / refund-due settled, from order detail (manager+,
 *  step-up like manual verification). Manual advance payments keep using
 *  verifyManualPayment; EcoMate-connected stores do this in EcoMate. */
export async function settleOrderPayment(f: FormData) {
  const actor = await guard();
  const number = str(f, "number");
  const stepUp = await requireRecentAuth(actor, f);
  if (!stepUp.ok) fail(`/admin/orders/${number}`, stepUp.error);
  if (await loadRawSetting<boolean>("ecomate_connected"))
    fail(`/admin/orders/${number}`, "verify-in-ecomate");
  const decision = str(f, "decision");
  const rows = await getDb().select().from(t.orders).where(eq(t.orders.number, number)).limit(1);
  const o = rows[0];
  if (!o) fail(`/admin/orders/${number}`, "Order not found.");
  // Status-aware decision: a cancelled/returned/refunded order can never
  // settle to paid (refund_due close-out excepted) — see order-status.ts.
  const next = settlePaymentDecision(o!.status, o!.paymentMethod, o!.paymentStatus, decision);
  if (!next) fail(`/admin/orders/${number}`, "That payment action is not available for this order.");
  // Conditional update on the exact state just checked: a concurrent
  // cancel/verify between read and write must not be overwritten.
  const [res] = await getDb().update(t.orders)
    .set({ paymentStatus: next!, paymentVerifiedAt: o!.paymentVerifiedAt ?? now(), updatedAt: now() })
    .where(and(
      eq(t.orders.number, number),
      eq(t.orders.status, o!.status),
      eq(t.orders.paymentMethod, o!.paymentMethod),
      eq(t.orders.paymentStatus, o!.paymentStatus),
    ));
  if (Number((res as unknown as { affectedRows?: number }).affectedRows ?? 0) === 0)
    fail(`/admin/orders/${number}`, "This order changed just now. Refresh and try again.");
  await auditLog(actorOf(actor), "payment.settle", number, next!);
  done(`/admin/orders/${number}`);
}

/* ---------- Customers / blocked ---------- */
export async function saveBlocked(f: FormData) {
  await guard();
  const rawPhone = str(f, "phone");
  if (rawPhone && !isValidBdPhone(rawPhone))
    fail("/admin/customers", "Enter a valid mobile number, e.g. 01712345678");
  if (!rawPhone && !str(f, "ip"))
    fail("/admin/customers", "Enter a phone number or an IP address to block.");
  await getDb().insert(t.blockedContacts).values({
    id: randomUUID(),
    phone: rawPhone ? normalizePhone(rawPhone) : null,
    ip: str(f, "ip") || null,
    reason: str(f, "reason") || null, createdAt: now(),
  });
  done("/admin/customers");
}
export async function deleteBlocked(f: FormData) {
  await guard(); await getDb().delete(t.blockedContacts).where(eq(t.blockedContacts.id, str(f, "id"))); done("/admin/customers");
}

/* ---------- Content ---------- */
export async function saveCmsPage(f: FormData) {
  await guard(); const db = getDb(); const id = str(f, "id") || randomUUID();
  const v = { title: str(f, "title"), slug: slugify(str(f, "slug") || str(f, "title")), body: str(f, "body"),
    status: str(f, "status") === "draft" ? "draft" : "published", seoTitle: str(f, "seoTitle") || null, seoDescription: str(f, "seoDescription") || null, updatedAt: now(), isDemo: false };
  const ex = await db.select().from(t.cmsPages).where(eq(t.cmsPages.id, id)).limit(1);
  if (ex.length) await db.update(t.cmsPages).set(v).where(eq(t.cmsPages.id, id));
  else await db.insert(t.cmsPages).values({ id, ...v, createdAt: now() });
  done("/admin/content");
}
export async function deleteCmsPage(f: FormData) {
  await guard(); await getDb().delete(t.cmsPages).where(eq(t.cmsPages.id, str(f, "id"))); done("/admin/content");
}
export async function saveContentBlock(f: FormData) {
  const actor = await guard(); const db = getDb(); const id = str(f, "id") || randomUUID();
  let image = str(f, "image") || null;
  const file = f.get("imageFile");
  if (file instanceof File && file.size > 0) {
    image = await storeUpload(file);
    await registerUploadedAsset(image, file, actor.id);
  }
  const blockType = ["hero", "section", "testimonial", "location", "banner"].includes(str(f, "type"))
    ? str(f, "type") : "section";
  // Relative links (/shop, bare "shop") are accepted; invalid links fail
  // loudly instead of being silently dropped to null.
  const link = normalizeContentLink(str(f, "link"));
  if (link.error) fail("/admin/content", link.error);
  const v = { type: blockType, title: str(f, "title").slice(0, 255), body: str(f, "body").slice(0, 5000) || null,
    image: image ? sanitizeImageUrl(image) || null : null,
    link: link.value, sortOrder: num(f, "sortOrder"), active: f.get("active") === "on", updatedAt: now(), isDemo: false };
  const ex = await db.select().from(t.contentBlocks).where(eq(t.contentBlocks.id, id)).limit(1);
  if (ex.length) await db.update(t.contentBlocks).set(v).where(eq(t.contentBlocks.id, id));
  else await db.insert(t.contentBlocks).values({ id, ...v, createdAt: now() });
  done("/admin/content");
}
export async function deleteContentBlock(f: FormData) {
  await guard(); await getDb().delete(t.contentBlocks).where(eq(t.contentBlocks.id, str(f, "id"))); done("/admin/content");
}
/** Site copy (Admin → Content → Site copy): one JSON settings value.
 *  Only registry fields are written, each length-capped; an emptied field
 *  is stored as "" so the element stays hidden (defaults never refill it). */
export async function saveSiteContent(f: FormData) {
  const actor = await guard();
  const content = {} as SiteContent;
  for (const field of SITE_CONTENT_FIELDS) {
    content[field.key] = str(f, field.key).slice(0, field.maxLength);
  }
  if (content.announcementLink) {
    const link = normalizeContentLink(content.announcementLink);
    if (link.error) fail("/admin/content", `Announcement link: ${link.error}`);
    content.announcementLink = link.value ?? "";
  }
  await saveSetting("site_content", content);
  await auditLog(actorOf(actor), "content.site_copy", undefined, "site copy saved");
  done("/admin/content");
}

/* ---------- Marketing ---------- */
export async function saveCoupon(f: FormData) {
  const actor = await guard(); const db = getDb(); const id = str(f, "id") || randomUUID();
  const ex = await db.select().from(t.coupons).where(eq(t.coupons.id, id)).limit(1);
  const prev = ex[0];
  // Only fields PRESENT in the form are written — editing one field (e.g.
  // toggling Active) never wipes min/max/usage/dates set elsewhere.
  const dateField = (k: string, fallback: Date | null) => {
    if (!f.has(k)) return fallback;
    const raw = str(f, k);
    return raw ? parseDhakaDateTimeLocal(raw) : null; // datetime-local = Dhaka wall time
  };
  const v = {
    code: str(f, "code").toUpperCase(),
    type: f.has("type") ? str(f, "type") : (prev?.type ?? "percent"),
    value: f.has("value")
      ? ((f.has("type") ? str(f, "type") : prev?.type) === "fixed" ? taka(f, "value") : num(f, "value"))
      : (prev?.value ?? 0),
    minSubtotal: f.has("minSubtotal") ? taka(f, "minSubtotal") : (prev?.minSubtotal ?? 0),
    maxDiscount: f.has("maxDiscount")
      ? (str(f, "maxDiscount") ? taka(f, "maxDiscount") : null) : (prev?.maxDiscount ?? null),
    active: f.has("active") || f.has("code") ? f.get("active") === "on" : (prev?.active ?? true),
    startsAt: dateField("startsAt", prev?.startsAt ?? null),
    endsAt: dateField("endsAt", prev?.endsAt ?? null),
    usageLimit: f.has("usageLimit")
      ? (str(f, "usageLimit") ? num(f, "usageLimit") : null) : (prev?.usageLimit ?? null),
    updatedAt: now(), isDemo: false,
  };
  const invalid = validateCouponRule(v);
  if (invalid) fail("/admin/marketing", invalid);
  if (prev) await db.update(t.coupons).set(v).where(eq(t.coupons.id, id));
  else await db.insert(t.coupons).values({ id, ...v, createdAt: now() });
  await auditLog(actorOf(actor), "coupon.save", v.code, `${v.type} ${v.value} active=${v.active}`);
  done("/admin/marketing");
}
export async function deleteCoupon(f: FormData) {
  const actor = await guard();
  await getDb().delete(t.coupons).where(eq(t.coupons.id, str(f, "id")));
  await auditLog(actorOf(actor), "coupon.delete", str(f, "id"));
  done("/admin/marketing");
}
export async function moderateReview(f: FormData) {
  const actor = await guard("staff");
  const decision = str(f, "decision");
  if (!["approved", "rejected", "pending"].includes(decision))
    fail("/admin/marketing", "Invalid review decision.");
  await getDb().update(t.reviews).set({ status: decision, updatedAt: now() }).where(eq(t.reviews.id, str(f, "id")));
  // Moderation syncs to EcoMate (versioned review.created payload).
  const { enqueueReviewCreated } = await import("@/bridge/outbound");
  await enqueueReviewCreated(str(f, "id")).catch(() => false);
  await auditLog(actorOf(actor), "review.moderate", str(f, "id"), decision);
  done("/admin/marketing");
}
export async function saveSizeChart(f: FormData) {
  await guard(); const db = getDb(); const id = str(f, "id") || randomUUID();
  const rows = str(f, "rows").slice(0, 20000).split("\n").slice(0, 100).map((l) => l.split(",").slice(0, 20).map((c) => c.trim().slice(0, 64))).filter((r) => r.some(Boolean));
  const v = { title: str(f, "title"), categoryId: str(f, "categoryId") || null, productId: str(f, "productId") || null, image: sanitizeImageUrl(str(f, "image")) || null, rows, updatedAt: now(), isDemo: false };
  const ex = await db.select().from(t.sizeCharts).where(eq(t.sizeCharts.id, id)).limit(1);
  if (ex.length) await db.update(t.sizeCharts).set(v).where(eq(t.sizeCharts.id, id));
  else await db.insert(t.sizeCharts).values({ id, ...v, createdAt: now() });
  done("/admin/marketing");
}
export async function deleteSizeChart(f: FormData) {
  await guard(); await getDb().delete(t.sizeCharts).where(eq(t.sizeCharts.id, str(f, "id"))); done("/admin/marketing");
}

/* ---------- Delivery / payment config ---------- */
export async function saveDeliveryZone(f: FormData) {
  await guard(); const db = getDb(); const id = str(f, "id") || randomUUID();
  const etaMin = num(f, "etaMin"), etaMax = num(f, "etaMax");
  if (!str(f, "name")) fail("/admin/settings?tab=delivery", "Delivery zone name is required.");
  if (taka(f, "charge") < 0 || taka(f, "freeMin") < 0)
    fail("/admin/settings?tab=delivery", "Delivery charge and free-delivery threshold cannot be negative.");
  if (etaMin < 0 || etaMax < 0 || (etaMax > 0 && etaMin > etaMax))
    fail("/admin/settings?tab=delivery", "Delivery ETA range is invalid.");
  const v = { name: str(f, "name"), charge: taka(f, "charge"), sortOrder: num(f, "sortOrder"), updatedAt: now(), isDemo: false,
    etaMin: etaMax > 0 ? Math.min(etaMin, etaMax) : null, etaMax: etaMax > 0 ? etaMax : null,
    etaUnit: etaMax > 0 ? (str(f, "etaUnit") === "hours" ? "hours" : "days") : null,
    freeMin: taka(f, "freeMin") };
  const ex = await db.select().from(t.deliveryZones).where(eq(t.deliveryZones.id, id)).limit(1);
  if (ex.length) await db.update(t.deliveryZones).set(v).where(eq(t.deliveryZones.id, id));
  else await db.insert(t.deliveryZones).values({ id, ...v, createdAt: now() });
  const syncError = await syncShippingOptions();
  if (syncError) fail("/admin/settings?tab=delivery", syncError);
  done("/admin/settings?tab=delivery");
}
export async function deleteDeliveryZone(f: FormData) {
  await guard();
  const id = str(f, "id");
  // Deleting the last real zone in options mode would leave no delivery
  // options: refuse with a clear error instead of storing options: []
  // (which silently repriced via DEFAULT_SHIPPING at load).
  const zones = await getDb().select().from(t.deliveryZones);
  const remaining = zones.filter((z) => !z.isDemo && z.id !== id);
  const prev = await loadRawSetting<Record<string, unknown>>("shipping");
  const target = zones.find((z) => z.id === id);
  if (target && !target.isDemo && remaining.length === 0 && prev?.mode === "options")
    fail("/admin/settings?tab=delivery",
      "This is your last delivery zone. Add another zone or switch delivery mode to auto-by-district before deleting it, so checkout never loses its delivery options.");
  await getDb().delete(t.deliveryZones).where(eq(t.deliveryZones.id, id));
  const syncError = await syncShippingOptions();
  if (syncError) fail("/admin/settings?tab=delivery", syncError);
  done("/admin/settings?tab=delivery");
}
/** Keep shipping.options in step with delivery_zones (label/charge/ETA/free)
 *  so storefront delivery info follows zone edits immediately. Returns a
 *  merchant-facing error when the previous config was kept instead —
 *  empty/invalid options are never stored (silent-repricing guard). */
async function syncShippingOptions(): Promise<string | null> {
  const zones = (await getDb().select().from(t.deliveryZones)).filter((z) => !z.isDemo);
  const prev = await loadRawSetting<Record<string, unknown>>("shipping");
  if (!prev) return null;
  const merged = withDeliveryZoneOptions(prev, zones.map(zoneOption));
  if (!merged.ok) return merged.error;
  await saveSetting("shipping", merged.config);
  return null;
}
function zoneOption(z: typeof t.deliveryZones.$inferSelect): ShippingOption {
  return { id: z.id, label: z.name, charge: z.charge,
    ...(z.etaMax ? { eta: { min: z.etaMin ?? z.etaMax, max: z.etaMax, unit: z.etaUnit === "hours" ? "hours" : "days" } } : {}),
    ...(z.freeMin > 0 ? { freeMin: z.freeMin } : {}) };
}
export async function saveManualGateway(f: FormData) {
  // Owner-only + step-up (audit H2, like SMTP/storage): this is the
  // account number customers send money to — a stolen session alone must
  // not redirect payments to another account.
  const actor = await guard("owner");
  const stepUp = await verifyStepUp(actorOf(actor), str(f, "stepUpPassword"));
  if (!stepUp.ok) fail("/admin/settings?tab=payment", stepUp.error);
  const db = getDb(); const id = str(f, "id") || randomUUID();
  // bKash/Nagad account numbers are BD mobiles: store national form
  // however typed; bank account numbers pass through untouched.
  const rawAccount = str(f, "accountNumber");
  const v = { name: str(f, "name"), accountNumber: isValidBdPhone(rawAccount) ? formatBdPhoneNational(rawAccount) : rawAccount, accountType: str(f, "accountType") || null,
    instructions: str(f, "instructions") || null, enabled: f.get("enabled") === "on", sortOrder: num(f, "sortOrder"), updatedAt: now(), isDemo: false };
  if (!v.name || !v.accountNumber)
    fail("/admin/settings?tab=payment", "Gateway name and account number are required.");
  if (v.enabled && isFakeGatewayAccount(v.accountNumber))
    fail("/admin/settings?tab=payment", "Enter your real account number before enabling this gateway — the demo placeholder cannot take payments.");
  const ex = await db.select().from(t.manualGateways).where(eq(t.manualGateways.id, id)).limit(1);
  if (ex.length) await db.update(t.manualGateways).set(v).where(eq(t.manualGateways.id, id));
  else await db.insert(t.manualGateways).values({ id, ...v, createdAt: now() });
  await auditLog(actorOf(actor), "gateway.save", v.name,
    `account ${v.accountNumber.slice(0, 4)}•••• enabled=${v.enabled}`);
  done("/admin/settings?tab=payment");
}
export async function deleteManualGateway(f: FormData) {
  const actor = await guard("owner");
  const stepUp = await verifyStepUp(actorOf(actor), str(f, "stepUpPassword"));
  if (!stepUp.ok) fail("/admin/settings?tab=payment", stepUp.error);
  await getDb().delete(t.manualGateways).where(eq(t.manualGateways.id, str(f, "id")));
  await auditLog(actorOf(actor), "gateway.delete", str(f, "id"));
  done("/admin/settings?tab=payment");
}

/* ---------- Settings ---------- */
export async function saveStoreSettings(f: FormData) {
  const actor = await guard("owner");
  for (const k of ["metaPixelId", "tiktokPixelId", "ga4Id"] as const) {
    if (!validTrackingId(k, str(f, k)))
      fail("/admin/settings?tab=store", `${k} is not a valid ${k === "metaPixelId" ? "Meta Pixel ID (digits only)" : k === "ga4Id" ? "GA4 ID (G-…)" : "TikTok Pixel ID"}.`);
  }
  await saveSetting("store_name", str(f, "storeName"));
  await saveSetting("store_email", str(f, "storeEmail"));
  await saveSetting("store_phone", str(f, "storePhone") ? normalizePhone(str(f, "storePhone")) : "");
  await saveSetting("store_address", str(f, "storeAddress"));
  await saveSetting("currency", { code: str(f, "currencyCode") || "BDT", symbol: str(f, "currencySymbol") || "৳" });
  await saveSetting("cod_enabled", f.get("codEnabled") === "on");
  await saveSetting("trust_claims", { exchange: f.get("trustExchange") === "on", inspect: f.get("trustInspect") === "on", delivery: f.get("trustDelivery") === "on" });
  await saveSetting("seo", { title: str(f, "seoTitle"), description: str(f, "seoDescription") });
  const socialUrl = (v: string) => (/^https?:\/\/[^\s]+$/i.test(v.trim()) ? v.trim() : "");
  await saveSetting("social", {
    facebook: socialUrl(str(f, "facebookUrl")), instagram: socialUrl(str(f, "instagramUrl")),
    tiktok: socialUrl(str(f, "tiktokUrl")), youtube: socialUrl(str(f, "youtubeUrl")),
  });
  await saveSetting("order_prefix", (() => { const p = str(f, "orderPrefix").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4); return p === "NONE" ? "" : p; })());
  await saveSetting("opening_hours", str(f, "openingHours").slice(0, 200));
  await saveSetting("tracking", { metaPixelId: str(f, "metaPixelId"), tiktokPixelId: str(f, "tiktokPixelId"), ga4Id: str(f, "ga4Id") });
  await auditLog(actorOf(actor), "settings.store", undefined, "store/tracking settings saved");
  done("/admin/settings?tab=store");
}
export async function saveThemeSettings(f: FormData) {
  const actor = await guard("owner");
  // Wide logo + square icon/favicon, each with an optional dark variant
  // (empty dark = light asset in both modes). Upload wins over library pick.
  const asset = async (field: string) => {
    let url = sanitizeImageUrl(str(f, field));
    const file = f.get(`${field}File`);
    if (file instanceof File && file.size > 0) {
      url = await storeUpload(file);
      await registerUploadedAsset(url, file, actor.id);
    }
    return url;
  };
  const logo = await asset("logo");
  const logoDark = await asset("logoDark");
  const favicon = await asset("favicon");
  const faviconDark = await asset("faviconDark");
  await saveSetting("theme", {
    brandColor: str(f, "brandColor") || "#111111", accentColor: str(f, "accentColor") || "#b91c1c",
    mode: str(f, "mode") || "system", productImageRatio: str(f, "productImageRatio") || "3 / 4",
    font: normalizeFont(str(f, "font")), logo, logoDark, favicon, faviconDark,
    logoMode: normalizeLogoMode(str(f, "logoMode"), { logo, favicon }),
  });
  done("/admin/settings?tab=theme");
}
export async function saveShippingSettings(f: FormData) {
  await guard("owner");
  const failDelivery: (error: string) => never = (error) =>
    fail("/admin/settings?tab=delivery", error);
  // Fail loud on save: unknown/duplicate district, missing or negative
  // charge — never silently drop a row into a different delivery price.
  const parsed = parseDistrictChargesStrict(
    f.getAll("districtName").map(String), f.getAll("districtCharge").map(String),
    DISTRICTS, str(f, "districtCharges"),
  );
  if (!parsed.ok) failDelivery(parsed.error);
  const districtCharges = parsed.charges;
  const zones = (await getDb().select().from(t.deliveryZones)).filter((z) => !z.isDemo);
  const names = f.getAll("districtName").map(String);
  const canonicalOf = (name: string) =>
    DISTRICTS.find((d) => d.toLowerCase() === name.trim().toLowerCase());
  const districtEtas: Record<string, unknown> = {}, districtFreeMins: Record<string, number> = {}, districtLabels: Record<string, string> = {};
  names.forEach((name, i) => {
    const d = canonicalOf(name); if (!d || !(d in districtCharges)) return;
    const etaMaxRaw = String(f.getAll("districtEtaMax")[i] ?? "").trim();
    const etaMinRaw = String(f.getAll("districtEtaMin")[i] ?? "").trim();
    const etaMax = Number(etaMaxRaw) || 0;
    const etaMin = Number(etaMinRaw) || 0;
    if ((etaMaxRaw && (!Number.isFinite(Number(etaMaxRaw)) || etaMax < 0)) ||
        (etaMinRaw && (!Number.isFinite(Number(etaMinRaw)) || etaMin < 0)) ||
        (etaMax > 0 && etaMin > etaMax))
      failDelivery(`Delivery ETA for ${d} is invalid.`);
    if (etaMax > 0) districtEtas[d] = { min: Math.min(etaMin || etaMax, etaMax), max: etaMax,
      unit: String(f.getAll("districtEtaUnit")[i]) === "hours" ? "hours" : "days" };
    const freeRaw = String(f.getAll("districtFreeMin")[i] ?? "").trim();
    const free = takaToPoisha(freeRaw);
    if (freeRaw && (!Number.isFinite(Number(freeRaw)) || free < 0))
      failDelivery(`Free-delivery threshold for ${d} cannot be negative.`);
    if (free > 0) districtFreeMins[d] = free;
    const label = String(f.getAll("districtLabel")[i] ?? "").trim();
    if (label) districtLabels[d] = label.slice(0, 128);
  });
  const mode = str(f, "mode") || "auto_district";
  if (mode !== "options" && mode !== "auto_district")
    failDelivery("Delivery mode must be options or auto-district.");
  if (taka(f, "defaultCharge") < 0 || taka(f, "freeDeliveryMin") < 0)
    failDelivery("Default delivery charge and free-delivery threshold cannot be negative.");
  const defEtaMax = num(f, "defaultEtaMax");
  if (defEtaMax < 0 || num(f, "defaultEtaMin") < 0 ||
      (defEtaMax > 0 && num(f, "defaultEtaMin") > defEtaMax))
    failDelivery("Default delivery ETA range is invalid.");
  // Never store options: [] (silent-repricing guard): in options mode an
  // empty zone list is a clear validation error below; in auto-district
  // mode the merchant's previous options are kept for a later switch.
  const prevShipping = await loadRawSetting<Record<string, unknown>>("shipping");
  const prevOptions = Array.isArray(prevShipping?.options) && prevShipping.options.length > 0
    ? prevShipping.options : DEFAULT_SHIPPING.options;
  const zoneOptions = zones.map(zoneOption);
  const candidate = {
    mode,
    options: zoneOptions.length > 0 ? zoneOptions : mode === "options" ? [] : prevOptions,
    districtCharges, districtEtas, districtFreeMins, districtLabels,
    defaultCharge: taka(f, "defaultCharge"), freeDeliveryMin: taka(f, "freeDeliveryMin"),
    defaultEta: defEtaMax > 0 ? { min: Math.min(num(f, "defaultEtaMin") || defEtaMax, defEtaMax), max: defEtaMax,
      unit: str(f, "defaultEtaUnit") === "hours" ? "hours" : "days" } : { min: 2, max: 4, unit: "days" },
    otherAreaLabel: str(f, "otherAreaLabel") || "Other areas",
    districtEnabled: f.get("districtEnabled") === "on", districtRequired: f.get("districtRequired") === "on",
    thanaEnabled: f.get("thanaEnabled") === "on", thanaRequired: f.get("thanaRequired") === "on",
  };
  const validated = validateShippingConfigDetailed(candidate, { knownDistricts: DISTRICTS });
  if (!validated.ok) failDelivery(validated.error);
  await saveSetting("shipping", validated.config);
  try { await saveSetting("checkout_field_order", normalizeCheckoutFieldOrder(JSON.parse(str(f, "checkoutFieldOrder") || "[]"))); } catch { /* keep previous */ }
  done("/admin/settings?tab=delivery");
}
export async function saveStorageSettings(f: FormData) {
  const actor = await guard("owner");
  const stepUp = await verifyStepUp(actorOf(actor), str(f, "stepUpPassword"));
  if (!stepUp.ok) fail("/admin/settings?tab=storage", stepUp.error);
  const prev = (await loadRawSetting<StorageConfig>("storage")) ?? { driver: "local" as const };
  const secret = str(f, "secretAccessKey");
  const driver = str(f, "driver") === "r2" ? "r2" : "local";
  // R2 fields are disabled in the form while driver=local (not submitted) —
  // keep previously saved values instead of blanking them.
  const cfg: StorageConfig = {
    driver,
    endpoint: driver === "r2" ? str(f, "endpoint") : (prev.endpoint ?? ""),
    bucket: driver === "r2" ? str(f, "bucket") : (prev.bucket ?? ""),
    accessKeyId: driver === "r2" ? str(f, "accessKeyId") : (prev.accessKeyId ?? ""),
    publicUrl: driver === "r2" ? str(f, "publicUrl") : (prev.publicUrl ?? ""),
    secretAccessKeyEnc: secret ? encryptSecret(secret) : prev.secretAccessKeyEnc,
  };
  // Fail loud (audit O4/M8): R2 needs https endpoint + https public URL;
  // a broken config is tested BEFORE it becomes live, never silently
  // switched to local disk at upload time.
  if (cfg.driver === "r2") {
    const httpsOk = (v?: string) => { try { return new URL(v ?? "").protocol === "https:"; } catch { return false; } };
    if (!httpsOk(cfg.endpoint))
      fail("/admin/settings?tab=storage", "R2 endpoint must be an https:// URL.");
    if (!cfg.publicUrl || !httpsOk(cfg.publicUrl))
      fail("/admin/settings?tab=storage", "R2 public URL is required and must be https:// (uploaded images are served from it).");
    if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKeyEnc)
      fail("/admin/settings?tab=storage", "R2 bucket, access key and secret are required.");
  }
  const result = await testStorage(cfg);
  if (cfg.driver === "r2" && !result.ok) {
    revalidatePath("/admin/settings");
    redirect(`/admin/settings?tab=storage&storage=fail&msg=${encodeURIComponent(result.message + " Settings were NOT saved.")}`);
  }
  await saveSetting("storage", cfg);
  await auditLog(actorOf(actor), "settings.storage", cfg.driver, result.message);
  revalidatePath("/admin/settings");
  redirect(`/admin/settings?tab=storage&storage=${result.ok ? "ok" : "fail"}&msg=${encodeURIComponent(result.message)}`);
}
export async function saveSmtpSettings(f: FormData) {
  const actor = await guard("owner");
  const stepUp = await verifyStepUp(actorOf(actor), str(f, "stepUpPassword"));
  if (!stepUp.ok) fail("/admin/settings?tab=email", stepUp.error);
  const port = num(f, "port", 587);
  if (port < 1 || port > 65535) fail("/admin/settings?tab=email", "SMTP port must be 1-65535.");
  const prev = (await loadRawSetting<SmtpConfig>("smtp")) ?? { host: "", port: 587, user: "", from: "", secure: false };
  const pass = str(f, "password");
  await saveSetting("smtp", {
    host: str(f, "host").slice(0, 255), port, user: str(f, "user").slice(0, 255), from: str(f, "from").slice(0, 255),
    secure: f.get("secure") === "on", passEnc: pass ? encryptSecret(pass) : prev.passEnc,
  } satisfies SmtpConfig);
  await auditLog(actorOf(actor), "settings.smtp", str(f, "host"), `port ${port} secure=${f.get("secure") === "on"}`);
  done("/admin/settings?tab=email");
}
export async function sendTestEmail(f: FormData) {
  const actor = await guard("owner");
  // Rate-limited (DB-backed): a test-email button must not become a spam
  // relay through the store SMTP account. Per owner + per recipient.
  const { rateLimitDb } = await import("@/server/rate-limit");
  const to = (str(f, "to") || "").toLowerCase();
  if (to && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))
    redirect(`/admin/settings?tab=email&smtp=fail&msg=${encodeURIComponent("Enter a valid test recipient email.")}`);
  if (!(await rateLimitDb("test-email", actor.id, 5, 60 * 60 * 1000)) ||
      (to && !(await rateLimitDb("test-email-to", to, 3, 60 * 60 * 1000))))
    redirect(`/admin/settings?tab=email&smtp=fail&msg=${encodeURIComponent("Too many test emails. Wait a while and try again.")}`);
  const cfg = await loadRawSetting<SmtpConfig>("smtp");
  await auditLog(actorOf(actor), "settings.smtp-test", to || cfg?.user || undefined);
  const result = await sendStoreEmail({
    to: to || cfg?.user || "",
    subject: "SMTP test",
    text: "Your store SMTP settings work.",
  });
  const ok = result.sent;
  const msg = result.sent
    ? "Test email sent."
    : result.reason === "unconfigured"
      ? "SMTP is not configured."
      : "Test email failed. Check host, port and credentials.";
  redirect(`/admin/settings?tab=email&smtp=${ok ? "ok" : "fail"}&msg=${encodeURIComponent(msg)}`);
}

/* ---------- Users ---------- */
export async function createStaff(f: FormData) {
  const actor = await guard("owner");
  const stepUp = await verifyStepUp(actorOf(actor), str(f, "stepUpPassword"));
  if (!stepUp.ok) fail("/admin/users", stepUp.error);
  const { getAuth } = await import("@/server/auth/auth");
  const email = str(f, "email").toLowerCase();
  const role = str(f, "role") || "staff";
  if (!["owner", "manager", "staff"].includes(role)) fail("/admin/users", "Invalid role.");
  if (!str(f, "name") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    fail("/admin/users", "Enter a name and a valid email.");
  if (str(f, "password").length < 10)
    fail("/admin/users", "Temporary password must be at least 10 characters.");
  const existing = await getDb().select({ id: t.user.id }).from(t.user)
    .where(eq(t.user.email, email)).limit(1);
  if (existing.length) fail("/admin/users", "That email already has an account.");
  try {
    await getAuth().api.signUpEmail({ body: { name: str(f, "name"), email, password: str(f, "password") } });
  } catch {
    fail("/admin/users", "Could not create the staff account. The email may already be registered.");
  }
  await getDb().update(t.user).set({ role, updatedAt: now() }).where(eq(t.user.email, email));
  await auditLog(actorOf(actor), "staff.create", email, `role=${role}`);
  done("/admin/users");
}
export async function updateStaff(f: FormData) {
  const actor = await guard("owner");
  // Role changes/deactivation: owner-only AND re-authentication (step-up
  // password or freshly signed-in session).
  const stepUp = await requireRecentAuth(actor, f);
  if (!stepUp.ok) fail("/admin/users", stepUp.error);
  const id = str(f, "id");
  const deactivate = str(f, "action") === "deactivate";
  const newRole = deactivate ? "customer" : str(f, "role");
  if (!["owner", "manager", "staff", "customer"].includes(newRole)) fail("/admin/users", "role");
  // Never remove the last owner — setup would re-open. Atomic: owner rows
  // are locked FOR UPDATE inside the transaction, so two concurrent
  // demotions cannot both pass the count check and leave zero owners.
  const blocked = await getDb().transaction(async (tx) => {
    const [rows] = await tx.execute(
      sql`SELECT id, role FROM user WHERE role = 'owner' OR id = ${id} FOR UPDATE`);
    const locked = rows as unknown as { id: string; role: string }[];
    const target = locked.find((r) => String(r.id) === id);
    const ownerCount = locked.filter((r) => r.role === "owner").length;
    if (target?.role === "owner" && newRole !== "owner" && ownerCount <= 1) return true;
    // Revoke sessions on deactivation AND on any demotion (audit m8):
    // a demoted manager must not keep a live privileged session.
    const rank = (r: string) => ["owner", "manager", "staff", "customer"].indexOf(r);
    if (deactivate || (target && rank(newRole) > rank(target.role)))
      await tx.execute(sql`DELETE FROM session WHERE user_id = ${id}`);
    await tx.execute(sql`UPDATE user SET role = ${newRole}, updated_at = ${now()} WHERE id = ${id}`);
    return false;
  });
  if (blocked) fail("/admin/users", "last-owner");
  await auditLog(actorOf(actor), deactivate ? "staff.deactivate" : "staff.role", id, `-> ${newRole}`);
  done("/admin/users");
}
export async function revokeSessions(f: FormData) {
  const staff = await guard("staff");
  const target = str(f, "id") || staff.id;
  if (target !== staff.id) await guard("owner");
  await getDb().delete(t.session).where(and(eq(t.session.userId, target)));
  await auditLog(actorOf(staff), "staff.revoke-sessions", target);
  done("/admin/users");
}

/** Owner policy: require 2FA for owner sensitive actions (audit M9).
 *  Enforcement blocks step-up actions until 2FA is on; login itself is
 *  never bricked. Dashboard/users nag until enabled. */
export async function saveSecuritySettings(f: FormData) {
  const actor = await guard("owner");
  const stepUp = await verifyStepUp(actorOf(actor), str(f, "stepUpPassword"));
  if (!stepUp.ok) fail("/admin/users", stepUp.error);
  const requireOwner2fa = f.get("requireOwner2fa") === "on";
  await saveSetting("security", { requireOwner2fa });
  await auditLog(actorOf(actor), "settings.security", undefined, `requireOwner2fa=${requireOwner2fa}`);
  done("/admin/users");
}
