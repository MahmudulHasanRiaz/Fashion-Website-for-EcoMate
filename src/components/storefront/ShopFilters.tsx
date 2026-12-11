"use client";
import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { iconButtonCls } from "@/components/ui/classes";

/**
 * Single-render filter shell: the same panel is a slide-in drawer below lg
 * and a sticky, independently scrolling sidebar on desktop. The toolbar
 * button (with active-filter count) only shows where the drawer is needed.
 */
export function ShopFilters({ activeCount, children }: { activeCount: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <>
      <button onClick={() => setOpen(true)} aria-expanded={open}
        className="inline-flex h-11 w-auto items-center justify-center gap-2 justify-self-start rounded-md border border-border-strong px-4 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring lg:hidden">
        <SlidersHorizontal size={16} aria-hidden /> Filters
        {activeCount > 0 ? (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-foreground">{activeCount}</span>
        ) : null}
      </button>
      {open && (
        <button aria-label="Close filters" tabIndex={-1} onClick={() => setOpen(false)}
          className="animate-fade fixed inset-0 z-(--z-drawer) bg-black/55 lg:hidden" />
      )}
      <aside ref={panelRef} aria-label="Filters"
        className={`fixed inset-y-0 left-0 z-(--z-drawer) w-[min(86vw,22rem)] overflow-y-auto bg-background p-4 pt-[max(1rem,env(safe-area-inset-top))] shadow-lg transition-transform duration-(--motion-base) motion-reduce:transition-none lg:sticky lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:top-20 lg:z-auto lg:max-h-[calc(100svh-6rem)] lg:w-auto lg:max-w-none lg:translate-x-0 lg:self-start lg:overflow-y-auto lg:bg-transparent lg:p-0 lg:pr-1 lg:shadow-none ${
          open ? "visible translate-x-0" : "invisible -translate-x-full lg:visible"}`}>
        <div className="mb-4 flex items-center justify-between lg:hidden">
          <p className="font-bold">Filters{activeCount > 0 ? ` (${activeCount} active)` : ""}</p>
          <button data-autofocus aria-label="Close filters" onClick={() => setOpen(false)} className={iconButtonCls}><X size={19} /></button>
        </div>
        {children}
      </aside>
    </>
  );
}
