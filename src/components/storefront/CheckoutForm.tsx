"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
import { shippingCharge, type ShippingConfig } from "@/commerce/shipping";
import { DISTRICTS, THANAS } from "@/features/checkout/districts";
import { captureAttribution } from "./track";

export interface GatewayOption { id: string; name: string; accountNumber: string; accountType: string | null; instructions: string | null; }
export function CheckoutForm({ shipping, codEnabled, gateways }: { shipping: ShippingConfig; codEnabled: boolean; gateways: GatewayOption[] }) {
  const { items, subtotal, clear } = useCart();
  const router = useRouter();
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [district, setDistrict] = useState(""); const [thana, setThana] = useState("");
  const [address, setAddress] = useState("");
  const [optionId, setOptionId] = useState(shipping.options[0]?.id ?? "");
  const [payment, setPayment] = useState<"cod" | "manual">(codEnabled ? "cod" : "manual");
  const [gatewayId, setGatewayId] = useState(gateways[0]?.id ?? "");
  const [txn, setTxn] = useState(""); const [sender, setSender] = useState("");
  const [coupon, setCoupon] = useState(""); const [discount, setDiscount] = useState(0);
  const [couponMsg, setCouponMsg] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const delivery = useMemo(
    () => shippingCharge(shipping, { subtotal: subtotal - discount, optionId, district }),
    [shipping, subtotal, discount, optionId, district]);
  const total = subtotal - discount + delivery;
  const gateway = gateways.find((g) => g.id === gatewayId);
  const inputCls = "mt-1 w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm";
  const labelCls = "block text-sm font-medium";

  const leadSentFor = useRef("");
  /** Incomplete-checkout lead: once name+phone+cart are known, fire-and-forget. */
  function captureLead() {
    const key = `${phone}|${items.map((i) => `${i.variantId}x${i.qty}`).join(",")}`;
    if (!name.trim() || phone.replace(/\D/g, "").length < 11 || items.length === 0 || leadSentFor.current === key) return;
    leadSentFor.current = key;
    fetch("/api/checkout/lead", { method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
      body: JSON.stringify({ name, phone, items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })), attribution: captureAttribution() }) })
      .catch(() => {});
  }
  async function applyCoupon() {
    setCouponMsg("");
    const res = await fetch("/api/coupon", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: coupon, subtotal }) });
    const data = await res.json();
    if (!res.ok) { setDiscount(0); setCouponMsg(data.error ?? "Coupon not valid"); return; }
    setDiscount(data.discount); setCouponMsg(`Coupon applied — you save ${formatMoney(data.discount)}`);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    const attribution = captureAttribution();
    const res = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name, phone, district: district || undefined, thana: thana || undefined, addressLine: address,
        shippingOptionId: shipping.mode === "options" ? optionId : undefined,
        paymentMethod: payment, manualGatewayId: payment === "manual" ? gatewayId : undefined,
        transactionId: payment === "manual" ? txn : undefined, senderNumber: payment === "manual" ? sender : undefined,
        couponCode: discount > 0 ? coupon : undefined,
        items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })), attribution,
      }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Order failed. Please try again."); return; }
    clear();
    router.push(`/order/${data.number}?phone=${encodeURIComponent(phone)}`);
  }
  if (items.length === 0) return (
    <div className="py-16 text-center">
      <p className="text-muted-foreground">Your bag is empty.</p>
      <Link href="/shop" className="mt-4 inline-block rounded-full bg-brand px-6 py-3 text-sm font-semibold text-brand-foreground">Start shopping</Link>
    </div>
  );
  return (
    <form onSubmit={submit} className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <section>
          <h2 className="font-bold">Your details</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <label className={labelCls}>Name<input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Your full name" /></label>
            <label className={labelCls}>Mobile number<input required value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={captureLead} className={inputCls} placeholder="01XXXXXXXXX" inputMode="tel" /></label>
          </div>
        </section>
        <section>
          <h2 className="font-bold">Delivery address</h2>
          {shipping.mode === "options" && (
            <div className="mt-3 space-y-2">
              {shipping.options.map((o) => (
                <label key={o.id} className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm">
                  <input type="radio" name="shipping-option" checked={optionId === o.id} onChange={() => setOptionId(o.id)} />
                  <span className="flex-1 font-medium">{o.label}</span><span className="font-bold">{formatMoney(o.charge)}</span>
                </label>
              ))}
            </div>
          )}
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {shipping.districtEnabled && (
              <label className={labelCls}>District{shipping.districtRequired ? " *" : ""}
                <select value={district} required={shipping.districtRequired}
                  onChange={(e) => { setDistrict(e.target.value); setThana(""); }} className={inputCls}>
                  <option value="">Select district</option>
                  {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select></label>
            )}
            {shipping.thanaEnabled && (
              <label className={labelCls}>Thana / Upazila{shipping.thanaRequired ? " *" : ""}
                {district && THANAS[district] ? (
                  <select value={thana} required={shipping.thanaRequired} onChange={(e) => setThana(e.target.value)} className={inputCls}>
                    <option value="">Select thana</option>
                    {THANAS[district].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                ) : (
                  <input value={thana} required={shipping.thanaRequired} onChange={(e) => setThana(e.target.value)} className={inputCls} placeholder="Thana / Upazila" />
                )}</label>
            )}
          </div>
          <label className={`${labelCls} mt-4`}>Full address
            <textarea required value={address} onChange={(e) => setAddress(e.target.value)} rows={2} className={inputCls}
              placeholder="House, road, area" /></label>
        </section>
        <section>
          <h2 className="font-bold">Payment</h2>
          <div className="mt-3 space-y-2">
            {codEnabled && (
              <label className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm">
                <input type="radio" name="payment" checked={payment === "cod"} onChange={() => setPayment("cod")} />
                <span className="font-medium">Cash on delivery</span>
              </label>
            )}
            {gateways.length > 0 && (
              <label className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm">
                <input type="radio" name="payment" checked={payment === "manual"} onChange={() => setPayment("manual")} />
                <span className="font-medium">Mobile banking (bKash / Nagad)</span>
              </label>
            )}
          </div>
          {payment === "manual" && gateway && (
            <div className="mt-3 rounded-lg bg-surface p-4 text-sm">
              <div className="flex flex-wrap gap-2">
                {gateways.map((g) => (
                  <button type="button" key={g.id} onClick={() => setGatewayId(g.id)}
                    className={`rounded-full border px-4 py-1.5 font-medium ${gatewayId === g.id ? "border-brand bg-brand text-brand-foreground" : "border-border"}`}>{g.name}</button>
                ))}
              </div>
              <p className="mt-3">Send <span className="font-bold">{formatMoney(total)}</span> to {gateway.name} {gateway.accountType ?? ""} number
                <span className="font-bold"> {gateway.accountNumber}</span>, then enter the transaction ID below.</p>
              {gateway.instructions ? <p className="mt-1 text-muted-foreground">{gateway.instructions}</p> : null}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className={labelCls}>Transaction ID<input required value={txn} onChange={(e) => setTxn(e.target.value)} className={inputCls} placeholder="e.g. 9HX7K2LMNP" /></label>
                <label className={labelCls}>Your {gateway.name} number<input value={sender} onChange={(e) => setSender(e.target.value)} className={inputCls} placeholder="01XXXXXXXXX" inputMode="tel" /></label>
              </div>
            </div>
          )}
        </section>
      </div>
      <aside className="h-fit rounded-xl bg-surface p-5 text-sm lg:sticky lg:top-20">
        <h2 className="font-bold">Order summary</h2>
        <ul className="mt-3 space-y-2">
          {items.map((i) => (
            <li key={i.variantId} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">{i.name} <span className="text-muted-foreground">× {i.qty}</span></span>
              <span className="font-medium">{formatMoney(i.price * i.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex gap-2">
          <input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="Coupon code"
            className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 uppercase" />
          <button type="button" onClick={applyCoupon} className="rounded-full border border-border px-4 font-semibold">Apply</button>
        </div>
        {couponMsg ? <p className="mt-2 text-xs font-medium">{couponMsg}</p> : null}
        <dl className="mt-4 space-y-1.5 border-t border-border pt-4">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-medium">{formatMoney(subtotal)}</dd></div>
          {discount > 0 && <div className="flex justify-between"><dt>Discount</dt><dd className="font-medium">−{formatMoney(discount)}</dd></div>}
          <div className="flex justify-between"><dt>Delivery</dt><dd className="font-medium">{delivery === 0 ? "Free" : formatMoney(delivery)}</dd></div>
          <div className="flex justify-between border-t border-border pt-2 text-base font-bold"><dt>Total</dt><dd>{formatMoney(total)}</dd></div>
        </dl>
        {error ? <p className="mt-3 font-medium text-accent">{error}</p> : null}
        <button disabled={busy} className="mt-4 w-full rounded-full bg-brand py-3.5 font-semibold text-brand-foreground disabled:opacity-60">
          {busy ? "Placing order..." : "Place order"}
        </button>
        <p className="mt-2 text-center text-xs text-muted-foreground">Cash on delivery all over Bangladesh</p>
      </aside>
    </form>
  );
}
