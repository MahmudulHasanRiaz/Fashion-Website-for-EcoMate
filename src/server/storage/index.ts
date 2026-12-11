import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { decryptSecret } from "@/lib/crypto";
import { loadRawSetting } from "@/server/settings/load";
import { assertPublicUrl } from "@/server/ssrf";

export interface StorageConfig {
  driver: "local" | "r2";
  endpoint?: string; bucket?: string; accessKeyId?: string;
  secretAccessKeyEnc?: string; publicUrl?: string;
}
/** Local storage by default; R2/S3 when configured in admin (Boss decision). */
export async function loadStorageConfig(): Promise<StorageConfig> {
  return (await loadRawSetting<StorageConfig>("storage")) ?? { driver: "local" };
}
function sigV4Headers(cfg: StorageConfig, method: string, key: string, bodyHash: string) {
  const url = new URL(`${cfg.endpoint!.replace(/\/$/, "")}/${cfg.bucket}/${key}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const headers: Record<string, string> = { host: url.host, "x-amz-content-sha256": bodyHash, "x-amz-date": amzDate };
  const signed = Object.keys(headers).sort().join(";");
  const canonical = [method, url.pathname, "", Object.entries(headers).sort().map(([k, v]) => `${k}:${v}`).join("\n") + "\n", signed, bodyHash].join("\n");
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, createHash("sha256").update(canonical).digest("hex")].join("\n");
  const hmac = (k: Buffer | string, d: string) => createHmac("sha256", k).update(d).digest();
  const signingKey = hmac(hmac(hmac(hmac("AWS4" + decryptSecret(cfg.secretAccessKeyEnc!), dateStamp), "auto"), "s3"), "aws4_request");
  const signature = createHmac("sha256", signingKey).update(toSign).digest("hex");
  return { url, headers: { ...headers, Authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signed}, Signature=${signature}` } };
}
/** R2 config completeness + https (audit M8/O4). Returns error or null. */
export function r2ConfigError(cfg: StorageConfig): string | null {
  if (cfg.driver !== "r2") return null;
  if (!cfg.endpoint || !cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKeyEnc)
    return "R2 endpoint, bucket and keys are required.";
  if (!cfg.publicUrl) return "R2 public URL is required (images are served from it).";
  const localDev = process.env.NODE_ENV !== "production";
  for (const [label, v] of [["endpoint", cfg.endpoint ?? ""], ["public URL", cfg.publicUrl ?? ""]] as const) {
    let u: URL;
    try { u = new URL(v); } catch { return `R2 ${label} is not a valid URL.`; }
    const localHost = ["localhost", "127.0.0.1"].includes(u.hostname);
    if (u.protocol !== "https:" && !(localDev && localHost))
      return `R2 ${label} must be https://.`;
  }
  return null;
}

export async function testStorage(cfg: StorageConfig): Promise<{ ok: boolean; message: string }> {
  if (cfg.driver === "local") return { ok: true, message: "Local storage active (public/uploads)." };
  const cfgError = r2ConfigError(cfg);
  if (cfgError) return { ok: false, message: cfgError };
  try {
    await assertPublicUrl(cfg.endpoint!);
    const body = Buffer.from("ecomate-storage-test");
    const { url, headers } = sigV4Headers(cfg, "PUT", ".storage-test", createHash("sha256").update(body).digest("hex"));
    const res = await fetch(url, { method: "PUT", headers, body, redirect: "error", signal: AbortSignal.timeout(15_000) });
    return res.ok ? { ok: true, message: "R2 connection OK." } : { ok: false, message: `R2 test failed (${res.status}).` };
  } catch { return { ok: false, message: "R2 test failed: network or credential error." }; }
}
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Detect image type from magic bytes — never trust the client filename/MIME. */
export function detectImageType(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return { ext: "jpg", mime: "image/jpeg" };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return { ext: "png", mime: "image/png" };
  if (buf.length >= 6 && buf.subarray(0, 6).toString("ascii").startsWith("GIF8"))
    return { ext: "gif", mime: "image/gif" };
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP")
    return { ext: "webp", mime: "image/webp" };
  if (buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp" && ["avif", "avis"].includes(buf.subarray(8, 12).toString("ascii")))
    return { ext: "avif", mime: "image/avif" };
  return null;
}

export const MAX_IMAGE_DIMENSION = 8000;
export const MAX_IMAGE_PIXELS = 40_000_000; // decode-bomb guard (audit m11)

/** AVIF dimensions from the ISOBMFF `ispe` box (meta > iprp > ipco > ispe),
 *  walked box-by-box with bounds checks — never a blind byte scan, so a
 *  crafted file cannot plant a fake ispe inside image data. */
function avifDimensions(buf: Buffer): { width: number; height: number } | null {
  const walk = (start: number, end: number, depth: number): { width: number; height: number } | null => {
    if (depth > 6) return null;
    let i = start;
    for (let n = 0; n < 256 && i + 8 <= end && i + 8 <= buf.length; n++) {
      let size = buf.readUInt32BE(i);
      const type = buf.toString("ascii", i + 4, i + 8);
      let header = 8;
      if (size === 1) { // 64-bit largesize
        if (i + 16 > buf.length) return null;
        const big = buf.readBigUInt64BE(i + 8);
        if (big > BigInt(buf.length)) return null;
        size = Number(big); header = 16;
      } else if (size === 0) size = end - i; // extends to end of parent
      if (size < header || i + size > end + 8) return null;
      const boxEnd = Math.min(i + size, end, buf.length);
      if (type === "ispe") {
        // FullBox: version/flags (4) then width/height as u32 BE.
        if (i + header + 12 > boxEnd) return null;
        return { width: buf.readUInt32BE(i + header + 4), height: buf.readUInt32BE(i + header + 8) };
      }
      if (type === "meta" || type === "iprp" || type === "ipco") {
        const childStart = i + header + (type === "meta" ? 4 : 0); // meta is a FullBox
        const found = walk(childStart, boxEnd, depth + 1);
        if (found) return found;
      }
      i += size;
    }
    return null;
  };
  return walk(0, buf.length, 0);
}

/** Parse pixel dimensions from image headers (PNG/GIF/JPEG/WebP/AVIF)
 *  without decoding. Returns null when the header carries no verifiable
 *  dimensions — callers must REJECT those uploads (decode-bomb guard),
 *  not wave them through on the byte cap alone. */
export function imageDimensions(buf: Buffer, ext: string): { width: number; height: number } | null {
  try {
    if (ext === "png" && buf.length >= 24)
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (ext === "gif" && buf.length >= 10)
      return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
    if (ext === "webp" && buf.length >= 30) {
      const kind = buf.toString("ascii", 12, 16);
      if (kind === "VP8X")
        return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (kind === "VP8 " && buf.length >= 30)
        return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      if (kind === "VP8L" && buf.length >= 25) {
        const b = buf.readUInt32LE(21);
        return { width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) };
      }
      return null;
    }
    if (ext === "avif") return avifDimensions(buf);
    if (ext === "jpg") {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1]!;
        const len = buf.readUInt16BE(i + 2);
        if ([0xc0, 0xc1, 0xc2].includes(marker))
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        if (len < 2) break;
        i += 2 + len;
      }
    }
  } catch { return null; }
  return null;
}

export async function storeUpload(file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Image is too large (max 5 MB).");
  const buf = Buffer.from(await file.arrayBuffer());
  const type = detectImageType(buf);
  if (!type) throw new Error("Only JPG, PNG, WebP, GIF or AVIF images are allowed.");
  const dims = imageDimensions(buf, type.ext);
  if (!dims || dims.width <= 0 || dims.height <= 0)
    throw new Error("Image dimensions could not be verified. Re-export the image and try again.");
  if (dims.width > MAX_IMAGE_DIMENSION || dims.height > MAX_IMAGE_DIMENSION ||
      dims.width * dims.height > MAX_IMAGE_PIXELS)
    throw new Error(`Image dimensions are too large (max ${MAX_IMAGE_DIMENSION}px per side). Resize it and try again.`);
  const name = `${randomUUID()}.${type.ext}`;
  const cfg = await loadStorageConfig();
  if (cfg.driver === "r2") {
    // Fail loud: never silently fall back to local disk when R2 is the
    // configured driver (files would vanish/diverge on shared hosting).
    const cfgError = r2ConfigError(cfg);
    if (cfgError) throw new Error(`Storage is misconfigured: ${cfgError} Fix Admin → Settings → Storage.`);
    await assertPublicUrl(cfg.endpoint!);
    const { url, headers } = sigV4Headers(cfg, "PUT", `uploads/${name}`, createHash("sha256").update(buf).digest("hex"));
    const res = await fetch(url, {
      method: "PUT", headers: { ...headers, "content-type": type.mime }, body: buf,
      redirect: "error", signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`R2 upload failed (${res.status})`);
    return `${cfg.publicUrl!.replace(/\/$/, "")}/uploads/${name}`;
  }
  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), buf);
  return `/uploads/${name}`;
}

/** Delete a previously stored upload by object key (media library orphan
 *  cleanup). Caller MUST usage-check first — this deletes the file.
 *  Key is validated to uploads/<file> so it can never escape the uploads
 *  dir / bucket prefix. Missing local file is not an error. */
export async function deleteStoredUpload(storageKey: string, driver: string): Promise<void> {
  if (!/^uploads\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(storageKey) || storageKey.includes(".."))
    throw new Error("Invalid storage key.");
  if (driver === "r2") {
    const cfg = await loadStorageConfig();
    if (cfg.driver !== "r2" || r2ConfigError(cfg))
      throw new Error("R2 storage is not configured; cannot delete the remote file.");
    await assertPublicUrl(cfg.endpoint!);
    const { url, headers } = sigV4Headers(cfg, "DELETE", storageKey,
      createHash("sha256").update("").digest("hex"));
    const res = await fetch(url, { method: "DELETE", headers, redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (!res.ok && res.status !== 404) throw new Error(`R2 delete failed (${res.status})`);
    return;
  }
  const { unlink } = await import("node:fs/promises");
  await unlink(path.join(process.cwd(), "public", storageKey)).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== "ENOENT") throw e;
  });
}
