"use client";
import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { chipCls } from "./ui";

export const SETTINGS_TABS = [
  ["store", "Store", "name phone email address currency cod exchange tracking pixel social hours seo"],
  ["theme", "Theme", "logo favicon colour color font dark light brand"],
  ["delivery", "Delivery", "charge zone eta free shipping district thana checkout fields"],
  ["payment", "Payment", "bkash nagad gateway manual cod"],
  ["storage", "Storage", "r2 s3 upload image media"],
  ["email", "Email (SMTP)", "smtp mail password reset"],
  ["data", "Data", "demo sample remove import export backup"],
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number][0];

/** One organised, searchable home for every configuration area. */
export function SettingsNav({ tab }: { tab: SettingsTab }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const visible = SETTINGS_TABS.filter(
    ([value, label, keys]) => !needle || label.toLowerCase().includes(needle) || keys.includes(needle) || value.includes(needle),
  );
  return (
    <div className="mb-4 grid gap-2">
      <label className="relative block max-w-sm">
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search settings…"
          aria-label="Search settings"
          className="min-h-10 w-full rounded-md border border-border-strong bg-background pl-9 pr-3 text-sm" />
      </label>
      <nav aria-label="Settings sections"
        className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none] sm:-mx-4 sm:px-4 md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
        <div className="flex gap-1.5">
          {visible.map(([value, label]) => (
            <Link key={value} href={`/admin/settings?tab=${value}`}
              aria-current={tab === value ? "page" : undefined}
              className={`${chipCls(tab === value)} shrink-0 whitespace-nowrap`}>
              {label}
            </Link>
          ))}
          {visible.length === 0 && <p className="py-2 text-sm text-muted-foreground">No settings match “{q}”.</p>}
        </div>
      </nav>
    </div>
  );
}
