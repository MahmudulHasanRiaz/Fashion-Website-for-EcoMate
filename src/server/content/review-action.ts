"use server";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { products, reviews } from "@/server/db/schema";
import { deriveClientIp, rateLimit } from "@/server/rate-limit";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
/**
 * Anyone may review (Boss decision); moderation queue approves before
 * display. Spam guards (audit M6): rate limit per IP+product and per
 * phone, length caps, product must exist and be published, phone format
 * validated, returnTo allowlisted to a product path.
 */
export async function submitReview(f: FormData) {
  const productId = String(f.get("productId") ?? "").slice(0, 36);
  const returnToRaw = String(f.get("returnTo") ?? "/");
  const safe = /^\/product\/[a-z0-9][a-z0-9-]*$/i.test(returnToRaw) ? returnToRaw : "/";
  const fail = (msg: string): never => redirect(`${safe}?review=error&msg=${encodeURIComponent(msg)}`);

  const h = await headers().catch(() => null);
  const ip = h ? deriveClientIp(h) : null;
  if (!rateLimit("review", ip ? `${ip}:${productId}` : null, 3, 10 * 60_000))
    fail("Too many reviews. Please wait a few minutes.");
  const phoneRaw = String(f.get("phone") ?? "").trim();
  if (phoneRaw && !isValidBdPhone(phoneRaw)) fail("Enter a valid mobile number or leave it blank.");
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (phone && !rateLimit("review-phone", phone, 5, 60 * 60_000))
    fail("Too many reviews. Please wait a while.");

  const authorName = String(f.get("authorName") ?? "").trim().slice(0, 80) || "Customer";
  const title = String(f.get("title") ?? "").trim().slice(0, 120) || null;
  const body = String(f.get("body") ?? "").trim().slice(0, 2000);
  if (!body) fail("Please write a short review.");
  const ratingRaw = Number(f.get("rating"));
  const rating = Number.isInteger(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5 ? ratingRaw : 5;

  const db = getDb();
  const product = await db.select({ id: products.id, status: products.status })
    .from(products).where(eq(products.id, productId)).limit(1).catch(() => []);
  if (!product.length || product[0]!.status !== "published") fail("This product cannot be reviewed.");

  const id = randomUUID();
  await db.insert(reviews).values({
    id, productId, authorName, phone, rating, title, body, status: "pending",
    createdAt: new Date(), updatedAt: new Date(),
  });
  // EcoMate-connected: review.created webhook (phone never leaves the store).
  const { enqueueReviewCreated } = await import("@/bridge/outbound");
  await enqueueReviewCreated(id).catch(() => false);
  revalidatePath(safe);
  redirect(`${safe}?review=submitted`);
}
