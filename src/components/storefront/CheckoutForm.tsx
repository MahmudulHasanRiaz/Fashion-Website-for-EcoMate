"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Copy, MessageCircle, Truck, X } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { formatMoney } from "@/lib/money";
import { shippingCharge, type ShippingConfig } from "@/commerce/shipping";
import { DISTRICTS, THANAS } from "@/features/checkout/districts";
import {
  validateCheckout,
  firstErrorField,
  type CheckoutErrors,
  type CheckoutField,
} from "@/features/checkout/validation";
import { fetchJson } from "@/lib/fetch-json";
import { SearchableField } from "./SearchableField";
import { captureAttribution, track } from "./track";
import {
  buttonClasses,
  inputCls as sharedInputCls,
  labelCls as sharedLabelCls,
} from "@/components/ui/classes";
import { EmptyState } from "@/components/ui/empty-state";
import {
  alertCls,
  cardCls as panelCls,
  chipCls,
  containerWide,
  summaryCls,
  textareaCls,
} from "./recipes";
import {
  CHECKOUT_DRAFT_KEY,
  CHECKOUT_LAST_USED_KEY,
  EMPTY_DRAFT,
  deliverySummaryLines,
  manualPaymentLabel,
  mergePrefill,
  parseDraft,
  serializeDraft,
  whatsappHelpUrl,
  type CheckoutDraft,
} from "@/features/checkout/ux";
import { BD_PHONE_HINT, isValidBdPhone } from "@/lib/phone";
import { useSiteContent } from "./SiteContentProvider";

export interface GatewayOption {
  id: string;
  name: string;
  accountNumber: string;
  accountType: string | null;
  instructions: string | null;
}
export type CheckoutPrefill = Partial<CheckoutDraft>;
/** Shared inputs are already mobile-compact (40px, 16px font — no iOS
 *  zoom); checkout only tightens the label gap. */
const compactInputCls = sharedInputCls;
const labelCls = sharedLabelCls.replace("mb-1.5", "mb-1");
const headingCls = "text-[15px] font-bold leading-tight";
/** Contact/address fields a prefill note may claim, with shopper wording. */
const PREFILL_FIELDS = ["name", "phone", "district", "thana", "address"] as const;
type PrefillField = (typeof PREFILL_FIELDS)[number];
const PREFILL_LABELS: Record<PrefillField, string> = {
  name: "name",
  phone: "mobile",
  district: "district",
  thana: "thana",
  address: "address",
};
/** Fields actually shown for this shipping config — never claim a hidden one. */
function visiblePrefillFields(shipping: ShippingConfig): PrefillField[] {
  return PREFILL_FIELDS.filter(
    (f) =>
      (f !== "district" || shipping.districtEnabled) && (f !== "thana" || shipping.thanaEnabled),
  );
}
/** Visible fields checkout cannot be placed without (mirrored in checkout/page.tsx). */
function requiredPrefillFields(shipping: ShippingConfig): PrefillField[] {
  return visiblePrefillFields(shipping).filter(
    (f) =>
      (f !== "district" || shipping.districtRequired) && (f !== "thana" || shipping.thanaRequired),
  );
}
export function CheckoutForm({
  shipping,
  codEnabled,
  gateways,
  prefill,
  storePhone,
}: {
  shipping: ShippingConfig;
  codEnabled: boolean;
  gateways: GatewayOption[];
  /** Signed-in default address / profile from the server (checkout page). */
  prefill?: CheckoutPrefill;
  storePhone?: string;
}) {
  const { items, subtotal, clear, reprice, hydrated, currencySymbol } = useCart();
  const content = useSiteContent();
  const router = useRouter();
  const initialPrefill = mergePrefill(prefill, EMPTY_DRAFT);
  const [name, setName] = useState(initialPrefill.name);
  const [phone, setPhone] = useState(initialPrefill.phone);
  const [district, setDistrict] = useState(initialPrefill.district);
  const [thana, setThana] = useState(initialPrefill.thana);
  const [address, setAddress] = useState(initialPrefill.address);
  const [optionId, setOptionId] = useState(
    shipping.options.some((o) => o.id === initialPrefill.optionId)
      ? initialPrefill.optionId
      : (shipping.options[0]?.id ?? ""),
  );
  const [payment, setPayment] = useState<"cod" | "manual">(codEnabled ? "cod" : "manual");
  const [gatewayId, setGatewayId] = useState(gateways[0]?.id ?? "");
  const [txn, setTxn] = useState("");
  const [sender, setSender] = useState("");
  const [coupon, setCoupon] = useState("");
  const [discount, setDiscount] = useState(0);
  const [couponOpen, setCouponOpen] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [cartNotice, setCartNotice] = useState("");
  // Client-generated idempotency key per checkout attempt: a retry after a
  // lost response replays the same order instead of duplicating it. Reset
  // when the bag contents change (a genuinely new attempt).
  const idempotencyKey = useRef("");
  const bagSignature = items.map((i) => `${i.variantId}x${i.qty}`).join(",");
  useEffect(() => {
    idempotencyKey.current = "";
  }, [bagSignature]);
  // Guest draft / last-used details fill only fields the account prefill
  // left empty (and only while still empty, so typing is never clobbered).
  const draftLoaded = useRef(false);
  // Fields the on-device draft/last-used details actually filled (server
  // prefill wins per field), so the prefill note claims only those.
  const [localPrefillFields, setLocalPrefillFields] = useState<PrefillField[]>([]);
  const [prefillChecked, setPrefillChecked] = useState(false);
  useEffect(() => {
    if (draftLoaded.current) return;
    draftLoaded.current = true;
    let done = false;
    const raf = requestAnimationFrame(() => {
      done = true;
      try {
        const local = parseDraft(
          localStorage.getItem(CHECKOUT_DRAFT_KEY) ?? localStorage.getItem(CHECKOUT_LAST_USED_KEY),
        );
        setLocalPrefillFields(
          visiblePrefillFields(shipping).filter((f) => local[f].trim() && !prefill?.[f]?.trim()),
        );
        const merged = mergePrefill(prefill, local);
        setName((v) => v || merged.name);
        setPhone((v) => v || merged.phone);
        setDistrict((v) => v || merged.district);
        setThana((v) => v || merged.thana);
        setAddress((v) => v || merged.address);
        if (merged.optionId && shipping.options.some((o) => o.id === merged.optionId))
          setOptionId((v) => (prefill?.optionId ? v : merged.optionId));
      } catch {
        /* private mode: checkout still works without a draft */
      } finally {
        setPrefillChecked(true);
      }
    });
    return () => {
      // StrictMode remount before the frame ran: allow the retry to load.
      if (!done) {
        cancelAnimationFrame(raf);
        draftLoaded.current = false;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Persist the draft (contact/address only — serializeDraft allowlists
  // fields, payment data is never stored) so a refresh loses nothing.
  useEffect(() => {
    if (!draftLoaded.current) return;
    const t = setTimeout(() => {
      try {
        const raw = serializeDraft({ name, phone, district, thana, address, optionId });
        if (raw === "{}") localStorage.removeItem(CHECKOUT_DRAFT_KEY);
        else localStorage.setItem(CHECKOUT_DRAFT_KEY, raw);
      } catch {
        /* ignore */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [name, phone, district, thana, address, optionId]);
  const [couponMsg, setCouponMsg] = useState<{ kind: "success" | "error"; text: string } | null>(
    null,
  );
  const [couponBusy, setCouponBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const [ctaInView, setCtaInView] = useState(true);
  const [fieldFocused, setFieldFocused] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // Sticky CTA shows only when the main button is off-screen and the
  // shopper is not typing / using a dropdown (focus covers both; the
  // visualViewport check catches the keyboard even without focus events).
  useEffect(() => {
    const el = ctaRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setCtaInView(Boolean(e?.isIntersecting)), {
      threshold: 0.1,
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [hydrated, items.length]);
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (t.matches("input, textarea, select")) setFieldFocused(true);
    };
    const onFocusOut = () => {
      // Let focus settle (field-to-field moves, dropdown choice) first.
      setTimeout(() => {
        const active = document.activeElement as HTMLElement | null;
        setFieldFocused(
          Boolean(active && form.contains(active) && active.matches("input, textarea, select")),
        );
      }, 120);
    };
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
  }, [hydrated, items.length]);
  const stickyVisible = !ctaInView && !fieldFocused && !keyboardOpen;
  const delivery = useMemo(
    () => shippingCharge(shipping, { subtotal: subtotal - discount, optionId, district }),
    [shipping, subtotal, discount, optionId, district],
  );
  // "Free" is only honest once we know where it is going (or a free-delivery
  // threshold is met). Before a district is chosen, show it as to-be-calculated.
  const freeByThreshold =
    shipping.freeDeliveryMin > 0 && subtotal - discount >= shipping.freeDeliveryMin;
  const deliveryKnown =
    freeByThreshold ||
    shipping.mode === "options" ||
    !shipping.districtEnabled ||
    Boolean(district);
  const total = subtotal - discount + (deliveryKnown ? delivery : 0);
  // Single wording for every total on this page (top summary, sticky bar,
  // below-form summary, payment cards, CTA): "+ delivery" until the
  // district prices it, then "incl. delivery" / "incl. free delivery".
  const totalQualifier = !deliveryKnown
    ? "+ delivery"
    : delivery === 0
      ? "incl. free delivery"
      : "incl. delivery";
  const totalLabel = `Total ${formatMoney(total, currencySymbol)} ${totalQualifier}`;
  const gateway = gateways.find((g) => g.id === gatewayId);
  const inputCls = (field?: CheckoutField) =>
    `${compactInputCls} ${field && errors[field] ? "border-danger ring-2 ring-danger/30" : ""}`;
  const fieldError = (field: CheckoutField) =>
    errors[field] ? (
      <p
        id={`checkout-${field}-error`}
        role="alert"
        className="mt-1 text-[13px] font-medium leading-snug text-danger"
      >
        {errors[field]}
      </p>
    ) : null;
  const cardCls = (selected: boolean) =>
    `flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm tabular-nums transition-colors duration-(--motion-fast) hover:border-ring focus-within:outline-2 focus-within:outline-ring ${selected ? "border-brand bg-surface font-medium ring-1 ring-brand" : "border-border-strong"}`;

  const clearError = (field: CheckoutField) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  const deliveryLines = deliverySummaryLines(shipping, {
    codEnabled,
    format: (poisha) => formatMoney(poisha, currencySymbol),
    content,
  });
  const whatsapp = whatsappHelpUrl(
    storePhone,
    `Hi, I need help with my checkout (${items.reduce((n, i) => n + i.qty, 0)} items, ${totalLabel.toLowerCase()})`,
  );
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (checkoutTracked.current || items.length === 0) return;
    checkoutTracked.current = true;
    track(
      "InitiateCheckout",
      items.map((i) => ({ sku: i.sku, name: i.name, pricePoisha: i.price, qty: i.qty })),
    );
  }, [items]);
  const leadSentFor = useRef("");
  /** Incomplete-checkout lead: once name+phone+cart are known, fire-and-forget. */
  function captureLead() {
    const key = `${phone}|${items.map((i) => `${i.variantId}x${i.qty}`).join(",")}`;
    if (
      !name.trim() ||
      phone.replace(/\D/g, "").length < 11 ||
      items.length === 0 ||
      leadSentFor.current === key
    )
      return;
    leadSentFor.current = key;
    fetch("/api/checkout/lead", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        name,
        phone,
        items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
        attribution: captureAttribution(),
      }),
    }).catch(() => {});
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
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
        couponCode: appliedCoupon || undefined,
      }),
    })
      .then((r) => r.json())
      .then(
        (data: {
          lines?: { variantId: string; price: number; available: boolean }[];
          discount?: number;
          couponError?: string | null;
        }) => {
          if (cancelled || !data.lines) return;
          const changed = data.lines.some((l) => {
            const item = items.find((i) => i.variantId === l.variantId);
            return item && (!l.available || l.price !== item.price);
          });
          if (changed) {
            reprice(data.lines);
            setCartNotice("Prices/availability changed — bag updated.");
          }
          if (appliedCoupon) {
            setDiscount(data.discount ?? 0);
            if (data.couponError) setCouponMsg({ kind: "error", text: data.couponError });
          }
        },
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bagSignature, appliedCoupon]);
  async function applyCoupon() {
    if (!coupon.trim() || couponBusy) return;
    setCouponBusy(true);
    setCouponMsg(null);
    try {
      const res = await fetchJson<{ discount: number }>("/api/coupon", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: coupon, subtotal }),
      });
      if (!res.ok) {
        setDiscount(0);
        setAppliedCoupon("");
        setCouponMsg({ kind: "error", text: res.error });
        return;
      }
      setDiscount(res.data.discount);
      setAppliedCoupon(coupon.trim().toUpperCase());
      // No success banner: the applied-coupon chip in the summary already
      // shows the code + saving; a second line is just noise on mobile.
      setCouponMsg(null);
    } finally {
      setCouponBusy(false);
    }
  }
  function removeCoupon() {
    setDiscount(0);
    setAppliedCoupon("");
    setCoupon("");
    setCouponMsg(null);
    setCouponOpen(false);
  }
  async function copyNumber() {
    if (!gateway) return;
    try {
      await navigator.clipboard.writeText(gateway.accountNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — number stays visible to copy manually */
    }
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
      name,
      phone,
      district,
      thana,
      address,
      districtRequired: shipping.districtEnabled && shipping.districtRequired,
      thanaRequired: shipping.thanaEnabled && shipping.thanaRequired,
      payment,
      hasGateway: Boolean(gateway),
      transactionId: txn,
      senderNumber: sender,
    });
    setErrors(fieldErrors);
    const first = firstErrorField(fieldErrors);
    if (first) {
      scrollToField(first);
      return;
    }
    // Manual payment amount must include delivery: never let the shopper
    // send a pre-delivery total because district is not chosen yet.
    if (payment === "manual" && !deliveryKnown) {
      setErrors({ district: "Select district — total must include delivery" });
      scrollToField("district");
      return;
    }
    setBusy(true);
    setError("");
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID().replaceAll("-", "");
    try {
      const res = await fetchJson<{ number: string; accessToken?: string }>("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          district: district || undefined,
          thana: thana || undefined,
          addressLine: address,
          shippingOptionId: shipping.mode === "options" ? optionId : undefined,
          paymentMethod: payment,
          manualGatewayId: payment === "manual" ? gatewayId : undefined,
          transactionId: payment === "manual" ? txn : undefined,
          senderNumber: payment === "manual" ? sender : undefined,
          // Send the coupon whenever one was applied — even at ৳0 discount
          // the usage must be counted.
          couponCode: appliedCoupon || undefined,
          idempotencyKey: idempotencyKey.current,
          items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
          attribution: captureAttribution(),
        }),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      try {
        localStorage.setItem(
          CHECKOUT_LAST_USED_KEY,
          serializeDraft({ name, phone, district, thana, address, optionId }),
        );
        localStorage.removeItem(CHECKOUT_DRAFT_KEY);
      } catch {
        /* ignore */
      }
      clear();
      router.push(
        `/order/${res.data.number}${res.data.accessToken ? `?t=${res.data.accessToken}` : ""}`,
      );
    } finally {
      setBusy(false);
    }
  }
  if (!hydrated)
    return (
      <div className="space-y-3" role="status" aria-label="Loading checkout">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-lg bg-surface" />
        ))}
      </div>
    );
  if (items.length === 0)
    return <EmptyState title="Your bag is empty" actionHref="/shop" actionLabel="Start shopping" />;
  const thanaOptions = district ? THANAS[district] : undefined;
  const units = items.reduce((n, i) => n + i.qty, 0);
  // Prefill note: claim only fields a source actually filled. A saved
  // address is claimed only when address fields came from the account;
  // name/mobile alone is "your account"; on-device details are named as
  // such; nothing filled (or draft not checked yet) shows no note.
  const serverPrefillFields = visiblePrefillFields(shipping).filter((f) => prefill?.[f]?.trim());
  const requiredFields = requiredPrefillFields(shipping);
  const serverLabel = serverPrefillFields.some(
    (f) => f === "district" || f === "thana" || f === "address",
  )
    ? "your saved address"
    : "your account";
  const fieldList = (fields: PrefillField[]) => fields.map((f) => PREFILL_LABELS[f]).join(", ");
  const prefillNote = !prefillChecked
    ? null
    : serverPrefillFields.length > 0 && localPrefillFields.length > 0
      ? `Filled: ${fieldList(serverPrefillFields)} · restored: ${fieldList(localPrefillFields)} — check`
      : serverPrefillFields.length > 0
        ? requiredFields.every((f) => serverPrefillFields.includes(f))
          ? `Filled from ${serverLabel} — check`
          : `Filled: ${fieldList(serverPrefillFields)} — check`
        : localPrefillFields.length > 0
          ? requiredFields.every((f) => localPrefillFields.includes(f))
            ? "Restored saved details — check"
            : `Restored: ${fieldList(localPrefillFields)} — check`
          : null;
  // Option cards already show each charge, so the hint line there is ETA
  // only; district mode keeps the charge line (nothing else shows it
  // before a district is picked). ETA copy is shortened for one line.
  const deliveryHint = shipping.mode === "options" ? "" : (deliveryLines[0] ?? "");
  const etaHint = (deliveryLines.find((l) => l.startsWith("Usually")) ?? "")
    .replace("Usually ", "")
    .replace("working days inside", "days in")
    .replace(", after confirmation", "");
  const itemLine = (i: (typeof items)[number]) => (
    <li key={i.variantId} className="flex items-center gap-3">
      {i.image ? (
        <img src={i.image} alt="" className="h-12 w-10 shrink-0 rounded-md object-cover" />
      ) : (
        <span className="h-12 w-10 shrink-0 rounded-md bg-background" aria-hidden />
      )}
      <span className="min-w-0 flex-1">
        <Link
          href={`/product/${i.slug}`}
          className="block text-sm font-medium leading-snug hover:underline"
        >
          <span className="line-clamp-2 [overflow-wrap:anywhere]">{i.name}</span>
        </Link>
        <span className="block text-xs tabular-nums text-muted-foreground">
          {[i.size ? `Size ${i.size}` : null, i.colour].filter(Boolean).join(" · ") || i.sku} ×{" "}
          {i.qty}
        </span>
      </span>
      <span className="shrink-0 text-sm font-medium tabular-nums">
        {formatMoney(i.price * i.qty, currencySymbol)}
      </span>
    </li>
  );
  const totalsDl = (
    <dl className="space-y-1 text-sm tabular-nums">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd className="font-medium">{formatMoney(subtotal, currencySymbol)}</dd>
      </div>
      {discount > 0 && (
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Discount</dt>
          <dd className="font-medium">−{formatMoney(discount, currencySymbol)}</dd>
        </div>
      )}
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Delivery</dt>
        <dd className="text-right font-medium">
          {!deliveryKnown
            ? "+ delivery"
            : delivery === 0
              ? "Free"
              : formatMoney(delivery, currencySymbol)}
        </dd>
      </div>
      <div className="flex justify-between gap-3 border-t border-border pt-1.5 font-bold">
        <dt>Total {totalQualifier}</dt>
        <dd>{formatMoney(total, currencySymbol)}</dd>
      </div>
    </dl>
  );
  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      className="grid items-start gap-4 pb-20 sm:gap-5 lg:grid-cols-[1fr_360px] lg:gap-8 lg:pb-0"
    >
      <div className="space-y-4 sm:space-y-5">
        {/* Compact expandable summary — visible, one tap to inspect. */}
        <details className="rounded-md border border-border bg-surface lg:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-3.5 py-1.5 text-sm [&::-webkit-details-marker]:hidden">
            <span className="font-semibold">
              Summary · {units} item{units === 1 ? "" : "s"}
            </span>
            <span className="ml-auto flex items-center gap-1.5 text-right font-bold tabular-nums">
              {totalLabel}
              <span aria-hidden className="text-muted-foreground">
                ▾
              </span>
            </span>
          </summary>
          <div className="space-y-3 border-t border-border px-3.5 py-3">
            <ul className="space-y-2.5">{items.map(itemLine)}</ul>
            {totalsDl}
          </div>
        </details>

        <section>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 className={headingCls}>Contact</h2>
            {prefillNote ? (
              <span aria-live="polite" className="min-w-0 text-xs text-muted-foreground">
                {prefillNote}
              </span>
            ) : null}
          </div>
          <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="checkout-name" className={labelCls}>
                Name *
              </label>
              <input
                id="checkout-name"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearError("name");
                }}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "checkout-name-error" : undefined}
                className={inputCls("name")}
                placeholder="Full name"
                enterKeyHint="next"
              />
              {fieldError("name")}
            </div>
            <div>
              <label htmlFor="checkout-phone" className={labelCls}>
                Mobile *
              </label>
              <input
                id="checkout-phone"
                autoComplete="tel"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearError("phone");
                }}
                onBlur={() => {
                  if (phone.trim() && !isValidBdPhone(phone))
                    setErrors((prev) => ({ ...prev, phone: BD_PHONE_HINT }));
                  captureLead();
                }}
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? "checkout-phone-error" : undefined}
                className={inputCls("phone")}
                placeholder="01XXXXXXXXX"
                inputMode="tel"
                enterKeyHint="next"
              />
              {fieldError("phone")}
            </div>
          </div>
        </section>

        <section>
          <h2 className={headingCls}>Delivery</h2>
          {deliveryHint || etaHint ? (
            <p className="mt-0.5 flex items-start gap-1.5 text-xs leading-snug tabular-nums text-muted-foreground">
              <Truck size={13} aria-hidden className="mt-0.5 shrink-0" />
              <span>{[deliveryHint, etaHint].filter(Boolean).join(" · ")}</span>
            </p>
          ) : null}
          {shipping.mode === "options" && (
            <div
              className={`mt-2 space-y-1.5 ${shipping.options.length > 6 ? "max-h-80 overflow-y-auto pr-1" : ""}`}
            >
              {shipping.options.map((o) => (
                <label key={o.id} className={cardCls(optionId === o.id)}>
                  <input
                    type="radio"
                    name="shipping-option"
                    checked={optionId === o.id}
                    onChange={() => setOptionId(o.id)}
                    className="h-5 w-5 shrink-0"
                  />
                  <span className="min-w-0 flex-1">{o.label}</span>
                  <span aria-hidden className="grid w-4 shrink-0 place-items-center">
                    {optionId === o.id ? <Check size={16} /> : null}
                  </span>
                  <span className="font-bold">
                    {o.charge === 0 ? "Free" : formatMoney(o.charge, currencySymbol)}
                  </span>
                </label>
              ))}
            </div>
          )}
          <div
            className={`mt-2 grid gap-2.5 [&_label]:mb-1 ${
              shipping.districtEnabled && shipping.thanaEnabled
                ? "grid-cols-2"
                : "grid-cols-1 sm:grid-cols-2"
            }`}
          >
            {shipping.districtEnabled && (
              <SearchableField
                id="checkout-district"
                label={`District${shipping.districtRequired ? " *" : ""}`}
                value={district}
                options={[...DISTRICTS]}
                placeholder="District"
                error={errors.district}
                autoComplete="address-level1"
                onChange={(v) => {
                  setDistrict(v);
                  setThana("");
                  clearError("district");
                }}
              />
            )}
            {shipping.thanaEnabled &&
              (thanaOptions && thanaOptions.length > 5 ? (
                <SearchableField
                  id="checkout-thana"
                  label={`Thana${shipping.thanaRequired ? " *" : ""}`}
                  value={thana}
                  options={thanaOptions}
                  placeholder="Thana"
                  error={errors.thana}
                  autoComplete="address-level2"
                  onChange={(v) => {
                    setThana(v);
                    clearError("thana");
                  }}
                />
              ) : (
                <div>
                  <label htmlFor="checkout-thana" className={labelCls}>
                    Thana{shipping.thanaRequired ? " *" : ""}
                  </label>
                  {thanaOptions ? (
                    <select
                      id="checkout-thana"
                      value={thana}
                      autoComplete="address-level2"
                      aria-invalid={Boolean(errors.thana)}
                      onChange={(e) => {
                        setThana(e.target.value);
                        clearError("thana");
                      }}
                      className={inputCls("thana")}
                    >
                      <option value="">Thana</option>
                      {thanaOptions.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="checkout-thana"
                      value={thana}
                      autoComplete="address-level2"
                      aria-invalid={Boolean(errors.thana)}
                      onChange={(e) => {
                        setThana(e.target.value);
                        clearError("thana");
                      }}
                      className={inputCls("thana")}
                      placeholder="Thana"
                    />
                  )}
                  {fieldError("thana")}
                </div>
              ))}
          </div>
          <div className="mt-2.5">
            <label htmlFor="checkout-address" className={labelCls}>
              Address *
            </label>
            <textarea
              id="checkout-address"
              autoComplete="street-address"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                clearError("address");
              }}
              rows={2}
              aria-invalid={Boolean(errors.address)}
              aria-describedby={errors.address ? "checkout-address-error" : undefined}
              className={`${textareaCls} ${errors.address ? "border-danger ring-2 ring-danger/30" : ""}`}
              placeholder="House, road, area"
            />
            {fieldError("address")}
          </div>
        </section>

        <section>
          <h2 className={headingCls}>Payment</h2>
          <div className="mt-2 space-y-1.5">
            {codEnabled && (
              <label className={cardCls(payment === "cod")}>
                <input
                  type="radio"
                  name="payment"
                  checked={payment === "cod"}
                  onChange={() => setPayment("cod")}
                  className="h-5 w-5 shrink-0"
                />
                <span className="min-w-0 flex-1">
                  Cash on delivery
                  <span className="block text-xs font-normal tabular-nums text-muted-foreground">
                    Pay {formatMoney(total, currencySymbol)} {totalQualifier}
                  </span>
                </span>
                <span aria-hidden className="grid w-4 shrink-0 place-items-center">
                  {payment === "cod" ? <Check size={16} /> : null}
                </span>
              </label>
            )}
            {gateways.length > 0 && (
              <label className={cardCls(payment === "manual")}>
                <input
                  type="radio"
                  name="payment"
                  checked={payment === "manual"}
                  onChange={() => setPayment("manual")}
                  className="h-5 w-5 shrink-0"
                />
                <span className="min-w-0 flex-1">{manualPaymentLabel(gateways)}</span>
                <span aria-hidden className="grid w-4 shrink-0 place-items-center">
                  {payment === "manual" ? <Check size={16} /> : null}
                </span>
              </label>
            )}
          </div>
          {fieldError("payment")}
          {payment === "manual" && gateway && (
            <div className={`${panelCls} mt-2 text-sm`}>
              {gateways.length > 1 ? (
                <div className="flex flex-wrap gap-2">
                  {gateways.map((g) => (
                    <button
                      type="button"
                      key={g.id}
                      onClick={() => setGatewayId(g.id)}
                      aria-pressed={gatewayId === g.id}
                      className={chipCls(gatewayId === g.id)}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              ) : null}
              <p className="mt-2 tabular-nums">
                Send <span className="font-bold">{formatMoney(total, currencySymbol)}</span> to{" "}
                {gateway.name} {gateway.accountType ?? ""}
              </p>
              {!deliveryKnown ? (
                <p role="alert" className="mt-1.5 font-semibold text-warning">
                  Select district first.
                </p>
              ) : null}
              <p className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold tracking-wide tabular-nums [overflow-wrap:anywhere]">
                  {gateway.accountNumber}
                </span>
                <button
                  type="button"
                  onClick={copyNumber}
                  className={chipCls(false, "font-semibold")}
                >
                  {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </p>
              {gateway.instructions ? (
                <p className="mt-1 text-muted-foreground">{gateway.instructions}</p>
              ) : null}
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="checkout-transactionId" className={labelCls}>
                    Transaction ID *
                  </label>
                  <input
                    id="checkout-transactionId"
                    autoComplete="off"
                    value={txn}
                    onChange={(e) => {
                      setTxn(e.target.value);
                      clearError("transactionId");
                    }}
                    aria-invalid={Boolean(errors.transactionId)}
                    className={inputCls("transactionId")}
                    placeholder="e.g. 9HX7K2LMNP"
                  />
                  {fieldError("transactionId")}
                </div>
                <div>
                  <label htmlFor="checkout-senderNumber" className={labelCls}>
                    {gateway.name} number *
                  </label>
                  <input
                    id="checkout-senderNumber"
                    autoComplete="tel"
                    type="tel"
                    value={sender}
                    onChange={(e) => {
                      setSender(e.target.value);
                      clearError("senderNumber");
                    }}
                    onBlur={() => {
                      if (sender.trim() && !isValidBdPhone(sender))
                        setErrors((prev) => ({ ...prev, senderNumber: BD_PHONE_HINT }));
                    }}
                    aria-invalid={Boolean(errors.senderNumber)}
                    className={inputCls("senderNumber")}
                    placeholder="01XXXXXXXXX"
                    inputMode="tel"
                  />
                  {fieldError("senderNumber")}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Main CTA directly below the form, before the full summary. */}
        <div ref={ctaRef}>
          {error ? (
            <p role="alert" className={alertCls("danger", "mb-2.5 font-medium")}>
              {error}
            </p>
          ) : null}
          <button
            disabled={busy}
            className={buttonClasses(
              "primary",
              "min-h-12 h-auto w-full px-4 py-2.5 text-center text-[15px] leading-tight tabular-nums sm:text-base",
            )}
          >
            {busy
              ? "Placing order…"
              : `Place order · ${formatMoney(total, currencySymbol)} ${totalQualifier}`}
          </button>
          <p className="mt-1.5 text-center text-xs text-muted-foreground">
            {(codEnabled && payment === "cod"
              ? content.checkoutConfirmNoteCod
              : content.checkoutConfirmNote).trim()
              ? `${codEnabled && payment === "cod" ? content.checkoutConfirmNoteCod : content.checkoutConfirmNote} · `
              : ""}
            <Link href="/pages/terms-and-conditions" className="underline">
              Terms
            </Link>{" "}
            ·{" "}
            <Link href="/pages/returns-and-refunds" className="underline">
              Returns
            </Link>
          </p>
        </div>
      </div>

      {/* Full summary after the button on mobile; sticky rail on desktop. */}
      <aside className={summaryCls} aria-label="Order summary">
        <h2 className={headingCls}>Summary</h2>
        <ul className="mt-2.5 space-y-2.5">{items.slice(0, 4).map(itemLine)}</ul>
        {items.length > 4 ? (
          <details className="mt-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-semibold underline underline-offset-2 [&::-webkit-details-marker]:hidden">
              All {items.length} items ▾
            </summary>
            <ul className="space-y-2.5 pb-1">{items.slice(4).map(itemLine)}</ul>
          </details>
        ) : null}
        {appliedCoupon ? (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1 text-sm tabular-nums">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              Coupon <strong>{appliedCoupon}</strong>
              {discount > 0 ? (
                <>
                  {" "}
                  · save <strong>{formatMoney(discount, currencySymbol)}</strong>
                </>
              ) : null}
            </span>
            <button
              type="button"
              onClick={removeCoupon}
              aria-label={`Remove coupon ${appliedCoupon}`}
              className="flex min-h-11 shrink-0 items-center gap-1 px-1 font-semibold underline underline-offset-2"
            >
              <X size={14} aria-hidden /> Remove
            </button>
          </div>
        ) : couponOpen ? (
          <div className="mt-3 flex gap-2">
            <input
              value={coupon}
              onChange={(e) => setCoupon(e.target.value)}
              placeholder="Coupon code"
              aria-label="Coupon code"
              autoComplete="off"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void applyCoupon();
                }
              }}
              className={`${compactInputCls} min-w-0 flex-1 uppercase`}
            />
            <button
              type="button"
              onClick={applyCoupon}
              disabled={couponBusy || !coupon.trim()}
              className={buttonClasses("outline", "shrink-0")}
            >
              {couponBusy ? "Applying…" : "Apply"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setCouponOpen(true)}
            className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-2"
          >
            Add coupon
          </button>
        )}
        {couponMsg ? (
          <p
            role="status"
            className={alertCls(
              couponMsg.kind === "success" ? "success" : "danger",
              "mt-2.5 font-medium tabular-nums",
            )}
          >
            {couponMsg.kind === "success" ? "✓ " : ""}
            {couponMsg.text}
          </p>
        ) : null}
        {cartNotice ? (
          <p role="status" className={alertCls("warning", "mt-2.5 font-medium")}>
            {cartNotice}
          </p>
        ) : null}
        <div className="mt-3 border-t border-border pt-3">{totalsDl}</div>
        {whatsapp ? (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold underline underline-offset-2"
          >
            <MessageCircle size={15} aria-hidden /> WhatsApp help
          </a>
        ) : null}
      </aside>

      {/* Smart sticky CTA: only when the main button is out of view, and
          never while typing (keyboard) or a dropdown is open — so two
          Place order buttons are never visible together. Bottom nav is
          hidden on checkout (slim chrome), so this sits flush. */}
      <div
        aria-hidden={!stickyVisible}
        className={`fixed inset-x-0 bottom-0 z-(--z-sticky) border-t border-border bg-background/95 backdrop-blur transition-[transform,opacity] duration-(--motion-base) motion-reduce:transition-none lg:hidden ${
          stickyVisible
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-full opacity-0"
        }`}
      >
        <div
          className={`${containerWide} flex items-center gap-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]`}
        >
          <p className="min-w-0 text-sm font-bold leading-tight tabular-nums">{totalLabel}</p>
          <button
            disabled={busy}
            tabIndex={stickyVisible ? 0 : -1}
            className={buttonClasses("primary", "min-w-0 flex-1")}
          >
            {busy ? "Placing order…" : "Place order"}
          </button>
        </div>
      </div>
    </form>
  );
}
