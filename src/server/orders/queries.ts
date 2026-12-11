import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { normalizePhone } from "./place-order";
export interface OrderView {
  number: string; status: string; paymentMethod: string; paymentStatus: string;
  customerName: string; phone: string; district: string | null; thana: string | null; addressLine: string;
  subtotal: number; discount: number; deliveryCharge: number; total: number; createdAt: string;
  items: { name: string; sku: string; size: string | null; colour: string | null; price: number; qty: number }[];
}
export async function getOrder(number: string, phone: string): Promise<OrderView | null> {
  if (!isDbConfigured()) return null;
  const [rows] = await getDb().execute(sql`SELECT * FROM orders WHERE number = ${number} AND (phone = ${normalizePhone(phone)} OR phone = ${phone}) LIMIT 1`);
  const o = (rows as unknown as Record<string, unknown>[])[0];
  if (!o) return null;
  const [itemRows] = await getDb().execute(sql`SELECT name,sku,size,colour,price,qty FROM order_items WHERE order_id = ${Number(o.id)}`);
  return {
    number: String(o.number), status: String(o.status), paymentMethod: String(o.payment_method),
    paymentStatus: String(o.payment_status), customerName: String(o.customer_name), phone: String(o.phone),
    district: o.district ? String(o.district) : null, thana: o.thana ? String(o.thana) : null,
    addressLine: String(o.address_line), subtotal: Number(o.subtotal), discount: Number(o.discount),
    deliveryCharge: Number(o.delivery_charge), total: Number(o.total),
    createdAt: new Date(String(o.created_at)).toISOString(),
    items: (itemRows as unknown as Record<string, unknown>[]).map((i) => ({
      name: String(i.name), sku: String(i.sku), size: i.size ? String(i.size) : null,
      colour: i.colour ? String(i.colour) : null, price: Number(i.price), qty: Number(i.qty),
    })),
  };
}
