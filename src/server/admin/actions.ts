"use server";
import { normalizePhone } from "@/server/orders/place-order";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import * as t from "@/server/db/schema";
import { requireStaff } from "@/server/auth/session";
import { saveSetting, loadRawSetting } from "@/server/settings/load";
import { normalizeFont } from "@/theme/fonts";
import { encryptSecret } from "@/lib/crypto";
import { storeUpload, testStorage, type StorageConfig } from "@/server/storage";
import { sendStoreEmail, type SmtpConfig } from "@/server/mail";
import { parseDistrictCharges, validateCoupon } from "@/lib/admin-list";

export type { SmtpConfig };

const now = () => new Date();
const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || randomUUID().slice(0, 8);
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string, d = 0) => { const n = Number(f.get(k)); return Number.isFinite(n) ? Math.round(n) : d; };
const taka = (f: FormData, k: string) => Math.round((Number(f.get(k)) || 0) * 100); // form taka -> poisha
async function guard(min: "staff" | "manager" | "owner" = "manager") {
  const staff = await requireStaff(min);
  if (!staff) redirect("/admin/login");
  return staff;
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
  await guard();
  const db = getDb(); const id = str(f, "id") || randomUUID();
  const name = str(f, "name"); const price = taka(f, "price");
  const compare = f.get("compareAtPrice") ? taka(f, "compareAtPrice") : null;
  const sizes = str(f, "sizes").split(",").map((s) => s.trim()).filter(Boolean);
  const colours = str(f, "colours").split(",").map((s) => s.trim()).filter(Boolean);
  const stock = num(f, "stockQty");
  const values = {
    name, slug: str(f, "slug") || slugify(name), sku: str(f, "sku") || slugify(name).toUpperCase(),
    description: str(f, "description") || null,
    categoryId: str(f, "categoryId") || null, brandId: str(f, "brandId") || null,
    status: str(f, "status") === "published" ? "published" : "draft", price, compareAtPrice: compare,
    inStock: stock > 0, isFeatured: f.get("isFeatured") === "on",
    seoTitle: str(f, "seoTitle") || null, seoDescription: str(f, "seoDescription") || null,
    searchText: [name, str(f, "sku")].join(" "), updatedAt: now(),
  };
  // A published product with no price would sell for free — keep it a draft
  // and tell the admin why instead of publishing a ৳0 product.
  const priceBlocked = values.status === "published" && price <= 0;
  if (priceBlocked) values.status = "draft";
  const existing = await db.select().from(t.products).where(eq(t.products.id, id)).limit(1);
  if (existing.length && existing[0]!.source === "ecomate") redirect("/admin/products?error=synced-readonly");
  if (existing.length) await db.update(t.products).set(values).where(eq(t.products.id, id));
  else {
    // Slug must be unique — suffix instead of crashing on duplicate names.
    const clash = await db.select({ id: t.products.id }).from(t.products)
      .where(eq(t.products.slug, values.slug)).limit(1);
    if (clash.length) values.slug = `${values.slug}-${randomUUID().slice(0, 6)}`;
    const skuClash = await db.select({ id: t.products.id }).from(t.products)
      .where(eq(t.products.sku, values.sku)).limit(1);
    if (skuClash.length) values.sku = `${values.sku}-${randomUUID().slice(0, 6).toUpperCase()}`;
    await db.insert(t.products).values({ id, ...values, createdAt: now() });
  }
  // Variants rebuilt from size x colour grid (simple, predictable for staff)
  await db.delete(t.variants).where(eq(t.variants.productId, id));
  const combos = (sizes.length ? sizes : [null]).flatMap((size) => (colours.length ? colours : [null]).map((colour) => ({ size, colour })));
  for (const [i, c] of combos.entries()) {
    await db.insert(t.variants).values({
      id: randomUUID(), productId: id, sku: `${values.sku}-${i + 1}`, size: c.size, colour: c.colour,
      price, compareAtPrice: compare, stockQty: stock, stockStatus: stock > 0 ? "in_stock" : "out_of_stock",
      createdAt: now(), updatedAt: now(),
    });
  }
  await db.delete(t.productTags).where(eq(t.productTags.productId, id));
  for (const tagId of f.getAll("tagIds").map(String).filter(Boolean))
    await db.insert(t.productTags).values({ productId: id, tagId });
  // Existing images the admin ticked for removal (edit form previews).
  for (const mediaId of f.getAll("removeMediaIds").map(String).filter(Boolean)) {
    await db.delete(t.media).where(and(eq(t.media.id, mediaId), eq(t.media.productId, id)));
  }
  const existingMedia = await db.select().from(t.media).where(eq(t.media.productId, id));
  let nextSort = existingMedia.reduce((max, m) => Math.max(max, m.sortOrder + 1), 0);
  const files = f.getAll("image").filter((x): x is File => x instanceof File && x.size > 0);
  for (const file of files) {
    const url = await storeUpload(file);
    await db.insert(t.media).values({ id: randomUUID(), productId: id, url, alt: name, sortOrder: nextSort++, createdAt: now(), updatedAt: now() });
  }
  if (str(f, "imageUrl")) {
    await db.insert(t.media).values({ id: randomUUID(), productId: id, url: str(f, "imageUrl"), alt: name, sortOrder: nextSort++, createdAt: now(), updatedAt: now() });
  }
  if (priceBlocked) {
    revalidatePath("/admin/products"); revalidatePath("/", "layout");
    redirect("/admin/products?error=price-needed");
  }
  done("/admin/products");
}
export async function deleteProduct(f: FormData) {
  await guard(); const db = getDb();
  const existing = await db.select().from(t.products).where(eq(t.products.id, str(f, "id"))).limit(1);
  // EcoMate-synced products are managed in EcoMate (they stay sellable here).
  if (existing[0]?.source === "ecomate") fail("/admin/products", "synced-readonly");
  await db.delete(t.products).where(eq(t.products.id, str(f, "id"))); done("/admin/products");
}
export async function addDemoData(f: FormData) {
  await guard("owner");
  const returnTo = str(f, "returnTo") === "/admin" ? "/admin" : "/admin/products";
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
export async function removeDemoData() {
  await guard("owner"); const db = getDb();
  await db.delete(t.products).where(eq(t.products.isDemo, true));
  await db.delete(t.categories).where(eq(t.categories.isDemo, true));
  await db.delete(t.brands).where(eq(t.brands.isDemo, true));
  await db.delete(t.tags).where(eq(t.tags.isDemo, true));
  await db.delete(t.coupons).where(eq(t.coupons.isDemo, true));
  await db.delete(t.contentBlocks).where(eq(t.contentBlocks.isDemo, true));
  await db.delete(t.cmsPages).where(eq(t.cmsPages.isDemo, true));
  await db.delete(t.manualGateways).where(eq(t.manualGateways.isDemo, true));
  await db.delete(t.deliveryZones).where(eq(t.deliveryZones.isDemo, true));
  done("/admin/products");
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
      const all = await db.select().from(t.categories);
      const parentOf = new Map(all.map((c) => [c.id, c.parentId]));
      let cursor: string | null = parentId;
      const seen = new Set<string>();
      while (cursor && !seen.has(cursor)) {
        if (cursor === id) { parentId = null; break; }
        seen.add(cursor); cursor = parentOf.get(cursor) ?? null;
      }
    }
    const v = { name, slug, parentId, image: str(f, "image") || null, sortOrder: num(f, "sortOrder"), updatedAt: now() };
    const ex = await db.select().from(t.categories).where(eq(t.categories.id, id)).limit(1);
    if (ex.length) await db.update(t.categories).set(v).where(eq(t.categories.id, id));
    else await db.insert(t.categories).values({ id, ...v, createdAt: now() });
  } else if (kind === "brand") {
    const ex = await db.select().from(t.brands).where(eq(t.brands.id, id)).limit(1);
    if (ex.length) await db.update(t.brands).set({ name, slug, updatedAt: now() }).where(eq(t.brands.id, id));
    else await db.insert(t.brands).values({ id, name, slug, createdAt: now(), updatedAt: now() });
  } else {
    const ex = await db.select().from(t.tags).where(eq(t.tags.id, id)).limit(1);
    if (ex.length) await db.update(t.tags).set({ name, slug, updatedAt: now() }).where(eq(t.tags.id, id));
    else await db.insert(t.tags).values({ id, name, slug, createdAt: now(), updatedAt: now() });
  }
  done("/admin/taxonomy");
}
export async function deleteTaxonomy(f: FormData) {
  await guard(); const db = getDb(); const kind = str(f, "kind"); const id = str(f, "id");
  if (kind === "category") {
    // Sub-categories become top level instead of pointing at a deleted parent.
    await db.update(t.categories).set({ parentId: null, updatedAt: now() }).where(eq(t.categories.parentId, id));
    await db.delete(t.categories).where(eq(t.categories.id, id));
  }
  else if (kind === "brand") await db.delete(t.brands).where(eq(t.brands.id, id));
  else await db.delete(t.tags).where(eq(t.tags.id, id));
  done("/admin/taxonomy");
}

/* ---------- Orders ---------- */
export async function updateOrderStatus(f: FormData) {
  await guard("staff");
  await getDb().update(t.orders).set({ status: str(f, "status"), updatedAt: now() }).where(eq(t.orders.number, str(f, "number")));
  done(`/admin/orders/${str(f, "number")}`);
}
export async function verifyManualPayment(f: FormData) {
  await guard();
  // Connected mode: verification happens in EcoMate and syncs back — the
  // local buttons are hidden, and the action refuses as a second line.
  if (await loadRawSetting<boolean>("ecomate_connected")) {
    fail(`/admin/orders/${str(f, "number")}`, "verify-in-ecomate");
  }
  const approved = str(f, "decision") === "approve";
  await getDb().update(t.orders)
    .set({ paymentStatus: approved ? "paid" : "rejected", updatedAt: now() })
    .where(eq(t.orders.number, str(f, "number")));
  done(`/admin/orders/${str(f, "number")}`);
}

/* ---------- Customers / blocked ---------- */
export async function saveBlocked(f: FormData) {
  await guard();
  await getDb().insert(t.blockedContacts).values({
    id: randomUUID(),
    phone: str(f, "phone") ? normalizePhone(str(f, "phone")) : null,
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
    status: str(f, "status") === "draft" ? "draft" : "published", seoTitle: str(f, "seoTitle") || null, seoDescription: str(f, "seoDescription") || null, updatedAt: now() };
  const ex = await db.select().from(t.cmsPages).where(eq(t.cmsPages.id, id)).limit(1);
  if (ex.length) await db.update(t.cmsPages).set(v).where(eq(t.cmsPages.id, id));
  else await db.insert(t.cmsPages).values({ id, ...v, createdAt: now() });
  done("/admin/content");
}
export async function deleteCmsPage(f: FormData) {
  await guard(); await getDb().delete(t.cmsPages).where(eq(t.cmsPages.id, str(f, "id"))); done("/admin/content");
}
export async function saveContentBlock(f: FormData) {
  await guard(); const db = getDb(); const id = str(f, "id") || randomUUID();
  let image = str(f, "image") || null;
  const file = f.get("imageFile");
  if (file instanceof File && file.size > 0) image = await storeUpload(file);
  const v = { type: str(f, "type"), title: str(f, "title"), body: str(f, "body") || null, image,
    link: str(f, "link") || null, sortOrder: num(f, "sortOrder"), active: f.get("active") === "on", updatedAt: now() };
  const ex = await db.select().from(t.contentBlocks).where(eq(t.contentBlocks.id, id)).limit(1);
  if (ex.length) await db.update(t.contentBlocks).set(v).where(eq(t.contentBlocks.id, id));
  else await db.insert(t.contentBlocks).values({ id, ...v, createdAt: now() });
  done("/admin/content");
}
export async function deleteContentBlock(f: FormData) {
  await guard(); await getDb().delete(t.contentBlocks).where(eq(t.contentBlocks.id, str(f, "id"))); done("/admin/content");
}

/* ---------- Marketing ---------- */
export async function saveCoupon(f: FormData) {
  await guard(); const db = getDb(); const id = str(f, "id") || randomUUID();
  const v = { code: str(f, "code").toUpperCase(), type: str(f, "type") || "percent",
    value: str(f, "type") === "fixed" ? taka(f, "value") : num(f, "value"),
    minSubtotal: taka(f, "minSubtotal"), maxDiscount: f.get("maxDiscount") ? taka(f, "maxDiscount") : null,
    active: f.get("active") === "on", usageLimit: f.get("usageLimit") ? num(f, "usageLimit") : null, updatedAt: now() };
  const invalid = validateCoupon(v);
  if (invalid) fail("/admin/marketing", invalid);
  const ex = await db.select().from(t.coupons).where(eq(t.coupons.id, id)).limit(1);
  if (ex.length) await db.update(t.coupons).set(v).where(eq(t.coupons.id, id));
  else await db.insert(t.coupons).values({ id, ...v, createdAt: now() });
  done("/admin/marketing");
}
export async function deleteCoupon(f: FormData) {
  await guard(); await getDb().delete(t.coupons).where(eq(t.coupons.id, str(f, "id"))); done("/admin/marketing");
}
export async function moderateReview(f: FormData) {
  await guard("staff");
  await getDb().update(t.reviews).set({ status: str(f, "decision"), updatedAt: now() }).where(eq(t.reviews.id, str(f, "id")));
  done("/admin/marketing");
}
export async function saveSizeChart(f: FormData) {
  await guard(); const db = getDb(); const id = str(f, "id") || randomUUID();
  const rows = str(f, "rows").split("\n").map((l) => l.split(",").map((c) => c.trim())).filter((r) => r.some(Boolean));
  const v = { title: str(f, "title"), categoryId: str(f, "categoryId") || null, productId: str(f, "productId") || null, rows, updatedAt: now() };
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
  const v = { name: str(f, "name"), charge: taka(f, "charge"), sortOrder: num(f, "sortOrder"), updatedAt: now() };
  const ex = await db.select().from(t.deliveryZones).where(eq(t.deliveryZones.id, id)).limit(1);
  if (ex.length) await db.update(t.deliveryZones).set(v).where(eq(t.deliveryZones.id, id));
  else await db.insert(t.deliveryZones).values({ id, ...v, createdAt: now() });
  done("/admin/settings?tab=delivery");
}
export async function deleteDeliveryZone(f: FormData) {
  await guard(); await getDb().delete(t.deliveryZones).where(eq(t.deliveryZones.id, str(f, "id"))); done("/admin/settings?tab=delivery");
}
export async function saveManualGateway(f: FormData) {
  await guard(); const db = getDb(); const id = str(f, "id") || randomUUID();
  const v = { name: str(f, "name"), accountNumber: str(f, "accountNumber"), accountType: str(f, "accountType") || null,
    instructions: str(f, "instructions") || null, enabled: f.get("enabled") === "on", sortOrder: num(f, "sortOrder"), updatedAt: now() };
  const ex = await db.select().from(t.manualGateways).where(eq(t.manualGateways.id, id)).limit(1);
  if (ex.length) await db.update(t.manualGateways).set(v).where(eq(t.manualGateways.id, id));
  else await db.insert(t.manualGateways).values({ id, ...v, createdAt: now() });
  done("/admin/settings?tab=payment");
}
export async function deleteManualGateway(f: FormData) {
  await guard(); await getDb().delete(t.manualGateways).where(eq(t.manualGateways.id, str(f, "id"))); done("/admin/settings?tab=payment");
}

/* ---------- Settings ---------- */
export async function saveStoreSettings(f: FormData) {
  await guard("owner");
  await saveSetting("store_name", str(f, "storeName"));
  await saveSetting("store_email", str(f, "storeEmail"));
  await saveSetting("store_phone", str(f, "storePhone"));
  await saveSetting("store_address", str(f, "storeAddress"));
  await saveSetting("currency", { code: str(f, "currencyCode") || "BDT", symbol: str(f, "currencySymbol") || "৳" });
  await saveSetting("cod_enabled", f.get("codEnabled") === "on");
  await saveSetting("seo", { title: str(f, "seoTitle"), description: str(f, "seoDescription") });
  const socialUrl = (v: string) => (/^https?:\/\/[^\s]+$/i.test(v.trim()) ? v.trim() : "");
  await saveSetting("social", {
    facebook: socialUrl(str(f, "facebookUrl")), instagram: socialUrl(str(f, "instagramUrl")),
    tiktok: socialUrl(str(f, "tiktokUrl")), youtube: socialUrl(str(f, "youtubeUrl")),
  });
  await saveSetting("opening_hours", str(f, "openingHours").slice(0, 200));
  await saveSetting("tracking", { metaPixelId: str(f, "metaPixelId"), tiktokPixelId: str(f, "tiktokPixelId"), ga4Id: str(f, "ga4Id") });
  done("/admin/settings?tab=store");
}
export async function saveThemeSettings(f: FormData) {
  await guard("owner");
  let logo = str(f, "logo"); let favicon = str(f, "favicon");
  const lf = f.get("logoFile"); if (lf instanceof File && lf.size > 0) logo = await storeUpload(lf);
  const ff = f.get("faviconFile"); if (ff instanceof File && ff.size > 0) favicon = await storeUpload(ff);
  await saveSetting("theme", {
    brandColor: str(f, "brandColor") || "#111111", accentColor: str(f, "accentColor") || "#b91c1c",
    mode: str(f, "mode") || "system", productImageRatio: str(f, "productImageRatio") || "3 / 4",
    font: normalizeFont(str(f, "font")), logo, favicon,
  });
  done("/admin/settings?tab=theme");
}
export async function saveShippingSettings(f: FormData) {
  await guard("owner");
  const districtCharges = parseDistrictCharges(
    f.getAll("districtName").map(String), f.getAll("districtCharge").map(String),
    str(f, "districtCharges"),
  );
  const zones = await getDb().select().from(t.deliveryZones);
  await saveSetting("shipping", {
    mode: str(f, "mode") || "auto_district",
    options: zones.map((z) => ({ id: z.id, label: z.name, charge: z.charge })),
    districtCharges, defaultCharge: taka(f, "defaultCharge"), freeDeliveryMin: taka(f, "freeDeliveryMin"),
    districtEnabled: f.get("districtEnabled") === "on", districtRequired: f.get("districtRequired") === "on",
    thanaEnabled: f.get("thanaEnabled") === "on", thanaRequired: f.get("thanaRequired") === "on",
  });
  done("/admin/settings?tab=delivery");
}
export async function saveStorageSettings(f: FormData) {
  await guard("owner");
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
  await saveSetting("storage", cfg);
  const result = await testStorage(cfg);
  revalidatePath("/admin/settings");
  redirect(`/admin/settings?tab=storage&storage=${result.ok ? "ok" : "fail"}&msg=${encodeURIComponent(result.message)}`);
}
export async function saveSmtpSettings(f: FormData) {
  await guard("owner");
  const prev = (await loadRawSetting<SmtpConfig>("smtp")) ?? { host: "", port: 587, user: "", from: "", secure: false };
  const pass = str(f, "password");
  await saveSetting("smtp", {
    host: str(f, "host"), port: num(f, "port", 587), user: str(f, "user"), from: str(f, "from"),
    secure: f.get("secure") === "on", passEnc: pass ? encryptSecret(pass) : prev.passEnc,
  } satisfies SmtpConfig);
  done("/admin/settings?tab=email");
}
export async function sendTestEmail(f: FormData) {
  await guard("owner");
  const cfg = await loadRawSetting<SmtpConfig>("smtp");
  const result = await sendStoreEmail({
    to: str(f, "to") || cfg?.user || "",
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
  await guard("owner");
  const { getAuth } = await import("@/server/auth/auth");
  const email = str(f, "email"); const role = str(f, "role") || "staff";
  await getAuth().api.signUpEmail({ body: { name: str(f, "name"), email, password: str(f, "password") } });
  await getDb().update(t.user).set({ role, updatedAt: now() }).where(eq(t.user.email, email));
  done("/admin/users");
}
export async function updateStaff(f: FormData) {
  await guard("owner");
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
    if (deactivate)
      await tx.execute(sql`DELETE FROM session WHERE user_id = ${id}`);
    await tx.execute(sql`UPDATE user SET role = ${newRole}, updated_at = ${now()} WHERE id = ${id}`);
    return false;
  });
  if (blocked) fail("/admin/users", "last-owner");
  done("/admin/users");
}
export async function revokeSessions(f: FormData) {
  const staff = await guard("staff");
  const target = str(f, "id") || staff.id;
  if (target !== staff.id) await guard("owner");
  await getDb().delete(t.session).where(and(eq(t.session.userId, target)));
  done("/admin/users");
}
export { inArray };
