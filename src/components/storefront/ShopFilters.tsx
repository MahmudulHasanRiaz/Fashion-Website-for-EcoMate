"use client";
import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { iconButtonCls, inputCls } from "@/components/ui/classes";
import { toolbarStickyCls } from "./recipes";

/** Sort select that applies on change (no separate Sort button); the
 *  surrounding GET form keeps a <noscript> submit for no-JS. */
export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={`${inputCls} !h-9 !w-auto min-w-0 flex-1 rounded-md !text-[13px] sm:!h-10 sm:flex-none sm:!text-sm ${props.className ?? ""}`}
      onChange={(e) => e.currentTarget.form?.requestSubmit()} />
  );
}

/**
 * Single-render filter shell: the same panel is a slide-in drawer below lg
 * and a sticky, independently scrolling sidebar on desktop. The sticky
 * toolbar (Filters + sort + view in one row) stays reachable mid-grid.
 */
export function ShopFilters({ activeCount, toolbar, children }: {
  activeCount: number; toolbar?: React.ReactNode; children: React.ReactNode;
}) {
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
  }, [open ]);
  return (
    <>
      <div className={`${toolbarStickyCls} flex min-w-0 items-center gap-1.5 !py-1.5 sm:gap-2 sm:!py-2 lg:col-start-2 lg:row-start-1`}>
        <button onClick={() => setOpen(true)} aria-expanded={open}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-border-strong px-3 text-[13px] font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring sm:h-10 sm:gap-2 sm:px-3.5 sm:text-sm lg:hidden">
          <SlidersHorizontal size={15} aria-hidden /> Filters
          {activeCount > 0 ? (
            <span className="grid h-[18px] min-w-[18px] place-items-center rounded bg-accent px-1 text-[11px] font-bold tabular-nums text-accent-foreground">{activeCount}</span>
          ) : null}
        </button>
        {toolbar}
      </div>
      {open && (
        <button aria-label="Close filters" tabIndex={-1} onClick={() => setOpen(false)}
          className="animate-fade fixed inset-0 z-(--z-drawer) bg-black/55 lg:hidden" />
      )}
      <aside ref={panelRef} aria-label="Filters"
        className={`fixed inset-y-0 left-0 z-(--z-drawer) flex h-dvh scroll-pb-24 lg:scroll-pb-6 w-[min(86vw,22rem)] flex-col bg-background shadow-lg transition-transform duration-(--motion-base) motion-reduce:transition-none lg:sticky lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:top-20 lg:z-auto lg:h-auto lg:max-h-[calc(100svh-6rem)] lg:w-auto lg:max-w-none lg:translate-x-0 lg:self-start lg:overflow-y-auto lg:bg-transparent lg:shadow-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          open ? "visible translate-x-0" : "invisible -translate-x-full lg:visible"}`}>
        <div className="flex shrink-0 items-center justify-between border-b border-border px-3.5 pb-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] lg:hidden">
          <p className="text-[15px] font-bold">Filters{activeCount > 0 ? <span className="tabular-nums"> ({activeCount} active)</span> : null}</p>
          <button data-autofocus aria-label="Close filters" onClick={() => setOpen(false)} className={iconButtonCls}><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto scroll-pb-24 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:scroll-pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:overflow-visible lg:p-0 lg:pr-1">
          {children}
        </div>
      </aside>
    </>
  );
}
