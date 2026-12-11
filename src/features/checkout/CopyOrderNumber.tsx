"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Prominent order-number pill: the number itself is the copy button. */
export function CopyOrderNumber({ number }: { number: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy order number ${number}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(number);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* clipboard unavailable — number stays visible */
        }
      }}
      className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-md border border-border-strong bg-background px-3 text-sm hover:bg-surface focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="text-muted-foreground">Order</span>
      <span className="min-w-0 font-bold tabular-nums [overflow-wrap:anywhere]">{number}</span>
      {copied ? (
        <Check size={15} aria-hidden className="shrink-0 text-success" />
      ) : (
        <Copy size={15} aria-hidden className="shrink-0 text-muted-foreground" />
      )}
      <span aria-live="polite" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}
