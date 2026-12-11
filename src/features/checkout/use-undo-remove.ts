"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CartItem } from "@/commerce/cart";

/** Bag remove-with-undo shared by drawer + cart page. The removed line is
 *  held locally for a few seconds; Undo re-adds it at its old quantity. */
export function useUndoRemove(
  items: CartItem[],
  remove: (variantId: string) => void,
  add: (item: CartItem) => void,
) {
  const [removed, setRemoved] = useState<CartItem | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
  };
  useEffect(() => clearTimer, []);

  const removeWithUndo = useCallback(
    (variantId: string) => {
      const item = items.find((i) => i.variantId === variantId);
      if (!item) return;
      remove(variantId);
      setRemoved(item);
      clearTimer();
      timer.current = setTimeout(() => setRemoved(null), 6000);
    },
    [items, remove],
  );

  const undo = useCallback(() => {
    if (!removed) return;
    add(removed);
    setRemoved(null);
    clearTimer();
  }, [removed, add]);

  const dismiss = useCallback(() => {
    setRemoved(null);
    clearTimer();
  }, []);
  return { removed, removeWithUndo, undo, dismiss };
}
