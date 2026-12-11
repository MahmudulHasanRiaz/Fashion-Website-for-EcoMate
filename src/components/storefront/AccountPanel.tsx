"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/server/auth/client";
import { formatMoney } from "@/lib/money";
import { PasswordField, PASSWORD_HINT } from "@/components/PasswordField";
import { fetchJson, NETWORK_ERROR } from "@/lib/fetch-json";
import { buttonClasses, inputCls, labelCls } from "@/components/ui/classes";
import { alertCls, cardCls, textareaCls } from "./recipes";
import { Skeleton } from "@/components/ui/skeleton";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/commerce/order-status";
import { SearchableField } from "./SearchableField";
import { DISTRICTS } from "@/features/checkout/districts";
import { BD_PHONE_HINT, isValidBdPhone } from "@/lib/phone";
import { EmptyState } from "@/components/ui/empty-state";
interface OrderRow { number: string; status: string; total: number; createdAt: string; accessToken: string; }
interface AddressRow { id: string; label: string; name: string; phone: string; district: string; thana: string | null; addressLine: string; isDefault: boolean; }
export function AccountPanel() {
  const { data: session, isPending } = authClient.useSession();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [ordersError, setOrdersError] = useState(false);
  const [ordersRetry, setOrdersRetry] = useState(0);
  const [profileName, setProfileName] = useState("");
  const [profileMsg, setProfileMsg] = useState("");
  const [addressList, setAddressList] = useState<AddressRow[] | null>(null);
  const [addressError, setAddressError] = useState("");
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addr, setAddr] = useState({ label: "Home", name: "", phone: "", district: "", thana: "", addressLine: "" });
  const [addrBusy, setAddrBusy] = useState(false);
  useEffect(() => {
    if (!session?.user) return;
    let cancelled = false;
    fetchJson<{ orders: OrderRow[] }>("/api/account/orders").then((res) => {
      if (cancelled) return;
      if (res.ok) { setOrders(res.data.orders ?? []); setOrdersError(false); }
      else setOrdersError(true);
    });
    return () => { cancelled = true; };
  }, [session?.user, ordersRetry]);
  useEffect(() => {
    if (!session?.user) return;
    let cancelled = false;
    fetchJson<{ addresses: AddressRow[] }>("/api/account/addresses").then((res) => {
      if (cancelled) return;
      if (res.ok) setAddressList(res.data.addresses ?? []);
      else setAddressError("Could not load your saved addresses.");
    });
    return () => { cancelled = true; };
  }, [session?.user]);
  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const next = profileName.trim();
    if (!next) return;
    setProfileMsg("");
    try {
      const res = await authClient.updateUser({ name: next });
      setProfileMsg(res.error ? (res.error.message ?? "Could not update your name.") : "Name updated.");
    } catch { setProfileMsg(NETWORK_ERROR); }
  }
  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    setAddressError("");
    if (!addr.name.trim() || !addr.addressLine.trim()) { setAddressError("Name and address are required."); return; }
    if (!isValidBdPhone(addr.phone)) { setAddressError(BD_PHONE_HINT); return; }
    if (!addr.district) { setAddressError("Please choose your district."); return; }
    setAddrBusy(true);
    try {
      const res = await fetchJson<{ ok: boolean }>("/api/account/addresses", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(addr),
      });
      if (!res.ok) { setAddressError(res.error); return; }
      const list = await fetchJson<{ addresses: AddressRow[] }>("/api/account/addresses");
      if (list.ok) setAddressList(list.data.addresses ?? []);
      setShowAddressForm(false);
      setAddr({ label: "Home", name: "", phone: "", district: "", thana: "", addressLine: "" });
    } finally { setAddrBusy(false); }
  }
  async function deleteAddress(id: string) {
    setAddressError("");
    const res = await fetchJson<{ ok: boolean }>(`/api/account/addresses?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) { setAddressError(res.error); return; }
    setAddressList((prev) => (prev ?? []).filter((a) => a.id !== id));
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
    <div role="status" aria-label="Loading account" className="mx-auto max-w-sm py-8">
      <Skeleton className="h-9 w-32" />
      <Skeleton className="mt-1 h-5 w-64" />
      <div className="mt-6 space-y-4">
        <div><Skeleton className="mb-1.5 h-5 w-20" /><Skeleton className="h-11 w-full" /></div>
        <div><Skeleton className="mb-1.5 h-5 w-24" /><Skeleton className="h-11 w-full" /></div>
        <Skeleton className="h-11 w-full" />
      </div>
    </div>
  );
  if (!session?.user) return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="font-bold">{mode === "login" ? "Sign in" : "Create account"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Optional — you can always order as a guest.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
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
        <Link href="/forgot-password" className="mt-2 inline-flex min-h-11 items-center text-sm font-medium underline">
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
  );
  return (
    <div className="mx-auto max-w-3xl py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="truncate font-bold">Hi, {session.user.name}</h1>
        <p className="truncate text-sm text-muted-foreground [overflow-wrap:anywhere]">{session.user.email}</p></div>
        <button onClick={() => authClient.signOut()}
          className={buttonClasses("outline", "shrink-0")}>Sign out</button>
      </div>
      {notice ? <p role="status" className={alertCls("success", "mt-4 font-medium")}>{notice}</p> : null}

      <h2 className="mt-8 font-bold">Your orders</h2>
      {ordersError ? (
        <div role="alert" className={alertCls("danger", "mt-3")}>
          <p className="font-semibold">Could not load your orders.</p>
          <button onClick={() => { setOrdersError(false); setOrders(null); setOrdersRetry((n) => n + 1); }}
            className={buttonClasses("primary", "mt-3")}>Try again</button>
        </div>
      ) : orders === null ? (
        <div className="mt-3 space-y-2" role="status" aria-label="Loading your orders">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-3"><EmptyState title="No orders yet" body="Orders you place while signed in will show up here."
          actionHref="/shop" actionLabel="Start shopping" /></div>
      ) : (
        <ul className="mt-3 space-y-2">{orders.map((o) => (
          <li key={o.number}>
            <Link href={`/order/${o.number}?t=${o.accessToken}`}
              className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg border border-border px-4 py-3 text-sm hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-[minmax(0,1fr)_auto_auto]">
              <span className="min-w-0">
                <span className="block truncate font-semibold [overflow-wrap:anywhere]">{o.number}</span>
                <span className="block text-xs tabular-nums text-muted-foreground sm:hidden">
                  {new Date(o.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" })}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span className="hidden text-xs tabular-nums text-muted-foreground sm:inline">
                  {new Date(o.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" })}
                </span>
                <span className="rounded-md bg-surface px-2 py-1 text-xs font-semibold">
                  {ORDER_STATUS_LABELS[o.status as OrderStatus] ?? o.status.replaceAll("_", " ")}
                </span>
              </span>
              <span className="col-span-2 font-bold tabular-nums sm:col-span-1">{formatMoney(o.total)}</span>
            </Link>
          </li>))}
        </ul>
      )}
      <p className="mt-3 text-sm text-muted-foreground">
        Ordered as a guest? <Link href="/orders" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">Track with order number</Link>
      </p>

      <h2 className="mt-10 font-bold">Saved addresses</h2>
      {addressError ? <p role="alert" className={alertCls("danger", "mt-3 font-medium")}>{addressError}</p> : null}
      {addressList === null && !addressError ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2" role="status" aria-label="Loading addresses">
          {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-lg" />)}
        </div>
      ) : addressList && addressList.length > 0 ? (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {addressList.map((a) => (
            <li key={a.id} className={`${cardCls} text-sm`}>
              <p className="font-bold">{a.label}{a.isDefault ? <span className="ml-2 rounded-full bg-success-surface px-2 py-0.5 text-xs font-semibold text-success">Default</span> : null}</p>
              <p className="mt-1 font-medium tabular-nums [overflow-wrap:anywhere]">{a.name} · {a.phone}</p>
              <p className="mt-0.5 text-muted-foreground">{a.addressLine}{a.thana ? `, ${a.thana}` : ""}, {a.district}</p>
              <button onClick={() => deleteAddress(a.id)}
                className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-danger underline">Remove</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No saved addresses yet. Save one to check out faster next time.</p>
      )}
      {showAddressForm ? (
        <form onSubmit={saveAddress} className={`${cardCls} mt-4 grid gap-4`}>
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
              placeholder="Choose district" onChange={(district) => setAddr((prev) => ({ ...prev, district }))} />
          </div>
          <div>
            <label htmlFor="addr-thana" className={labelCls}>Thana / area (optional)</label>
            <input id="addr-thana" value={addr.thana} onChange={(e) => setAddr({ ...addr, thana: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label htmlFor="addr-line" className={labelCls}>Address</label>
            <textarea id="addr-line" required rows={2} autoComplete="street-address" value={addr.addressLine}
              onChange={(e) => setAddr({ ...addr, addressLine: e.target.value })} className={textareaCls}
              placeholder="House, road, area" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button disabled={addrBusy} className={buttonClasses("primary")}>{addrBusy ? "Saving..." : "Save address"}</button>
            <button type="button" onClick={() => setShowAddressForm(false)} className={buttonClasses("outline")}>Cancel</button>
          </div>
        </form>
      ) : (
        <button onClick={() => setShowAddressForm(true)} className={buttonClasses("outline", "mt-4")}>Add address</button>
      )}

      <h2 className="mt-10 font-bold">Profile</h2>
      <form onSubmit={saveProfile} className="mt-3 grid max-w-md gap-3">
        <div>
          <label htmlFor="profile-name" className={labelCls}>Name</label>
          <input id="profile-name" autoComplete="name" value={profileName} placeholder={session.user.name}
            onChange={(e) => setProfileName(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="profile-email" className={labelCls}>Email</label>
          <input id="profile-email" value={session.user.email} disabled className={inputCls} />
        </div>
        {profileMsg ? <p role="status" className={alertCls("info", "font-medium")}>{profileMsg}</p> : null}
        <button disabled={!profileName.trim()} className={buttonClasses("primary", "justify-self-start")}>Save profile</button>
      </form>
      <p className="mt-8 text-sm">
        <Link href="/wishlist" className="inline-flex min-h-11 items-center font-medium underline">Wishlist</Link>
        {" · "}
        <Link href="/cart" className="inline-flex min-h-11 items-center font-medium underline">My bag</Link>
        {" · "}
        <Link href="/contact" className="inline-flex min-h-11 items-center font-medium underline">Contact us</Link>
      </p>
    </div>
  );
}
