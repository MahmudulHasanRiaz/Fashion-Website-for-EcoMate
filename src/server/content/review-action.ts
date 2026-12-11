"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db";
import { reviews } from "@/server/db/schema";
/** Anyone may review (Boss decision); moderation queue approves before display. */
export async function submitReview(f: FormData) {
  const rating = Math.min(5, Math.max(1, Number(f.get("rating")) || 5));
  await getDb().insert(reviews).values({
    id: randomUUID(), productId: String(f.get("productId")),
    authorName: String(f.get("authorName") ?? "").trim() || "Customer",
    phone: String(f.get("phone") ?? "").trim() || null,
    rating, title: String(f.get("title") ?? "").trim() || null,
    body: String(f.get("body") ?? "").trim(), status: "pending",
    createdAt: new Date(), updatedAt: new Date(),
  });
  revalidatePath(String(f.get("returnTo") ?? "/"));
}
