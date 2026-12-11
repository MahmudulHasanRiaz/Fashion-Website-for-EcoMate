"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { captureAttributionFromUrl, setTrackingContext, trackPageView } from "./track";

/** Storefront-only tracking bootstrap: publishes currency/connected state
 *  for track(), captures landing attribution, and fires PageView on SPA
 *  route changes (the initial load is fired by the pixel init scripts).
 *  Never rendered on admin/login/setup, so staff traffic stays clean. */
export function TrackingInit({ currency, ecomateConnected }: { currency: string; ecomateConnected: boolean }) {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => {
    setTrackingContext({ currency, ecomateConnected });
    captureAttributionFromUrl();
  }, [currency, ecomateConnected]);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    captureAttributionFromUrl();
    trackPageView();
  }, [pathname]);
  return null;
}
