/**
 * Demo seed: sample fashion catalogue, marked is_demo=1 everywhere so admin
 * can remove it in one click. Images are local SVG placeholders (offline-safe).
 * Run: DATABASE_URL=... npm run db:seed
 */
import mysql from "mysql2/promise";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL required"); process.exit(1); }
const now = new Date();
const id = () => randomUUID();

function placeholder(file: string, label: string, hue: number): string {
  const dir = path.join(process.cwd(), "public", "demo");
  mkdirSync(dir, { recursive: true });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},45%,82%)"/><stop offset="1" stop-color="hsl(${hue},45%,62%)"/></linearGradient></defs><rect width="600" height="800" fill="url(#g)"/><text x="50%" y="52%" font-family="sans-serif" font-size="34" font-weight="600" fill="#222" text-anchor="middle">${label}</text></svg>`;
  writeFileSync(path.join(dir, file), svg);
  return `/demo/${file}`;
}

async function main() {
  const db = await mysql.createConnection(url!);
  const [[existing]] = await db.query("SELECT COUNT(*) AS c FROM products WHERE is_demo=1") as unknown as [[{ c: number }]];
  if (existing.c > 0) { console.log("Demo data already present, skipping."); await db.end(); return; }

  const cats: Record<string, string> = {};
  const catDefs: [string, string, string | null][] = [
    ["women", "Women", null], ["women-kurti", "Kurti", "women"], ["women-dress", "Dresses", "women"],
    ["women-saree", "Saree", "women"], ["men", "Men", null], ["men-shirt", "Shirts", "men"],
    ["men-panjabi", "Panjabi", "men"], ["men-tee", "T-Shirts", "men"],
    ["kids", "Kids", null], ["kids-tee", "Kids T-Shirts", "kids"],
  ];
  for (const [slug, name, parent] of catDefs) {
    cats[slug] = id();
    await db.execute("INSERT INTO categories (id,parent_id,name,slug,sort_order,is_demo,source,created_at,updated_at) VALUES (?,?,?,?,?,1,'local',?,?)",
      [cats[slug], parent ? (cats[parent] ?? null) : null, name, slug, 0, now, now]);
  }
  const brands: Record<string, string> = {};
  for (const [slug, name] of [["aranya", "Aranya"], ["noor", "Noor"], ["urban-thread", "Urban Thread"]] as const) {
    brands[slug] = id();
    await db.execute("INSERT INTO brands (id,name,slug,is_demo,source,created_at,updated_at) VALUES (?,?,?,1,'local',?,?)", [brands[slug], name, slug, now, now]);
  }
  const tags: Record<string, string> = {};
  for (const [slug, name] of [["new", "New"], ["eid", "Eid"], ["cotton", "Cotton"], ["sale", "Sale"]] as const) {
    tags[slug] = id();
    await db.execute("INSERT INTO tags (id,name,slug,is_demo,created_at,updated_at) VALUES (?,?,?,1,?,?)", [tags[slug], name, slug, now, now]);
  }

  type P = { name: string; slug: string; sku: string; cat: string; brand: string; price: number; compare?: number; sizes: string[]; colours: string[]; tags: string[]; featured?: boolean; sold: number; hue: number };
  const products: P[] = [
    { name: "Cotton Kurti — Floral", slug: "cotton-kurti-floral", sku: "DEMO-KUR-001", cat: "women-kurti", brand: "aranya", price: 145000, compare: 189000, sizes: ["S","M","L","XL"], colours: ["Red","Teal"], tags: ["cotton","sale"], featured: true, sold: 120, hue: 350 },
    { name: "Summer Midi Dress", slug: "summer-midi-dress", sku: "DEMO-DRS-002", cat: "women-dress", brand: "noor", price: 210000, compare: 260000, sizes: ["S","M","L"], colours: ["Yellow","White"], tags: ["new","sale"], featured: true, sold: 85, hue: 45 },
    { name: "Jamdani Saree — Classic", slug: "jamdani-saree-classic", sku: "DEMO-SAR-003", cat: "women-saree", brand: "aranya", price: 450000, sizes: ["Free"], colours: ["Maroon"], tags: ["eid"], featured: true, sold: 40, hue: 330 },
    { name: "Linen Shirt — Sky", slug: "linen-shirt-sky", sku: "DEMO-SHR-004", cat: "men-shirt", brand: "urban-thread", price: 125000, sizes: ["M","L","XL","XXL"], colours: ["Sky","White"], tags: ["cotton","new"], sold: 150, hue: 205 },
    { name: "Premium Panjabi — Ivory", slug: "premium-panjabi-ivory", sku: "DEMO-PAN-005", cat: "men-panjabi", brand: "noor", price: 285000, compare: 340000, sizes: ["M","L","XL"], colours: ["Ivory","Black"], tags: ["eid","sale"], featured: true, sold: 200, hue: 40 },
    { name: "Graphic Tee — Dhaka", slug: "graphic-tee-dhaka", sku: "DEMO-TEE-006", cat: "men-tee", brand: "urban-thread", price: 65000, sizes: ["S","M","L","XL"], colours: ["Black","Olive"], tags: ["new"], sold: 300, hue: 120 },
    { name: "Kids Graphic Tee", slug: "kids-graphic-tee", sku: "DEMO-KID-007", cat: "kids-tee", brand: "urban-thread", price: 55000, compare: 75000, sizes: ["4Y","6Y","8Y"], colours: ["Blue","Pink"], tags: ["cotton","sale"], sold: 60, hue: 220 },
    { name: "Embroidered Kurti — Eid Edit", slug: "embroidered-kurti-eid", sku: "DEMO-KUR-008", cat: "women-kurti", brand: "noor", price: 265000, sizes: ["S","M","L","XL"], colours: ["Emerald"], tags: ["eid","new"], sold: 35, hue: 160 },
  ];
  for (const p of products) {
    const pid = id();
    const searchText = `${p.name} ${p.sku} ${p.brand} ${p.cat} ${p.tags.join(" ")}`;
    await db.execute(
      `INSERT INTO products (id,name,slug,sku,description,category_id,brand_id,status,price,compare_at_price,in_stock,is_featured,sold_count,view_count,search_text,is_demo,source,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,1,'local',?,?)`,
      [pid, p.name, p.slug, p.sku, `${p.name}. Comfortable everyday fashion, cash on delivery all over Bangladesh.`,
       cats[p.cat] ?? null, brands[p.brand] ?? null, "published", p.price, p.compare ?? null, p.featured ? 1 : 0, p.sold, p.sold * 7, searchText, now, now]);
    for (let i = 0; i < 2; i++) {
      const urlPath = placeholder(`${p.slug}-${i + 1}.svg`, (p.name.split("—")[0] ?? p.name).trim(), p.hue + i * 24);
      await db.execute("INSERT INTO media (id,product_id,url,alt,sort_order,is_demo,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?)",
        [id(), pid, urlPath, p.name, i, now, now]);
    }
    for (const size of p.sizes) for (const colour of p.colours) {
      await db.execute(
        "INSERT INTO variants (id,product_id,sku,size,colour,price,compare_at_price,stock_qty,stock_status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        [id(), pid, `${p.sku}-${size}-${colour}`.toUpperCase().replace(/\s+/g, ""), size, colour, p.price, p.compare ?? null, 12, "in_stock", now, now]);
    }
    for (const t of p.tags)
      await db.execute("INSERT INTO product_tags (product_id,tag_id) VALUES (?,?)", [pid, tags[t] ?? null]);
  }

  await db.execute("INSERT INTO coupons (id,code,type,value,min_subtotal,max_discount,active,used_count,is_demo,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,1,?,?)",
    [id(), "WELCOME10", "percent", 10, 100000, 30000, 1, 0, now, now]);
  const gateways: [string, string, string][] = [["bKash", "01XXXXXXXXX", "Personal"], ["Nagad", "01XXXXXXXXX", "Personal"]];
  for (let i = 0; i < gateways.length; i++)
    await db.execute("INSERT INTO manual_gateways (id,name,account_number,account_type,instructions,enabled,sort_order,is_demo,created_at,updated_at) VALUES (?,?,?,?,?,1,?,1,?,?)",
      [id(), gateways[i]![0], gateways[i]![1], gateways[i]![2], "Send money, then enter your transaction ID at checkout.", i, now, now]);
  const zones: [string, number][] = [["Inside Dhaka", 6000], ["Outside Dhaka", 12000]];
  for (let i = 0; i < zones.length; i++)
    await db.execute("INSERT INTO delivery_zones (id,name,charge,sort_order,is_demo,created_at,updated_at) VALUES (?,?,?,?,1,?,?)",
      [id(), zones[i]![0], zones[i]![1], i, now, now]);
  await db.execute("INSERT INTO district_charges (district,charge) VALUES ('Dhaka',6000) ON DUPLICATE KEY UPDATE charge=6000");
  const pages: [string, string, string][] = [
    ["About us", "about", "We make everyday fashion for Bangladesh.\n\nQuality fabrics, fair prices, cash on delivery."],
    ["Delivery", "delivery", "Inside Dhaka 1-2 days, outside Dhaka 2-4 days.\n\nFree delivery on orders above the limit set in admin."],
    ["Exchange", "exchange", "Size exchange within 7 days with tags intact.\n\nMessage us with your order number to start."],
    ["Privacy", "privacy", "We only use your information to deliver your order."],
  ];
  for (const [title, slug, body] of pages)
    await db.execute("INSERT INTO cms_pages (id,title,slug,body,status,is_demo,created_at,updated_at) VALUES (?,?,?,?,'published',1,?,?) ON DUPLICATE KEY UPDATE title=VALUES(title)",
      [id(), title, slug, body, now, now]);
  const blocks: [string, string, string, number][] = [
    ["hero", "New season", "Wear it your way", 0],
    ["section", "Eid collection", "Festive pieces for the whole family.", 0],
    ["testimonial", "Fatema, Dhaka", "Fabric quality is excellent and delivery was fast.", 0],
    ["testimonial", "Arif, Chattogram", "Size fit perfectly. Easy exchange when I needed a bigger size.", 1],
    ["testimonial", "Nusrat, Sylhet", "My go-to store for panjabi and kurti now.", 2],
    ["location", "Dhaka flagship", "House 1, Road 2, Dhanmondi, Dhaka", 0],
  ];
  for (const [type, title, body, sort] of blocks)
    await db.execute("INSERT INTO content_blocks (id,type,title,body,sort_order,active,is_demo,created_at,updated_at) VALUES (?,?,?,?,?,1,1,?,?)",
      [id(), type, title, body, sort, now, now]);
  console.log(`Seeded ${products.length} demo products, categories, brands, tags, coupon WELCOME10, manual gateways, delivery zones, CMS pages, content blocks.`);
  await db.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
