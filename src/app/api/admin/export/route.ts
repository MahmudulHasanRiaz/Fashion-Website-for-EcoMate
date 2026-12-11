import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { customers, orders, products } from "@/server/db/schema";
import { requireStaff } from "@/server/auth/session";
import { toCsv } from "@/commerce/report";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const staff = await requireStaff("manager");
  if (!staff) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const type = new URL(req.url).searchParams.get("type") ?? "products";
  const db = getDb();
  let rows: Record<string, unknown>[] = [];
  if (type === "orders") rows = (await db.select().from(orders)).map((o) => ({
    number: o.number, customer: o.customerName, phone: o.phone, district: o.district, status: o.status,
    payment: o.paymentMethod, paymentStatus: o.paymentStatus, subtotalTaka: o.subtotal / 100,
    discountTaka: o.discount / 100, deliveryTaka: o.deliveryCharge / 100, totalTaka: o.total / 100,
    createdAt: o.createdAt.toISOString(),
  }));
  else if (type === "customers") rows = (await db.select().from(customers)).map((c) => ({
    name: c.name, phone: c.phone, email: c.email, createdAt: c.createdAt.toISOString(),
  }));
  else rows = (await db.select().from(products)).map((p) => ({
    name: p.name, slug: p.slug, sku: p.sku, status: p.status, priceTaka: p.price / 100,
    compareAtTaka: p.compareAtPrice ? p.compareAtPrice / 100 : "", inStock: p.inStock,
  }));
  return new NextResponse(toCsv(rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${type}.csv"` },
  });
}
