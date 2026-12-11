/**
 * Demo-data commerce rules (pure, unit-tested).
 * Demo rows are samples: fake gateways must never take a real payment,
 * demo orders never sync/report, and demo removal must skip any row a
 * real record now references (that row has effectively become real).
 */
/** Placeholder account numbers seeded with demo gateways (01XXXXXXXXX). */
export function isFakeGatewayAccount(accountNumber: string | null | undefined): boolean {
  const v = (accountNumber ?? "").trim();
  return !v || /x{3,}/i.test(v);
}
export interface DemoReferenceCounts {
  /** Non-demo orders referencing the row (items/coupon/gateway/phone). */
  realOrders?: number;
  /** Non-demo products referencing the row (category/brand/tag/media). */
  realProducts?: number;
  /** Other non-demo rows referencing it (reviews, wishlist, children…). */
  realRows?: number;
  /** Coupon already redeemed by anyone. */
  usedCount?: number;
  /** Customer row claimed by a real account. */
  hasUser?: boolean;
}
/** A demo row may be removed only when nothing real references it. */
export function canRemoveDemoRow(refs: DemoReferenceCounts): boolean {
  return !(refs.realOrders || refs.realProducts || refs.realRows ||
    refs.usedCount || refs.hasUser);
}
