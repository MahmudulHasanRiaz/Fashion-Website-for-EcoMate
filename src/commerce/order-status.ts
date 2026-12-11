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
export const PAYMENT_STATUSES = ["unpaid", "pending_verification", "paid", "rejected", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
/** Payment status coupled to an order transition, or null = unchanged. */
export function coupledPaymentStatus(
  to: OrderStatus, method: string, paymentStatus: string,
): PaymentStatus | null {
  if ((to === "delivered" || to === "completed") && method === "cod" && paymentStatus === "unpaid")
    return "paid"; // COD cash collected on delivery
  if (to === "refunded" && (paymentStatus === "paid" || paymentStatus === "pending_verification"))
    return "refunded";
  return null;
}
