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
export async function testStorage(cfg: StorageConfig): Promise<{ ok: boolean; message: string }> {
  if (cfg.driver === "local") return { ok: true, message: "Local storage active (public/uploads)." };
  if (!cfg.endpoint || !cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKeyEnc) return { ok: false, message: "R2 endpoint, bucket and keys are required." };
  try {
    await assertPublicUrl(cfg.endpoint);
    const body = Buffer.from("ecomate-storage-test");
    const { url, headers } = sigV4Headers(cfg, "PUT", ".storage-test", createHash("sha256").update(body).digest("hex"));
    const res = await fetch(url, { method: "PUT", headers, body, redirect: "error" });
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

export async function storeUpload(file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Image is too large (max 5 MB).");
  const buf = Buffer.from(await file.arrayBuffer());
  const type = detectImageType(buf);
  if (!type) throw new Error("Only JPG, PNG, WebP, GIF or AVIF images are allowed.");
  const name = `${randomUUID()}.${type.ext}`;
  const cfg = await loadStorageConfig();
  if (cfg.driver === "r2" && cfg.endpoint && cfg.bucket && cfg.accessKeyId && cfg.secretAccessKeyEnc) {
    await assertPublicUrl(cfg.endpoint);
    const { url, headers } = sigV4Headers(cfg, "PUT", `uploads/${name}`, createHash("sha256").update(buf).digest("hex"));
    const res = await fetch(url, { method: "PUT", headers: { ...headers, "content-type": type.mime }, body: buf, redirect: "error" });
    if (!res.ok) throw new Error(`R2 upload failed (${res.status})`);
    return `${(cfg.publicUrl ?? "").replace(/\/$/, "")}/uploads/${name}`;
  }
  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), buf);
  return `/uploads/${name}`;
}
