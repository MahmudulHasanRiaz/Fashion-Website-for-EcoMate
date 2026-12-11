import { requireStaffPage } from "@/server/auth/session";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/server/db";
import { loadStoreConfig } from "@/server/settings/load";
import { loadBridgeConfig, manifest } from "@/bridge/config";
import { Card, PageHeader, SavedBanner, btnCls, btnGhost, inputCls } from "@/components/admin/ui";
import { disconnectBridge, generateBridgeKeys, retryOutbox, saveBridgeConnection } from "@/server/admin/bridge-actions";
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
async function query(q: ReturnType<typeof sql>): Promise<Row[]> {
  if (!isDbConfigured()) return [];
  try { const [r] = await getDb().execute(q); return r as unknown as Row[]; } catch { return []; }
}
export default async function ConnectionPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireStaffPage("owner");
  const { saved, error } = await searchParams;
  const config = await loadStoreConfig();
  const bridge = await loadBridgeConfig().catch(() => null);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? "your-store.example.com"}`;
  const logs = await query(sql`SELECT * FROM bridge_logs ORDER BY id DESC LIMIT 20`);
  const outbox = await query(sql`SELECT status, COUNT(*) c FROM outbox GROUP BY status`);
  const caps = manifest(bridge?.storeId ?? "-", config.storeName).capabilities;
  const checklist: [string, boolean][] = [
    ["Bridge key + webhook secret generated", Boolean(bridge)],
    ["Webhook registered by EcoMate", Boolean(bridge?.webhookUrl)],
    ["EcoMate API base + store key saved (contact-check)", Boolean(bridge?.ecomateApiBase && bridge?.storeKey)],
    ["Connected mode active", config.ecomateConnected],
  ];
  return (
    <div>
      <PageHeader title="EcoMate connection" />
      <SavedBanner saved={saved} />
      {error && <p className="mb-4 rounded-md bg-surface px-3 py-2 text-sm font-medium">Generate keys first.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Status">
          <p className="text-sm">{config.ecomateConnected
            ? "Connected to EcoMate. Synced catalogue is managed in EcoMate; orders and Purchase tracking follow EcoMate."
            : "Standalone mode. Generate keys, then connect this store from EcoMate tenant admin (External Stores, Custom)."}</p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {checklist.map(([label, done]) => (
              <li key={label} className="flex items-center gap-2">
                <span aria-hidden>{done ? "✓" : "○"}</span><span className={done ? "" : "text-muted-foreground"}>{label}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Paste into EcoMate">
          {bridge ? (
            <dl className="space-y-2 text-sm">
              <div><dt className="font-medium">Bridge endpoint URL</dt><dd className="break-all rounded bg-surface px-2 py-1 font-mono text-xs">{origin}</dd></div>
              <div><dt className="font-medium">Bridge key</dt><dd className="break-all rounded bg-surface px-2 py-1 font-mono text-xs">{bridge.bridgeKey}</dd></div>
              <div><dt className="font-medium">Webhook secret (required)</dt><dd className="break-all rounded bg-surface px-2 py-1 font-mono text-xs">{bridge.webhookSecret}</dd></div>
            </dl>
          ) : <p className="text-sm text-muted-foreground">No keys yet. The webhook secret is mandatory — without it EcoMate rejects order webhooks.</p>}
          <form action={generateBridgeKeys} className="mt-3">
            <button className={bridge ? btnGhost : btnCls}>{bridge ? "Regenerate keys" : "Generate keys"}</button>
          </form>
          {bridge && <p className="mt-2 text-xs text-muted-foreground">Regenerating breaks the current connection until EcoMate is updated with the new values.</p>}
        </Card>
        <Card title="EcoMate API (contact-check)">
          <form action={saveBridgeConnection} className="space-y-3">
            <label className="block text-sm"><span className="mb-1 block font-medium">EcoMate API base URL</span>
              <input name="ecomateApiBase" defaultValue={bridge?.ecomateApiBase ?? ""} placeholder="https://api.staging.ecomate.bd" className={inputCls} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Store key (EcoMate Store ID)</span>
              <input name="storeKey" defaultValue={bridge?.storeKey ?? ""} className={inputCls} /></label>
            <button className={btnCls}>Save</button>
          </form>
          {config.ecomateConnected && (
            <form action={disconnectBridge} className="mt-4"><button className={btnGhost}>Disconnect (back to standalone)</button></form>
          )}
        </Card>
        <Card title="Capabilities and limits">
          <ul className="space-y-1 text-sm">
            <li>Products, variants, categories, media, SEO: {caps.products ? "synced" : "off"}</li>
            <li>Stock: status only (in/out) — quantity stays in EcoMate</li>
            <li>Combo products: not supported over bridge</li>
            <li>Order status from EcoMate: cancelled, completed, on-hold</li>
            <li>Purchase tracking: {config.ecomateConnected ? "sent by EcoMate" : "sent by this store"}</li>
          </ul>
          <div className="mt-3 text-sm">
            <p className="font-medium">Webhook outbox</p>
            <p className="text-muted-foreground">{outbox.length ? outbox.map((o) => `${o.status}: ${o.c}`).join(" · ") : "No deliveries yet."}</p>
            <form action={retryOutbox} className="mt-2"><button className={btnGhost}>Retry failed now</button></form>
          </div>
        </Card>
      </div>
      <div className="mt-4">
      <Card title="Sync and webhook log">
        {logs.length ? (
          <ul className="divide-y divide-border text-sm">
            {logs.map((l) => (
              <li key={String(l.id)} className="flex flex-wrap gap-x-3 py-1.5">
                <span className="font-medium">{String(l.direction)}</span><span>{String(l.topic)}</span>
                <span className={l.status === "ok" ? "" : "text-accent"}>{String(l.status)}</span>
                <span className="text-muted-foreground">{String(l.detail ?? "")}</span>
                <span className="ml-auto text-xs text-muted-foreground">{new Date(l.created_at as string).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No bridge activity yet.</p>}
      </Card>
      </div>
    </div>
  );
}
