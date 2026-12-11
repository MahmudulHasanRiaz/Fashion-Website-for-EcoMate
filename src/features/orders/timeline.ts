/** Pure order-journey logic for the tracking page. */
export interface TimelineStep { key: string; label: string; state: "done" | "current" | "upcoming" }
const JOURNEY = [
  { key: "pending", label: "Order placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "processing", label: "Preparing" },
  { key: "shipped", label: "On its way" },
  { key: "delivered", label: "Delivered" },
] as const;
const TERMINAL_BAD = new Set(["cancelled", "returned", "refunded"]);
export function isTerminalStatus(status: string): boolean {
  return TERMINAL_BAD.has(status) || status === "delivered" || status === "completed";
}
/** Steps with done/current/upcoming. Terminal-bad statuses return [] — the
 *  page shows an honest terminal banner instead of a fake journey. */
export function orderTimeline(status: string): TimelineStep[] {
  if (TERMINAL_BAD.has(status)) return [];
  const effective = status === "completed" ? "delivered" : status === "on_hold" ? "confirmed" : status;
  const idx = JOURNEY.findIndex((s) => s.key === effective);
  const current = idx === -1 ? 0 : idx;
  return JOURNEY.map((s, i) => ({
    key: s.key, label: s.label,
    state: status === "delivered" || status === "completed" || i < current
      ? "done" : i === current ? "current" : "upcoming",
  }));
}
/** Honest estimate window (calendar days), never a promise. Null when the
 *  order is already delivered/terminal. */
export function deliveryEstimate(status: string, createdAtIso: string): string | null {
  if (isTerminalStatus(status)) return null;
  if (status === "shipped") return "Your parcel is with the courier — usually delivered within 1–2 days.";
  const created = new Date(createdAtIso);
  if (Number.isNaN(created.getTime())) return "Usually delivered within 2–4 days of ordering.";
  const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
  const from = new Date(created.getTime() + 2 * 86400000);
  const to = new Date(created.getTime() + 4 * 86400000);
  return `Estimated delivery ${fmt(from)} – ${fmt(to)} (usually 2–4 days).`;
}
