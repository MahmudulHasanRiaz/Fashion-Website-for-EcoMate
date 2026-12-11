/**
 * Human order numbers: 261212-0001 (YYMMDD in Asia/Dhaka + daily
 * sequence padded to 4, growing naturally past 9999).
 * No brand prefix by default; a merchant may set one in Settings
 * (EF-261212-0001). Old long numbers (FS-...) keep working everywhere:
 * lookup is by exact string, guest tracking also requires the phone.
 */
export function normalizeOrderPrefix(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  // The settings field's placeholder is "None": a merchant (or a saved
  // form round-trip) submitting that literal means NO prefix, never
  // orders numbered NONE-261212-0001.
  if (clean === "NONE") return "";
  return clean.length >= 2 ? clean : "";
}

/** YYMMDD in Asia/Dhaka, whatever timezone the server runs in. */
export function orderDayKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka", year: "2-digit", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}${get("month")}${get("day")}`;
}

export function formatOrderNumber(prefix: string, dayKey: string, seq: number): string {
  if (!Number.isInteger(seq) || seq < 1) throw new Error("order sequence must be a positive integer");
  const p = normalizeOrderPrefix(prefix);
  return `${p ? `${p}-` : ""}${dayKey}-${String(seq).padStart(4, "0")}`;
}

const NEW_RE = /^([A-Z0-9]{2,4}-)?\d{6}-\d{4,}$/;
const LEGACY_RE = /^FS-[A-Z0-9]+-[A-F0-9]{16}$/;
export const isNewOrderNumber = (n: string) => NEW_RE.test(n);
export const isLegacyOrderNumber = (n: string) => LEGACY_RE.test(n);
