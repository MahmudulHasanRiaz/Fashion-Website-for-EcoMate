/** All user-facing dates are Asia/Dhaka (store timezone), regardless of
 *  server/browser timezone. Stored datetimes are UTC. */
export const DHAKA_TZ = "Asia/Dhaka";
export function formatDhakaDate(v: Date | string | number): string {
  return new Date(v).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: DHAKA_TZ,
  });
}
export function formatDhakaDateTime(v: Date | string | number): string {
  return new Date(v).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true, timeZone: DHAKA_TZ,
  });
}
export function formatDhakaTime(v: Date | string | number): string {
  return new Date(v).toLocaleTimeString("en-GB", {
    hour: "numeric", minute: "2-digit", hour12: true, timeZone: DHAKA_TZ,
  });
}
/** Value for <input type="datetime-local"> in Dhaka wall time. */
export function dhakaDateTimeLocal(v: Date | string): string {
  const d = new Date(new Date(v).getTime() + 6 * 3600_000);
  return d.toISOString().slice(0, 16);
}
/** Parse a datetime-local value as Dhaka wall time -> UTC Date. */
export function parseDhakaDateTimeLocal(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v.trim());
  if (!m) return null;
  const utc = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!) - 6 * 3600_000;
  const d = new Date(utc);
  return Number.isFinite(d.getTime()) ? d : null;
}
