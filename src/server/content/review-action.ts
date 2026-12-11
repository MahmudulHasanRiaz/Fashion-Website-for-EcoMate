"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { reviews } from "@/server/db/schema";
/** Anyone may review (Boss decision); moderation queue approves before display. */
export async function submitReview(f: FormData) {
  const rating = Math.min(5, Math.max(1, Number(f.get("rating")) || 5));
  const id = randomUUID();
  await getDb().insert(reviews).values({
    id, productId: String(f.get("productId")),
    authorName: String(f.get("authorName") ?? "").trim().slice(0, 255) || "Customer",
    phone: String(f.get("phone") ?? "").trim() || null,
    rating, title: String(f.get("title") ?? "").trim().slice(0, 255) || null,
    body: String(f.get("body") ?? "").trim().slice(0, 5000), status: "pending",
    createdAt: new Date(), updatedAt: new Date(),
  });
  // EcoMate-connected: review.created webhook (phone never leaves the store).
  const { enqueueReviewCreated } = await import("@/bridge/outbound");
  await enqueueReviewCreated(id).catch(() => false);
  const returnTo = String(f.get("returnTo") ?? "/");
  const safe = returnTo.startsWith("/product/") ? returnTo : "/";
  revalidatePath(safe);
  redirect(`${safe}?review=submitted`);
}
