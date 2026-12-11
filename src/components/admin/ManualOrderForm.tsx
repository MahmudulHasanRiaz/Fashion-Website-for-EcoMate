"use client";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Minus, Plus, Search, Trash2 } from "lucide-react";
import { createManualOrder, type ManualOrderFormState } from "@/server/admin/manual-order-actions";
import { MANUAL_ORDER_SOURCES, ORDER_SOURCE_LABELS, manualAutoDelivery, manualOrderTotals, parseTakaToPoisha } from "@/commerce/manual-order";
import type { ShippingConfig } from "@/commerce/shipping";
import { DISTRICTS, thanasForDistrict } from "@/features/checkout/districts";
import { formatMoney } from "@/lib/money";
import { isValidBdPhone } from "@/lib/phone";
import { AdminAlert, Card, Field, SearchableSelect, inputCls, selectCls, textareaCls } from "./ui";
import { buttonClasses } from "@/components/ui/classes";

interface Hit {
  variantId: string; name: string; sku: string; size: string | null; colour: string | null;
  price: number; stockQty: number; stockTracked: boolean; inStock: boolean; image: string | null;
}
interface Line extends Hit { qty: number }
interface Warnings {
  phoneValid: boolean; blocked: boolean; blockedReason: string | null;
  recentOrders: { number: string; total: number; status: string; createdAt: string; sameItems: boolean }[];
  duplicateOf: string | null;
  customer: { name: string; district: string | null; thana: string | null; addressLine: string | null } | null;
}
export interface ManualGatewayOption { id: string; name: string; accountNumber: string }

const stockLabel = (h: Hit) => !h.inStock ? "Out of stock"
  : h.stockTracked ? `${h.stockQty} in stock` : "In stock (EcoMate)";

export function ManualOrderForm({ shipping, symbol, gateways, connected }: {
  shipping: ShippingConfig; symbol: string; gateways: ManualGatewayOption[]; connected: boolean;
}) {
  const [state, formAction, pending] = useActionState<ManualOrderFormState, FormData>(createManualOrder, {});
  const [lines, setLines] = useState<Line[]>([]);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [district, setDistrict] = useState("");
  const [thana, setThana] = useState("");
  const [address, setAddress] = useState("");
  const [warnings, setWarnings] = useState<Warnings | null>(null);
  const [payment, setPayment] = useState<"cod" | "manual">("cod");
  const [coupon, setCoupon] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMsg, setCouponMsg] = useState("");
  const [manualDiscount, setManualDiscount] = useState("");
  const [deliveryOverride, setDeliveryOverride] = useState("");
  const [shippingOptionId, setShippingOptionId] = useState(shipping.options[0]?.id ?? "");
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);
  // Smart sticky (same as checkout): only when the main Create button is
  // off-screen, never while typing (keyboard/dropdown), above admin nav.
  const ctaRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [ctaInView, setCtaInView] = useState(true);
  const [fieldFocused, setFieldFocused] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const el = ctaRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setCtaInView(Boolean(e?.isIntersecting)), { threshold: 0.1 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const onFocusIn = (e: FocusEvent) => {
      if ((e.target as HTMLElement).matches("input, textarea, select")) setFieldFocused(true);
    };
    const onFocusOut = () => setTimeout(() => {
      const a = document.activeElement as HTMLElement | null;
      setFieldFocused(Boolean(a && form.contains(a) && a.matches("input, textarea, select")));
    }, 120);
    form.addEventListener("focusin", onFocusIn);
    form.addEventListener("focusout", onFocusOut);
    const vv = window.visualViewport;
    let maxH = vv?.height ?? 0;
    const onResize = () => {
      if (!vv) return;
      maxH = Math.max(maxH, vv.height);
      setKeyboardOpen(maxH - vv.height > 150);
    };
    vv?.addEventListener("resize", onResize);
    return () => {
      form.removeEventListener("focusin", onFocusIn);
      form.removeEventListener("focusout", onFocusOut);
      vv?.removeEventListener("resize", onResize);
    };
  }, []);
  const stickyVisible = !ctaInView && !fieldFocused && !keyboardOpen;
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const m = (v: number) => formatMoney(v, symbol);

  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const manualDiscountPoisha = parseTakaToPoisha(manualDiscount) ?? 0;
  // Free-delivery basis matches the server exactly: subtotal - coupon
  // only; the by-hand discount does not count toward the threshold.
  const autoDelivery = manualAutoDelivery(shipping, {
    subtotal, couponDiscount,
    optionId: shippingOptionId, district: district || undefined,
  });
  const totals = manualOrderTotals({
    subtotal, couponDiscount, manualDiscount: manualDiscountPoisha,
    autoDelivery, deliveryOverride: deliveryOverride ? parseTakaToPoisha(deliveryOverride) : null,
  });

  function onSearch(q: string) {
    setQuery(q);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (q.trim().length < 2) { setHits([]); return; }
    searchTimer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/admin/manual-order?q=${encodeURIComponent(q)}`);
        const data = await res.json().catch(() => ({ hits: [] }));
        setHits(Array.isArray(data.hits) ? data.hits : []);
      } catch { setHits([]); } finally { setSearching(false); }
    }, 250);
  }
  function addLine(hit: Hit) {
    setLines((prev) => {
      const found = prev.find((l) => l.variantId === hit.variantId);
      if (found) return prev.map((l) => l.variantId === hit.variantId ? { ...l, qty: Math.min(99, l.qty + 1) } : l);
      return [...prev, { ...hit, qty: 1 }];
    });
    setQuery(""); setHits([]);
  }
  const setQty = (id: string, qty: number) =>
    setLines((prev) => prev.map((l) => l.variantId === id ? { ...l, qty: Math.max(1, Math.min(99, qty)) } : l));

  // Blocked / duplicate / repeat-customer check once the phone is valid.
  const itemsKey = lines.map((l) => `${l.variantId}x${l.qty}`).join("|");
  useEffect(() => {
    if (!isValidBdPhone(phone)) return;
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/admin/manual-order", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone, items: lines.map((l) => ({ variantId: l.variantId, qty: l.qty })) }),
        });
        setWarnings(await res.json().catch(() => null));
      } catch { setWarnings(null); }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, itemsKey]);

  async function checkCoupon() {
    if (!coupon.trim()) { setCouponDiscount(0); setCouponMsg(""); return; }
    try {
      const res = await fetch("/api/coupon", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: coupon.trim(), subtotal }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && typeof data.discount === "number") {
        setCouponDiscount(data.discount); setCouponMsg(`Coupon applied: −${m(data.discount)}`);
      } else { setCouponDiscount(0); setCouponMsg("Coupon is not valid for this order."); }
    } catch { setCouponDiscount(0); setCouponMsg("Could not check the coupon."); }
  }

  const activeWarnings = isValidBdPhone(phone) ? warnings : null;
  const dupNumber = activeWarnings?.duplicateOf ?? null;
  const blocked = activeWarnings?.blocked || state.blocked;
  const thanas = thanasForDistrict(district);

  return (
    <form ref={formRef} action={formAction} className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)] items-start gap-3 pb-24 lg:grid-cols-3 lg:pb-0">
      <input type="hidden" name="items" value={JSON.stringify(lines.map((l) => ({ variantId: l.variantId, qty: l.qty })))} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <div className="grid min-w-0 gap-3 lg:col-span-2">
        {state.error && <AdminAlert tone={state.blocked || state.duplicateOf ? "warning" : "danger"} className="mb-0">{state.error}</AdminAlert>}
        <Card title="Products">
          <div className="relative">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(e) => onSearch(e.target.value)} autoComplete="off"
              placeholder="Search product name or SKU" aria-label="Search products" className={`${inputCls} !pl-9`} />
          </div>
          {searching && <p className="mt-2 text-xs text-muted-foreground">Searching…</p>}
          {hits.length > 0 && (
            <ul className="mt-2 grid max-h-72 gap-1 overflow-y-auto">
              {hits.map((h) => (
                <li key={h.variantId}>
                  <button type="button" disabled={!h.inStock} onClick={() => addLine(h)}
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-md border border-border px-2 py-1.5 text-left text-sm hover:bg-surface disabled:opacity-50">
                    {h.image
                      ? <img src={h.image} alt="" className="h-10 w-8 shrink-0 rounded object-cover" />
                      : <span className="h-10 w-8 shrink-0 rounded bg-surface" aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{h.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[h.size, h.colour].filter(Boolean).join(" / ") || h.sku} · {stockLabel(h)}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{m(h.price)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {lines.length === 0
            ? <p className="mt-3 text-sm text-muted-foreground">No products yet — search above to add.</p>
            : (
              <ul className="mt-3 grid gap-2">
                {lines.map((l) => (
                  <li key={l.variantId} className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm">
                    {l.image
                      ? <img src={l.image} alt="" className="h-11 w-9 shrink-0 rounded object-cover" />
                      : <span className="h-11 w-9 shrink-0 rounded bg-surface" aria-hidden />}
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="block truncate font-medium">{l.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[l.size, l.colour].filter(Boolean).join(" / ") || l.sku} · {m(l.price)} · {stockLabel(l)}
                      </span>
                    </span>
                    <span className="ml-auto flex shrink-0 items-center gap-1">
                      <button type="button" aria-label="Decrease quantity" onClick={() => setQty(l.variantId, l.qty - 1)}
                        className="grid min-h-9 min-w-9 place-items-center rounded-md border border-border"><Minus size={14} /></button>
                      <input aria-label="Quantity" inputMode="numeric" value={l.qty}
                        onChange={(e) => setQty(l.variantId, Number(e.target.value) || 1)}
                        className="min-h-9 w-11 rounded-md border border-border bg-background text-center text-sm tabular-nums" />
                      <button type="button" aria-label="Increase quantity" onClick={() => setQty(l.variantId, l.qty + 1)}
                        className="grid min-h-9 min-w-9 place-items-center rounded-md border border-border"><Plus size={14} /></button>
                    </span>
                    <span className="min-w-14 shrink-0 text-right font-semibold tabular-nums">{m(l.price * l.qty)}</span>
                    <button type="button" aria-label={`Remove ${l.name}`}
                      onClick={() => setLines((p) => p.filter((x) => x.variantId !== l.variantId))}
                      className="grid min-h-9 min-w-9 shrink-0 place-items-center rounded-md text-danger"><Trash2 size={15} /></button>
                  </li>
                ))}
              </ul>
            )}
        </Card>

        <Card title="Customer">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name">
              <input name="name" required value={name} onChange={(e) => setName(e.target.value)}
                autoComplete="off" placeholder="Customer name" className={inputCls} />
            </Field>
            <Field label="Mobile number">
              <input name="phone" required value={phone} onChange={(e) => setPhone(e.target.value)}
                inputMode="tel" autoComplete="off" placeholder="01712345678" className={inputCls} />
            </Field>
          </div>
          {phone && !isValidBdPhone(phone) && (
            <p className="mt-2 text-xs text-danger">Enter a valid mobile number, e.g. 01712345678</p>
          )}
          {blocked && (
            <div className="mt-3 grid gap-2">
              <AdminAlert tone="danger" className="mb-0">
                <span className="inline-flex items-center gap-1.5"><AlertTriangle size={15} aria-hidden />
                  {activeWarnings?.blockedReason ?? "This phone number is on the blocked list."}</span>
              </AdminAlert>
              <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="confirmBlocked" className="h-5 w-5" />
                I checked with the customer — create the order anyway
              </label>
            </div>
          )}
          {activeWarnings?.customer && !name && (
            <button type="button" className="mt-2 text-sm font-semibold underline"
              onClick={() => {
                setName(activeWarnings!.customer!.name);
                if (activeWarnings!.customer!.district) setDistrict(activeWarnings!.customer!.district);
                if (activeWarnings!.customer!.thana) setThana(activeWarnings!.customer!.thana);
                if (activeWarnings!.customer!.addressLine) setAddress(activeWarnings!.customer!.addressLine);
              }}>
              Repeat customer — fill last name &amp; address
            </button>
          )}
          {activeWarnings && activeWarnings.recentOrders.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Recent orders from this number: {activeWarnings.recentOrders
                .map((o) => `${o.number} (${m(o.total)}, ${o.status})`).join(" · ")}
            </p>
          )}
          {(dupNumber || state.duplicateOf) && (
            <div className="mt-3 grid gap-2">
              <AdminAlert tone="warning" className="mb-0">
                Possible duplicate of order {state.duplicateOf ?? dupNumber} — same phone and items in the last 24 hours.
              </AdminAlert>
              <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="confirmDuplicate" className="h-5 w-5" />
                This is a separate order — create it
              </label>
            </div>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="District">
              <SearchableSelect key={`d-${district}`} name="district" required defaultValue={district} placeholder="Select district"
                options={DISTRICTS.map((d) => ({ value: d, label: d }))}
                onValueChange={(v) => { setDistrict(v); setThana(""); }} />
            </Field>
            <Field label="Thana / Upazila">
              <SearchableSelect key={`t-${district}-${thana}`} name="thana" defaultValue={thana} placeholder={district ? "Select thana" : "Select district first"}
                options={thanas.map((t) => ({ value: t, label: t }))}
                onValueChange={setThana} />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="Full address">
              <textarea name="addressLine" required rows={2} value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House, road, area" className={textareaCls} />
            </Field>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Order source">
              <select name="source" required defaultValue="phone" className={selectCls}>
                {MANUAL_ORDER_SOURCES.map((s) => <option key={s} value={s}>{ORDER_SOURCE_LABELS[s]}</option>)}
              </select>
            </Field>
            <Field label="Email (optional)">
              <input name="email" type="email" autoComplete="off" placeholder="customer@example.com" className={inputCls} />
            </Field>
          </div>
          <div className="mt-3">
            <Field label="Note (optional)">
              <textarea name="note" rows={2} placeholder="Delivery instruction, call note…" className={textareaCls} />
            </Field>
          </div>
        </Card>
      </div>

      <div className="grid min-w-0 content-start gap-3">
        <Card title="Payment">
          <div className="grid gap-2">
            <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
              <input type="radio" name="paymentMethod" value="cod" checked={payment === "cod"}
                onChange={() => setPayment("cod")} className="h-5 w-5" /> Cash on delivery
            </label>
            <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
              <input type="radio" name="paymentMethod" value="manual" checked={payment === "manual"}
                onChange={() => setPayment("manual")} disabled={gateways.length === 0} className="h-5 w-5" />
              Manual payment{gateways.length === 0 ? " (no gateway set up)" : ""}
            </label>
          </div>
          {payment === "manual" && (
            <div className="mt-3 grid gap-3">
              <Field label="Gateway">
                <select name="manualGatewayId" required className={selectCls}>
                  {gateways.map((g) => <option key={g.id} value={g.id}>{g.name} · {g.accountNumber}</option>)}
                </select>
              </Field>
              <Field label="Transaction ID">
                <input name="transactionId" required autoComplete="off" placeholder="e.g. 9HX7K2LMNP" className={inputCls} />
              </Field>
              <Field label="Sender number">
                <input name="senderNumber" required inputMode="tel" autoComplete="off"
                  placeholder="Number payment was sent from" className={inputCls} />
              </Field>
              <p className="text-xs text-muted-foreground">
                {connected
                  ? "Payment verification happens in EcoMate; the verdict syncs back here."
                  : "Saved as pending verification — approve it from the order page."}
              </p>
            </div>
          )}
        </Card>

        <Card title="Totals">
          <div className="grid gap-3">
            {shipping.mode === "options" && (
              <Field label="Delivery option">
                <select name="shippingOptionId" value={shippingOptionId}
                  onChange={(e) => setShippingOptionId(e.target.value)} className={selectCls}>
                  {shipping.options.map((o) => (
                    <option key={o.id} value={o.id}>{o.label} · {m(o.charge)}</option>
                  ))}
                </select>
              </Field>
            )}
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Field label="Coupon (optional)">
                  <input name="couponCode" value={coupon} autoComplete="off"
                    onChange={(e) => { setCoupon(e.target.value); setCouponDiscount(0); setCouponMsg(""); }}
                    placeholder="Coupon code" className={inputCls} />
                </Field>
              </div>
              <button type="button" onClick={checkCoupon} className={buttonClasses("outline", "shrink-0")}>Check</button>
            </div>
            {couponMsg && <p className="text-xs text-muted-foreground">{couponMsg}</p>}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 [&>*]:min-w-0">
              <Field label={`Discount (${symbol})`}>
                <input name="manualDiscount" inputMode="decimal" value={manualDiscount}
                  onChange={(e) => setManualDiscount(e.target.value)} placeholder="0" className={inputCls} />
              </Field>
              <Field label={`Delivery (${symbol})`}>
                <input name="deliveryOverride" inputMode="decimal" value={deliveryOverride}
                  onChange={(e) => setDeliveryOverride(e.target.value)}
                  placeholder={lines.length ? String(autoDelivery / 100) : "Add a product first"} disabled={lines.length === 0} className={inputCls} />
              </Field>
            </div>
            <p className="-mt-1 text-xs text-muted-foreground">
              {lines.length ? <>Delivery auto: {m(autoDelivery)}{deliveryOverride ? " — overridden above" : " — type to override"}</> : "Delivery is calculated once a product is added."}
            </p>
            <dl className="grid gap-1 border-t border-border pt-2 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{m(subtotal)}</dd></div>
              {totals.ok && totals.discount > 0 && (
                <div className="flex justify-between"><dt>Discount</dt><dd className="tabular-nums">−{m(totals.discount)}</dd></div>
              )}
              <div className="flex justify-between"><dt>Delivery</dt>
                <dd className="tabular-nums">{lines.length && totals.ok ? m(totals.delivery) : "—"}</dd></div>
              <div className="flex justify-between text-base font-bold"><dt>Total</dt>
                <dd className="tabular-nums">{totals.ok ? m(totals.total) : "—"}</dd></div>
            </dl>
            {!totals.ok && <p className="text-xs text-danger">{totals.error}</p>}
            <div ref={ctaRef}>
              <button type="submit" disabled={pending || lines.length === 0 || !totals.ok}
                className={`${buttonClasses("primary")} w-full`}>
                {pending ? "Creating…" : `Create order${totals.ok ? ` · ${m(totals.total)}` : ""}`}
              </button>
            </div>
          </div>
        </Card>
      </div>

      <div aria-hidden={!stickyVisible}
        className={`fixed inset-x-0 bottom-[calc(3.375rem+env(safe-area-inset-bottom))] z-(--z-toolbar) border-t border-border bg-background/95 p-3 backdrop-blur transition-[transform,opacity] duration-(--motion-base) motion-reduce:transition-none md:bottom-0 md:pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden ${
          stickyVisible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-full opacity-0"}`}>
        <button type="submit" tabIndex={stickyVisible ? 0 : -1} disabled={pending || lines.length === 0 || !totals.ok}
          className={`${buttonClasses("primary")} w-full`}>
          {pending ? "Creating…" : `Create order${totals.ok ? ` · ${m(totals.total)}` : ""}`}
        </button>
      </div>
    </form>
  );
}
