"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/server/auth/client";
import { formatMoney } from "@/lib/money";
interface OrderRow { number: string; status: string; total: number; createdAt: string; phone: string; }
export function AccountPanel() {
  const { data: session, isPending } = authClient.useSession();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  useEffect(() => {
    if (session?.user) fetch("/api/account/orders").then((r) => r.json()).then((d) => setOrders(d.orders ?? [])).catch(() => {});
  }, [session?.user]);
  const inputCls = "mt-1 w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm";
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    const res = mode === "login"
      ? await authClient.signIn.email({ email, password })
      : await authClient.signUp.email({ name, email, password });
    setBusy(false);
    if (res.error) setError(res.error.message ?? "Something went wrong");
  }
  if (isPending) return <p className="py-16 text-center text-sm text-muted-foreground">Loading...</p>;
  if (!session?.user) return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="text-2xl font-bold">{mode === "login" ? "Sign in" : "Create account"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Optional — you can always order as a guest.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        {mode === "register" && <label className="block text-sm font-medium">Name<input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></label>}
        <label className="block text-sm font-medium">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></label>
        <label className="block text-sm font-medium">Password<input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} /></label>
        {error ? <p className="text-sm font-medium text-accent">{error}</p> : null}
        <button disabled={busy} className="w-full rounded-full bg-brand py-3 text-sm font-semibold text-brand-foreground disabled:opacity-60">
          {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>
      <button onClick={() => setMode(mode === "login" ? "register" : "login")} className="mt-4 text-sm font-medium underline">
        {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </div>
  );
  return (
    <div className="mx-auto max-w-2xl py-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold">Hi, {session.user.name}</h1>
        <p className="text-sm text-muted-foreground">{session.user.email}</p></div>
        <button onClick={() => authClient.signOut()} className="rounded-full border border-border px-4 py-2 text-sm font-semibold">Sign out</button>
      </div>
      <h2 className="mt-8 font-bold">Your orders</h2>
      {orders.length === 0
        ? <p className="mt-3 text-sm text-muted-foreground">No orders yet. <Link href="/shop" className="font-medium underline">Start shopping</Link></p>
        : <ul className="mt-3 space-y-2">{orders.map((o) => (
            <li key={o.number}>
              <Link href={`/order/${o.number}?phone=${encodeURIComponent(o.phone)}`}
                className="flex items-center justify-between rounded-lg border border-border px-4 py-3 text-sm">
                <span className="font-semibold">{o.number}</span>
                <span className="capitalize text-muted-foreground">{o.status.replace("_", " ")}</span>
                <span className="font-bold">{formatMoney(o.total)}</span>
              </Link>
            </li>))}</ul>}
      <p className="mt-6 text-sm"><Link href="/wishlist" className="font-medium underline">Wishlist</Link> · <Link href="/orders" className="font-medium underline">Track an order</Link></p>
    </div>
  );
}
