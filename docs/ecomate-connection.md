# Connecting to EcoMate

This store runs in one of two modes:

- **Standalone** — products, orders, payments and tracking are all managed in
  this store's own admin. No EcoMate needed.
- **EcoMate-connected** — the catalogue is managed in EcoMate and synced here
  over **Bridge v1**; orders placed here are sent to EcoMate, where order
  management, courier booking, manual-payment verification and Purchase
  tracking happen.

You can start standalone and connect later. Connecting does not require a
reinstall — it is three values copied from this store into EcoMate.

## Before you start

- The store must be reachable over **HTTPS** at its public domain (EcoMate
  calls the bridge endpoints and receives webhooks; plain HTTP or localhost
  will not work for a live connection).
- The outbox cron must be running (see
  [getting-started.md](getting-started.md#cron-outbox-endpoint-required)) —
  order webhooks are delivered through it.
- You need access to the EcoMate tenant admin for the store you are connecting.

The admin **EcoMate** page (`/admin/connection`) walks you through this as a
guided 5-step flow with copy buttons. Secrets are masked by default; use the
eye button to reveal (auto re-masks) or Copy to copy without revealing.
After connecting, the same page becomes the manage view: health check
(**Test connection**), outbox retry, logs, and a danger zone for
regenerate/disconnect.

## Step 1 — Generate keys in this store

1. Sign in to this store's admin and open **EcoMate** (`/admin/connection`).
2. Click **Generate keys**. This creates the bridge key and the webhook secret
   together and shows the three values to paste into EcoMate:
   - **Bridge endpoint URL** — this store's public origin.
   - **Bridge key** — EcoMate uses it as a bearer token when calling this store.
   - **Webhook secret (required)** — shared secret used to sign order
     webhooks. It is mandatory: EcoMate rejects unsigned order webhooks, so
     always copy it over.
3. Keep this tab open; you will paste the three values into EcoMate next.

> Regenerating keys breaks the current connection until EcoMate is updated
> with the new values. Only regenerate if a key may have leaked.

## Step 2 — Add the store in EcoMate

1. In the EcoMate tenant admin, go to **External Stores** and add a store of
   type **Custom** (Bridge v1).
2. Paste the bridge endpoint URL, bridge key and webhook secret from Step 1.
3. Save and run EcoMate's connection test. EcoMate fetches this store's bridge
   manifest (`/.well-known/ecomate-bridge`), verifies the key, and registers
   its webhook callback URL with this store. Once the webhook is registered,
   this store switches to connected mode automatically.
4. Step 3 of the flow detects EcoMate's webhook registration automatically
   (the page refreshes itself while waiting).
5. In Step 4 of the flow, fill in the EcoMate API base URL (https) and store
   key from EcoMate and save. This enables the checkout contact check.

## Step 3 — Test checklist

In Step 5 of the flow (or **Health check** in the manage view), click
**Test connection**. All four checks should pass:

- [ ] Bridge key + webhook secret
- [ ] Webhook registered by EcoMate
- [ ] EcoMate API reachable (contact-check)
- [ ] Recent successful sync

Then verify end to end:

- [ ] In EcoMate, sync/publish a product — it appears in this store
      (Admin → Products, and on the storefront).
- [ ] Change a price or set a product out of stock in EcoMate — the store
      reflects it after sync.
- [ ] Place a test order on the storefront. Within one cron interval it
      appears in EcoMate; the order's sync state in this store's
      **Admin → Orders** shows delivered, and the **Sync and webhook log** on
      the EcoMate page shows the delivery.
- [ ] Change the order status in EcoMate (confirm, ship with courier, deliver,
      cancel, …) — the status, courier tracking and note update here and on
      the customer's order-tracking page.
- [ ] Place a test order paying by a manual gateway (e.g. bKash) — the
      payment details arrive in EcoMate for verification (see below).

If a webhook delivery fails, it stays in the outbox and retries with backoff.
The EcoMate page shows outbox counts by status and a **Retry failed now**
button; the sync/webhook log shows recent bridge activity for diagnosis.

## What syncs

**EcoMate → this store**

- Products and variants (including variant delete), categories, media
  (by URL), SEO fields, slug, weight and dimensions.
- Stock **status** (in stock / out of stock) per product/variant.
- Publication state and product deletion.
- Order status updates: **cancelled, completed, on-hold, confirmed,
  processing, shipped, delivered, returned, refunded** — with courier
  name/tracking ID/tracking URL and a customer-facing note, shown on the
  customer's order-tracking page.
- Reviews pushed from EcoMate (`POST /bridge/v1/reviews`, upserted by
  external ID; moderation status respected).
- Configuration pushed by EcoMate where supported: currency, delivery
  (shipping) config, coupons, and manual-payment verdicts (paid / rejected).
  See [ecomate-bridge-extensions.md](ecomate-bridge-extensions.md) for the
  extension shapes EcoMate implements on its side.
- Currency follows EcoMate when connected (default BDT ৳); in standalone mode
  it is set in **Admin → Settings**.

**This store → EcoMate**

- New orders (signed `order.created` webhook via the outbox), including
  items by SKU, coupon code and discount, delivery charge, customer details,
  manual-payment details and tracking attribution (below).
- Order updates (`order.updated`) and product updates (`product.updated`)
  webhook topics.
- Incomplete-checkout leads (`checkout.lead` webhook) captured when a
  customer enters name + mobile on the checkout page, and new storefront
  reviews (`review.created` webhook; reviewer phone never leaves this store).
  In standalone mode both stay local only.

In connected mode the synced catalogue is managed in EcoMate — edit products,
prices and stock there, not in this store's admin. Content that is always
local to this store (CMS pages, hero/homepage sections, testimonials, store
locations) stays editable here under **Admin → Content**.

## Limitations

Shown live on the **Capabilities and limits** card (Admin → EcoMate):

- **Stock is status only** (in/out). Quantities stay in EcoMate and are not
  displayed on the storefront.
- **Combo products are not supported over the bridge.**
- **Order status from EcoMate** covers cancelled, completed, on-hold,
  confirmed, processing, shipped, delivered, returned and refunded. This
  store uses the same status set as EcoMate, so nothing mismatches.
- Cost price is not synced.

## Tracking behaviour (automatic switch)

Tracking pixel IDs (Meta, TikTok, GA4) are configured in
**Admin → Settings**. What sends where switches automatically with the mode —
you do not change any setting when connecting:

- **Standalone:** this store sends everything — PageView, ViewContent,
  AddToCart, InitiateCheckout, Search and **Purchase** — Meta/TikTok/GA4 in
  the browser, plus a server-side **Meta-only** mirror (CAPI, needs
  `META_CAPI_TOKEN`; TikTok/GA4 have no server mirror). Purchase fires once
  per order (deterministic event ID from the order number, so revisits
  dedupe), value = order total, and never for cancelled/returned/refunded
  orders.
- **EcoMate-connected:** pre-purchase events (PageView, ViewContent, AddToCart,
  InitiateCheckout, Search) still send from this store (browser, plus the
  Meta server mirror),
  but **Purchase is not sent from here** — EcoMate sends it according to its
  own settings and timing. To make that Purchase event match the customer,
  this store sends attribution data with the order (fbp, fbc, ttclid, gclid,
  UTM parameters captured on landing and kept for 30 days).
  TikTok and GA4 have no server-side mirror yet — browser only.

`content_id` is the product **SKU** everywhere (falling back to the external
ID), in both modes. This prevents double-counted Purchases: exactly one system
sends Purchase, depending on the mode.

## Manual payments in connected mode

Cash on delivery and manual gateways (e.g. bKash, Nagad — configured in
**Admin → Settings → Manual payment gateways**, each can be switched on/off)
work the same at checkout in both modes. The difference is verification:

- **Standalone:** verify manual payments in this store's admin
  (dashboard shows "Payments to verify").
- **Connected:** the payment details (gateway, transaction ID, sender number)
  are submitted with the order to EcoMate. **Verification — approve or reject —
  happens in the EcoMate tenant admin**, not here. EcoMate pushes the verdict
  back and this store updates the order's payment status automatically.

Do not verify the same payment in both places; in connected mode EcoMate is
the source of truth for payment state.

## Disconnecting

Removing the store in EcoMate stops catalogue sync and order delivery; this
store keeps running with its last synced catalogue. Regenerating keys here
also effectively disconnects until EcoMate is updated. If you return to
standalone operation permanently, review tracking (Purchase resumes sending
from this store once connected mode is off) and manual-payment verification
(it becomes this store's job again).
