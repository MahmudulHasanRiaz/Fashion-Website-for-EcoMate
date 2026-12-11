/** Basic sales report aggregation. Money integer poisha.
 *  ONE revenue definition everywhere (dashboard, reports, top products):
 *  booked orders count, cancelled/returned/refunded never do. Day boundary
 *  is Asia/Dhaka (UTC+6, no DST), not the server timezone. */
export const REVENUE_EXCLUDED_STATUSES = ["cancelled", "returned", "refunded"] as const;
export const isRevenueStatus = (status: string): boolean =>
  !(REVENUE_EXCLUDED_STATUSES as readonly string[]).includes(status);
export interface ReportOrder { total: number; status: string; createdAt: Date; isDemo?: boolean }
export function summariseOrders(orders: ReportOrder[], since: Date) {
  // Demo orders are sample data: never revenue, in any report.
  const rows = orders.filter((o) => !o.isDemo && o.createdAt >= since && isRevenueStatus(o.status));
  return { orders: rows.length, revenue: rows.reduce((a, o) => a + o.total, 0) };
}
const DHAKA_OFFSET_MS = 6 * 3600_000;
export function dhakaDayStart(now = new Date()): Date {
  const shifted = now.getTime() + DHAKA_OFFSET_MS;
  return new Date(Math.floor(shifted / 864e5) * 864e5 - DHAKA_OFFSET_MS);
}
export function reportWindows(now = new Date()) {
  const day = dhakaDayStart(now);
  return { today: day, week: new Date(day.getTime() - 6 * 864e5), month: new Date(day.getTime() - 29 * 864e5) };
}
export function topProducts(items: { name: string; sku: string; qty: number; price: number; status?: string; isDemo?: boolean }[], limit = 5) {
  const map = new Map<string, { name: string; sku: string; qty: number; revenue: number }>();
  for (const i of items) {
    if (i.isDemo) continue;
    if (i.status !== undefined && !isRevenueStatus(i.status)) continue;
    const r = map.get(i.sku) ?? { name: i.name, sku: i.sku, qty: 0, revenue: 0 };
    r.qty += i.qty; r.revenue += i.qty * i.price; map.set(i.sku, r);
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, limit);
}
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]!);
  const esc = (v: unknown) => {
    let cell = String(v ?? "");
    // Neutralise spreadsheet formula injection from customer-supplied fields.
    if (/^[=+\-@\t\r]/.test(cell) || /^\s+[=+\-@]/.test(cell)) cell = `'${cell}`;
    return `"${cell.replaceAll('"', '""')}"`;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}
