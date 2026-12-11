import { requireStaffPage } from "@/server/auth/session";
import { formatDhakaDateTime } from "@/lib/date";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { Check } from "lucide-react";
import { getDb, isDbConfigured } from "@/server/db";
import { loadStoreConfig } from "@/server/settings/load";
import { loadBridgeConfig, manifest, type BridgeConfig } from "@/bridge/config";
import { AdminAlert, Badge, Card, ConfirmButton, PageHeader, SavedBanner, alertCls, fieldLabelCls, inputCls, SubmitButton } from "@/components/admin/ui";
import { StepUpField } from "@/components/admin/step-up-field";
import { CopyField, SecretField, TestConnection, WaitingRefresh } from "@/components/admin/connection-ui";
import { disconnectBridge, generateBridgeKeys, retryOutbox, saveBridgeConnection } from "@/server/admin/bridge-actions";
export const dynamic = "force-dynamic";
export const metadata = { title: "EcoMate connection" };

type Row = Record<string, unknown>;
async function query(q: ReturnType<typeof sql>): Promise<Row[]> {
  if (!isDbConfigured()) return [];
  try { const [r] = await getDb().execute(q); return r as unknown as Row[]; } catch { return []; }
}
const fmt = (v: unknown) => (v ? formatDhakaDateTime(v as string) : "—");

export default async function ConnectionPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireStaffPage("owner");
  const { saved, error } = await searchParams;
  const config = await loadStoreConfig();
  const bridge = await loadBridgeConfig().catch(() => null);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "your-store.example.com"}`;
  const logs = await query(sql`SELECT * FROM bridge_logs ORDER BY id DESC LIMIT 20`);
  const outbox = await query(sql`SELECT status, COUNT(*) c FROM outbox GROUP BY status`);
  const lastOk = logs.find((l) => l.status === "ok" && !String(l.topic).startsWith("admin."));
  const connected = Boolean(bridge?.webhookUrl) && config.ecomateConnected;

  const header = (
    <>
      <PageHeader title="EcoMate connection" />
      <SavedBanner saved={saved} />
      {error && <AdminAlert tone="danger">{{
        "generate-first": "Generate keys first (Step 1).",
        "https-required": "EcoMate API base URL must start with https://.",
        "bad-url": "EcoMate API base URL is not valid.",
        "rate-limited": "Too many attempts. Wait a while and try again.",
      }[error] ?? "Something went wrong. Try again."}</AdminAlert>}
    </>
  );
  // Connect flow is a centred max-w-2xl column — the header shares its
  // left edge instead of sitting full-width 168px away at 1280.
  return connected ? (
    <div>{header}<ManageView bridge={bridge!} config={config} origin={origin} logs={logs} outbox={outbox} lastOk={lastOk} /></div>
  ) : (
    <div className="mx-auto max-w-2xl">{header}<ConnectFlow bridge={bridge} origin={origin} logs={logs} /></div>
  );
}

/* ---------- Guided connect flow (not connected yet) ---------- */

function Step({ n, title, state, children }: { n: number; title: string; state: "done" | "current" | "pending"; children?: React.ReactNode }) {
  return (
    <section className={`rounded-lg border bg-background p-3.5 sm:p-4 ${state === "current" ? "border-accent shadow-sm" : state === "done" ? "border-success/50" : "border-border"} ${state === "pending" ? "opacity-60" : ""}`}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${state === "done" ? "bg-success text-success-foreground" : state === "current" ? "bg-accent text-accent-foreground" : "bg-surface text-muted-foreground"}`}>
          {state === "done" ? <Check size={14} /> : n}
        </span>
        <h2 className="min-w-0 truncate text-sm font-bold">{title}</h2>
        <span className="ml-auto shrink-0"><Badge tone={state === "done" ? "success" : state === "current" ? "accent" : "neutral"}>{state === "done" ? "Done" : state === "current" ? "Now" : "Next"}</Badge></span>
      </div>
      {children && <div className="mt-3 sm:pl-8.5">{children}</div>}
    </section>
  );
}

function ConnectFlow({ bridge, origin, logs }: { bridge: BridgeConfig | null; origin: string; logs: Row[] }) {
  const hasKeys = Boolean(bridge);
  const registered = Boolean(bridge?.webhookUrl);
  const apiSaved = Boolean(bridge?.ecomateApiBase && bridge?.storeKey);
  const current = !hasKeys ? 1 : !registered ? 2 : !apiSaved ? 4 : 5;
  const state = (n: number): "done" | "current" | "pending" =>
    n < current || (n === 3 && registered) ? "done" : n === current || (n === 3 && current === 2) ? "current" : "pending";

  return (
    <div className="space-y-3">
      <div className={`${alertCls("neutral")} px-3.5 py-3`} role="status">
        <span className="font-bold">Standalone mode.</span>{" "}
        <span className="text-muted-foreground">Connect this store to EcoMate in five short steps. Until then the store runs standalone — nothing breaks.</span>
      </div>

      <Step n={1} title="Generate keys" state={state(1)}>
        {hasKeys
          ? <p className="text-sm text-muted-foreground">Bridge key and webhook secret are generated and stored encrypted.</p>
          : <>
              <p className="mb-3 text-sm text-muted-foreground">Creates the bridge key and the webhook secret. The secret is mandatory — without it EcoMate rejects order webhooks.</p>
              <form action={generateBridgeKeys}><SubmitButton admin>Generate keys</SubmitButton></form>
            </>}
      </Step>

      <Step n={2} title="Paste these into EcoMate" state={state(2)}>
        {hasKeys ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              In EcoMate tenant admin go to <span className="font-medium text-foreground">External Stores → Add store → Custom</span>, paste the three values, and save.
            </p>
            <CopyField label="Bridge endpoint URL" value={origin} />
            <SecretField label="Bridge key" kind="bridgeKey" />
            <SecretField label="Webhook secret (required)" kind="webhookSecret" />
          </div>
        ) : <p className="text-sm text-muted-foreground">Values appear here after Step 1.</p>}
      </Step>

      <Step n={3} title="EcoMate connects back" state={state(3)}>
        {registered
          ? <p className="text-sm text-muted-foreground">EcoMate registered its webhook{bridge!.connectedAt ? ` on ${fmt(bridge!.connectedAt)}` : ""}. First product sync follows from EcoMate.</p>
          : hasKeys
            ? <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm text-muted-foreground">Waiting for EcoMate to register… this page checks automatically.</p>
                <WaitingRefresh />
              </div>
            : <p className="text-sm text-muted-foreground">Detected automatically once EcoMate saves the connection.</p>}
      </Step>

      <Step n={4} title="EcoMate API details" state={state(4)}>
        <p className="mb-3 text-sm text-muted-foreground">
          From the same EcoMate screen, copy the API base URL and store key back here. This enables blocked-contact checks at checkout.
        </p>
        <form action={saveBridgeConnection} className="space-y-3">
          <label className="block"><span className={fieldLabelCls}>EcoMate API base URL</span>
            <input autoComplete="url" name="ecomateApiBase" defaultValue={bridge?.ecomateApiBase ?? ""} placeholder="https://api.staging.ecomate.bd" className={inputCls} disabled={!hasKeys} /></label>
          <label className="block"><span className={fieldLabelCls}>Store key (EcoMate Store ID)</span>
            <input name="storeKey" defaultValue={bridge?.storeKey ?? ""} className={inputCls} disabled={!hasKeys} /></label>
          <SubmitButton admin disabled={!hasKeys}>Save</SubmitButton>
        </form>
      </Step>

      <Step n={5} title="Test and finish" state={state(5)}>
        <p className="mb-3 text-sm text-muted-foreground">Runs four checks: keys, webhook registration, EcoMate API, and recent sync.</p>
        <TestConnection />
      </Step>

      {logs.length > 0 && <LogCard logs={logs} />}
    </div>
  );
}

/* ---------- Manage view (connected) ---------- */

function ManageView({ bridge, config, origin, logs, outbox, lastOk }: {
  bridge: BridgeConfig; config: Awaited<ReturnType<typeof loadStoreConfig>>; origin: string;
  logs: Row[]; outbox: Row[]; lastOk?: Row;
}) {
  const caps = manifest(bridge.storeId, config.storeName).capabilities;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-success/50 bg-success-surface/40 p-3.5 sm:p-4">
        <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground"><Check size={14} /></span>
        <p className="min-w-0 flex-1 text-sm"><span className="font-bold">Connected to EcoMate.</span>{" "}
          <span className="text-muted-foreground">
            Since {fmt(bridge.connectedAt)} · last successful activity {fmt(lastOk?.created_at)}.
            Synced catalogue is managed in EcoMate; orders and Purchase tracking follow EcoMate.
          </span></p>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Connection values">
          <div className="space-y-3">
            <CopyField label="Bridge endpoint URL" value={origin} />
            <SecretField label="Bridge key" kind="bridgeKey" />
            <SecretField label="Webhook secret" kind="webhookSecret" />
            <CopyField label="EcoMate webhook URL" value={bridge.webhookUrl} hint={`Topics: ${bridge.webhookTopics.join(", ") || "—"}`} />
          </div>
        </Card>

        <Card title="Health check">
          <TestConnection />
          <div className="mt-4 border-t border-border pt-3 text-sm">
            <p className="font-medium">Webhook outbox</p>
            <p className="text-muted-foreground tabular-nums">{outbox.length ? outbox.map((o) => `${o.status}: ${o.c}`).join(" · ") : "No deliveries yet."}</p>
            <form action={retryOutbox} className="mt-2"><SubmitButton admin variant="outline">Retry failed now</SubmitButton></form>
          </div>
        </Card>

        <Card title="EcoMate API (contact-check)">
          <form action={saveBridgeConnection} className="space-y-3">
            <label className="block"><span className={fieldLabelCls}>EcoMate API base URL</span>
              <input autoComplete="url" name="ecomateApiBase" defaultValue={bridge.ecomateApiBase} placeholder="https://api.staging.ecomate.bd" className={inputCls} /></label>
            <label className="block"><span className={fieldLabelCls}>Store key (EcoMate Store ID)</span>
              <input name="storeKey" defaultValue={bridge.storeKey} className={inputCls} /></label>
            <SubmitButton admin>Save</SubmitButton>
          </form>
        </Card>

        <Card title="Capabilities and limits">
          <ul className="space-y-1 text-sm">
            <li>Products, variants, categories, media, SEO: {caps.products ? "synced" : "off"}</li>
            <li>Stock: status only (in/out) — quantity stays in EcoMate</li>
            <li>Combo products: not supported over bridge</li>
            <li>Order status from EcoMate: {caps.orderStatusUpdateTargets.join(", ")} (with courier tracking)</li>
            <li>Checkout leads + reviews: synced with EcoMate</li>
            <li>Purchase tracking: sent by EcoMate</li>
          </ul>
        </Card>
      </div>

      <LogCard logs={logs} />

      <Card title="Danger zone">
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p><span className="font-medium">Regenerate keys</span>
              <span className="block text-muted-foreground">Breaks the connection until the new values are pasted into EcoMate.</span></p>
            <form action={generateBridgeKeys} className="grid gap-2">
              <StepUpField />
              <ConfirmButton label="Regenerate keys" confirmLabel="Confirm regenerate" />
            </form>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p><span className="font-medium">Disconnect</span>
              <span className="block text-muted-foreground">Back to standalone mode. Products and orders stay; sync and EcoMate Purchase tracking stop.</span></p>
            <form action={disconnectBridge} className="grid gap-2">
              <StepUpField />
              <ConfirmButton label="Disconnect" confirmLabel="Confirm disconnect" />
            </form>
          </div>
        </div>
      </Card>
    </div>
  );
}

function LogCard({ logs }: { logs: Row[] }) {
  return (
    <Card title="Sync and webhook log">
      {logs.length ? (
        <ul className="divide-y divide-border text-sm">
          {logs.map((l) => (
            <li key={String(l.id)} className="flex flex-wrap gap-x-3 gap-y-0.5 py-1.5">
              <span className="font-medium">{String(l.direction)}</span><span className="min-w-0 break-words">{String(l.topic)}</span>
              <span className={l.status === "ok" ? "text-success" : "text-danger"}>{String(l.status)}</span>
              <span className="min-w-0 break-words text-muted-foreground">{String(l.detail ?? "")}</span>
              <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">{fmt(l.created_at)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">No bridge activity yet.</p>}
    </Card>
  );
}
