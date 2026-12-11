"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/server/auth/session";
import { placeOrder } from "@/server/orders/place-order";
import { manualOrderWarnings } from "@/server/orders/manual";
import { isManualOrderSource, parseTakaToPoisha } from "@/commerce/manual-order";
import { auditLog } from "./audit";

export interface ManualOrderFormState {
  error?: string;
  /** Blocked phone: form shows the warning + confirm checkbox. */
  blocked?: boolean;
  /** Likely duplicate of a recent order: form asks to confirm. */
  duplicateOf?: string;
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/**
 * Create an admin manual (phone/inbox) order. Manager+ per the role
 * matrix (staff PII is masked; taking an order needs full contact
 * details). All pricing/stock/coupon/bridge behaviour is placeOrder's —
 * standalone decrements tracked stock, connected sells on EcoMate status
 * and enqueues the order.created webhook in the same transaction.
 */
export async function createManualOrder(
  _prev: ManualOrderFormState, f: FormData,
): Promise<ManualOrderFormState> {
  const actor = await requireStaff("manager").catch(() => null);
  if (!actor) redirect("/admin/login");

  let items: { variantId: string; qty: number }[] = [];
  try {
    const parsed = JSON.parse(str(f, "items") || "[]") as unknown;
    if (Array.isArray(parsed)) {
      items = parsed.filter((i): i is { variantId: string; qty: number } =>
        Boolean(i) && typeof (i as { variantId?: unknown }).variantId === "string"
        && Number.isInteger((i as { qty?: unknown }).qty));
    }
  } catch { /* handled below */ }
  if (!items.length) return { error: "Add at least one product." };

  const source = str(f, "source");
  if (!isManualOrderSource(source)) return { error: "Select where this order came from." };
  const paymentMethod = str(f, "paymentMethod") === "manual" ? "manual" : "cod";
  const manualDiscountRaw = str(f, "manualDiscount");
  const manualDiscount = manualDiscountRaw ? parseTakaToPoisha(manualDiscountRaw) : 0;
  if (manualDiscount === null) return { error: "Discount must be a valid amount in taka." };
  const deliveryRaw = str(f, "deliveryOverride");
  const deliveryOverride = deliveryRaw ? parseTakaToPoisha(deliveryRaw) : null;
  if (deliveryRaw && deliveryOverride === null)
    return { error: "Delivery charge must be a valid amount in taka." };

  const phone = str(f, "phone");
  const confirmBlocked = f.get("confirmBlocked") === "on";
  const confirmDuplicate = f.get("confirmDuplicate") === "on";

  // Duplicate warning is enforced server-side too: same phone + same item
  // set in the last 24h needs an explicit confirm (double-taken order).
  if (!confirmDuplicate) {
    const warnings = await manualOrderWarnings(phone, items).catch(() => null);
    if (warnings?.duplicateOf) return { duplicateOf: warnings.duplicateOf,
      error: `This looks like a duplicate of order ${warnings.duplicateOf} (same phone, same items, last 24 hours).` };
  }

  const result = await placeOrder({
    name: str(f, "name"), phone, email: str(f, "email") || undefined,
    district: str(f, "district") || undefined, thana: str(f, "thana") || undefined,
    addressLine: str(f, "addressLine"),
    shippingOptionId: str(f, "shippingOptionId") || undefined,
    paymentMethod,
    manualGatewayId: str(f, "manualGatewayId") || undefined,
    transactionId: str(f, "transactionId") || undefined,
    senderNumber: str(f, "senderNumber") || undefined,
    couponCode: str(f, "couponCode") || undefined,
    idempotencyKey: str(f, "idempotencyKey") || undefined,
    items,
  }, null, null, null, {
    source, note: str(f, "note") || undefined,
    deliveryOverride, manualDiscount,
    allowBlocked: confirmBlocked, createdBy: actor.id,
  });

  if (!result.ok) {
    if (result.code === "blocked") return { blocked: true, error: result.error };
    return { error: result.error };
  }
  await auditLog(
    { id: actor.id, email: actor.email, role: (actor as { role?: string }).role },
    "order.manual_create", result.number,
    `source=${source} total=${result.total} manualDiscount=${manualDiscount}` +
    `${deliveryOverride !== null ? ` deliveryOverride=${deliveryOverride}` : ""}` +
    `${confirmBlocked ? " blockedOverride=yes" : ""}${confirmDuplicate ? " duplicateConfirmed=yes" : ""}`,
  );
  revalidatePath("/admin/orders");
  redirect(`/admin/orders/${result.number}?saved=1`);
}
