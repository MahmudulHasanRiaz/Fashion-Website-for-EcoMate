/**
 * Reference-counted body scroll lock. Nested overlays (menu + bag drawer,
 * search + confirm, ...) each acquire/release independently; the page
 * unlocks only when the LAST holder releases. The previous per-component
 * save/restore of body.style.overflow could restore "hidden" after the
 * final overlay closed (out-of-order closes), leaving the page unscrollable
 * until reload — Boss's intermittent homepage scroll hang.
 */
let holders = 0;
let savedOverflow = "";

export function acquireScrollLock(): () => void {
  if (typeof document === "undefined") return () => {};
  if (holders === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  holders += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders = Math.max(0, holders - 1);
    if (holders === 0) document.body.style.overflow = savedOverflow;
  };
}

/** Test hook: current holder count. */
export function scrollLockHolders(): number {
  return holders;
}
