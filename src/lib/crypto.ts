// Server-only guard (audit m12): this module reads APP_SECRET; it must
// never be bundled into client code.
if (typeof window !== "undefined") throw new Error("crypto.ts is server-only");
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

/**
 * AES-256-GCM encryption for secrets at rest (R2 keys, SMTP password, bridge
 * key/secret). Key derived from APP_SECRET.
 *
 * v2 (current): HKDF-SHA256 with a fixed application salt + info label, so the
 * encryption key is domain-separated from any other use of APP_SECRET.
 * v1 (legacy): plain SHA-256(APP_SECRET). Still decryptable — existing stored
 * secrets keep working and are transparently upgraded to v2 the next time
 * they are saved. No migration step needed.
 */
function appSecret(): string {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.length < 16) throw new Error("APP_SECRET (16+ chars) is required to store secrets");
  return secret;
}
function keyV2(): Buffer {
  return Buffer.from(
    hkdfSync("sha256", appSecret(), "fashion-store-secret-v2", "aes-256-gcm-secret-encryption", 32),
  );
}
function keyV1(): Buffer {
  return createHash("sha256").update(appSecret()).digest();
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyV2(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v2", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), enc.toString("base64url")].join(".");
}

export function decryptSecret(stored: string): string {
  const [v, iv, tag, data] = stored.split(".");
  if ((v !== "v1" && v !== "v2") || !iv || !tag || !data) throw new Error("Invalid encrypted secret format");
  const decipher = createDecipheriv("aes-256-gcm", v === "v2" ? keyV2() : keyV1(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

/** True when a stored secret still uses the legacy v1 derivation. */
export const isLegacySecret = (stored: string) => stored.startsWith("v1.");

export const maskSecret = (v?: string | null) => (v ? "••••••••" : "");
