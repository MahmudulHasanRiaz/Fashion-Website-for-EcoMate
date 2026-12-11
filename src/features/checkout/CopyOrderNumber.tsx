"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copy-order-number button for the confirmation page. */
export function CopyOrderNumber({ number }: { number: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(number);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* clipboard unavailable — number stays visible */
        }
      }}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border-strong bg-background px-3 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring"
    >
      {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
      {copied ? "Copied" : "Copy order number"}
    </button>
  );
}
