"use client";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { DISTRICTS } from "@/features/checkout/districts";
import { Field, SearchableSelect, alertCls, btnCompactCls, inputCls, selectCls } from "./ui";
import { adminButtonClasses } from "@/components/ui/classes";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { LOGO_MODE_OPTIONS, type BrandLogoSettings, type LogoMode } from "@/theme/logo";

/**
 * Structured district-charge editor (searchable district + charge rows)
 * replacing the raw "District=charge" textarea. Submits parallel
 * districtName/districtCharge arrays; blank rows are dropped server-side.
 */
export function DistrictChargesEditor({ initial, currencySymbol }: { currencySymbol: string; initial: { district: string; charge: number; label?: string; etaMin?: number; etaMax?: number; etaUnit?: string; freeMin?: number }[] }) {
  const nextId = useRef(initial.length);
  const [rows, setRows] = useState(() => initial.map((r, i) => ({ id: i, ...r })));
  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">District charges ({currencySymbol})</span>
      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground">No district-specific charges — the default charge applies everywhere.</p>
      )}
      {rows.map((row) => (
        <div key={row.id} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <Field label="District">
              <SearchableSelect name="districtName" defaultValue={row.district}
                options={DISTRICTS.map((d) => ({ value: d, label: d }))} placeholder="Select district" />
            </Field>
          </div>
          <div className="w-24 shrink-0">
            <Field label={`Charge (${currencySymbol})`}>
              <input name="districtCharge" type="number" min="0" step="0.01" max="1000000" inputMode="decimal"
                defaultValue={row.charge / 100} className={`${inputCls} text-right tabular-nums`} />
            </Field>
          </div>
          <div className="w-32 shrink-0">
            <Field label="Area label">
              <input name="districtLabel" defaultValue={row.label ?? ""} placeholder={row.district || "Area name"} className={inputCls} />
            </Field>
          </div>
          <div className="flex shrink-0 items-end gap-1">
            <div className="w-16"><Field label="ETA from"><input name="districtEtaMin" type="number" min="0" defaultValue={row.etaMin ?? ""} className={`${inputCls} tabular-nums`} /></Field></div>
            <div className="w-16"><Field label="to"><input name="districtEtaMax" type="number" min="0" defaultValue={row.etaMax ?? ""} className={`${inputCls} tabular-nums`} /></Field></div>
            <div className="w-24"><Field label="Unit"><select name="districtEtaUnit" defaultValue={row.etaUnit ?? "days"} className={selectCls}><option value="days">days</option><option value="hours">hours</option></select></Field></div>
            <div className="w-24"><Field label={`Free above (${currencySymbol})`}><input name="districtFreeMin" type="number" min="0" step="0.01" max="1000000" defaultValue={row.freeMin ? row.freeMin / 100 : ""} placeholder="Global" className={`${inputCls} tabular-nums`} /></Field></div>
          </div>
          <button type="button" aria-label={`Remove ${row.district || "district"} charge`}
            onClick={() => setRows((r) => r.filter((x) => x.id !== row.id))}
            className={btnCompactCls("ghost", "shrink-0")}>
            <Trash2 size={16} aria-hidden /><span className="sr-only sm:not-sr-only">Remove</span>
          </button>
        </div>
      ))}
      <div>
        <button type="button" className={adminButtonClasses("outline")}
          onClick={() => setRows((r) => [...r, { id: nextId.current++, district: "", charge: 0 }])}>
          <Plus size={16} aria-hidden /> Add district charge
        </button>
      </div>
      <p className="text-xs text-muted-foreground">Districts not listed use the default charge. Set 0 for free delivery to a district.</p>
    </div>
  );
}

/** Storage driver select; R2/S3 fields disable (and explain) while local. */
export function StorageDriverFields({ initialDriver, children }: {
  initialDriver: string; children: React.ReactNode;
}) {
  const [driver, setDriver] = useState(initialDriver === "r2" ? "r2" : "local");
  return (
    <>
      <Field label="Driver">
        <select name="driver" value={driver} onChange={(e) => setDriver(e.target.value)} className={selectCls}>
          <option value="local">Local storage (default)</option>
          <option value="r2">Cloudflare R2 / S3 compatible</option>
        </select>
      </Field>
      {driver === "local" && (
        <p className={`${alertCls("neutral")} text-muted-foreground`}>
          Uploads are stored on this server. The R2/S3 fields below are disabled — switch the
          driver to Cloudflare R2 to edit them. Previously saved R2 values are kept.
        </p>
      )}
      <fieldset disabled={driver === "local"} className="grid gap-3 disabled:opacity-60">
        {children}
      </fieldset>
    </>
  );
}

/** Theme colour/mode/ratio fields with a live storefront preview. */
export function ThemeFields({ storeName, brandColor, accentColor, mode, ratio, currencySymbol, children }: {
  storeName: string; brandColor: string; accentColor: string; mode: string; ratio: string; currencySymbol: string;
  children: React.ReactNode;
}) {
  const [brand, setBrand] = useState(brandColor);
  const [accent, setAccent] = useState(accentColor);
  const [modeValue, setModeValue] = useState(mode);
  const [ratioValue, setRatioValue] = useState(ratio);
  const dark = modeValue === "dark";
  const previewBg = dark ? "#0a0a0b" : "#ffffff";
  const previewFg = dark ? "#fafafa" : "#111113";
  const previewSurface = dark ? "#1c1c1f" : "#f4f4f5";
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Brand colour">
          <input name="brandColor" type="color" value={brand} onChange={(e) => setBrand(e.target.value)}
            className="h-11 w-full rounded-md border border-border-strong bg-background p-1" />
        </Field>
        <Field label="Accent colour">
          <input name="accentColor" type="color" value={accent} onChange={(e) => setAccent(e.target.value)}
            className="h-11 w-full rounded-md border border-border-strong bg-background p-1" />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Colour mode">
          <select name="mode" value={modeValue} onChange={(e) => setModeValue(e.target.value)} className={selectCls}>
            <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
          </select>
        </Field>
        <Field label="Product image ratio">
          <select name="productImageRatio" value={ratioValue} onChange={(e) => setRatioValue(e.target.value)} className={selectCls}>
            <option value="3 / 4">3:4 portrait</option><option value="1 / 1">1:1 square</option>
            <option value="4 / 5">4:5</option><option value="2 / 3">2:3</option>
          </select>
        </Field>
      </div>
      <div aria-label="Live theme preview" className="overflow-hidden rounded-lg border border-border" style={{ background: previewBg, color: previewFg }}>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="truncate font-bold">{storeName}</span>
          <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: accent }}>Sale</span>
        </div>
        <div className="grid grid-cols-2 gap-3 px-4 pb-4">
          {[0, 1].map((i) => (
            <div key={i}>
              <div className="w-full rounded-lg" style={{ background: previewSurface, aspectRatio: ratioValue }} />
              <p className="mt-2 truncate text-sm font-medium">Sample product</p>
              <p className="text-sm font-bold tabular-nums" style={{ color: accent }}>{currencySymbol}1,450</p>
            </div>
          ))}
        </div>
        <div className="px-4 pb-4">
          <span className="inline-flex min-h-11 w-full items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: brand }}>
            Add to bag
          </span>
          <p className="mt-2 text-center text-xs opacity-70">
            Preview — {modeValue === "system" ? "system mode follows the visitor device" : `${modeValue} mode`}
          </p>
        </div>
      </div>
      {children}
    </>
  );
}

/** Header logo display mode: radio cards with a live light/dark preview
 *  of the currently saved assets. Submits `logoMode`. */
export function LogoModeFields({ storeName, brand }: {
  storeName: string; brand: BrandLogoSettings;
}) {
  const [mode, setMode] = useState<LogoMode>(brand.logoMode);
  const preview = { ...brand, logoMode: mode };
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">Header logo display</legend>
      <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Header logo display">
        {LOGO_MODE_OPTIONS.map((o) => (
          <label key={o.value}
            className={`grid min-h-11 cursor-pointer gap-0.5 rounded-md border p-3 transition-colors duration-(--motion-fast) focus-within:outline-2 focus-within:outline-ring ${
              mode === o.value ? "border-brand bg-surface" : "border-border hover:bg-surface"}`}>
            <span className="flex items-center gap-2 text-sm font-semibold">
              <input type="radio" name="logoMode" value={o.value} checked={mode === o.value}
                onChange={() => setMode(o.value)} className="accent-(--brand)" />
              {o.label}
            </span>
            <span className="text-xs text-muted-foreground">{o.hint}</span>
          </label>
        ))}
      </div>
      <div className="grid overflow-hidden rounded-md border border-border sm:grid-cols-2">
        <div className="flex min-h-14 min-w-0 items-center bg-white px-3 py-2 text-neutral-900">
          <BrandLogo storeName={storeName} brand={preview} size="header" variant="light" />
        </div>
        <div className="flex min-h-14 min-w-0 items-center bg-neutral-950 px-3 py-2 text-white">
          <BrandLogo storeName={storeName} brand={preview} size="header" variant="dark" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Preview uses the saved assets below. Dark variants are optional — without one, the
        light asset is used in dark mode too. Footer, admin and sign-in follow the same mode.
      </p>
    </fieldset>
  );
}

/** Drag (or arrow) to reorder checkout fields; submits JSON order. */
export function CheckoutFieldOrderEditor({ initial }: { initial: string[] }) {
  const labels: Record<string, string> = { phone: "Mobile", name: "Name", district: "District", thana: "Thana / Upazila", address: "Address" };
  const [order, setOrder] = useState(initial);
  const drag = useRef<string | null>(null);
  const move = (i: number, dir: number) => setOrder((o) => {
    const n = [...o]; const j = i + dir;
    if (j < 0 || j >= n.length) return o;
    [n[i], n[j]] = [n[j]!, n[i]!]; return n;
  });
  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">Checkout field order</span>
      <input type="hidden" name="checkoutFieldOrder" value={JSON.stringify(order)} />
      <ol className="grid gap-1.5">
        {order.map((f, i) => (
          <li key={f} draggable
            onDragStart={() => { drag.current = f; }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => setOrder((o) => {
              if (!drag.current || drag.current === f) return o;
              const n = o.filter((x) => x !== drag.current);
              n.splice(n.indexOf(f), 0, drag.current); return n;
            })}
            className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm">
            <GripVertical size={15} aria-hidden className="cursor-grab text-muted-foreground" />
            <span className="flex-1">{labels[f] ?? f}</span>
            <button type="button" aria-label={`Move ${labels[f]} up`} onClick={() => move(i, -1)} className={btnCompactCls("ghost")}><ArrowUp size={15} aria-hidden /></button>
            <button type="button" aria-label={`Move ${labels[f]} down`} onClick={() => move(i, 1)} className={btnCompactCls("ghost")}><ArrowDown size={15} aria-hidden /></button>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">Drag to reorder. Validation stays the same.</p>
    </div>
  );
}
