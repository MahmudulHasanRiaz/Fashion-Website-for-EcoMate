"use client";
import { useEffect, useRef } from "react";
import { track } from "./track";
import { isPurchaseEligible, purchaseEventId } from "@/bridge/tracking";
/** Fires Purchase exactly once per order (persisted flag + deterministic
 *  event id for platform dedupe), only for eligible statuses, value =
 *  order total. Suppressed automatically when EcoMate-connected. */
export function PurchaseTrack({ orderNumber, status, totalPoisha, deliveryPoisha, coupon, items, currency, ecomateConnected }: {
  orderNumber: string; status: string; totalPoisha: number; deliveryPoisha?: number; coupon?: string | null;
  items: { sku: string; name?: string; pricePoisha: number; qty: number }[];
  currency: string; ecomateConnected: boolean;
}) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || ecomateConnected || !isPurchaseEligible(status)) return;
    done.current = true;
    const key = `purchase-fired-${orderNumber}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch { /* private mode: deterministic eventId still dedupes */ }
    track("Purchase", items, {
      currency, ecomateConnected, eventId: purchaseEventId(orderNumber),
      valuePoisha: totalPoisha, transactionId: orderNumber,
      shippingPoisha: deliveryPoisha, coupon: coupon ?? undefined,
    });
  }, [orderNumber, status, totalPoisha, deliveryPoisha, coupon, items, currency, ecomateConnected]);
  return null;
}
