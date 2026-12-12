"use client";
import { formatDhakaDate } from "@/lib/date";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell, ChevronRight, CircleHelp, Heart, LayoutDashboard, LockKeyhole,
  LogOut, MapPin, Package, Pencil, Plus, RotateCcw, ShieldCheck,
  ShoppingBag, Star, Trash2, Truck, UserRound,
} from "lucide-react";
import { authClient } from "@/server/auth/client";
import { formatMoney, type Poisha } from "@/lib/money";
import { PasswordField, PASSWORD_HINT } from "@/components/PasswordField";
import { fetchJson, NETWORK_ERROR } from "@/lib/fetch-json";
import { buttonClasses, inputCls, labelCls } from "@/components/ui/classes";
import { alertCls, cardCls, textareaCls } from "./recipes";
import { Skeleton } from "@/components/ui/skeleton";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/commerce/order-status";
import { SearchableField } from "./SearchableField";
import { DISTRICTS, thanasForDistrict } from "@/features/checkout/districts";
import { useCart } from "@/features/cart/CartProvider";
import { BD_PHONE_HINT, isValidBdPhone } from "@/lib/phone";
import { useToast } from "@/components/ui/toast";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  PREFERENCES_KEY, initials, isActiveOrder, parsePreferences,
  passwordChangeError, planReorder, reorderSummary, roleLabel,
  serializePreferences, sortAddresses, statusTone,
  type AccountPreferences, type ReorderItem, type StatusTone,
} from "@/app/(storefront)/account/logic";

interface OrderRow {
  number: string; status: string; total: number; phone?: string;
  createdAt: string; accessToken: string;
  courierName?: string | null; courierTrackingId?: string | null;
  courierTrackingUrl?: string | null; itemCount?: number; items?: ReorderItem[];
}
interface AddressRow {
  id: string; label: string; name: string; phone: string; district: string;
  thana: string | null; addressLine: string; isDefault: boolean; updatedAt?: string | null;
}
const emptyAddr = { label: "Home", name: "", phone: "", district: "", thana: "", addressLine: "", isDefault: false };

const toneCls: Record<StatusTone, string> = {
  neutral: "bg-surface text-foreground",
  info: "bg-info-surface text-foreground",
  success: "bg-success-surface text-success",
  warning: "bg-warning-surface text-foreground",
  danger: "bg-danger-surface text-danger",
};

function Section({ id, title, action, children }: {
  id: string; title: string; action?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <div className="mb-2.5 flex min-h-11 items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="text-base font-bold tracking-tight sm:text-lg">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function CompactEmpty({ title, body, href, label, onAction }: {
  title: string; body: string; href?: string; label: string; onAction?: () => void;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border-strong bg-surface/60 px-4 py-6 text-center">
      <p className="text-sm font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      {onAction ? (
        <button onClick={onAction} className={buttonClasses("primary", "mt-4")}>{label}</button>
      ) : href ? (
        <Link href={href} className={buttonClasses("primary", "mt-4")}>{label}</Link>
      ) : null}
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: {
  label: string; hint: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center gap-3 rounded-md px-1 py-2 text-left focus-visible:outline-2 focus-visible:outline-ring">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-(--motion-fast) ${checked ? "bg-brand" : "bg-border-strong"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-background shadow-sm transition-[left] duration-(--motion-fast) ${checked ? "left-[1.375rem]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

export function AccountPanel({ isAdmin = false }: { isAdmin?: boolean }) {
  const { currencySymbol, wishlist, count: bagCount, add } = useCart();
  const toast = useToast();
  const { data: session, isPending } = authClient.useSession();
  const user = session?.user as (NonNullable<typeof session>["user"] & {
    role?: string; twoFactorEnabled?: boolean;
  }) | undefined;
  // Server-decided (account page requireStaff): customer/guest never
  // sees admin options, and there is no client-side flash either way.
  const staff = isAdmin && Boolean(user);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);

  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [ordersError, setOrdersError] = useState(false);
  const [ordersRetry, setOrdersRetry] = useState(0);
  const [showAllOrders, setShowAllOrders] = useState(false);
  const [reorderNote, setReorderNote] = useState<Record<string, string>>({});

  const [addressList, setAddressList] = useState<AddressRow[] | null>(null);
  const [addressError, setAddressError] = useState("");
  const [addressRetry, setAddressRetry] = useState(0);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [addr, setAddr] = useState(emptyAddr);
  const [addrBusy, setAddrBusy] = useState(false);

  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [savedPhone, setSavedPhone] = useState<string | null>(null);
  const [profileMsg, setProfileMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const profileInitFor = useRef<string | null>(null);

  const [curPw, setCurPw] = useState(""); const [newPw, setNewPw] = useState(""); const [confirmPw, setConfirmPw] = useState("");
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [pwMsg, setPwMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const [prefs, setPrefs] = useState<AccountPreferences>(() => parsePreferences(null));
  useEffect(() => {
    const t = requestAnimationFrame(() => {
      try { setPrefs(parsePreferences(localStorage.getItem(PREFERENCES_KEY))); } catch { /* private mode */ }
    });
    return () => cancelAnimationFrame(t);
  }, []);
  function updatePrefs(next: AccountPreferences) {
    setPrefs(next);
    try { localStorage.setItem(PREFERENCES_KEY, serializePreferences(next)); } catch { /* stays in memory */ }
  }

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchJson<{ orders: OrderRow[] }>("/api/account/orders").then((res) => {
      if (cancelled) return;
      if (res.ok) { setOrders(res.data.orders ?? []); setOrdersError(false); }
      else setOrdersError(true);
    });
    return () => { cancelled = true; };
  }, [user?.id, ordersRetry]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchJson<{ addresses: AddressRow[] }>("/api/account/addresses").then((res) => {
      if (cancelled) return;
      if (res.ok) { setAddressList(sortAddresses(res.data.addresses ?? [])); setAddressError(""); }
      else setAddressError("Could not load your saved addresses.");
    });
    return () => { cancelled = true; };
  }, [user?.id, addressRetry]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user || profileInitFor.current === user.id) return;
    profileInitFor.current = user.id;
    setProfileName(user.name ?? "");
    fetchJson<{ phone: string | null }>("/api/account/profile").then((res) => {
      if (res.ok && res.data.phone) { setSavedPhone(res.data.phone); setProfilePhone(res.data.phone); }
    });
  }, [user]);

  const displayPhone = savedPhone
    ?? addressList?.find((a) => a.isDefault)?.phone
    ?? addressList?.[0]?.phone
    ?? orders?.[0]?.phone
    ?? null;
  const [phoneTouched, setPhoneTouched] = useState(false);
  const effectivePhone = phoneTouched ? profilePhone : (profilePhone || displayPhone || "");
  const activeOrders = useMemo(
    () => (orders ?? []).filter((o) => isActiveOrder(o.status)).length, [orders]);

  async function reloadAddresses() {
    const list = await fetchJson<{ addresses: AddressRow[] }>("/api/account/addresses");
    if (list.ok) setAddressList(sortAddresses(list.data.addresses ?? []));
  }

  function startAddAddress() {
    setEditingId(null); setConfirmDeleteId(null); setAddressError("");
    setAddr({ ...emptyAddr, name: user?.name ?? "", phone: displayPhone ?? "", isDefault: !addressList?.length });
    setShowAddressForm(true);
  }
  function startEditAddress(a: AddressRow) {
    setEditingId(a.id); setConfirmDeleteId(null); setAddressError("");
    setAddr({
      label: a.label, name: a.name, phone: a.phone, district: a.district,
      thana: a.thana ?? "", addressLine: a.addressLine, isDefault: a.isDefault,
    });
    setShowAddressForm(true);
  }
  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    setAddressError("");
    if (!addr.name.trim() || !addr.addressLine.trim()) { setAddressError("Name and address are required."); return; }
    if (!isValidBdPhone(addr.phone)) { setAddressError(BD_PHONE_HINT); return; }
    if (!addr.district) { setAddressError("Please choose your district."); return; }
    setAddrBusy(true);
    try {
      const res = editingId
        ? await fetchJson("/api/account/addresses", {
            method: "PATCH", headers: { "content-type": "application/json" },
            body: JSON.stringify({ id: editingId, ...addr }),
          })
        : await fetchJson("/api/account/addresses", {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify(addr),
          });
      if (!res.ok) { setAddressError(res.error); return; }
      await reloadAddresses();
      setShowAddressForm(false); setEditingId(null); setAddr(emptyAddr);
      toast(editingId ? "Address updated." : "Address saved.");
    } finally { setAddrBusy(false); }
  }
  async function makeDefault(a: AddressRow) {
    setAddressError("");
    const res = await fetchJson("/api/account/addresses", {
      method: "PATCH", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: a.id, isDefault: true }),
    });
    if (!res.ok) { setAddressError(res.error); return; }
    setAddressList((prev) => sortAddresses((prev ?? []).map(
      (x) => ({ ...x, isDefault: x.id === a.id }))));
    toast("Default address updated.");
  }
  async function deleteAddress(id: string) {
    setAddressError("");
    const res = await fetchJson(`/api/account/addresses?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) { setAddressError(res.error); return; }
    setConfirmDeleteId(null);
    if (editingId === id) { setShowAddressForm(false); setEditingId(null); }
    await reloadAddresses();
    toast("Address removed.");
  }

  function reorder(order: OrderRow) {
    const plan = planReorder(order.items ?? []);
    for (const item of plan.addable) {
      add({
        variantId: item.variantId!, productId: item.productId!, slug: item.slug!,
        name: item.name, sku: item.sku, size: item.size, colour: item.colour,
        price: item.price as Poisha, image: item.image, qty: item.qty,
      });
    }
    const summary = reorderSummary(plan);
    setReorderNote((prev) => ({ ...prev, [order.number]: summary }));
    toast(summary, plan.addable.length ? "success" : "info");
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const nextName = profileName.trim();
    const nextPhone = effectivePhone.trim();
    setProfileMsg(null);
    if (!nextName) { setProfileMsg({ tone: "danger", text: "Name is required." }); return; }
    if (nextPhone && !isValidBdPhone(nextPhone)) {
      setProfileMsg({ tone: "danger", text: BD_PHONE_HINT }); return;
    }
    setProfileBusy(true);
    try {
      // Phone first: if it is rejected (e.g. already in use) the name is
      // not half-saved either.
      // Untouched prefill (from an address/order) is display-only: saving
      // the profile must not silently claim that number.
      if (nextPhone && (phoneTouched || savedPhone) && nextPhone !== (savedPhone ?? "")) {
        const res = await fetchJson<{ phone: string }>("/api/account/profile", {
          method: "PATCH", headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: nextPhone }),
        });
        if (!res.ok) { setProfileMsg({ tone: "danger", text: res.error }); return; }
        setSavedPhone(res.data.phone); setProfilePhone(res.data.phone);
      }
      if (nextName !== user?.name) {
        const res = await authClient.updateUser({ name: nextName });
        if (res.error) {
          setProfileMsg({ tone: "danger", text: res.error.message ?? "Could not update your name." });
          return;
        }
      }
      setProfileMsg({ tone: "success", text: "Profile saved." });
    } catch {
      setProfileMsg({ tone: "danger", text: NETWORK_ERROR });
    } finally { setProfileBusy(false); }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    const invalid = passwordChangeError(curPw, newPw, confirmPw);
    if (invalid) { setPwMsg({ tone: "danger", text: invalid }); return; }
    setPwBusy(true); setPwMsg(null);
    try {
      const res = await authClient.changePassword({
        currentPassword: curPw, newPassword: newPw, revokeOtherSessions: revokeOthers,
      });
      if (res.error) {
        setPwMsg({ tone: "danger", text: res.error.message ?? "Could not change your password. Check your current password." });
        return;
      }
      setCurPw(""); setNewPw(""); setConfirmPw("");
      setPwMsg({ tone: "success", text: revokeOthers
        ? "Password changed. Other devices have been signed out."
        : "Password changed." });
    } catch {
      setPwMsg({ tone: "danger", text: NETWORK_ERROR });
    } finally { setPwBusy(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const res = mode === "login"
        ? await authClient.signIn.email({ email: email.trim(), password })
        : await authClient.signUp.email({ name: name.trim(), email: email.trim(), password });
      if (res.error) { setError(res.error.message ?? "Something went wrong"); return; }
      if (mode === "register") setNotice("Account created. Welcome!");
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  if (isPending) return (
    <div role="status" aria-label="Loading account" className="mx-auto max-w-5xl xl:max-w-6xl py-6">
      <Skeleton className="h-24 rounded-lg" />
      <div className="mt-4 grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <Skeleton className="hidden h-72 rounded-lg lg:block" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-lg" />)}
        </div>
      </div>
    </div>
  );

  if (!user) return (
    <div className="mx-auto grid max-w-3xl gap-6 py-8 md:grid-cols-2 md:items-start md:py-12">
      <div>
        <h1 className="text-[1.375rem] font-bold leading-tight tracking-tight sm:text-2xl">
          {mode === "login" ? "Welcome back" : "Create your account"}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Optional — you can always order as a guest. An account keeps everything in one place:
        </p>
        <ul className="mt-4 space-y-2.5 text-sm">
          {([
            [Package, "Track every order and buy again in one tap"],
            [MapPin, "Saved addresses for faster checkout"],
            [Heart, "Wishlist that follows you"],
          ] as const).map(([Icon, text]) => (
            <li key={text} className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-surface"><Icon size={17} aria-hidden /></span>
              {text}
            </li>
          ))}
        </ul>
        <p className="mt-5 text-sm text-muted-foreground">
          Ordered as a guest?{" "}
          <Link href="/orders" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">
            Track with order number
          </Link>
        </p>
      </div>
      <div className={cardCls}>
        <h2 className="text-base font-bold">{mode === "login" ? "Sign in" : "Create account"}</h2>
        <form onSubmit={submit} className="mt-4 space-y-4">
          {mode === "register" && (
            <div>
              <label htmlFor="account-name" className={labelCls}>Name</label>
              <input id="account-name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </div>
          )}
          <div>
            <label htmlFor="account-email" className={labelCls}>Email</label>
            <input id="account-email" required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </div>
          <PasswordField id="account-password" value={password} onChange={setPassword} minLength={8}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            hint={mode === "register" ? PASSWORD_HINT : undefined} />
          {error ? <p role="alert" className={alertCls("danger", "font-medium")}>{error}</p> : null}
          {notice ? <p role="status" className={alertCls("success", "font-medium")}>{notice}</p> : null}
          <button disabled={busy} className={buttonClasses("primary", "w-full")}>
            {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
        {mode === "login" && (
          <Link href="/forgot-password" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium underline">
            Forgot password?
          </Link>
        )}
        <div>
          <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); setNotice(""); }}
            className="inline-flex min-h-11 items-center text-sm font-medium underline">
            {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
          </button>
        </div>
      </div>
    </div>
  );

  const menu: { href: string; icon: typeof Package; label: string; meta?: string }[] = [
    { href: "#orders", icon: Package, label: "Orders",
      meta: orders === null ? undefined : activeOrders ? `${activeOrders} active` : `${orders.length}` },
    { href: "#addresses", icon: MapPin, label: "Addresses",
      meta: addressList === null ? undefined : `${addressList.length}` },
    { href: "/wishlist", icon: Heart, label: "Wishlist", meta: `${wishlist.length}` },
    { href: "/cart", icon: ShoppingBag, label: "My bag", meta: bagCount ? `${bagCount}` : undefined },
    { href: "#profile", icon: UserRound, label: "Profile" },
    { href: "#security", icon: LockKeyhole, label: "Security" },
    { href: "#preferences", icon: Bell, label: "Preferences" },
    { href: "#help", icon: CircleHelp, label: "Help" },
    ...(staff ? [{ href: "/admin", icon: LayoutDashboard, label: "Admin dashboard" }] : []),
  ];
  const visibleOrders = showAllOrders ? (orders ?? []) : (orders ?? []).slice(0, 5);

  return (
    <div className="mx-auto max-w-5xl xl:max-w-6xl py-5 sm:py-8">
      {/* Compact profile header */}
      <header className={`${cardCls} flex min-w-0 items-center gap-3 sm:gap-4`}>
        {user.image ? (
          <img src={user.image} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover sm:h-16 sm:w-16" />
        ) : (
          <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-brand text-base font-bold text-brand-foreground sm:h-16 sm:w-16 sm:text-xl">
            {initials(user.name, user.email)}
          </span>
        )}
        {/* Long name/email wrap (breaking unbroken strings) — never
            truncated, clipped or overflowing, even at 360px. */}
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-xl">
            {user.name || "My account"}
          </h1>
          <p className="mt-0.5 text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">{user.email}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {displayPhone ? <span className="min-w-0 tabular-nums [overflow-wrap:anywhere]">{displayPhone}</span> : null}
            {roleLabel(user.role) ? (
              <span className="max-w-full rounded-md bg-surface px-1.5 py-0.5 font-semibold text-foreground [overflow-wrap:anywhere]">
                {roleLabel(user.role)}
              </span>
            ) : null}
            {user.emailVerified ? (
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-medium text-success">
                <ShieldCheck size={13} aria-hidden /> Email verified
              </span>
            ) : null}
          </p>
        </div>
        <Link href="#profile" className={buttonClasses("outline", "hidden shrink-0 sm:inline-flex")}>
          <Pencil size={15} aria-hidden /> Edit profile
        </Link>
      </header>
      {notice ? <p role="status" className={alertCls("success", "mt-4 font-medium")}>{notice}</p> : null}

      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
        {/* Menu: list pattern on mobile, sticky rail on desktop */}
        <nav aria-label="Account" className="lg:sticky lg:top-20">
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-raised lg:divide-y-0 lg:border-0 lg:bg-transparent lg:p-0">
            {menu.map(({ href, icon: Icon, label, meta }) => (
              <li key={href + label}>
                <Link href={href}
                  className="flex min-h-11 items-center gap-3 px-3.5 py-2.5 text-sm font-medium transition-colors duration-(--motion-fast) hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:rounded-md lg:px-3">
                  <Icon size={18} aria-hidden className="shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {meta ? <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{meta}</span> : null}
                  <ChevronRight size={16} aria-hidden className="shrink-0 text-muted-foreground lg:hidden" />
                </Link>
              </li>
            ))}
          </ul>
          <button onClick={() => authClient.signOut()}
            className="mt-3 flex min-h-11 w-full items-center gap-3 rounded-md px-3.5 text-sm font-medium text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:px-3">
            <LogOut size={18} aria-hidden className="shrink-0" /> Sign out
          </button>
        </nav>

        <div className="min-w-0 space-y-8">
          {/* Orders */}
          <Section id="orders" title="Orders"
            action={<Link href="/orders" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Track guest order</Link>}>
            {ordersError ? (
              <div role="alert" className={alertCls("danger")}>
                <p className="font-semibold">Could not load your orders.</p>
                <button onClick={() => { setOrdersError(false); setOrders(null); setOrdersRetry((n) => n + 1); }}
                  className={buttonClasses("primary", "mt-3")}>Try again</button>
              </div>
            ) : orders === null ? (
              <div className="space-y-2.5" role="status" aria-label="Loading your orders">
                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-lg" />)}
              </div>
            ) : orders.length === 0 ? (
              <CompactEmpty title="No orders yet"
                body="Orders you place while signed in will show up here, with tracking and one-tap reorder."
                href="/shop" label="Start shopping" />
            ) : (
              <>
                <ul className="space-y-2.5">
                  {visibleOrders.map((o) => {
                    const items = o.items ?? [];
                    const trackingUrl = o.courierTrackingUrl && /^https?:\/\//i.test(o.courierTrackingUrl)
                      ? o.courierTrackingUrl : null;
                    return (
                      <li key={o.number} className={`${cardCls} !p-3.5 sm:!p-4`}>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <a href={`/api/order-access/claim?number=${encodeURIComponent(o.number)}&t=${encodeURIComponent(o.accessToken)}`}
                            className="min-w-0 truncate text-sm font-bold [overflow-wrap:anywhere] hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                            {o.number}
                          </a>
                          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${toneCls[statusTone(o.status)]}`}>
                            {ORDER_STATUS_LABELS[o.status as OrderStatus] ?? o.status.replaceAll("_", " ")}
                          </span>
                          <span className="ml-auto text-sm font-bold tabular-nums">{formatMoney(o.total, currencySymbol)}</span>
                        </div>
                        <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                          {formatDhakaDate(o.createdAt)}
                          {o.itemCount ? ` · ${o.itemCount} item${o.itemCount === 1 ? "" : "s"}` : ""}
                        </p>
                        {items.length ? (
                          <div className="mt-3 flex items-center gap-3">
                            <div className="flex shrink-0 -space-x-2">
                              {items.slice(0, 4).map((i, idx) => i.image ? (
                                <img key={idx} src={i.image} alt=""
                                  className="product-image w-10 rounded-md border border-border object-cover" />
                              ) : (
                                <span key={idx} aria-hidden className="grid aspect-[3/4] w-10 place-items-center rounded-md border border-border bg-surface text-muted-foreground">
                                  <Package size={15} />
                                </span>
                              ))}
                              {items.length > 4 ? (
                                <span className="grid aspect-[3/4] w-10 place-items-center rounded-md border border-border bg-surface text-xs font-bold tabular-nums">
                                  +{items.length - 4}
                                </span>
                              ) : null}
                            </div>
                            <p className="line-clamp-2 min-w-0 text-sm text-muted-foreground">
                              {items.map((i) => [i.name, i.size, i.colour].filter(Boolean).join(" · ")).join(", ")}
                            </p>
                          </div>
                        ) : null}
                        {(o.courierName || o.courierTrackingId) ? (
                          <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            <Truck size={14} aria-hidden className="shrink-0" />
                            {o.courierName ? <span className="font-medium text-foreground">{o.courierName}</span> : null}
                            {o.courierTrackingId ? <span className="tabular-nums [overflow-wrap:anywhere]">{o.courierTrackingId}</span> : null}
                            {trackingUrl ? (
                              <a href={trackingUrl} target="_blank" rel="noopener noreferrer"
                                className="inline-flex min-h-11 items-center font-semibold text-foreground underline">
                                Track parcel
                              </a>
                            ) : null}
                          </p>
                        ) : null}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <a href={`/api/order-access/claim?number=${encodeURIComponent(o.number)}&t=${encodeURIComponent(o.accessToken)}`}
                            className={buttonClasses("outline", "!h-10 px-4")}>View order</a>
                          {items.length ? (
                            <button onClick={() => reorder(o)}
                              className={buttonClasses("ghost", "!h-10 px-3")}>
                              <RotateCcw size={15} aria-hidden /> Buy again
                            </button>
                          ) : null}
                          {reorderNote[o.number] ? (
                            <span role="status" className="text-xs text-muted-foreground">
                              {reorderNote[o.number]}{" "}
                              <Link href="/cart" className="font-semibold text-foreground underline">View bag</Link>
                            </span>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {orders.length > 5 ? (
                  <button onClick={() => setShowAllOrders((v) => !v)}
                    className={buttonClasses("outline", "mt-3 w-full sm:w-auto")}>
                    {showAllOrders ? "Show fewer orders" : `Show all ${orders.length} orders`}
                  </button>
                ) : null}
              </>
            )}
          </Section>

          {/* Addresses */}
          <Section id="addresses" title="Saved addresses"
            action={!showAddressForm && addressList?.length ? (
              <button onClick={startAddAddress} className={buttonClasses("outline", "!h-10 px-4")}>
                <Plus size={15} aria-hidden /> Add address
              </button>
            ) : undefined}>
            {addressError && !showAddressForm ? (
              <div role="alert" className={alertCls("danger", "mb-3")}>
                <p className="font-medium">{addressError}</p>
                {addressList === null ? (
                  <button onClick={() => setAddressRetry((n) => n + 1)} className={buttonClasses("primary", "mt-3")}>Try again</button>
                ) : null}
              </div>
            ) : null}
            {addressList === null && !addressError ? (
              <div className="grid gap-3 sm:grid-cols-2" role="status" aria-label="Loading addresses">
                {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-lg" />)}
              </div>
            ) : addressList && addressList.length > 0 ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {addressList.map((a) => (
                  <li key={a.id} className={`${cardCls} flex flex-col text-sm`}>
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      <span className="min-w-0 truncate">{a.label}</span>
                      {a.isDefault ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-success-surface px-1.5 py-0.5 text-xs font-semibold text-success">
                          <Star size={11} aria-hidden /> Default
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1.5 font-medium [overflow-wrap:anywhere]">{a.name}</p>
                    <p className="tabular-nums text-muted-foreground">{a.phone}</p>
                    <p className="mt-1 text-muted-foreground [overflow-wrap:anywhere]">
                      {a.addressLine}{a.thana ? `, ${a.thana}` : ""}, {a.district}
                    </p>
                    {confirmDeleteId === a.id ? (
                      <div role="alert" className="mt-3 rounded-md bg-danger-surface px-3 py-2.5">
                        <p className="text-sm font-medium">Remove this address?</p>
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          <button onClick={() => deleteAddress(a.id)} className={buttonClasses("danger", "!h-10 px-4")}>
                            Yes, remove
                          </button>
                          <button onClick={() => setConfirmDeleteId(null)} className={buttonClasses("outline", "!h-10 px-4")}>
                            Keep it
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-auto flex flex-wrap items-center gap-x-1 pt-2">
                        <button onClick={() => startEditAddress(a)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                          <Pencil size={14} aria-hidden /> Edit
                        </button>
                        {!a.isDefault ? (
                          <button onClick={() => makeDefault(a)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
                            <Star size={14} aria-hidden /> Make default
                          </button>
                        ) : null}
                        <button onClick={() => setConfirmDeleteId(a.id)}
                          className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-danger hover:bg-danger-surface focus-visible:outline-2 focus-visible:outline-ring">
                          <Trash2 size={14} aria-hidden /> Remove
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : addressList && !showAddressForm ? (
              <CompactEmpty title="No saved addresses"
                body="Save an address once and checkout fills itself in next time."
                onAction={startAddAddress} label="Add your first address" />
            ) : null}
            {showAddressForm ? (
              <form onSubmit={saveAddress} className={`${cardCls} mt-3 grid gap-4`}>
                <h3 className="text-sm font-bold">{editingId ? "Edit address" : "Add address"}</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="addr-label" className={labelCls}>Label</label>
                    <input id="addr-label" value={addr.label} onChange={(e) => setAddr({ ...addr, label: e.target.value })} className={inputCls} placeholder="Home" />
                  </div>
                  <div>
                    <label htmlFor="addr-name" className={labelCls}>Name</label>
                    <input id="addr-name" required autoComplete="name" value={addr.name} onChange={(e) => setAddr({ ...addr, name: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label htmlFor="addr-phone" className={labelCls}>Mobile number</label>
                    <input id="addr-phone" required type="tel" inputMode="tel" autoComplete="tel" value={addr.phone}
                      onChange={(e) => setAddr({ ...addr, phone: e.target.value })} className={inputCls} placeholder="01XXXXXXXXX" />
                  </div>
                  <SearchableField id="addr-district" label="District" value={addr.district} options={[...DISTRICTS]}
                    placeholder="Choose district" onChange={(district) => setAddr((prev) => ({ ...prev, district, thana: district === prev.district ? prev.thana : "" }))} />
                </div>
                <SearchableField id="addr-thana" label="Thana / Upazila (optional)" value={addr.thana}
                  options={thanasForDistrict(addr.district)}
                  placeholder={addr.district ? "Choose thana / upazila" : "Select district first"}
                  disabled={!addr.district}
                  onChange={(thana) => setAddr((prev) => ({ ...prev, thana }))} />
                <div>
                  <label htmlFor="addr-line" className={labelCls}>Address</label>
                  <textarea id="addr-line" required rows={2} autoComplete="street-address" value={addr.addressLine}
                    onChange={(e) => setAddr({ ...addr, addressLine: e.target.value })} className={textareaCls}
                    placeholder="House, road, area" />
                </div>
                <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
                  <input type="checkbox" checked={addr.isDefault}
                    disabled={Boolean(editingId && addressList?.find((a) => a.id === editingId)?.isDefault)}
                    onChange={(e) => setAddr({ ...addr, isDefault: e.target.checked })} />
                  Use as my default address
                </label>
                {addressError ? <p role="alert" className={alertCls("danger", "font-medium")}>{addressError}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <button disabled={addrBusy} className={buttonClasses("primary")}>
                    {addrBusy ? "Saving..." : editingId ? "Save changes" : "Save address"}
                  </button>
                  <button type="button" onClick={() => { setShowAddressForm(false); setEditingId(null); setAddressError(""); }}
                    className={buttonClasses("outline")}>Cancel</button>
                </div>
              </form>
            ) : null}
          </Section>

          {/* Wishlist strip */}
          <Section id="wishlist" title="Wishlist">
            <Link href="/wishlist"
              className={`${cardCls} flex min-h-11 items-center gap-3 !py-3.5 transition-colors duration-(--motion-fast) hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring`}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-surface">
                <Heart size={18} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">
                  {wishlist.length ? `${wishlist.length} saved item${wishlist.length === 1 ? "" : "s"}` : "Nothing saved yet"}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {wishlist.length ? "Review sizes and move them to your bag." : "Tap the heart on any product to save it here."}
                </span>
              </span>
              <ChevronRight size={17} aria-hidden className="shrink-0 text-muted-foreground" />
            </Link>
          </Section>

          {/* Profile */}
          <Section id="profile" title="Profile">
            <form onSubmit={saveProfile} className={`${cardCls} grid gap-4`}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-name" className={labelCls}>Name</label>
                  <input id="profile-name" required autoComplete="name" value={profileName}
                    onChange={(e) => setProfileName(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="profile-phone" className={labelCls}>Mobile number</label>
                  <input id="profile-phone" type="tel" inputMode="tel" autoComplete="tel" value={effectivePhone}
                    onChange={(e) => { setPhoneTouched(true); setProfilePhone(e.target.value); }} className={inputCls} placeholder="01XXXXXXXXX" />
                  <p className="mt-1 text-xs text-muted-foreground">{!savedPhone && displayPhone && !phoneTouched
                      ? "From your last order — save the profile to keep this number."
                      : "Used for order confirmation calls and checkout prefill."}</p>
                </div>
              </div>
              <div>
                <label htmlFor="profile-email" className={labelCls}>Email</label>
                <p id="profile-email" className="flex min-h-10 items-center rounded-md border border-border bg-surface px-2.5 py-2 text-base text-muted-foreground [overflow-wrap:anywhere] md:min-h-11 md:px-3">{user.email}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {user.emailVerified ? "Verified. " : ""}To change your email, contact us.
                </p>
              </div>
              {profileMsg ? (
                <p role={profileMsg.tone === "danger" ? "alert" : "status"}
                  className={alertCls(profileMsg.tone, "font-medium")}>{profileMsg.text}</p>
              ) : null}
              <button disabled={profileBusy} className={buttonClasses("primary", "justify-self-start")}>
                {profileBusy ? "Saving..." : "Save profile"}
              </button>
            </form>
          </Section>

          {/* Security */}
          <Section id="security" title="Security">
            <div className={`${cardCls} grid gap-5`}>
              <form onSubmit={changePassword} className="grid gap-4">
                <h3 className="text-sm font-bold">Change password</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <PasswordField id="pw-current" label="Current password" value={curPw} onChange={setCurPw} autoComplete="current-password" />
                  <PasswordField id="pw-new" label="New password" value={newPw} onChange={setNewPw} autoComplete="new-password" minLength={8} hint={PASSWORD_HINT} />
                </div>
                <div className="sm:max-w-[calc(50%-0.5rem)]">
                  <PasswordField id="pw-confirm" label="Confirm new password" value={confirmPw} onChange={setConfirmPw} autoComplete="new-password" />
                </div>
                <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
                  <input type="checkbox" checked={revokeOthers} onChange={(e) => setRevokeOthers(e.target.checked)} />
                  Sign out other devices
                </label>
                {pwMsg ? (
                  <p role={pwMsg.tone === "danger" ? "alert" : "status"}
                    className={alertCls(pwMsg.tone, "font-medium")}>{pwMsg.text}</p>
                ) : null}
                <button disabled={pwBusy} className={buttonClasses("primary", "justify-self-start")}>
                  {pwBusy ? "Changing..." : "Change password"}
                </button>
              </form>
              {staff ? (
                <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                  <ShieldCheck size={20} aria-hidden className="shrink-0 text-muted-foreground" />
                  <p className="min-w-0 flex-1 text-sm">
                    <span className="block font-semibold">Two-factor authentication</span>
                    <span className="block text-xs text-muted-foreground">
                      {user.twoFactorEnabled ? "On for your staff account." : "Off — turn it on to protect the admin panel."}
                    </span>
                  </p>
                  <Link href="/admin/users" className={buttonClasses("outline", "!h-10 px-4")}>
                    {user.twoFactorEnabled ? "Manage 2FA" : "Set up 2FA"}
                  </Link>
                </div>
              ) : null}
            </div>
          </Section>

          {/* Preferences */}
          <Section id="preferences" title="Preferences">
            <div className={`${cardCls} !py-2 sm:!py-3`}>
              <Toggle label="Order updates" hint="Delivery and status news for your orders"
                checked={prefs.orderUpdates}
                onChange={(v) => updatePrefs({ ...prefs, orderUpdates: v })} />
              <Toggle label="Offers" hint="Sales, new arrivals and price drops"
                checked={prefs.offers}
                onChange={(v) => updatePrefs({ ...prefs, offers: v })} />
              <Toggle label="Back in stock" hint="When a saved item returns"
                checked={prefs.backInStock}
                onChange={(v) => updatePrefs({ ...prefs, backInStock: v })} />
              <p className="px-1 pb-2 pt-1 text-xs text-muted-foreground">
                Saved on this device only for now — this does not switch store SMS or email on or off yet.
                We will always call to confirm a cash-on-delivery order.
              </p>
              <div className="border-t border-border px-1 py-3">
                <p className="mb-2 text-sm font-medium">Appearance</p>
                <ThemeToggle variant="segmented" className="max-w-xs" />
              </div>
            </div>
          </Section>

          {/* Help */}
          <Section id="help" title="Help">
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-raised">
              {[
                { href: "/orders", label: "Track an order", hint: "With your order number and phone" },
                { href: "/contact", label: "Contact us", hint: "Questions about an order or product" },
                { href: "/pages/returns-and-refunds", label: "Exchange & returns", hint: "Size exchange and refund policy" },
                { href: "/shop", label: "Continue shopping", hint: "New arrivals and bestsellers" },
              ].map((row) => (
                <li key={row.href}>
                  <Link href={row.href}
                    className="flex min-h-11 items-center gap-3 px-4 py-3 transition-colors duration-(--motion-fast) hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{row.label}</span>
                      <span className="block text-xs text-muted-foreground">{row.hint}</span>
                    </span>
                    <ChevronRight size={16} aria-hidden className="shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
            <button onClick={() => authClient.signOut()}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-muted-foreground hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:hidden">
              <LogOut size={16} aria-hidden /> Sign out
            </button>
          </Section>
        </div>
      </div>
    </div>
  );
}
