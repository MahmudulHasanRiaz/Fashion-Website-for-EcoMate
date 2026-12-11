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
