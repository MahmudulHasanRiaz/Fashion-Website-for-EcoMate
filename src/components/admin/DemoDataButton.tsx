"use client";
import { useState } from "react";
import { addDemoData } from "@/server/admin/actions";
import { btnGhost } from "./ui";
import { SubmitButton } from "@/components/ui/button";

/** Owner one-click demo data with inline confirm (no browser dialogs). */
export function DemoDataButton({ returnTo }: { returnTo: "/admin" | "/admin/products" }) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button type="button" onClick={() => setArmed(true)} className={btnGhost}>
        Add demo data
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">
        Add sample products, categories and pages? Existing data is never overwritten, and demo data can be removed in one click.
      </span>
      <form action={addDemoData}>
        <input type="hidden" name="returnTo" value={returnTo} />
        <SubmitButton admin>Yes, add demo data</SubmitButton>
      </form>
      <button type="button" onClick={() => setArmed(false)} className={btnGhost}>Cancel</button>
    </span>
  );
}

export function DemoBanner({ demo }: { demo?: string }) {
  if (!demo) return null;
  const messages: Record<string, { text: string; ok: boolean }> = {
    added: { text: "Demo data added. You can remove it any time from Products.", ok: true },
    exists: { text: "Demo data is already present — nothing was changed.", ok: true },
    failed: { text: "Demo data could not be added. Please try again.", ok: false },
  };
  const m = messages[demo];
  if (!m) return null;
  return (
    <p role="status" className={`mb-4 rounded-md px-3 py-2 text-sm font-medium ${m.ok ? "border border-success bg-success-surface" : "border border-danger bg-danger-surface"}`}>
      {m.text}
    </p>
  );
}
