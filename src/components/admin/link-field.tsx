"use client";
import { useId, useState } from "react";
import { CONTENT_LINK_DESTINATIONS, normalizeContentLink } from "@/lib/admin-list";
import { Field, inputCls, selectCls } from "./ui";

/**
 * Content link field: destination picker + free-text path/URL.
 * Deliberately type="text" (not type="url", which rejects relative paths
 * like /shop in the browser before the server ever sees them). The server
 * re-validates with normalizeContentLink; invalid input errors explicitly
 * instead of being silently dropped.
 */
export function LinkField({ name = "link", label = "Link", defaultValue = "", className = "" }: {
  name?: string; label?: string; defaultValue?: string | null; className?: string;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const inputId = useId();
  const known = CONTENT_LINK_DESTINATIONS.some((d) => d.value === value);
  const { error } = normalizeContentLink(value);
  return (
    <Field label={label} htmlFor={inputId} className={`min-w-0 ${className}`} error={value ? error ?? undefined : undefined} hint="Pick a store page, or type a path like /shop or a full https:// address.">
      <div className="grid min-w-0 gap-2 [&>*]:min-w-0 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
        <select aria-label={`${label} destination`} className={selectCls}
          value={known ? value : value ? "__custom" : ""}
          onChange={(e) => { if (e.target.value !== "__custom") setValue(e.target.value); }}>
          <option value="">No link</option>
          {CONTENT_LINK_DESTINATIONS.map((d) => (
            <option key={d.value} value={d.value}>{d.label} ({d.value})</option>
          ))}
          <option value="__custom">Custom path / URL…</option>
        </select>
        <input id={inputId} name={name} type="text" inputMode="url" autoComplete="off" spellCheck={false}
          value={value} onChange={(e) => setValue(e.target.value)}
          placeholder="/shop or https://…" aria-invalid={Boolean(error)}
          className={inputCls} />
      </div>
    </Field>
  );
}
