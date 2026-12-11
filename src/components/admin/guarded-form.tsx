"use client";
import { useEffect, useId, useRef, useState } from "react";
import { SubmitButton } from "@/components/ui/button";
import { useRouter } from "next/navigation";

/**
 * Unsaved-changes registry shared by every GuardedForm on the page, so the
 * admin shell (sign out) and in-app link clicks can ask before discarding
 * edits. A form registers while dirty; submit/unmount clears it.
 */
const dirtyForms = new Set<object>();

export function hasUnsavedChanges(): boolean {
  return dirtyForms.size > 0;
}

type ConfirmListener = (resolve: (ok: boolean) => void) => void;
let confirmListener: ConfirmListener | null = null;

/** In-app unsaved-changes confirm (never native confirm()). Resolves true
 *  when it is safe to leave. The dialog host is <UnsavedChangesDialog/>,
 *  mounted once by the admin shell; without a host it fails closed. */
export function confirmLeaveUnsaved(): Promise<boolean> {
  if (!hasUnsavedChanges()) return Promise.resolve(true);
  if (!confirmListener) return Promise.resolve(false);
  return new Promise((resolve) => confirmListener!(resolve));
}

export function UnsavedChangesDialog() {
  const [resolve, setResolve] = useState<((ok: boolean) => void) | null>(null);
  const uid = useId().replace(/[:]/g, "");
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    confirmListener = (r) => setResolve(() => r);
    return () => { confirmListener = null; };
  }, []);
  useEffect(() => {
    if (!resolve) return;
    const prev = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); settle(false); }
      if (e.key === "Tab" && dialogRef.current) {
        const f = [...dialogRef.current.querySelectorAll<HTMLElement>("button:not(:disabled)")];
        if (!f.length) return;
        const first = f[0]!, last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolve]);
  if (!resolve) return null;
  function settle(ok: boolean) { const r = resolve; setResolve(null); r?.(ok); }
  return (
    <div className="fixed inset-0 z-(--z-dialog) grid place-items-center p-4">
      <button type="button" aria-label="Stay on this page" tabIndex={-1} onClick={() => settle(false)}
        className="animate-fade absolute inset-0 bg-black/55" />
      <div ref={dialogRef} role="alertdialog" aria-modal="true"
        aria-labelledby={`${uid}-title`} aria-describedby={`${uid}-body`}
        className="animate-sheet relative w-full max-w-sm rounded-2xl border border-border bg-background p-4 shadow-lg sm:p-5">
        <h2 id={`${uid}-title`} className="text-base font-bold sm:text-lg">Unsaved changes</h2>
        <p id={`${uid}-body`} className="mt-1.5 text-sm text-muted-foreground">
          You have unsaved changes. Leave without saving?
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" data-autofocus onClick={() => settle(false)}
            className="inline-flex min-h-10 items-center rounded-md border border-border-strong px-4 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
            Stay
          </button>
          <button type="button" onClick={() => settle(true)}
            className="inline-flex min-h-10 items-center rounded-md bg-danger px-4 text-sm font-semibold text-danger-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring">
            Leave without saving
          </button>
        </div>
      </div>
    </div>
  );
}

function snapshot(form: HTMLFormElement): string {
  const parts: string[] = [];
  new FormData(form).forEach((value, key) => {
    parts.push(value instanceof File ? `${key}=file:${value.name}:${value.size}` : `${key}=${value}`);
  });
  return parts.join("\n");
}

/**
 * Form with a sticky save bar + unsaved-changes guard. Dirty state is a
 * real diff against the initial values (reverting an edit clears it, and
 * picker-style hidden-input changes are picked up on click). While dirty:
 * tab close/reload warns (beforeunload) and internal link navigation —
 * sidebar, cancel, breadcrumbs, any same-origin anchor — asks first.
 */
export function GuardedForm({ action, children, saveLabel = "Save", cancelHref, cancelLabel = "Cancel", className = "", encType }: {
  action: (formData: FormData) => Promise<void>;
  children: React.ReactNode; saveLabel?: string;
  cancelHref?: string; cancelLabel?: string; className?: string;
  encType?: "multipart/form-data";
}) {
  const router = useRouter();
  const [dirty, setDirty] = useState(false);
  const submitted = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const initial = useRef<string | null>(null);
  const token = useRef<object>({});

  const recompute = () => {
    const form = formRef.current;
    if (!form || submitted.current) return;
    if (initial.current === null) initial.current = snapshot(form);
    setDirty(snapshot(form) !== initial.current);
  };

  useEffect(() => {
    if (formRef.current && initial.current === null) initial.current = snapshot(formRef.current);
  }, []);

  useEffect(() => {
    const key = token.current;
    if (dirty) dirtyForms.add(key); else dirtyForms.delete(key);
    return () => { dirtyForms.delete(key); };
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (submitted.current) return;
      e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (submitted.current || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab/window keeps this page
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return; // external: beforeunload covers it
      const samePage = url.pathname === window.location.pathname && url.search === window.location.search;
      if (samePage) return; // hash-only / current page
      e.preventDefault();
      e.stopPropagation();
      const dest = `${url.pathname}${url.search}${url.hash}`;
      void confirmLeaveUnsaved().then((ok) => { if (ok) router.push(dest); });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, router]);

  return (
    <form ref={formRef} action={action} encType={encType} className={`${className} scroll-pb-32 pb-24 md:pb-0`}
      onInput={recompute} onChange={recompute}
      onClickCapture={() => { setTimeout(recompute, 0); }}
      onSubmit={() => { submitted.current = true; dirtyForms.delete(token.current); }}>
      {children}
      <div className={`${dirty ? "sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] md:bottom-4" : ""} z-(--z-sticky) mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/95 p-2.5 shadow-md backdrop-blur`}>
        <SubmitButton admin>{saveLabel}</SubmitButton>
        {cancelHref ? (
          <a href={cancelHref} className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring">
            {cancelLabel}
          </a>
        ) : null}
        <span role="status" className={`ml-auto truncate text-xs sm:text-sm ${dirty ? "font-medium text-warning" : "text-muted-foreground"}`}>
          {dirty ? "Unsaved changes" : "All changes saved"}
        </span>
      </div>
    </form>
  );
}
