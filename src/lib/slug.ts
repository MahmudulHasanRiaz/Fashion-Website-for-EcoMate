/** Stable slug: ASCII names slugify normally; Bangla/emoji-only names get a
 *  deterministic hash suffix (never random) so re-syncs match the same row. */
export function stableHash(s: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.codePointAt(i) ?? 0;
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return (h1.toString(36) + h2.toString(36)).slice(0, 10);
}
export function slugify(s: string): string {
  const base = s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return base || `item-${stableHash(s.trim().toLowerCase())}`;
}
