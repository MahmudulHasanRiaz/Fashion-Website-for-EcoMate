"use client";
import { useEffect, useId, useRef, useState } from "react";
import { adminButtonClasses, buttonClasses } from "./classes";
import { SubmitButton } from "./button";

/**
 * Destructive-action confirmation as a real dialog (never native confirm()).
 * Render inside the <form> whose action it confirms: the confirm button is
 * the submit button, with pending state. Esc/backdrop cancels, focus is
 * trapped and returned to the trigger.
 */
export function ConfirmButton({ label = "Delete", confirmLabel = "Confirm delete", title, body, admin = true, variant = "outline", className = "" }: {
  label?: string; confirmLabel?: string; title?: string; body?: string; admin?: boolean;
  variant?: "outline" | "danger" | "ghost" | "primary"; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const uid = useId().replace(/[:]/g, "");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
      if (e.key === "Tab" && dialog) {
        const focusables = [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")];
        if (!focusables.length) return;
        const first = focusables[0]!; const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
      trigger?.focus();
    };
  }, [open]);

  const ghost = admin ? adminButtonClasses("outline") : buttonClasses("outline");
  const trigger = `${admin ? adminButtonClasses(variant) : buttonClasses(variant)} ${className}`;
  return (
    <>
      <button ref={triggerRef} type="button" className={trigger} onClick={() => setOpen(true)}>{label}</button>
      {open ? (
        <div className="fixed inset-0 z-(--z-dialog) grid place-items-center p-4">
          <button type="button" aria-label="Cancel" tabIndex={-1} onClick={() => setOpen(false)}
            className="animate-fade absolute inset-0 bg-black/55" />
          <div ref={dialogRef} role="alertdialog" aria-modal="true"
            aria-labelledby={`${uid}-title`} aria-describedby={body ? `${uid}-body` : undefined}
            className="animate-sheet relative w-full max-w-sm rounded-2xl border border-border bg-background p-4 shadow-lg sm:p-5">
            <h2 id={`${uid}-title`} className="text-base font-bold sm:text-lg">{title ?? `${label}?`}</h2>
            {body ? <p id={`${uid}-body`} className="mt-1.5 text-sm text-muted-foreground">{body}</p> : null}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" data-autofocus className={ghost} onClick={() => setOpen(false)}>Cancel</button>
              <SubmitButton variant="danger" admin={admin} pendingLabel="Working...">{confirmLabel}</SubmitButton>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
