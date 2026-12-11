"use client";
import { useEffect, useRef } from "react";
import { track } from "./track";
import { isPurchaseEligible, purchaseEventId } from "@/bridge/tracking";
/** Fires Purchase exactly once per order (persisted flag + deterministic
 *  event id for platform dedupe), only for eligible statuses, value =
 *  order total. Suppressed automatically when EcoMate-connected. */
export function PurchaseTrack({ orderNumber, status, totalPoisha, deliveryPoisha, coupon, items, currency, ecomateConnected, purchaseOwner }: {
  orderNumber: string; status: string; totalPoisha: number; deliveryPoisha?: number; coupon?: string | null;
  items: { sku: string; name?: string; pricePoisha: number; qty: number }[];
  currency: string; ecomateConnected: boolean; purchaseOwner?: string | null;
}) {
  const done = useRef(false);
  useEffect(() => {
    // Per-order owner stamp wins over the current connection flag: an order
    // placed while connected is EcoMate's Purchase even after disconnect,
    // and vice versa. Legacy orders (no stamp) use the flag.
    const suppressed = purchaseOwner ? purchaseOwner === "ecomate" : ecomateConnected;
    if (done.current || suppressed || !isPurchaseEligible(status)) return;
    done.current = true;
    const key = `purchase-fired-${orderNumber}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch { /* private mode: deterministic eventId still dedupes */ }
    track("Purchase", items, {
      currency, ecomateConnected: suppressed, eventId: purchaseEventId(orderNumber),
      valuePoisha: totalPoisha, transactionId: orderNumber,
      shippingPoisha: deliveryPoisha, coupon: coupon ?? undefined,
    });
  }, [orderNumber, status, totalPoisha, deliveryPoisha, coupon, items, currency, ecomateConnected, purchaseOwner]);
  return null;
}
