"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
export default function SetupPage() {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "ready" | "done" | "nodb" | "error">("loading");
  const [storeName, setStoreName] = useState(""); const [name, setName] = useState("");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch("/api/setup").then((r) => r.json()).then((d) => {
      if (!d.configured) setState("nodb");
      else if (d.error) { setError(d.error); setState("error"); }
      else setState(d.needsSetup ? "ready" : "done");
    }).catch(() => setState("nodb"));
  }, []);
  const inputCls = "mt-1 w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm";
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    const res = await fetch("/api/setup", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ storeName, name, email, password }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { setError(data.error ?? "Setup failed"); return; }
    router.push("/admin/login");
  }
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-border p-6">
        <h1 className="text-xl font-bold">Set up your store</h1>
        {state === "loading" && <p className="mt-3 text-sm text-muted-foreground">Checking...</p>}
        {state === "nodb" && <p className="mt-3 text-sm text-muted-foreground">Database is not configured yet. Set DATABASE_URL in your hosting panel, redeploy, then reload this page — tables are created automatically. See docs/getting-started.md.</p>}
        {state === "error" && <p className="mt-3 text-sm text-muted-foreground">{error || "Database setup failed."} Fix the database settings, redeploy if needed, then reload this page.</p>}
        {state === "done" && <p className="mt-3 text-sm text-muted-foreground">Setup is already complete. <a href="/admin/login" className="font-medium underline">Sign in to admin</a></p>}
        {state === "ready" && (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <label className="block text-sm font-medium">Store name<input required value={storeName} onChange={(e) => setStoreName(e.target.value)} className={inputCls} placeholder="e.g. Aranya Fashion" /></label>
            <label className="block text-sm font-medium">Your name<input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></label>
            <label className="block text-sm font-medium">Email<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></label>
            <label className="block text-sm font-medium">Password<input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} /></label>
            {error ? <p className="text-sm font-medium text-accent">{error}</p> : null}
            <button disabled={busy} className="w-full rounded-full bg-brand py-3 text-sm font-semibold text-brand-foreground disabled:opacity-60">
              {busy ? "Creating..." : "Create store"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
