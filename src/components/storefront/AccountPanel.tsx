"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/server/auth/client";
import { formatMoney } from "@/lib/money";
import { PasswordField, PASSWORD_HINT } from "@/components/PasswordField";
import { fetchJson, NETWORK_ERROR } from "@/lib/fetch-json";
interface OrderRow { number: string; status: string; total: number; createdAt: string; phone: string; }
export function AccountPanel() {
  const { data: session, isPending } = authClient.useSession();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [ordersError, setOrdersError] = useState(false);
  useEffect(() => {
    if (!session?.user) return;
    let cancelled = false;
    fetchJson<{ orders: OrderRow[] }>("/api/account/orders").then((res) => {
      if (cancelled) return;
      if (res.ok) { setOrders(res.data.orders ?? []); setOrdersError(false); }
      else setOrdersError(true);
    });
    return () => { cancelled = true; };
  }, [session?.user]);
  const inputCls = "mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 py-2.5 text-base outline-none focus-visible:outline-2 focus-visible:outline-brand";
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
  if (isPending) return <p className="py-16 text-center text-sm text-muted-foreground">Loading...</p>;
  if (!session?.user) return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="text-2xl font-bold">{mode === "login" ? "Sign in" : "Create account"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Optional — you can always order as a guest.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {mode === "register" && (
          <div>
            <label htmlFor="account-name" className="block text-sm font-medium">Name</label>
            <input id="account-name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
        )}
        <div>
          <label htmlFor="account-email" className="block text-sm font-medium">Email</label>
          <input id="account-email" required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </div>
        <PasswordField id="account-password" value={password} onChange={setPassword} minLength={8}
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          hint={mode === "register" ? PASSWORD_HINT : undefined} />
        {error ? <p role="alert" className="text-sm font-medium text-accent">{error}</p> : null}
        {notice ? <p role="status" className="text-sm font-medium text-green-700 dark:text-green-400">{notice}</p> : null}
        <button disabled={busy} className="min-h-11 w-full rounded-full bg-brand py-3 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60">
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
    <div className="mx-auto max-w-2xl py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="truncate text-2xl font-bold">Hi, {session.user.name}</h1>
        <p className="truncate text-sm text-muted-foreground">{session.user.email}</p></div>
        <button onClick={() => authClient.signOut()}
          className="min-h-11 rounded-full border border-border px-5 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-brand">Sign out</button>
      </div>
      <h2 className="mt-8 font-bold">Your orders</h2>
      {ordersError
        ? <p role="alert" className="mt-3 text-sm font-medium text-accent">Could not load your orders. Please reload the page.</p>
        : orders.length === 0
          ? <p className="mt-3 text-sm text-muted-foreground">No orders yet. <Link href="/shop" className="font-medium underline">Start shopping</Link></p>
          : <ul className="mt-3 space-y-2">{orders.map((o) => (
              <li key={o.number}>
                <Link href={`/order/${o.number}?phone=${encodeURIComponent(o.phone)}`}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 text-sm focus-visible:outline-2 focus-visible:outline-brand">
                  <span className="font-semibold">{o.number}</span>
                  <span className="capitalize text-muted-foreground">{o.status.replaceAll("_", " ")}</span>
                  <span className="font-bold">{formatMoney(o.total)}</span>
                </Link>
              </li>))}</ul>}
      <p className="mt-6 text-sm"><Link href="/wishlist" className="font-medium underline">Wishlist</Link> · <Link href="/orders" className="font-medium underline">Track an order</Link></p>
    </div>
  );
}
