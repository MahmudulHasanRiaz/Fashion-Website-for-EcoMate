"use client";
import { useEffect, useRef, useState } from "react";
import { SubmitButton } from "@/components/ui/button";

/**
 * Form with a sticky save bar + unsaved-changes warning. The bar stays
 * reachable on long admin forms (settings, product) at every width; leaving
 * with unsaved edits triggers the browser warning. `cancelHref` renders a
 * back/cancel link in the bar.
 */
export function GuardedForm({ action, children, saveLabel = "Save", cancelHref, cancelLabel = "Cancel", className = "", encType }: {
  action: (formData: FormData) => Promise<void>;
  children: React.ReactNode; saveLabel?: string;
  cancelHref?: string; cancelLabel?: string; className?: string;
  encType?: "multipart/form-data";
}) {
  const [dirty, setDirty] = useState(false);
  const submitted = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (submitted.current) return;
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  return (
    <form action={action} encType={encType} className={className}
      onInput={() => setDirty(true)} onChange={() => setDirty(true)}
      onSubmit={() => { submitted.current = true; }}>
      {children}
      <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-(--z-sticky) mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/95 p-2.5 shadow-md backdrop-blur md:bottom-4">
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
