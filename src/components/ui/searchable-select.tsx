"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { inputCls } from "./classes";

export interface SelectOption { value: string; label: string }

/**
 * Searchable select for lists > 5 options (Boss rule). Full combobox ARIA:
 * aria-expanded/controls/activedescendant, listbox/option roles, keyboard
 * (arrows, Home/End, Enter, Esc, Tab). No silent cap: the full filtered
 * list scrolls and the match count is announced. A stale defaultValue that
 * is not in options stays visible instead of silently vanishing.
 */
export function SearchableSelect({ name, options, defaultValue = "", placeholder = "Select", id, required, onValueChange }: {
  name: string; options: SelectOption[]; defaultValue?: string; placeholder?: string;
  id?: string; required?: boolean; onValueChange?: (value: string) => void;
}) {
  const uid = useId().replace(/[:]/g, "");
  const listId = `${uid}-listbox`;
  const [value, setValue] = useState(defaultValue);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = options.find((o) => o.value === value);
  const staleLabel = !selected && value ? value : null;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
    return [{ value: "", label: placeholder }, ...matches];
  }, [options, query, placeholder]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (options.length <= 5) return (
    <span className="relative block">
      <select id={id} name={name} defaultValue={defaultValue} required={required}
        onChange={(e) => onValueChange?.(e.target.value)} className={`${inputCls} appearance-none pr-10`}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        {staleLabel ? <option value={value}>{staleLabel}</option> : null}
      </select>
      <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
    </span>
  );

  function choose(option: SelectOption) {
    setValue(option.value); setQuery(""); setOpen(false); onValueChange?.(option.value);
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setOpen(true); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(filtered.length - 1); }
    else if (e.key === "Enter") { if (open && filtered[active]) { e.preventDefault(); choose(filtered[active]); } }
    else if (e.key === "Escape") { setOpen(false); setQuery(""); }
    else if (e.key === "Tab") { setOpen(false); setQuery(""); }
  }

  return (
    <div className="relative">
      <input type="hidden" name={name} value={value} />
      <input ref={inputRef} id={id} role="combobox" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open && filtered[active] ? `${uid}-opt-${active}` : undefined}
        aria-autocomplete="list" autoComplete="off" required={required && !value}
        className={`${inputCls} pr-10`} placeholder={selected?.label ?? staleLabel ?? placeholder}
        value={open ? query : (selected?.label ?? staleLabel ?? "")}
        onFocus={() => { setOpen(true); setQuery(""); setActive(0); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={onKeyDown}
        onBlur={() => setTimeout(() => { setOpen(false); setQuery(""); }, 150)} />
      <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
      {open ? (
        <ul ref={listRef} id={listId} role="listbox" aria-label={placeholder}
          className="animate-fade absolute z-(--z-dropdown) mt-1 max-h-64 w-full overflow-auto rounded-xl border border-border bg-background py-1 shadow-lg">
          {filtered.length <= 1 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">No matches</li>
          ) : filtered.map((o, i) => (
            <li key={`${o.value}-${i}`} id={`${uid}-opt-${i}`} role="option" data-index={i}
              aria-selected={o.value === value}
              className={`flex min-h-10 cursor-pointer items-center gap-2 px-3 py-1.5 text-base md:min-h-11 ${i === active ? "bg-surface" : ""} ${o.value === value ? "font-semibold" : ""}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => { e.preventDefault(); choose(o); e.currentTarget.closest("div")?.querySelector("input")?.focus(); }}>
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.value === value && o.value !== "" ? <Check size={16} aria-hidden /> : null}
            </li>
          ))}
          <li aria-live="polite" className="border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
            {filtered.length - 1} of {options.length} options
          </li>
        </ul>
      ) : null}
    </div>
  );
}
