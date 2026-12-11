"use client";
import { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { inputCls, labelCls } from "@/components/ui/classes";

/** Searchable select for lists with more than 5 options (Boss rule).
 *  Controlled, keyboard usable (arrows / Enter / Escape), 16px input. */
export function SearchableField({
  id, label, value, options, placeholder, error, autoComplete, disabled, onChange, onBlur,
}: {
  id: string;
  label: string;
  value: string;
  options: string[];
  placeholder: string;
  error?: string;
  autoComplete?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onBlur?: () => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const filtered = useMemo(
    () => options.filter((o) => o.toLowerCase().includes(query.trim().toLowerCase())),
    [options, query],
  );
  const shown = open ? query : value;

  function choose(option: string) {
    onChange(option);
    setQuery("");
    setOpen(false);
    onBlur?.();
  }
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setHighlight((h) => {
        const next = e.key === "ArrowDown" ? h + 1 : h - 1;
        return Math.max(0, Math.min(filtered.length - 1, next));
      });
    } else if (e.key === "Enter" && open && filtered[highlight]) {
      e.preventDefault();
      choose(filtered[highlight]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  }
  return (
    <div className="relative">
      <label htmlFor={id} className={labelCls}>{label}</label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && filtered[highlight] ? `${id}-opt-${highlight}` : undefined}
          aria-autocomplete="list"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete={autoComplete ?? "off"}
          disabled={disabled}
          value={shown}
          placeholder={placeholder}
          onFocus={() => { setOpen(true); setQuery(""); setHighlight(0); }}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setHighlight(0); if (!e.target.value) onChange(""); }}
          onKeyDown={onKeyDown}
          onBlur={() => { setTimeout(() => { setOpen(false); setQuery(""); }, 150); onBlur?.(); }}
          className={`${inputCls} pr-10 disabled:cursor-not-allowed disabled:opacity-60 ${error ? "border-danger ring-2 ring-danger/30" : ""}`}
        />
        <ChevronDown size={18} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
      </div>
      {open && (
        <ul id={listId} role="listbox" aria-label={label}
          className="animate-fade absolute z-(--z-dropdown) mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-background py-1 shadow-lg">
          {filtered.length === 0 && (
            <li className="px-3 py-3 text-sm text-muted-foreground">No match found</li>
          )}
          {filtered.map((option, i) => (
            <li key={option} id={`${id}-opt-${i}`} role="option" aria-selected={option === value}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); choose(option); }}
                onMouseEnter={() => setHighlight(i)}
                className={`flex min-h-11 w-full items-center justify-between px-3 py-2 text-left text-base ${i === highlight ? "bg-surface" : ""}`}
              >
                {option}
                {option === value ? <Check size={16} aria-hidden /> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error ? <p id={`${id}-error`} role="alert" className="mt-1 text-sm font-medium text-danger">{error}</p> : null}
    </div>
  );
}
