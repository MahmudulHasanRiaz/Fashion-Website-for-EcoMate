"use client";
import { useEffect, useRef } from "react";
import { track } from "./track";
/** Fires Purchase once — suppressed automatically when EcoMate-connected. */
export function PurchaseTrack({ items, currency, ecomateConnected }: {
  items: { sku: string; pricePoisha: number; qty: number }[]; currency: string; ecomateConnected: boolean;
}) {
  const done = useRef(false);
  useEffect(() => { if (!done.current) { done.current = true; track("Purchase", items, { currency, ecomateConnected }); } }, [items, currency, ecomateConnected]);
  return null;
}
