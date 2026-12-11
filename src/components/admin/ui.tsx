"use client";
import { useState } from "react";

export const inputCls = "min-h-11 w-full rounded-md border border-border bg-background px-3 py-2 text-base outline-none focus-visible:outline-2 focus-visible:outline-brand";
export const btnCls = "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50";
export const btnGhost = "inline-flex min-h-11 items-center justify-center rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-brand";
export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-bold">{title}</h1><div className="flex gap-2">{children}</div></div>;
}
export function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return <section className="rounded-xl border border-border bg-background p-4">{title ? <h2 className="mb-3 text-sm font-bold">{title}</h2> : null}{children}</section>;
}
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>{children}</label>;
}
export function SavedBanner({ saved }: { saved?: string }) {
  return saved ? <p className="mb-4 rounded-md bg-surface px-3 py-2 text-sm font-medium">Saved.</p> : null;
}
/** Destructive action with inline confirm — never browser-native dialogs. */
export function ConfirmButton({ label = "Delete", confirmLabel = "Confirm delete" }: { label?: string; confirmLabel?: string }) {
  const [armed, setArmed] = useState(false);
  return armed
    ? <span className="inline-flex gap-1"><button type="submit" className="inline-flex min-h-11 items-center rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-brand">{confirmLabel}</button>
        <button type="button" className={btnGhost} onClick={() => setArmed(false)}>Cancel</button></span>
    : <button type="button" className={btnGhost} onClick={() => setArmed(true)}>{label}</button>;
}
/** Searchable select for lists > 5 options (Boss rule). */
export function SearchableSelect({ name, options, defaultValue = "", placeholder = "Select" }: {
  name: string; options: { value: string; label: string }[]; defaultValue?: string; placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const filtered = options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())).slice(0, 30);
  const selected = options.find((o) => o.value === value);
  if (options.length <= 5) return (
    <select name={name} defaultValue={defaultValue} className={inputCls}>
      <option value="">{placeholder}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  return (
    <div className="relative">
      <input type="hidden" name={name} value={value} />
      <input className={inputCls} placeholder={selected ? selected.label : placeholder} value={open ? q : (selected?.label ?? "")}
        onFocus={() => { setOpen(true); setQ(""); }} onChange={(e) => setQ(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {open && <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border border-border bg-background shadow-lg">
        <li><button type="button" className="min-h-11 w-full px-3 py-2 text-left text-base hover:bg-surface" onMouseDown={() => setValue("")}>{placeholder}</button></li>
        {filtered.map((o) => <li key={o.value}><button type="button" className="min-h-11 w-full px-3 py-2 text-left text-base hover:bg-surface" onMouseDown={() => setValue(o.value)}>{o.label}</button></li>)}
      </ul>}
    </div>
  );
}
