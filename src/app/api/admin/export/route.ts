import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { customers, orders, products } from "@/server/db/schema";
import { asc, eq } from "drizzle-orm";
import { requireStaff } from "@/server/auth/session";
import { toCsv } from "@/commerce/report";
export const dynamic = "force-dynamic";
const EXPORT_TYPES = ["products", "orders", "customers"] as const;
/** Manager-only CSV export. Type is allowlisted (never reflected raw into
 *  the filename), response is no-store, rows are bounded. */
export async function GET(req: Request) {
  const staff = await requireStaff("manager");
  if (!staff) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rawType = new URL(req.url).searchParams.get("type") ?? "products";
  const type = (EXPORT_TYPES as readonly string[]).includes(rawType) ? rawType : null;
  if (!type) return NextResponse.json({ error: "unknown export type" }, { status: 400 });
  const db = getDb();
  const LIMIT = 10_000;
  let rows: Record<string, unknown>[] = [];
  let truncated = false;
  // Fetch LIMIT+1 so truncation is reported, never silent; only the
  // exported columns are selected, in stable order.
  if (type === "orders") { const all = await db.select({
      number: orders.number, customerName: orders.customerName, phone: orders.phone,
      district: orders.district, status: orders.status, paymentMethod: orders.paymentMethod,
      paymentStatus: orders.paymentStatus, subtotal: orders.subtotal, discount: orders.discount,
      deliveryCharge: orders.deliveryCharge, total: orders.total, createdAt: orders.createdAt,
    }).from(orders).where(eq(orders.isDemo, false)).orderBy(asc(orders.id)).limit(LIMIT + 1);
    truncated = all.length > LIMIT;
    rows = all.slice(0, LIMIT).map((o) => ({
    number: o.number, customer: o.customerName, phone: o.phone, district: o.district, status: o.status,
    payment: o.paymentMethod, paymentStatus: o.paymentStatus, subtotalTaka: o.subtotal / 100,
    discountTaka: o.discount / 100, deliveryTaka: o.deliveryCharge / 100, totalTaka: o.total / 100,
    createdAt: o.createdAt.toISOString(),
    })); }
  else if (type === "customers") { const all = await db.select({
      name: customers.name, phone: customers.phone, email: customers.email, createdAt: customers.createdAt,
    }).from(customers).where(eq(customers.isDemo, false)).orderBy(asc(customers.createdAt)).limit(LIMIT + 1);
    truncated = all.length > LIMIT;
    rows = all.slice(0, LIMIT).map((c) => ({
      name: c.name, phone: c.phone, email: c.email, createdAt: c.createdAt.toISOString(),
    })); }
  else { const all = await db.select({
      name: products.name, slug: products.slug, sku: products.sku, status: products.status,
      price: products.price, compareAtPrice: products.compareAtPrice, inStock: products.inStock,
    }).from(products).where(eq(products.isDemo, false)).orderBy(asc(products.createdAt)).limit(LIMIT + 1);
    truncated = all.length > LIMIT;
    rows = all.slice(0, LIMIT).map((p) => ({
      name: p.name, slug: p.slug, sku: p.sku, status: p.status, priceTaka: p.price / 100,
      compareAtTaka: p.compareAtPrice ? p.compareAtPrice / 100 : "", inStock: p.inStock,
    })); }
  return new NextResponse("\uFEFF" + toCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${type}.csv"`,
      "cache-control": "no-store",
      "x-export-truncated": truncated ? "true" : "false",
      "x-export-limit": String(LIMIT),
    },
  });
}
