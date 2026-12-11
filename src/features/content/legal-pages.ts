/**
 * Default legal/policy pages for a Bangladesh fashion store. Seeded as
 * admin-editable CMS pages (Admin → Content); seeding only inserts missing
 * slugs and never overwrites an admin's edits. Bodies use the RichText
 * markdown-lite subset. Store-specific facts stay generic ("this store")
 * so nothing false is published before the owner edits them.
 */
export interface LegalPage { title: string; slug: string; body: string }
export const LEGAL_PAGES: LegalPage[] = [
  {
    title: "Privacy policy", slug: "privacy-policy",
    body: `## What we collect

- Your name, mobile number and delivery address, so we can deliver your order.
- Your email address, if you give one, for order updates.
- Order details such as items, sizes and payment method.

## How we use it

- To confirm, pack and deliver your order, and to contact you about it.
- To handle exchanges, returns and refunds.
- To improve our products and service.

## What we never do

- We never sell your personal information.
- We never ask for your bKash, Nagad or bank PIN, password or OTP. Anyone asking for those is not us.

## Cookies and advertising pixels

We use cookies and similar tools (such as Meta, TikTok and Google Analytics pixels, when enabled by the store) to understand how shoppers use the store and to measure advertising. These tools may receive the pages you view, products you look at and order values. They never receive your mobile number from our order pages. You can block or delete cookies in your browser settings, or message us through the [contact page](/contact) if you want us to stop using your information for advertising measurement.

## Sharing

Your name, mobile number and address are shared with the courier company only so they can deliver your parcel. If this store is connected to an order-management system, your order details are shared with that system so the store can process your order.

## Your choices

Message us through the [contact page](/contact) to see, correct or delete the information we hold about you.`,
  },
  {
    title: "Terms and conditions", slug: "terms-and-conditions",
    body: `## Ordering

- Placing an order is an offer to buy. We confirm your order by phone or message before dispatch.
- Please give a mobile number you actually use — if we cannot reach you, your order may be cancelled.
- Prices are in Bangladeshi taka (BDT) and include VAT where applicable. Delivery charge is shown at checkout before you confirm.

## Product information

- We try to show colours and sizes accurately, but screen settings can change how a colour looks.
- Size charts on product pages are the best guide to fit. If you are between sizes, message us before ordering.

## Availability

If an item goes out of stock after you order, we will contact you and offer an alternative or a full refund of any amount paid.

## Fair use

Repeated fake orders or refused deliveries without a valid reason may lead us to require advance payment for future orders.`,
  },
  {
    title: "Shipping and delivery", slug: "shipping-and-delivery",
    body: `## Delivery areas

We deliver all over Bangladesh through courier partners.

## Delivery time

- Delivery charge and estimated time for your area are shown at checkout before you place the order.

During Eid and other peak seasons delivery can take longer. We will let you know if your parcel is delayed.

## Delivery charge

The delivery charge depends on your district and is shown at checkout before you place the order. Orders above the free-delivery limit shown in the store are delivered free.

## Receiving your parcel

- Please check the parcel in front of the delivery person where possible.
- If the parcel looks damaged or the wrong item is inside, contact us the same day with your order number and a photo.

Track your parcel any time from the [order tracking page](/orders).`,
  },
  {
    title: "Returns, exchange and refunds", slug: "returns-and-refunds",
    body: `## Size exchange

Wrong size? We exchange sizes within **7 days** of delivery, as long as the item is unworn, unwashed and the tags are intact.

## Damaged or wrong item

If we sent a damaged, defective or wrong item, tell us within **48 hours** of delivery with your order number and a photo. We will replace it or refund you — the return delivery charge is on us.

## How to start

Message us through the [contact page](/contact) or WhatsApp with your order number. We will confirm the process before you send anything back.

## Refunds

- Cash on delivery orders: refund by bKash/Nagad or bank transfer after we receive and check the returned item.
- Advance payments: refunded to the same number or account you paid from.
- Refunds are processed within 3–5 working days of approval.

## Not eligible

Worn, washed, altered or tag-less items, and items returned after the exchange window, cannot be exchanged or refunded unless they are defective.`,
  },
  {
    title: "Payment and cash on delivery", slug: "payment-and-cod",
    body: `## Cash on delivery (COD)

Order now, pay when your parcel arrives. Please keep the exact amount ready and check your parcel before paying where possible.

## Mobile banking

Where shown at checkout, you can pay in advance by bKash or Nagad using the number given on the checkout page. Enter your transaction ID so we can verify your payment.

- Only pay to the number shown at checkout.
- We never ask for your PIN, password or OTP.

## Payment verification

Advance payments are verified before dispatch. If we cannot verify a payment, we will contact you — keep your transaction ID safe until your order is delivered.`,
  },
];
export const LEGAL_SLUGS = new Set(LEGAL_PAGES.map((p) => p.slug));

/** Render-time gating for the SEEDED legal text: claims the merchant has
 *  not enabled (COD, named mobile-banking gateways, size exchange,
 *  free-delivery limit, nationwide delivery) are stripped from the
 *  default sentences. Merchant-edited text without those exact seeded
 *  sentences is untouched. */
export function gateLegalBody(
  body: string,
  opts: { codEnabled: boolean; gateways: string[]; exchange: boolean;
          freeDelivery: boolean; nationwide: boolean },
): string {
  let out = body;
  if (!opts.nationwide)
    out = out.replace("We deliver all over Bangladesh through courier partners.",
      "Delivery areas and charges are shown at checkout before you place the order.");
  if (!opts.freeDelivery)
    out = out.replace(" Orders above the free-delivery limit shown in the store are delivered free.", "");
  if (!opts.exchange) {
    out = out.replace(/## Size exchange\n\nWrong size\?[^\n]*\n\n/, "");
    out = out.replace("To handle exchanges, returns and refunds.", "To handle returns and refunds.");
  }
  if (!opts.codEnabled) {
    out = out.replace(/## Cash on delivery \(COD\)\n\n[^\n]*\n\n/, "");
    out = out.replace(/- Cash on delivery orders:[^\n]*\n/, "");
  }
  const named = ["bKash", "Nagad"].filter((g) =>
    !opts.gateways.some((x) => x.toLowerCase().includes(g.toLowerCase())));
  if (named.length === 2) {
    out = out.replace(/## Mobile banking\n\nWhere shown at checkout[^\n]*\n/, "## Advance payment\n\nWhere shown at checkout, you can pay in advance using the details given on the checkout page. Enter your transaction ID so we can verify your payment.\n");
    out = out.replace("refund by bKash/Nagad or bank transfer", "refund by bank transfer");
    out = out.replace("We never ask for your bKash, Nagad or bank PIN", "We never ask for your bank PIN");
  } else if (named.length === 1) {
    const g = named[0]!;
    out = out.replace(new RegExp(` by bKash or Nagad`, "g"), ` by ${g === "bKash" ? "Nagad" : "bKash"}`);
    out = out.replace("refund by bKash/Nagad or bank transfer",
      `refund by ${g === "bKash" ? "Nagad" : "bKash"} or bank transfer`);
    out = out.replace("your bKash, Nagad or bank PIN",
      `your ${g === "bKash" ? "Nagad" : "bKash"} or bank PIN`);
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}
