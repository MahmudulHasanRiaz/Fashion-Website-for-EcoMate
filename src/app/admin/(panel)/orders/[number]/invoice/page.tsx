import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { orderItems, orders } from "@/server/db/schema";
import { loadStoreConfig } from "@/server/settings/load";
import { formatMoney } from "@/lib/money";
import { PrintButton } from "@/components/admin/PrintButton";
import { requireStaffPage } from "@/server/auth/session";
export const dynamic = "force-dynamic";
export const metadata = { title: "Invoice" };
export default async function InvoicePage({ params }: { params: Promise<{ number: string }> }) {
  await requireStaffPage("manager"); // invoice carries full PII (role matrix)
  const { number } = await params; const db = getDb();
  const rows = await db.select().from(orders).where(eq(orders.number, number)).limit(1);
  const o = rows[0]; if (!o) notFound();
  const [items, config] = await Promise.all([db.select().from(orderItems).where(eq(orderItems.orderId, o.id)), loadStoreConfig()]);
  const m = (v: number) => formatMoney(v, config.currency.symbol);
  return <div className="mx-auto max-w-[210mm] bg-white p-8 text-black print:p-0">
    <div className="mb-6 flex items-start justify-between">
      <div>{config.theme.logo ? <img src={config.theme.logo} alt="" className="mb-2 h-10 object-contain" /> : null}
        <h1 className="font-bold">{config.storeName}</h1>
        {config.storeAddress && <p className="text-sm">{config.storeAddress}</p>}
        {config.storePhone && <p className="text-sm">{config.storePhone}</p>}</div>
      <div className="text-right"><p className="text-xl font-bold">Invoice</p><p className="text-sm">Order #{o.number}</p>
        <p className="text-sm">{o.createdAt.toLocaleDateString("en-GB")}</p><PrintButton /></div>
    </div>
    <div className="mb-6 text-sm"><p className="font-bold">Billed to</p><p>{o.customerName}</p><p>{o.phone}</p>
      <p>{[o.addressLine, o.thana, o.district].filter(Boolean).join(", ")}</p></div>
    <table className="w-full text-sm"><thead><tr className="border-y border-black text-left">
      <th className="py-2">Item</th><th className="py-2">SKU</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Price</th><th className="py-2 text-right">Total</th></tr></thead>
      <tbody>{items.map((i) => <tr key={i.id} className="border-b border-neutral-200">
        <td className="py-2">{i.name}{[i.size, i.colour].filter(Boolean).length ? ` (${[i.size, i.colour].filter(Boolean).join(" / ")})` : ""}</td>
        <td className="py-2">{i.sku}</td><td className="py-2 text-right">{i.qty}</td>
        <td className="py-2 text-right">{m(i.price)}</td><td className="py-2 text-right">{m(i.price * i.qty)}</td></tr>)}</tbody></table>
    <div className="ml-auto mt-4 grid w-64 gap-1 text-sm">
      <div className="flex justify-between"><span>Subtotal</span><span>{m(o.subtotal)}</span></div>
      {o.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>−{m(o.discount)}</span></div>}
      <div className="flex justify-between"><span>Delivery</span><span>{m(o.deliveryCharge)}</span></div>
      <div className="flex justify-between border-t border-black pt-1 font-bold"><span>Total</span><span>{m(o.total)}</span></div>
      <p className="mt-2 capitalize">Payment: {o.paymentMethod === "cod" ? "Cash on delivery" : o.manualGatewayName} · {o.paymentStatus.replaceAll("_", " ")}</p>
    </div></div>;
}
