"use client";
import Link from "next/link";
import { Truck } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { useCart } from "@/features/cart/CartProvider";
import { useSiteContent } from "./SiteContentProvider";
import { fillTemplate } from "@/features/content/site-content";
/** Free-delivery progress toward the store threshold (hidden when disabled). */
export function FreeDeliveryProgress({
  subtotal,
  freeDeliveryMin,
}: {
  subtotal: number;
  freeDeliveryMin: number;
}) {
  const { currencySymbol } = useCart();
  const content = useSiteContent();
  if (freeDeliveryMin <= 0) return null;
  const remaining = freeDeliveryMin - subtotal;
  const pct = Math.min(100, Math.round((subtotal / freeDeliveryMin) * 100));
  return (
    <div className="text-sm tabular-nums">
      <p className="flex items-center gap-2 font-medium">
        <Truck size={16} aria-hidden className="shrink-0 text-muted-foreground" />
        {remaining > 0
          ? (content.freeDeliveryProgress ? (
              <span>{fillTemplate(content.freeDeliveryProgress, { amount: formatMoney(remaining, currencySymbol) })}</span>
            ) : null)
          : (content.freeDeliveryUnlocked ? <span>{content.freeDeliveryUnlocked}</span> : null)}
      </p>
      {remaining > 0 && content.freeDeliveryAddLabel ? (
        <Link
          href="/shop"
          className="mt-0.5 inline-flex min-h-10 items-center text-xs font-semibold underline underline-offset-2"
        >
          {content.freeDeliveryAddLabel}
        </Link>
      ) : null}
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-hover"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Progress to free delivery"
      >
        <div
          className="h-full rounded-full bg-success transition-[width] duration-(--motion-slow)"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
