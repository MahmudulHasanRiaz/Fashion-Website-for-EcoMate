"use client";
import { Minus, Plus } from "lucide-react";

/** Compact quantity stepper for bag rows: one small bordered pill
 *  (− qty +) that sits inside the product row, not big buttons below it.
 *  Visual height 32px; buttons keep a 36px hit area via negative margins
 *  so tapping stays comfortable without inflating the row. */
export function QtyStepper({
  name,
  qty,
  onChange,
}: {
  name: string;
  qty: number;
  onChange: (qty: number) => void;
}) {
  const btn =
    "grid h-9 w-8 place-items-center rounded-md transition-colors hover:bg-surface active:bg-surface-hover focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40";
  return (
    <span className="inline-flex h-8 shrink-0 items-center rounded-md border border-border-strong">
      <button
        type="button"
        aria-label={`Decrease quantity of ${name}`}
        onClick={() => onChange(qty - 1)}
        className={`${btn} -my-0.5`}
      >
        <Minus size={13} aria-hidden />
      </button>
      <span
        className="min-w-5 text-center text-[13px] font-semibold tabular-nums"
        aria-label={`Quantity ${qty}`}
      >
        {qty}
      </span>
      <button
        type="button"
        aria-label={`Increase quantity of ${name}`}
        disabled={qty >= 99}
        onClick={() => onChange(Math.min(99, qty + 1))}
        className={`${btn} -my-0.5`}
      >
        <Plus size={13} aria-hidden />
      </button>
    </span>
  );
}
