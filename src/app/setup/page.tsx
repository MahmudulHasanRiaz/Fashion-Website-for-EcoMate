"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordField, PASSWORD_HINT } from "@/components/PasswordField";
import { fetchJson } from "@/lib/fetch-json";
export default function SetupPage() {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "ready" | "done" | "nodb" | "error">("loading");
  const [storeName, setStoreName] = useState(""); const [name, setName] = useState("");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [includeDemo, setIncludeDemo] = useState(true);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetchJson<{ configured: boolean; needsSetup: boolean; error?: string }>("/api/setup").then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        // 503 with a setup error message, or a network failure.
        if (res.status === 503) { setError(res.error); setState("error"); }
        else setState("nodb");
        return;
      }
      if (!res.data.configured) setState("nodb");
      else setState(res.data.needsSetup ? "ready" : "done");
    });
    return () => { cancelled = true; };
  }, []);
  const inputCls = "mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 py-2.5 text-base outline-none focus-visible:outline-2 focus-visible:outline-brand";
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const res = await fetchJson<{ ok: boolean; demo?: string }>("/api/setup", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ storeName, name, email, password, includeDemo }),
      });
      if (!res.ok) { setError(res.error); return; }
      router.push("/admin/login");
    } finally {
      setBusy(false);
    }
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
            <div>
              <label htmlFor="setup-store" className="block text-sm font-medium">Store name</label>
              <input id="setup-store" required autoComplete="organization" value={storeName} onChange={(e) => setStoreName(e.target.value)} className={inputCls} placeholder="e.g. Aranya Fashion" />
            </div>
            <div>
              <label htmlFor="setup-name" className="block text-sm font-medium">Your name</label>
              <input id="setup-name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="setup-email" className="block text-sm font-medium">Email</label>
              <input id="setup-email" required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            </div>
            <PasswordField id="setup-password" value={password} onChange={setPassword}
              autoComplete="new-password" minLength={8} hint={PASSWORD_HINT} />
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border px-4 py-3 text-sm">
              <input type="checkbox" checked={includeDemo} onChange={(e) => setIncludeDemo(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                <span className="font-medium">Add demo products</span>
                <span className="block text-muted-foreground">Sample categories, products and pages so you can see the store working. You can remove all demo data in one click from admin later.</span>
              </span>
            </label>
            {error ? <p role="alert" className="text-sm font-medium text-accent">{error}</p> : null}
            <button disabled={busy} className="min-h-11 w-full rounded-full bg-brand py-3 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60">
              {busy ? "Creating..." : "Create store"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
