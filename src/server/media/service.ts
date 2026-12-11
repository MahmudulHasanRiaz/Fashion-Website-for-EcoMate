import { createHash, randomUUID } from "node:crypto";
import { and, count, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import * as t from "@/server/db/schema";
import { deleteStoredUpload, detectImageType, imageDimensions, storeUpload } from "@/server/storage";
import {
  canDeleteAsset, driverFromUrl, escapeLike, sanitizeAlt, storageKeyFromUrl,
  validateImageMeta, type MediaUsage, type MediaUsageRef,
} from "./logic";

export type MediaAsset = typeof t.mediaAssets.$inferSelect;
export interface MediaAssetDto {
  id: string; url: string; alt: string | null; originalName: string | null;
  mime: string | null; sizeBytes: number | null; width: number | null;
  height: number | null; driver: string; createdAt: string;
}
export const toDto = (a: MediaAsset): MediaAssetDto => ({
  id: a.id, url: a.url, alt: a.alt, originalName: a.originalName, mime: a.mime,
  sizeBytes: a.sizeBytes, width: a.width, height: a.height, driver: a.driver,
  createdAt: a.createdAt.toISOString(),
});

export async function listAssets(search = "", limit = 60, offset = 0): Promise<MediaAsset[]> {
  const db = getDb();
  const q = search.trim().slice(0, 100);
  const where = q
    ? or(
        like(t.mediaAssets.alt, `%${escapeLike(q)}%`),
        like(t.mediaAssets.originalName, `%${escapeLike(q)}%`),
        like(t.mediaAssets.url, `%${escapeLike(q)}%`),
      )
    : undefined;
  return db.select().from(t.mediaAssets).where(where)
    .orderBy(desc(t.mediaAssets.createdAt)).limit(Math.min(limit, 200)).offset(offset);
}

export async function countAssets(search = ""): Promise<number> {
  const db = getDb();
  const q = search.trim().slice(0, 100);
  const where = q
    ? or(
        like(t.mediaAssets.alt, `%${escapeLike(q)}%`),
        like(t.mediaAssets.originalName, `%${escapeLike(q)}%`),
        like(t.mediaAssets.url, `%${escapeLike(q)}%`),
      )
    : undefined;
  const [row] = await db.select({ c: count() }).from(t.mediaAssets).where(where);
  return row?.c ?? 0;
}

/** Every place an asset URL is referenced. Delete is blocked while this is
 *  non-empty, so orphan cleanup can never break a live image. */
export async function mediaUsage(url: string): Promise<MediaUsage> {
  const db = getDb();
  const likeUrl = `%${escapeLike(url)}%`;
  const refs: MediaUsageRef[] = [];
  let total = 0;
  const add = (kind: string, labels: (string | null)[], n: number) => {
    total += n;
    for (const label of labels.slice(0, 10))
      refs.push({ kind, label: label || kind });
  };

  const [productMedia, productMediaCount] = await Promise.all([
    db.select({ name: t.products.name }).from(t.media)
      .leftJoin(t.products, eq(t.media.productId, t.products.id))
      .where(eq(t.media.url, url)).limit(10),
    db.select({ c: count() }).from(t.media).where(eq(t.media.url, url)),
  ]);
  add("Product image", productMedia.map((r) => r.name), productMediaCount[0]?.c ?? 0);

  const exact: [string, Promise<{ label: string }[]>, Promise<{ c: number }[]>][] = [
    ["Category image",
      db.select({ label: t.categories.name }).from(t.categories).where(eq(t.categories.image, url)).limit(10),
      db.select({ c: count() }).from(t.categories).where(eq(t.categories.image, url))],
    ["Content block",
      db.select({ label: t.contentBlocks.title }).from(t.contentBlocks).where(eq(t.contentBlocks.image, url)).limit(10),
      db.select({ c: count() }).from(t.contentBlocks).where(eq(t.contentBlocks.image, url))],
    ["Size chart",
      db.select({ label: t.sizeCharts.title }).from(t.sizeCharts).where(eq(t.sizeCharts.image, url)).limit(10),
      db.select({ c: count() }).from(t.sizeCharts).where(eq(t.sizeCharts.image, url))],
    ["Page content",
      db.select({ label: t.cmsPages.title }).from(t.cmsPages).where(like(t.cmsPages.body, likeUrl)).limit(10),
      db.select({ c: count() }).from(t.cmsPages).where(like(t.cmsPages.body, likeUrl))],
    ["Product description",
      db.select({ label: t.products.name }).from(t.products)
        .where(or(like(t.products.description, likeUrl), like(t.products.shortDescription, likeUrl))).limit(10),
      db.select({ c: count() }).from(t.products)
        .where(or(like(t.products.description, likeUrl), like(t.products.shortDescription, likeUrl)))],
    ["Content text",
      db.select({ label: t.contentBlocks.title }).from(t.contentBlocks).where(like(t.contentBlocks.body, likeUrl)).limit(10),
      db.select({ c: count() }).from(t.contentBlocks).where(like(t.contentBlocks.body, likeUrl))],
  ];
  for (const [kind, rowsP, countP] of exact) {
    const [rows, counts] = await Promise.all([rowsP, countP]);
    add(kind, rows.map((r) => r.label), counts[0]?.c ?? 0);
  }

  // Settings JSON (theme logo/favicon, anything else embedding the URL).
  const [settingRows] = await getDb().execute(
    sql`SELECT \`key\` AS k FROM settings WHERE CAST(value AS CHAR) LIKE ${likeUrl} LIMIT 10`);
  const settingKeys = (settingRows as unknown as { k: string }[]).map((r) => r.k);
  add("Settings", settingKeys.map((k) => (k === "theme" ? "Logo / favicon" : k)), settingKeys.length);

  return { refs, total };
}

/** Validate (magic bytes, no SVG, size/dimension caps) + store + record. */
export async function uploadAsset(file: File, uploadedBy: string): Promise<MediaAsset> {
  const buf = Buffer.from(await file.arrayBuffer());
  const type = detectImageType(buf);
  const dims = type ? imageDimensions(buf, type.ext) : null;
  const invalid = validateImageMeta({
    mime: type?.mime ?? null, sizeBytes: file.size,
    width: dims?.width ?? null, height: dims?.height ?? null,
  });
  if (invalid) throw new Error(invalid);
  const url = await storeUpload(file); // re-validates + writes local/R2
  const now = new Date();
  const asset: MediaAsset = {
    id: randomUUID(), url,
    urlHash: createHash("sha256").update(url).digest("hex"),
    storageKey: storageKeyFromUrl(url), driver: driverFromUrl(url),
    mime: type!.mime, sizeBytes: file.size,
    width: dims?.width ?? null, height: dims?.height ?? null,
    alt: null, originalName: file.name.slice(0, 255) || null,
    uploadedBy, isDemo: false, createdAt: now, updatedAt: now,
  };
  await getDb().insert(t.mediaAssets).values(asset)
    .onDuplicateKeyUpdate({ set: { updatedAt: now } });
  const [saved] = await getDb().select().from(t.mediaAssets)
    .where(eq(t.mediaAssets.urlHash, asset.urlHash)).limit(1);
  return saved ?? asset;
}

export async function updateAssetAlt(id: string, alt: unknown): Promise<void> {
  await getDb().update(t.mediaAssets)
    .set({ alt: sanitizeAlt(alt), updatedAt: new Date() })
    .where(eq(t.mediaAssets.id, id));
}

export type DeleteAssetResult =
  | { ok: true }
  | { ok: false; error: string; usage?: MediaUsage };

/** Delete record + file, only when nothing references the URL. The file is
 *  deleted first; if that fails the record stays so cleanup can retry. */
export async function deleteAsset(id: string): Promise<DeleteAssetResult> {
  const db = getDb();
  const [asset] = await db.select().from(t.mediaAssets)
    .where(eq(t.mediaAssets.id, id)).limit(1);
  if (!asset) return { ok: false, error: "Media item not found." };
  const usage = await mediaUsage(asset.url);
  if (!canDeleteAsset(usage))
    return { ok: false, error: "Still in use — remove it from those places first.", usage };
  // Another asset row could share the file only via identical URL (url_hash
  // is unique), so no cross-asset file sharing to protect here.
  if (asset.storageKey && asset.driver !== "external")
    await deleteStoredUpload(asset.storageKey, asset.driver);
  await db.delete(t.mediaAssets).where(and(eq(t.mediaAssets.id, id)));
  return { ok: true };
}

/** Record a file uploaded through a direct-upload field (product/content/
 *  logo) in the library so it is reusable + usage-protected. Best-effort:
 *  a library hiccup must never fail the main save. */
export async function registerUploadedAsset(url: string, file: File, uploadedBy: string): Promise<void> {
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const type = detectImageType(buf);
    const dims = type ? imageDimensions(buf, type.ext) : null;
    const now = new Date();
    await getDb().insert(t.mediaAssets).values({
      id: randomUUID(), url,
      urlHash: createHash("sha256").update(url).digest("hex"),
      storageKey: storageKeyFromUrl(url), driver: driverFromUrl(url),
      mime: type?.mime ?? null, sizeBytes: file.size,
      width: dims?.width ?? null, height: dims?.height ?? null,
      alt: null, originalName: file.name.slice(0, 255) || null,
      uploadedBy, isDemo: false, createdAt: now, updatedAt: now,
    }).onDuplicateKeyUpdate({ set: { updatedAt: now } });
  } catch { /* library registration is best-effort */ }
}

/** Batched usage for the library grid (one grouped query per source
 *  instead of ~14 per asset). Exact-column sources only; text/settings
 *  mentions are checked in the single-asset path before delete. */
export async function mediaUsageMany(urls: string[]): Promise<Map<string, MediaUsage>> {
  const out = new Map<string, MediaUsage>(urls.map((u) => [u, { refs: [], total: 0 }]));
  if (!urls.length) return out;
  const db = getDb();
  const sources: [string, Promise<{ url: string | null; label: string | null }[]>][] = [
    ["Product image", db.select({ url: t.media.url, label: t.products.name }).from(t.media)
      .leftJoin(t.products, eq(t.media.productId, t.products.id))
      .where(inArray(t.media.url, urls)).limit(500)],
    ["Category image", db.select({ url: t.categories.image, label: t.categories.name })
      .from(t.categories).where(inArray(t.categories.image, urls)).limit(500)],
    ["Content block", db.select({ url: t.contentBlocks.image, label: t.contentBlocks.title })
      .from(t.contentBlocks).where(inArray(t.contentBlocks.image, urls)).limit(500)],
    ["Size chart", db.select({ url: t.sizeCharts.image, label: t.sizeCharts.title })
      .from(t.sizeCharts).where(inArray(t.sizeCharts.image, urls)).limit(500)],
  ];
  for (const [kind, rowsP] of sources) {
    for (const row of await rowsP) {
      if (!row.url) continue;
      const usage = out.get(row.url);
      if (!usage) continue;
      usage.total += 1;
      if (usage.refs.length < 10) usage.refs.push({ kind, label: row.label || kind });
    }
  }
  // Settings JSON mentions (logo/favicon): one scan for all urls.
  const settingRows = await db.select().from(t.settings);
  for (const row of settingRows) {
    const text = JSON.stringify(row.value);
    for (const url of urls) {
      if (!text.includes(url)) continue;
      const usage = out.get(url)!;
      usage.total += 1;
      if (usage.refs.length < 10)
        usage.refs.push({ kind: "Settings", label: row.key === "theme" ? "Logo / favicon" : row.key });
    }
  }
  return out;
}
