import { notFound } from "next/navigation";
import { formatDhakaDate } from "@/lib/date";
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
  return <div className="mx-auto max-w-[210mm] bg-white p-4 text-black tabular-nums sm:p-8 print:p-0">
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>{config.theme.logo ? <img src={config.theme.logo} alt="" className="mb-2 h-10 w-auto max-w-56 object-contain object-left" /> : null}
        <h1 className="font-bold">{config.storeName}</h1>
        {config.storeAddress && <p className="text-sm">{config.storeAddress}</p>}
        {config.storePhone && <p className="text-sm">{config.storePhone}</p>}
        {config.storeEmail && <p className="text-sm">{config.storeEmail}</p>}</div>
      <div className="text-right"><p className="text-xl font-bold">Invoice</p><p className="text-sm break-all">Order #{o.number}</p>
        <p className="text-sm">{formatDhakaDate(o.createdAt)}</p><PrintButton /></div>
    </div>
    <div className="mb-6 grid gap-4 text-sm break-words sm:grid-cols-2 print:grid-cols-2">
      <div><p className="font-bold">Billed to</p><p>{o.customerName}</p><p>{o.phone}</p>
        {o.email && <p>{o.email}</p>}
        <p>{[o.addressLine, o.thana, o.district].filter(Boolean).join(", ")}</p></div>
      <div className="sm:text-right print:text-right">
        <p><span className="font-bold">Status:</span> <span className="capitalize">{o.status.replaceAll("_", " ")}</span></p>
        <p><span className="font-bold">Payment:</span> {o.paymentMethod === "cod" ? "Cash on delivery" : o.manualGatewayName} · <span className="capitalize">{o.paymentStatus.replaceAll("_", " ")}</span></p>
        {o.transactionId && <p><span className="font-bold">Transaction ID:</span> {o.transactionId}</p>}
        {o.courierName && <p><span className="font-bold">Courier:</span> {o.courierName}{o.courierTrackingId ? ` · ${o.courierTrackingId}` : ""}</p>}
        {o.couponCode && <p><span className="font-bold">Coupon:</span> {o.couponCode}</p>}
      </div>
    </div>
    <table className="w-full text-xs sm:text-sm"><thead><tr className="border-y border-black text-left">
      <th scope="col" className="py-2 pr-2">Item</th><th scope="col" className="hidden py-2 pr-2 sm:table-cell print:table-cell">SKU</th><th scope="col" className="py-2 text-right">Qty</th><th scope="col" className="py-2 text-right">Price</th><th scope="col" className="py-2 text-right">Total</th></tr></thead>
      <tbody>{items.map((i) => <tr key={i.id} className="border-b border-neutral-200">
        <td className="py-2 pr-2 break-words">{i.name}{[i.size, i.colour].filter(Boolean).length ? ` (${[i.size, i.colour].filter(Boolean).join(" / ")})` : ""}</td>
        <td className="hidden py-2 pr-2 break-all sm:table-cell print:table-cell">{i.sku}</td><td className="py-2 text-right">{i.qty}</td>
        <td className="py-2 text-right">{m(i.price)}</td><td className="py-2 text-right">{m(i.price * i.qty)}</td></tr>)}</tbody></table>
    <div className="ml-auto mt-4 grid w-full gap-1 text-sm sm:w-64 print:w-64">
      <div className="flex justify-between"><span>Subtotal</span><span>{m(o.subtotal)}</span></div>
      {o.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>−{m(o.discount)}</span></div>}
      <div className="flex justify-between"><span>Delivery</span><span>{m(o.deliveryCharge)}</span></div>
      <div className="flex justify-between border-t border-black pt-1 font-bold"><span>Total</span><span>{m(o.total)}</span></div>
    </div>
    <p className="mt-8 border-t border-neutral-200 pt-3 text-center text-xs text-neutral-600">
      Thank you for shopping with {config.storeName}.{config.storePhone ? ` Questions? Call ${config.storePhone}.` : ""}
    </p></div>;
}
