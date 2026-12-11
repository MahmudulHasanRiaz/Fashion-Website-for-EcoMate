/** Same status set as EcoMate (Boss decision) so connected sync never mismatches. */
export const ORDER_STATUSES = [
  "pending", "confirmed", "processing", "on_hold", "shipped", "delivered",
  "completed", "cancelled", "returned", "refunded",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pending", confirmed: "Confirmed", processing: "Processing", on_hold: "On hold",
  shipped: "Shipped", delivered: "Delivered", completed: "Completed",
  cancelled: "Cancelled", returned: "Returned", refunded: "Refunded",
};
export const isOrderStatus = (v: unknown): v is OrderStatus =>
  typeof v === "string" && (ORDER_STATUSES as readonly string[]).includes(v);

/**
 * Allowed transitions. Same -> same is an idempotent no-op (bridge re-push).
 * cancelled/refunded are terminal: stock/coupon were released on entry and
 * re-opening would need a fresh stock claim, so it is not offered.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["confirmed", "on_hold", "cancelled"],
  confirmed: ["processing", "on_hold", "cancelled"],
  processing: ["shipped", "on_hold", "cancelled"],
  on_hold: ["pending", "confirmed", "processing", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: ["completed", "returned", "refunded"],
  completed: ["returned", "refunded"],
  cancelled: [],
  returned: ["refunded"],
  refunded: [],
};
export const canTransition = (from: string, to: string): boolean =>
  isOrderStatus(from) && isOrderStatus(to) &&
  (from === to || ORDER_TRANSITIONS[from].includes(to));
export const allowedNextStatuses = (from: string): OrderStatus[] =>
  isOrderStatus(from) ? [from, ...ORDER_TRANSITIONS[from]] : [...ORDER_STATUSES];

/** Entering one of these releases the stock/coupon claim made at placement. */
export const RESTOCK_TARGETS: readonly OrderStatus[] = ["cancelled", "returned", "refunded"];
/** Pure restock decision, unit-tested; the DB service also guards with
 *  orders.stock_released_at so release happens once even returned->refunded. */
export function shouldReleaseStock(from: string, to: string, alreadyReleased: boolean): boolean {
  return !alreadyReleased && isOrderStatus(from) && isOrderStatus(to) && from !== to &&
    RESTOCK_TARGETS.includes(to) && !RESTOCK_TARGETS.includes(from);
}
export const PAYMENT_STATUSES = [
  "unpaid", "pending_verification", "paid", "rejected", "refund_due", "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Unpaid", pending_verification: "Pending verification", paid: "Paid",
  rejected: "Rejected", refund_due: "Refund due", refunded: "Refunded",
};
export const paymentStatusLabel = (v: string): string =>
  PAYMENT_STATUS_LABELS[v as PaymentStatus] ?? v.replaceAll("_", " ");
/** Payment status coupled to an order transition, or null = unchanged. */
export function coupledPaymentStatus(
  to: OrderStatus, method: string, paymentStatus: string,
): PaymentStatus | null {
  if ((to === "delivered" || to === "completed") && method === "cod" && paymentStatus === "unpaid")
    return "paid"; // COD cash collected on delivery
  // Cancelling an order whose money was taken (or claimed sent and awaiting
  // verification) must not strand it as "paid"/"pending": the customer is
  // owed a refund, tracked explicitly until a manager marks it refunded.
  if (to === "cancelled" && (paymentStatus === "paid" || paymentStatus === "pending_verification"))
    return "refund_due";
  if (to === "refunded" &&
      (paymentStatus === "paid" || paymentStatus === "pending_verification" || paymentStatus === "refund_due"))
    return "refunded";
  return null;
}
/** cancelled -> refunded is allowed only to close out a refund_due payment
 *  (cancelled is otherwise terminal: stock/coupon already released). */
export function canTransitionWithPayment(from: string, to: string, paymentStatus: string): boolean {
  if (from === "cancelled" && to === "refunded") return paymentStatus === "refund_due";
  return canTransition(from, to);
}
/**
 * Ship/deliver gate: a manual (advance) payment that is not verified paid
 * must not leave the store unless a manager explicitly overrides. COD is
 * collected on delivery, so it is never blocked here.
 */
export function unpaidManualBlock(
  to: string, method: string, paymentStatus: string, override = false,
): string | null {
  if (override) return null;
  if (!(to === "shipped" || to === "delivered" || to === "completed")) return null;
  if (method !== "manual" || paymentStatus === "paid") return null;
  return `Manual payment is ${paymentStatusLabel(paymentStatus).toLowerCase()} — verify the payment before shipping/delivering, or use the explicit override.`;
}
/**
 * Payment settlement decision (admin "Mark COD paid" / "Mark refunded").
 * Returns the next payment status, or null when the action is not
 * available. COD cash can only be settled on a live order — a cancelled,
 * returned or refunded order must never flip to paid. A refund_due
 * close-out stays available on cancelled/returned orders (that is how
 * the money owed gets marked returned), matching applyPaymentVerdict.
 */
export function settlePaymentDecision(
  status: string, method: string, paymentStatus: string, decision: string,
): PaymentStatus | null {
  if (decision === "paid")
    return method === "cod" && paymentStatus === "unpaid" &&
      !RESTOCK_TARGETS.includes(status as OrderStatus) ? "paid" : null;
  if (decision === "refunded")
    return paymentStatus === "refund_due" ? "refunded" : null;
  return null;
}
/** Cancel/refund are manager+ actions; staff may do other transitions. */
export const MANAGER_ONLY_TARGETS: readonly OrderStatus[] = ["cancelled", "refunded"];
export function transitionRequiresManager(to: string): boolean {
  return (MANAGER_ONLY_TARGETS as readonly string[]).includes(to);
}
