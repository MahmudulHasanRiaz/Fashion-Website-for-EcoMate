/** Basic sales report aggregation. Money integer poisha. Cancelled orders excluded from revenue. */
export interface ReportOrder { total: number; status: string; createdAt: Date }
export function summariseOrders(orders: ReportOrder[], since: Date) {
  const rows = orders.filter((o) => o.createdAt >= since && o.status !== "cancelled");
  return { orders: rows.length, revenue: rows.reduce((a, o) => a + o.total, 0) };
}
export function reportWindows(now = new Date()) {
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  return { today: day, week: new Date(day.getTime() - 6 * 864e5), month: new Date(day.getTime() - 29 * 864e5) };
}
export function topProducts(items: { name: string; sku: string; qty: number; price: number }[], limit = 5) {
  const map = new Map<string, { name: string; sku: string; qty: number; revenue: number }>();
  for (const i of items) { const r = map.get(i.sku) ?? { name: i.name, sku: i.sku, qty: 0, revenue: 0 }; r.qty += i.qty; r.revenue += i.qty * i.price; map.set(i.sku, r); }
  return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, limit);
}
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]!);
  const esc = (v: unknown) => {
    let cell = String(v ?? "");
    // Neutralise spreadsheet formula injection from customer-supplied fields.
    if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`;
    return `"${cell.replaceAll('"', '""')}"`;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}
