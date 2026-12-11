"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Eye, EyeOff, RefreshCw, X } from "lucide-react";
import { btnCls, btnGhost } from "./ui";
import { revealBridgeSecret, testBridgeConnection, type BridgeSecretKind } from "@/server/admin/bridge-actions";
import type { ConnectionTestResult } from "@/bridge/connection-test";

/** Non-secret value with copy button (endpoint URL, webhook URL). */
export function CopyField({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard unavailable */ }
  }
  return (
    <div>
      <span className="mb-1 block text-sm font-medium">{label}</span>
      <div className="flex items-center gap-1.5">
        <code className="min-w-0 flex-1 break-all rounded-md bg-surface px-2.5 py-2 font-mono text-xs">{value}</code>
        <button type="button" onClick={copy} aria-label={`Copy ${label}`} className={`${btnGhost} flex shrink-0 items-center gap-1 px-2`}>
          {copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy"}
        </button>
      </div>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/**
 * Secret value (bridge key / webhook secret). The value is NEVER in the page
 * payload: masked placeholder only. Reveal/copy fetch it via owner-only,
 * rate-limited, audited server action; revealed value auto re-masks in 30s.
 */
export function SecretField({ label, kind, hint }: { label: string; kind: BridgeSecretKind; hint?: string }) {
  const [value, setValue] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function mask() { setValue(null); if (timer.current) clearTimeout(timer.current); }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function fetchSecret(purpose: "reveal" | "copy"): Promise<string | null> {
    setBusy(true); setError(null);
    try {
      const r = await revealBridgeSecret(kind, purpose);
      if ("error" in r) { setError(r.error); return null; }
      return r.value;
    } catch { setError("Could not fetch the secret. Try again."); return null; }
    finally { setBusy(false); }
  }
  async function toggle() {
    if (value) { mask(); return; }
    const v = await fetchSecret("reveal");
    if (v) {
      setValue(v);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(mask, 30000); // auto re-mask
    }
  }
  async function copy() {
    const v = value ?? (await fetchSecret("copy"));
    if (!v) return;
    try { await navigator.clipboard.writeText(v); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { setError("Clipboard unavailable — reveal and copy manually."); }
  }
  return (
    <div>
      <span className="mb-1 block text-sm font-medium">{label}</span>
      <div className="flex items-center gap-1.5">
        <code className="min-w-0 flex-1 break-all rounded-md bg-surface px-2.5 py-2 font-mono text-xs" aria-label={value ? label : `${label} hidden`}>
          {value ?? "•".repeat(40)}
        </code>
        <button type="button" onClick={toggle} disabled={busy} aria-label={value ? `Hide ${label}` : `Show ${label}`} className={`${btnGhost} shrink-0 px-2`}>
          {value ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
        <button type="button" onClick={copy} disabled={busy} aria-label={`Copy ${label}`} className={`${btnGhost} flex shrink-0 items-center gap-1 px-2`}>
          {copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy"}
        </button>
      </div>
      {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Manual refresh + gentle auto-refresh while waiting for EcoMate to register. */
export function WaitingRefresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 15000);
    return () => clearInterval(t);
  }, [router]);
  return (
    <button type="button" onClick={() => router.refresh()} className={`${btnGhost} inline-flex items-center gap-1.5`}>
      <RefreshCw size={14} /> Check again
    </button>
  );
}

export function TestConnection() {
  const [result, action, pending] = useActionState<ConnectionTestResult | null, FormData>(
    async () => testBridgeConnection(), null,
  );
  return (
    <div>
      <form action={action}>
        <button className={btnCls} disabled={pending}>{pending ? "Testing…" : "Test connection"}</button>
      </form>
      {result && (
        <div className="mt-3">
          <p className="text-sm font-medium">{result.ok ? "All checks passed — connection is healthy." : "Some checks need attention:"}</p>
          <ul className="mt-2 space-y-2">
            {result.checks.map((c) => (
              <li key={c.id} className="flex gap-2 text-sm">
                <span aria-hidden className={c.ok ? "text-success" : "text-danger"}>{c.ok ? <Check size={16} /> : <X size={16} />}</span>
                <span><span className="font-medium">{c.label}</span><span className="block text-muted-foreground">{c.detail}</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Checked {new Date(result.checkedAt).toLocaleTimeString()}</p>
        </div>
      )}
    </div>
  );
}
