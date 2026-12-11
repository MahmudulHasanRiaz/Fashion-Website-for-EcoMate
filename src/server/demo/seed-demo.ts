/**
 * Demo catalogue seed — single source shared by the CLI (scripts/seed.ts),
 * the setup wizard and the admin "Add demo data" button.
 *
 * Safety rules:
 * - Everything inserted is marked is_demo=1 so admin can remove it in one click.
 * - Idempotent: rows that already exist (demo or real) are skipped, never
 *   updated or overwritten. A real category/brand/tag with a demo slug is
 *   reused read-only for linking demo products, and demo removal only ever
 *   deletes is_demo=1 rows, so real data cannot be harmed.
 * - Images are the bundled SVG placeholders in public/demo/ (shipped with
 *   the app, no external dependency, no filesystem writes at runtime).
 */
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "../db";
import { seedLegalPages } from "../content/legal-seed";
import { planDemoBrand } from "@/theme/logo";
import { loadRawSetting, saveSetting } from "../settings/load";

export const DEMO_CATEGORIES: [slug: string, name: string, parent: string | null][] = [
  ["women", "Women", null], ["women-kurti", "Kurti", "women"], ["women-dress", "Dresses", "women"],
  ["women-saree", "Saree", "women"], ["men", "Men", null], ["men-shirt", "Shirts", "men"],
  ["men-panjabi", "Panjabi", "men"], ["men-tee", "T-Shirts", "men"],
  ["kids", "Kids", null], ["kids-tee", "Kids T-Shirts", "kids"],
];
/** Bundled demo imagery per category (public/demo/*.svg). */
export const DEMO_CATEGORY_IMAGES: Record<string, string> = {
  women: "/demo/cotton-kurti-floral-1.svg", "women-kurti": "/demo/cotton-kurti-floral-1.svg",
  "women-dress": "/demo/summer-midi-dress-1.svg", "women-saree": "/demo/jamdani-saree-classic-1.svg",
  men: "/demo/premium-panjabi-ivory-1.svg", "men-shirt": "/demo/linen-shirt-sky-1.svg",
  "men-panjabi": "/demo/premium-panjabi-ivory-1.svg", "men-tee": "/demo/graphic-tee-dhaka-1.svg",
  kids: "/demo/kids-graphic-tee-1.svg", "kids-tee": "/demo/kids-graphic-tee-1.svg",
};
export const DEMO_BRANDS: [slug: string, name: string][] = [
  ["aranya", "Aranya"], ["noor", "Noor"], ["urban-thread", "Urban Thread"],
];
export const DEMO_TAGS: [slug: string, name: string][] = [
  ["new", "New"], ["eid", "Eid"], ["cotton", "Cotton"], ["sale", "Sale"],
];
export interface DemoProduct {
  name: string; slug: string; sku: string; cat: string; brand: string;
  price: number; compare?: number; sizes: string[]; colours: string[];
  tags: string[]; featured?: boolean; sold: number;
}
export const DEMO_PRODUCTS: DemoProduct[] = [
  { name: "Cotton Kurti — Floral", slug: "cotton-kurti-floral", sku: "DEMO-KUR-001", cat: "women-kurti", brand: "aranya", price: 145000, compare: 189000, sizes: ["S", "M", "L", "XL"], colours: ["Red", "Teal"], tags: ["cotton", "sale"], featured: true, sold: 120 },
  { name: "Summer Midi Dress", slug: "summer-midi-dress", sku: "DEMO-DRS-002", cat: "women-dress", brand: "noor", price: 210000, compare: 260000, sizes: ["S", "M", "L"], colours: ["Yellow", "White"], tags: ["new", "sale"], featured: true, sold: 85 },
  { name: "Jamdani Saree — Classic", slug: "jamdani-saree-classic", sku: "DEMO-SAR-003", cat: "women-saree", brand: "aranya", price: 450000, sizes: ["Free"], colours: ["Maroon"], tags: ["eid"], featured: true, sold: 40 },
  { name: "Linen Shirt — Sky", slug: "linen-shirt-sky", sku: "DEMO-SHR-004", cat: "men-shirt", brand: "urban-thread", price: 125000, sizes: ["M", "L", "XL", "XXL"], colours: ["Sky", "White"], tags: ["cotton", "new"], sold: 150 },
  { name: "Premium Panjabi — Ivory", slug: "premium-panjabi-ivory", sku: "DEMO-PAN-005", cat: "men-panjabi", brand: "noor", price: 285000, compare: 340000, sizes: ["M", "L", "XL"], colours: ["Ivory", "Black"], tags: ["eid", "sale"], featured: true, sold: 200 },
  { name: "Graphic Tee — Dhaka", slug: "graphic-tee-dhaka", sku: "DEMO-TEE-006", cat: "men-tee", brand: "urban-thread", price: 65000, sizes: ["S", "M", "L", "XL"], colours: ["Black", "Olive"], tags: ["new"], sold: 300 },
  { name: "Kids Graphic Tee", slug: "kids-graphic-tee", sku: "DEMO-KID-007", cat: "kids-tee", brand: "urban-thread", price: 55000, compare: 75000, sizes: ["4Y", "6Y", "8Y"], colours: ["Blue", "Pink"], tags: ["cotton", "sale"], sold: 60 },
  { name: "Embroidered Kurti — Eid Edit", slug: "embroidered-kurti-eid", sku: "DEMO-KUR-008", cat: "women-kurti", brand: "noor", price: 265000, sizes: ["S", "M", "L", "XL"], colours: ["Emerald"], tags: ["eid", "new"], sold: 35 },
];
export const DEMO_COUPON_CODE = "WELCOME10";
export const DEMO_GATEWAYS: [name: string, number: string, type: string][] = [
  ["bKash", "01XXXXXXXXX", "Personal"], ["Nagad", "01XXXXXXXXX", "Personal"],
];
export const DEMO_ZONES: [name: string, charge: number][] = [
  ["Inside Dhaka", 6000], ["Outside Dhaka", 12000],
];
// Legal/policy pages are seeded separately (seedLegalPages, is_demo=0) so
// removing demo data never deletes them. Demo only adds an About page.
export const DEMO_PAGES: [title: string, slug: string, body: string][] = [
  ["About us", "about", "## Everyday fashion for Bangladesh\n\nQuality fabrics, fair prices, cash on delivery all over the country.\n\n- New styles every season\n- Easy size exchange within 7 days\n- Cash on delivery, no advance needed"],
];
export const DEMO_BLOCKS: [type: string, title: string, body: string, sort: number, image?: string, link?: string][] = [
  // Hero slides deliberately have NO image: demo placeholders are product
  // art and must never sit behind hero copy (old copies baked the product
  // name into the SVG). No image = designed gradient panel; the merchant
  // adds a real landscape photo in Admin → Content.
  ["hero", "Wear it your way", "New season styles for women, men and kids — cash on delivery all over Bangladesh.", 0, undefined, "/shop"],
  ["hero", "Eid collection", "Festive panjabi, kurti and saree for the whole family.", 1, undefined, "/shop?tag=eid"],
  ["section", "Eid collection", "Festive pieces for the whole family.", 0],
  ["testimonial", "Fatema, Dhaka", "Fabric quality is excellent and delivery was fast.", 0],
  ["testimonial", "Arif, Chattogram", "Size fit perfectly. Easy exchange when I needed a bigger size.", 1],
  ["testimonial", "Nusrat, Sylhet", "My go-to store for panjabi and kurti now.", 2],
  ["location", "Dhaka flagship", "House 1, Road 2, Dhanmondi, Dhaka", 0],
];

export interface ExistingDemoKeys {
  categorySlugs: Set<string>;
  brandSlugs: Set<string>;
  tagSlugs: Set<string>;
  productSlugs: Set<string>;
  productSkus: Set<string>;
  pageSlugs: Set<string>;
  couponCodes: Set<string>;
  gatewayNames: Set<string>;
  zoneNames: Set<string>;
  blockKeys: Set<string>; // `${type}:${title}`
}

export interface DemoSeedPlan {
  categoriesToInsert: typeof DEMO_CATEGORIES;
  brandsToInsert: typeof DEMO_BRANDS;
  tagsToInsert: typeof DEMO_TAGS;
  productsToInsert: DemoProduct[];
  productsSkipped: number;
  pagesToInsert: typeof DEMO_PAGES;
  insertCoupon: boolean;
  gatewaysToInsert: typeof DEMO_GATEWAYS;
  zonesToInsert: typeof DEMO_ZONES;
  blocksToInsert: typeof DEMO_BLOCKS;
  /** True when there is nothing at all to insert (fully seeded already). */
  nothingToDo: boolean;
}

/** Pure planning step — this is what makes seeding idempotent and safe. */
export function planDemoSeed(existing: ExistingDemoKeys): DemoSeedPlan {
  const categoriesToInsert = DEMO_CATEGORIES.filter(([slug]) => !existing.categorySlugs.has(slug));
  const brandsToInsert = DEMO_BRANDS.filter(([slug]) => !existing.brandSlugs.has(slug));
  const tagsToInsert = DEMO_TAGS.filter(([slug]) => !existing.tagSlugs.has(slug));
  const productsToInsert = DEMO_PRODUCTS.filter(
    (p) => !existing.productSlugs.has(p.slug) && !existing.productSkus.has(p.sku),
  );
  const pagesToInsert = DEMO_PAGES.filter(([, slug]) => !existing.pageSlugs.has(slug));
  const insertCoupon = !existing.couponCodes.has(DEMO_COUPON_CODE);
  const gatewaysToInsert = DEMO_GATEWAYS.filter(([name]) => !existing.gatewayNames.has(name));
  const zonesToInsert = DEMO_ZONES.filter(([name]) => !existing.zoneNames.has(name));
  const blocksToInsert = DEMO_BLOCKS.filter(([type, title]) => !existing.blockKeys.has(`${type}:${title}`));
  const nothingToDo =
    categoriesToInsert.length === 0 && brandsToInsert.length === 0 && tagsToInsert.length === 0 &&
    productsToInsert.length === 0 && pagesToInsert.length === 0 && !insertCoupon &&
    gatewaysToInsert.length === 0 && zonesToInsert.length === 0 && blocksToInsert.length === 0;
  return {
    categoriesToInsert, brandsToInsert, tagsToInsert, productsToInsert,
    productsSkipped: DEMO_PRODUCTS.length - productsToInsert.length,
    pagesToInsert, insertCoupon, gatewaysToInsert, zonesToInsert, blocksToInsert, nothingToDo,
  };
}

export interface DemoSeedResult {
  status: "seeded" | "already-present";
  insertedProducts: number;
  skippedProducts: number;
}

type Row = Record<string, unknown>;
async function queryRows(query: ReturnType<typeof sql>): Promise<Row[]> {
  const [result] = await getDb().execute(query);
  return result as unknown as Row[];
}

/** Example "Eco Fashion" brand (public/brand/*.svg), insert-only: fills
 *  empty logo fields so the logo setup is visible, never overwrites a
 *  merchant's own brand or store name. Runs even when the demo catalogue
 *  is already present, so existing demo installs pick the logo up. */
/** Existing demo installs: apply demo brand once (settings value,
 *  removable/changeable in admin; flag prevents re-adding after the
 *  merchant clears it). No-op without demo data or with own logo. */
let demoBrandChecked = false;
export async function ensureDemoBrand(): Promise<void> {
  if (demoBrandChecked) return;
  demoBrandChecked = true;
  try {
    if (await loadRawSetting<boolean>("demo_brand_applied")) return;
    const rows = await queryRows(sql`SELECT id FROM products WHERE is_demo = 1 LIMIT 1`);
    if (!rows.length) return;
    await seedDemoBrand();
    await saveSetting("demo_brand_applied", true);
  } catch { demoBrandChecked = false; }
}
async function seedDemoBrand(): Promise<void> {
  const [theme, storeName] = await Promise.all([
    loadRawSetting<Record<string, unknown>>("theme"),
    loadRawSetting<string>("store_name"),
  ]);
  const patch = planDemoBrand(theme, storeName);
  if (!patch) return;
  await saveSetting("theme", patch.theme);
  if (patch.storeName) await saveSetting("store_name", patch.storeName);
}

export async function seedDemoData(): Promise<DemoSeedResult> {
  const db = getDb();
  await seedDemoBrand();
  const now = new Date();
  const [cats, brands, tags, products, pages, coupons, gateways, zones, blocks] = await Promise.all([
    queryRows(sql`SELECT id, slug FROM categories`),
    queryRows(sql`SELECT id, slug FROM brands`),
    queryRows(sql`SELECT id, slug FROM tags`),
    queryRows(sql`SELECT slug, sku FROM products`),
    queryRows(sql`SELECT slug FROM cms_pages`),
    queryRows(sql`SELECT code FROM coupons`),
    queryRows(sql`SELECT name FROM manual_gateways`),
    queryRows(sql`SELECT name FROM delivery_zones`),
    queryRows(sql`SELECT type, title FROM content_blocks`),
  ]);
  const plan = planDemoSeed({
    categorySlugs: new Set(cats.map((r) => String(r.slug))),
    brandSlugs: new Set(brands.map((r) => String(r.slug))),
    tagSlugs: new Set(tags.map((r) => String(r.slug))),
    productSlugs: new Set(products.map((r) => String(r.slug))),
    productSkus: new Set(products.map((r) => String(r.sku))),
    pageSlugs: new Set(pages.map((r) => String(r.slug))),
    couponCodes: new Set(coupons.map((r) => String(r.code))),
    gatewayNames: new Set(gateways.map((r) => String(r.name))),
    zoneNames: new Set(zones.map((r) => String(r.name))),
    blockKeys: new Set(blocks.map((r) => `${String(r.type)}:${String(r.title)}`)),
  });
  if (plan.nothingToDo) {
    await seedDemoPeople(now);
    await seedLegalPages();
    return { status: "already-present", insertedProducts: 0, skippedProducts: plan.productsSkipped };
  }

  const catIds = new Map(cats.map((r) => [String(r.slug), String(r.id)]));
  for (const [slug, name, parent] of plan.categoriesToInsert) {
    const id = randomUUID();
    catIds.set(slug, id);
    await db.execute(sql`INSERT INTO categories (id,parent_id,name,slug,image,sort_order,is_demo,source,created_at,updated_at)
      VALUES (${id},${parent ? (catIds.get(parent) ?? null) : null},${name},${slug},${DEMO_CATEGORY_IMAGES[slug] ?? null},0,1,'local',${now},${now})`);
  }
  const brandIds = new Map(brands.map((r) => [String(r.slug), String(r.id)]));
  for (const [slug, name] of plan.brandsToInsert) {
    const id = randomUUID();
    brandIds.set(slug, id);
    await db.execute(sql`INSERT INTO brands (id,name,slug,is_demo,source,created_at,updated_at)
      VALUES (${id},${name},${slug},1,'local',${now},${now})`);
  }
  const tagIds = new Map(tags.map((r) => [String(r.slug), String(r.id)]));
  for (const [slug, name] of plan.tagsToInsert) {
    const id = randomUUID();
    tagIds.set(slug, id);
    await db.execute(sql`INSERT INTO tags (id,name,slug,is_demo,created_at,updated_at)
      VALUES (${id},${name},${slug},1,${now},${now})`);
  }

  for (const p of plan.productsToInsert) {
    const pid = randomUUID();
    const searchText = `${p.name} ${p.sku} ${p.brand} ${p.cat} ${p.tags.join(" ")}`;
    await db.execute(sql`INSERT INTO products (id,name,slug,sku,description,category_id,brand_id,status,price,compare_at_price,in_stock,is_featured,sold_count,view_count,search_text,is_demo,source,created_at,updated_at)
      VALUES (${pid},${p.name},${p.slug},${p.sku},${`${p.name}. Comfortable everyday fashion, cash on delivery all over Bangladesh.`},
        ${catIds.get(p.cat) ?? null},${brandIds.get(p.brand) ?? null},'published',${p.price},${p.compare ?? null},1,
        ${p.featured ? 1 : 0},${p.sold},${p.sold * 7},${searchText},1,'local',${now},${now})`);
    for (let i = 0; i < 2; i++) {
      await db.execute(sql`INSERT INTO media (id,product_id,url,alt,sort_order,is_demo,created_at,updated_at)
        VALUES (${randomUUID()},${pid},${`/demo/${p.slug}-${i + 1}.svg`},${p.name},${i},1,${now},${now})`);
    }
    for (const size of p.sizes) for (const colour of p.colours) {
      const variantSku = `${p.sku}-${size}-${colour}`.toUpperCase().replace(/\s+/g, "");
      await db.execute(sql`INSERT INTO variants (id,product_id,sku,size,colour,price,compare_at_price,stock_qty,stock_status,created_at,updated_at)
        VALUES (${randomUUID()},${pid},${variantSku},${size},${colour},${p.price},${p.compare ?? null},12,'in_stock',${now},${now})`);
    }
    for (const t of p.tags) {
      const tagId = tagIds.get(t);
      if (tagId) await db.execute(sql`INSERT INTO product_tags (product_id,tag_id) VALUES (${pid},${tagId})`);
    }
  }

  if (plan.insertCoupon) {
    await db.execute(sql`INSERT INTO coupons (id,code,type,value,min_subtotal,max_discount,active,used_count,is_demo,created_at,updated_at)
      VALUES (${randomUUID()},${DEMO_COUPON_CODE},'percent',10,100000,30000,0,0,1,${now},${now})`); // disabled: demo coupon must never discount a real order
  }
  for (const [i, [name, number, type]] of plan.gatewaysToInsert.entries()) {
    // Demo gateways are DISABLED: the placeholder number must never be
    // shown at checkout or take a real payment. Merchant adds their own.
    await db.execute(sql`INSERT INTO manual_gateways (id,name,account_number,account_type,instructions,enabled,sort_order,is_demo,created_at,updated_at)
      VALUES (${randomUUID()},${name},${number},${type},'Send money, then enter your transaction ID at checkout.',0,${i},1,${now},${now})`);
  }
  for (const [i, [name, charge]] of plan.zonesToInsert.entries()) {
    await db.execute(sql`INSERT INTO delivery_zones (id,name,charge,sort_order,is_demo,created_at,updated_at)
      VALUES (${randomUUID()},${name},${charge},${i},1,${now},${now})`);
  }
  // Never overwrite an existing district charge.
  await db.execute(sql`INSERT IGNORE INTO district_charges (district,charge) VALUES ('Dhaka',6000)`);
  for (const [title, slug, body] of plan.pagesToInsert) {
    await db.execute(sql`INSERT INTO cms_pages (id,title,slug,body,status,is_demo,created_at,updated_at)
      VALUES (${randomUUID()},${title},${slug},${body},'published',1,${now},${now})`);
  }
  for (const [type, title, body, sort, image, link] of plan.blocksToInsert) {
    await db.execute(sql`INSERT INTO content_blocks (id,type,title,body,image,link,sort_order,active,is_demo,created_at,updated_at)
      VALUES (${randomUUID()},${type},${title},${body},${image ?? null},${link ?? null},${sort},1,1,${now},${now})`);
  }
  await seedDemoPeople(now);
  await seedLegalPages();
  return { status: "seeded", insertedProducts: plan.productsToInsert.length, skippedProducts: plan.productsSkipped };
}

/** Demo people + orders + reviews so every admin area can be explored.
 *  All rows is_demo=1 (or demo order numbers), insert-only by phone/number,
 *  never overwrites real customers or orders. */
export const DEMO_CUSTOMERS: [name: string, phone: string, email: string, district: string, thana: string][] = [
  ["Fatema Rahman", "+8801711000001", "fatema@example.com", "Dhaka", "Mirpur"],
  ["Arif Chowdhury", "+8801811000002", "arif@example.com", "Chattogram", "Pahartali"],
  ["Nusrat Jahan", "+8801911000003", "nusrat@example.com", "Sylhet", "Sylhet Sadar"],
  ["Tanvir Hasan", "+8801611000004", "tanvir@example.com", "Dhaka", "Uttara"],
  ["Sharmin Akter", "+8801511000005", "sharmin@example.com", "Khulna", "Sonadanga"],
  ["Mehedi Islam", "+8801311000006", "mehedi@example.com", "Rajshahi", "Boalia"],
];
export const DEMO_ORDERS: [number: string, customer: number, slug: string, qty: number, status: string, source: string, payment: string, daysAgo: number][] = [
  ["DEMO-1001", 0, "cotton-kurti-floral", 1, "delivered", "website", "paid", 9],
  ["DEMO-1002", 1, "premium-panjabi-ivory", 1, "delivered", "facebook", "paid", 7],
  ["DEMO-1003", 2, "jamdani-saree-classic", 1, "shipped", "website", "unpaid", 3],
  ["DEMO-1004", 3, "linen-shirt-sky", 2, "confirmed", "phone", "unpaid", 2],
  ["DEMO-1005", 4, "summer-midi-dress", 1, "pending", "website", "unpaid", 1],
  ["DEMO-1006", 5, "graphic-tee-dhaka", 2, "processing", "whatsapp", "pending_verification", 1],
  ["DEMO-1007", 0, "embroidered-kurti-eid", 1, "pending", "website", "unpaid", 0],
  ["DEMO-1008", 1, "kids-graphic-tee", 1, "cancelled", "walk_in", "unpaid", 5],
];
export const DEMO_REVIEWS: [slug: string, author: string, rating: number, title: string, body: string, status: string][] = [
  ["cotton-kurti-floral", "Fatema Rahman", 5, "Lovely fabric", "Soft cotton, colour exactly like the photo. Delivered in two days.", "approved"],
  ["premium-panjabi-ivory", "Arif Chowdhury", 5, "Perfect fit", "Stitching is neat and the ivory shade looks premium.", "approved"],
  ["jamdani-saree-classic", "Nusrat Jahan", 4, "Beautiful weave", "Classic jamdani work. Packaging could be a little stronger.", "approved"],
  ["linen-shirt-sky", "Tanvir Hasan", 5, "Great for summer", "Breathable linen, true to size.", "pending"],
];

async function seedDemoPeople(now: Date): Promise<void> {
  const db = getDb();
  const [existingCustomers, existingOrders, demoProducts, existingReviews, existingCharts] = await Promise.all([
    queryRows(sql`SELECT phone FROM customers`),
    queryRows(sql`SELECT number FROM orders`),
    queryRows(sql`SELECT id, slug, name, sku, price FROM products WHERE is_demo = 1`),
    queryRows(sql`SELECT product_id, author_name FROM reviews WHERE is_demo = 1`),
    queryRows(sql`SELECT title FROM size_charts WHERE is_demo = 1`),
  ]);
  const phones = new Set(existingCustomers.map((r) => String(r.phone)));
  for (const [name, phone, email] of DEMO_CUSTOMERS) {
    if (phones.has(phone)) continue;
    await db.execute(sql`INSERT INTO customers (id,name,phone,email,is_demo,created_at,updated_at)
      VALUES (${randomUUID()},${name},${phone},${email},1,${now},${now})`);
  }
  const productBySlug = new Map(demoProducts.map((r) => [String(r.slug), r]));
  const numbers = new Set(existingOrders.map((r) => String(r.number)));
  for (const [number, ci, slug, qty, status, source, payment, daysAgo] of DEMO_ORDERS) {
    const product = productBySlug.get(slug);
    if (numbers.has(number) || !product) continue;
    const [name, phone, email, district, thana] = DEMO_CUSTOMERS[ci]!;
    const price = Number(product.price);
    const subtotal = price * qty;
    const delivery = district === "Dhaka" ? 6000 : 12000;
    const placed = new Date(now.getTime() - daysAgo * 86400000);
    await db.execute(sql`INSERT INTO orders
      (number,customer_name,phone,email,district,thana,address_line,status,payment_method,payment_status,
       subtotal,discount,delivery_charge,total,source,is_demo,created_at,updated_at)
      VALUES (${number},${name},${phone},${email},${district},${thana},
        ${"House 1, Road 2"},${status},${payment === "pending_verification" ? "manual" : "cod"},${payment},
        ${subtotal},0,${delivery},${subtotal + delivery},${source},1,${placed},${placed})`);
    const [row] = await queryRows(sql`SELECT id FROM orders WHERE number = ${number}`);
    if (row) await db.execute(sql`INSERT INTO order_items (order_id,product_id,name,sku,price,qty)
      VALUES (${Number(row.id)},${String(product.id)},${String(product.name)},${String(product.sku)},${price},${qty})`);
  }
  const reviewKeys = new Set(existingReviews.map((r) => `${String(r.product_id)}:${String(r.author_name)}`));
  for (const [slug, author, rating, title, body, status] of DEMO_REVIEWS) {
    const product = productBySlug.get(slug);
    if (!product || reviewKeys.has(`${String(product.id)}:${author}`)) continue;
    await db.execute(sql`INSERT INTO reviews (id,product_id,author_name,rating,title,body,status,source,is_demo,created_at,updated_at)
      VALUES (${randomUUID()},${String(product.id)},${author},${rating},${title},${body},${status},'local',1,${now},${now})`);
  }
  if (!existingCharts.some((r) => String(r.title) === "Demo size chart")) {
    await db.execute(sql`INSERT INTO size_charts (id,title,rows,is_demo,created_at,updated_at)
      VALUES (${randomUUID()},'Demo size chart',
        ${JSON.stringify([["Size", "Chest (in)", "Length (in)"], ["S", "38", "27"], ["M", "40", "28"], ["L", "42", "29"], ["XL", "44", "30"]])},
        1,${now},${now})`);
  }
}
