"use client";
import { useEffect, useRef } from "react";
import { track } from "./track";
/** Fires Search once per query with result SKUs as content_ids. */
export function SearchTrack({ query, items }: {
  query: string; items: { sku: string; name: string; pricePoisha: number }[];
}) {
  const firedFor = useRef("");
  useEffect(() => {
    if (!query || firedFor.current === query) return;
    firedFor.current = query;
    track("Search", items.map((i) => ({ sku: i.sku, name: i.name, pricePoisha: i.pricePoisha, qty: 1 })),
      { searchTerm: query });
  }, [query, items]);
  return null;
}
