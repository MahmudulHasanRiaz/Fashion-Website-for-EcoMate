"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
import { shippingCharge, type ShippingConfig } from "@/commerce/shipping";
import { DISTRICTS, THANAS } from "@/features/checkout/districts";
import { validateCheckout, firstErrorField, type CheckoutErrors, type CheckoutField } from "@/features/checkout/validation";
import { fetchJson } from "@/lib/fetch-json";
import { SearchableField } from "./SearchableField";
import { captureAttribution, track } from "./track";
import { buttonClasses, inputCls as sharedInputCls, labelCls } from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import { alertCls, cardCls as panelCls, chipCls, containerWide, summaryCls, textareaCls } from "./recipes";

export interface GatewayOption { id: string; name: string; accountNumber: string; accountType: string | null; instructions: string | null; }
export function CheckoutForm({ shipping, codEnabled, gateways }: { shipping: ShippingConfig; codEnabled: boolean; gateways: GatewayOption[] }) {
  const { items, subtotal, clear, reprice, hydrated, currencySymbol } = useCart();
  const router = useRouter();
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [district, setDistrict] = useState(""); const [thana, setThana] = useState("");
  const [address, setAddress] = useState("");
  const [optionId, setOptionId] = useState(shipping.options[0]?.id ?? "");
  const [payment, setPayment] = useState<"cod" | "manual">(codEnabled ? "cod" : "manual");
  const [gatewayId, setGatewayId] = useState(gateways[0]?.id ?? "");
  const [txn, setTxn] = useState(""); const [sender, setSender] = useState("");
  const [coupon, setCoupon] = useState(""); const [discount, setDiscount] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [cartNotice, setCartNotice] = useState("");
  // Client-generated idempotency key per checkout attempt: a retry after a
  // lost response replays the same order instead of duplicating it. Reset
  // when the bag contents change (a genuinely new attempt).
  const idempotencyKey = useRef("");
  const bagSignature = items.map((i) => `${i.variantId}x${i.qty}`).join(",");
  useEffect(() => { idempotencyKey.current = ""; }, [bagSignature]);
  const [couponMsg, setCouponMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const delivery = useMemo(
    () => shippingCharge(shipping, { subtotal: subtotal - discount, optionId, district }),
    [shipping, subtotal, discount, optionId, district]);
  // "Free" is only honest once we know where it is going (or a free-delivery
  // threshold is met). Before a district is chosen, show it as to-be-calculated.
  const freeByThreshold = shipping.freeDeliveryMin > 0 && subtotal - discount >= shipping.freeDeliveryMin;
  const deliveryKnown = freeByThreshold || shipping.mode === "options" || !shipping.districtEnabled || Boolean(district);
  const total = subtotal - discount + (deliveryKnown ? delivery : 0);
  const gateway = gateways.find((g) => g.id === gatewayId);
  const inputCls = (field?: CheckoutField) =>
    `${sharedInputCls} ${field && errors[field] ? "border-danger ring-2 ring-danger/30" : ""}`;
  const fieldError = (field: CheckoutField) =>
    errors[field] ? <p id={`checkout-${field}-error`} role="alert" className="mt-1 text-sm font-medium text-danger">{errors[field]}</p> : null;
  const cardCls = (selected: boolean) =>
    `flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm tabular-nums transition-colors duration-(--motion-fast) hover:border-ring focus-within:outline-2 focus-within:outline-ring ${selected ? "border-brand bg-surface font-medium ring-1 ring-brand" : "border-border-strong"}`;

  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (checkoutTracked.current || items.length === 0) return;
    checkoutTracked.current = true;
    track("InitiateCheckout", items.map((i) => ({ sku: i.sku, name: i.name, pricePoisha: i.price, qty: i.qty })));
  }, [items]);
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
  // Revalidate prices/availability + coupon against the server on load and
  // on every bag change; surface price changes instead of silently
  // charging a different total than displayed.
  const validatedFor = useRef("");
  useEffect(() => {
    if (items.length === 0) return;
    const key = `${bagSignature}|${appliedCoupon}`;
    if (validatedFor.current === key) return;
    validatedFor.current = key;
    let cancelled = false;
    fetch("/api/cart/validate", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
        couponCode: appliedCoupon || undefined,
      }),
    }).then((r) => r.json()).then((data: {
      lines?: { variantId: string; price: number; available: boolean }[];
      discount?: number; couponError?: string | null;
    }) => {
      if (cancelled || !data.lines) return;
      const changed = data.lines.some((l) => {
        const item = items.find((i) => i.variantId === l.variantId);
        return item && (!l.available || l.price !== item.price);
      });
      if (changed) {
        reprice(data.lines);
        setCartNotice("Prices or availability changed since you added these items — your bag has been updated.");
      }
      if (appliedCoupon) {
        setDiscount(data.discount ?? 0);
        if (data.couponError) setCouponMsg({ kind: "error", text: data.couponError });
      }
    }).catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bagSignature, appliedCoupon]);
  async function applyCoupon() {
    if (!coupon.trim() || couponBusy) return;
    setCouponBusy(true); setCouponMsg(null);
    try {
      const res = await fetchJson<{ discount: number }>("/api/coupon", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: coupon, subtotal }),
      });
      if (!res.ok) { setDiscount(0); setAppliedCoupon(""); setCouponMsg({ kind: "error", text: res.error }); return; }
      setDiscount(res.data.discount);
      setAppliedCoupon(coupon.trim().toUpperCase());
      setCouponMsg({ kind: "success", text: `Coupon applied — you save ${formatMoney(res.data.discount, currencySymbol)}` });
    } finally {
      setCouponBusy(false);
    }
  }
  async function copyNumber() {
    if (!gateway) return;
    try {
      await navigator.clipboard.writeText(gateway.accountNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable — number stays visible to copy manually */ }
  }
  function scrollToField(field: CheckoutField) {
    const el = formRef.current?.querySelector<HTMLElement>(`#checkout-${field}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.focus({ preventScroll: true });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fieldErrors = validateCheckout({
      name, phone, district, thana, address,
      districtRequired: shipping.districtEnabled && shipping.districtRequired,
      thanaRequired: shipping.thanaEnabled && shipping.thanaRequired,
      payment, hasGateway: Boolean(gateway), transactionId: txn, senderNumber: sender,
    });
    setErrors(fieldErrors);
    const first = firstErrorField(fieldErrors);
    if (first) { scrollToField(first); return; }
    setBusy(true); setError("");
    if (!idempotencyKey.current)
      idempotencyKey.current = crypto.randomUUID().replaceAll("-", "");
    try {
      const res = await fetchJson<{ number: string; accessToken?: string }>("/api/checkout", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name, phone, district: district || undefined, thana: thana || undefined, addressLine: address,
          shippingOptionId: shipping.mode === "options" ? optionId : undefined,
          paymentMethod: payment, manualGatewayId: payment === "manual" ? gatewayId : undefined,
          transactionId: payment === "manual" ? txn : undefined, senderNumber: payment === "manual" ? sender : undefined,
          // Send the coupon whenever one was applied — even at ৳0 discount
          // the usage must be counted.
          couponCode: appliedCoupon || undefined,
          idempotencyKey: idempotencyKey.current,
          items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })), attribution: captureAttribution(),
        }),
      });
      if (!res.ok) { setError(res.error); return; }
      clear();
      router.push(`/order/${res.data.number}${res.data.accessToken ? `?t=${res.data.accessToken}` : ""}`);
    } finally {
      setBusy(false);
    }
  }
  if (!hydrated) return (
    <div className="space-y-3" role="status" aria-label="Loading checkout">
      {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-surface" />)}
    </div>
  );
  if (items.length === 0) return (
    <EmptyState title="Your bag is empty" body="Add something you love and it will show up here."
      actionHref="/shop" actionLabel="Start shopping" />
  );
  const thanaOptions = district ? THANAS[district] : undefined;
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-6 pb-40 md:pb-28 lg:grid-cols-[1fr_380px] lg:gap-8 lg:pb-0">
      <div className="space-y-6">
        <section>
          <h2 className="text-lg font-bold">Your details</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="checkout-name" className={labelCls}>Name</label>
              <input id="checkout-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "checkout-name-error" : undefined}
                className={inputCls("name")} placeholder="Your full name" />
              {fieldError("name")}
            </div>
            <div>
              <label htmlFor="checkout-phone" className={labelCls}>Mobile number</label>
              <input id="checkout-phone" autoComplete="tel" type="tel" value={phone}
                onChange={(e) => setPhone(e.target.value)} onBlur={captureLead}
                aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "checkout-phone-error" : undefined}
                className={inputCls("phone")} placeholder="01XXXXXXXXX" inputMode="tel" />
              {fieldError("phone")}
            </div>
          </div>
        </section>
        <section>
          <h2 className="text-lg font-bold">Delivery address</h2>
          {shipping.mode === "options" && (
            <div className="mt-3 space-y-2">
              {shipping.options.map((o) => (
                <label key={o.id} className={cardCls(optionId === o.id)}>
                  <input type="radio" name="shipping-option" checked={optionId === o.id} onChange={() => setOptionId(o.id)} className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 flex-1">{o.label}</span>
                  <span aria-hidden className="grid w-4 shrink-0 place-items-center">{optionId === o.id ? <Check size={16} /> : null}</span>
                  <span className="font-bold">{o.charge === 0 ? "Free" : formatMoney(o.charge, currencySymbol)}</span>
                </label>
              ))}
            </div>
          )}
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {shipping.districtEnabled && (
              <SearchableField id="checkout-district" label={`District${shipping.districtRequired ? " *" : ""}`}
                value={district} options={[...DISTRICTS]} placeholder="Select district"
                error={errors.district} autoComplete="address-level1"
                onChange={(v) => { setDistrict(v); setThana(""); }} />
            )}
            {shipping.thanaEnabled && (thanaOptions && thanaOptions.length > 5 ? (
              <SearchableField id="checkout-thana" label={`Thana / Upazila${shipping.thanaRequired ? " *" : ""}`}
                value={thana} options={thanaOptions} placeholder="Select thana"
                error={errors.thana} autoComplete="address-level2" onChange={setThana} />
            ) : (
              <div>
                <label htmlFor="checkout-thana" className={labelCls}>Thana / Upazila{shipping.thanaRequired ? " *" : ""}</label>
                {thanaOptions ? (
                  <select id="checkout-thana" value={thana} autoComplete="address-level2"
                    aria-invalid={Boolean(errors.thana)} onChange={(e) => setThana(e.target.value)} className={inputCls("thana")}>
                    <option value="">Select thana</option>
                    {thanaOptions.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                ) : (
                  <input id="checkout-thana" value={thana} autoComplete="address-level2"
                    aria-invalid={Boolean(errors.thana)} onChange={(e) => setThana(e.target.value)}
                    className={inputCls("thana")} placeholder="Thana / Upazila" />
                )}
                {fieldError("thana")}
              </div>
            ))}
          </div>
          <div className="mt-4">
            <label htmlFor="checkout-address" className={labelCls}>Full address</label>
            <textarea id="checkout-address" autoComplete="street-address" value={address}
              onChange={(e) => setAddress(e.target.value)} rows={2}
              aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? "checkout-address-error" : undefined}
              className={`${textareaCls} ${errors.address ? "border-danger ring-2 ring-danger/30" : ""}`} placeholder="House, road, area" />
            {fieldError("address")}
          </div>
        </section>
        <section>
          <h2 className="text-lg font-bold">Payment</h2>
          <div className="mt-3 space-y-2">
            {codEnabled && (
              <label className={cardCls(payment === "cod")}>
                <input type="radio" name="payment" checked={payment === "cod"} onChange={() => setPayment("cod")} className="h-5 w-5 shrink-0" />
                <span className="min-w-0 flex-1">Cash on delivery</span>
                <span aria-hidden className="grid w-4 shrink-0 place-items-center">{payment === "cod" ? <Check size={16} /> : null}</span>
              </label>
            )}
            {gateways.length > 0 && (
              <label className={cardCls(payment === "manual")}>
                <input type="radio" name="payment" checked={payment === "manual"} onChange={() => setPayment("manual")} className="h-5 w-5 shrink-0" />
                <span className="min-w-0 flex-1">Mobile banking (bKash / Nagad)</span>
                <span aria-hidden className="grid w-4 shrink-0 place-items-center">{payment === "manual" ? <Check size={16} /> : null}</span>
              </label>
            )}
          </div>
          {fieldError("payment")}
          {payment === "manual" && gateway && (
            <div className={`${panelCls} mt-3 text-sm`}>
              <div className="flex flex-wrap gap-2">
                {gateways.map((g) => (
                  <button type="button" key={g.id} onClick={() => setGatewayId(g.id)} aria-pressed={gatewayId === g.id}
                    className={chipCls(gatewayId === g.id)}>{g.name}</button>
                ))}
              </div>
              <p className="mt-3 tabular-nums">Send <span className="font-bold">{formatMoney(total, currencySymbol)}</span> to {gateway.name} {gateway.accountType ?? ""} number</p>
              <p className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold tracking-wide tabular-nums [overflow-wrap:anywhere]">{gateway.accountNumber}</span>
                <button type="button" onClick={copyNumber}
                  className={chipCls(false, "font-semibold")}>
                  {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                  {copied ? "Copied" : "Copy number"}
                </button>
              </p>
              <p className="mt-2 text-muted-foreground">Then enter the transaction ID below.</p>
              {gateway.instructions ? <p className="mt-1 text-muted-foreground">{gateway.instructions}</p> : null}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="checkout-transactionId" className={labelCls}>Transaction ID</label>
                  <input id="checkout-transactionId" autoComplete="off" value={txn} onChange={(e) => setTxn(e.target.value)}
                    aria-invalid={Boolean(errors.transactionId)} className={inputCls("transactionId")} placeholder="e.g. 9HX7K2LMNP" />
                  {fieldError("transactionId")}
                </div>
                <div>
                  <label htmlFor="checkout-senderNumber" className={labelCls}>Your {gateway.name} number</label>
                  <input id="checkout-senderNumber" autoComplete="tel" type="tel" value={sender}
                    onChange={(e) => setSender(e.target.value)}
                    aria-invalid={Boolean(errors.senderNumber)} className={inputCls("senderNumber")} placeholder="01XXXXXXXXX" inputMode="tel" />
                  {fieldError("senderNumber")}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
      <aside className={summaryCls} aria-label="Order summary">
        <h2 className="text-lg font-bold">Order summary</h2>
        <ul className="mt-3 space-y-3">
          {items.map((i) => (
            <li key={i.variantId} className="flex items-center gap-3">
              {i.image
                ? <img src={i.image} alt="" className="h-14 w-11 shrink-0 rounded-md object-cover" />
                : <span className="h-14 w-11 shrink-0 rounded-md bg-background" aria-hidden />}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{i.name}</span>
                <span className="block text-xs tabular-nums text-muted-foreground">
                  {[i.size ? `Size ${i.size}` : null, i.colour].filter(Boolean).join(" · ") || i.sku} × {i.qty}
                </span>
              </span>
              <span className="shrink-0 font-medium tabular-nums">{formatMoney(i.price * i.qty, currencySymbol)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex gap-2">
          <input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="Coupon code" aria-label="Coupon code"
            autoComplete="off" className={`${sharedInputCls} min-w-0 flex-1 uppercase`} />
          <button type="button" onClick={applyCoupon} disabled={couponBusy || !coupon.trim()}
            className={buttonClasses("outline", "shrink-0")}>
            {couponBusy ? "Applying..." : "Apply"}
          </button>
        </div>
        {couponMsg ? (
          <p role="status" className={alertCls(couponMsg.kind === "success" ? "success" : "danger", "mt-3 font-medium tabular-nums")}>
            {couponMsg.kind === "success" ? "✓ " : ""}{couponMsg.text}
          </p>
        ) : null}
        {cartNotice ? (
          <p role="status" className={alertCls("warning", "mt-3 font-medium")}>{cartNotice}</p>
        ) : null}
        <dl className="mt-4 space-y-1.5 border-t border-border pt-4 tabular-nums">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-medium">{formatMoney(subtotal, currencySymbol)}</dd></div>
          {discount > 0 && <div className="flex justify-between"><dt>Discount</dt><dd className="font-medium">−{formatMoney(discount, currencySymbol)}</dd></div>}
          <div className="flex justify-between"><dt>Delivery</dt>
            <dd className="font-medium">{!deliveryKnown ? "Calculated after district" : delivery === 0 ? "Free" : formatMoney(delivery, currencySymbol)}</dd></div>
          <div className="flex justify-between border-t border-border pt-2 text-base font-bold">
            <dt>Total{deliveryKnown ? "" : " (before delivery)"}</dt><dd>{formatMoney(total, currencySymbol)}</dd></div>
        </dl>
        {error ? <p role="alert" className={alertCls("danger", "mt-3 font-medium")}>{error}</p> : null}
        <p className="mt-3 text-xs leading-loose text-muted-foreground">
          By placing this order you agree to our{" "}
          <Link href="/pages/terms-and-conditions" className="font-medium underline">Terms and conditions</Link>,{" "}
          <Link href="/pages/privacy-policy" className="font-medium underline">Privacy policy</Link> and{" "}
          <Link href="/pages/returns-and-refunds" className="font-medium underline">Returns policy</Link>.
        </p>
        <button disabled={busy} className={buttonClasses("primary", "mt-4 hidden w-full lg:block")}>
          {busy ? "Placing order..." : "Place order"}
        </button>
        <p className="mt-2 hidden text-center text-xs text-muted-foreground lg:block">Cash on delivery all over Bangladesh</p>
      </aside>
      {/* Mobile sticky total + CTA — always visible while filling the form. */}
      <div className="fixed inset-x-0 bottom-(--bottom-nav-h) z-(--z-sticky) border-t border-border bg-background py-3 md:bottom-0 md:pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className={containerWide}>
        {error ? <p role="alert" className={alertCls("danger", "mb-2 font-medium")}>{error}</p> : null}
        <div className="flex items-center gap-3">
          <p className="min-w-0">
            <span className="block text-xs text-muted-foreground">Total{deliveryKnown ? "" : " (before delivery)"}</span>
            <span className="block text-lg font-bold leading-tight tabular-nums">{formatMoney(total, currencySymbol)}</span>
          </p>
          <button disabled={busy} className={buttonClasses("primary", "min-w-0 flex-1")}>
            <span className="truncate">{busy ? "Placing order..." : "Place order"}</span>
          </button>
        </div>
        </div>
      </div>
    </form>
  );
}
