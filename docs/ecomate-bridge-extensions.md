# EcoMate Bridge Extensions — implemented on both sides

Status (2026-12-11): EcoMate-side implemented on staging (commits 4323b26,
afdaca0, 429f19a); starter-side implemented to match (manifest targets/topics,
reviews endpoint, checkout.lead + review.created sending, courier/status-note
storage + customer tracking display). Live staging pilot still pending. All calls `Authorization: Bearer {bridgeKey}`, errors use the
protocol §9 envelope. Money in payloads: decimal strings ("250.00") on the
wire, integer poisha inside the starter.

## 0. Webhook secret mandatory (UI fix, EcoMate tenant admin)
Connect dialog currently labels webhook secret "optional" but EcoMate
rejects unsigned webhooks (`no-secret-configured`). Make it required with
helper text: "Required — order webhooks are rejected without it. Copy it
from your store's EcoMate connection page." Starter always generates and
shows it.

## 1. Coupons / discount campaigns
EcoMate pushes config; starter validates locally at checkout and reports
`coupon_code` + `discount` in the order payload (already sent).
```
POST /bridge/v1/config
{ "coupons": [{ "code": "EID10", "type": "percent|fixed", "value": 10,
  "min_subtotal": 0, "max_discount": null, "active": true, "usage_limit": null,
  "starts_at": "2026-12-01T00:00:00Z", "ends_at": "2026-12-31T23:59:59Z" }] }
```
Values in poisha for fixed/min/max. Full-list replace semantics: upsert by
code, and EcoMate-sourced coupons ABSENT from the list are deactivated
(locally created coupons are untouched). Whole config push (currency +
shipping + coupons) is schema-validated before any write and applied in one
transaction; invalid payloads get 422 with nothing saved. Shipping/currency
shapes are validated (mode, options with non-negative integer poisha
charges, districtCharges, boolean flags; currency code AAA + symbol).
Starter endpoint: implemented.

## 2. Delivery config
```
POST /bridge/v1/config
{ "currency": { "code": "BDT", "symbol": "৳" },
  "shipping": { "mode": "options|auto_district", "options": [...],
    "districtCharges": { "Dhaka": 6000 }, "freeDeliveryMin": 100000,
    "districtEnabled": true, "districtRequired": true,
    "thanaEnabled": true, "thanaRequired": false } }
```
Starter endpoint: implemented (currency + shipping stored as settings).

## 3. Payment fields + verification sync-back
Order webhook already carries:
```json
"payment": { "method": "manual", "status": "pending_verification",
  "gateway": "bKash", "transaction_id": "TXN123", "sender_number": "017..." }
```
EcoMate verifies in tenant admin, then pushes the verdict:
```
POST /bridge/v1/orders/{id}/payment   { "status": "paid|rejected|pending_verification" }
```
Starter endpoint: implemented (updates payment_status + verified_at).
EcoMate must accept the `payment` object on ingest (currently undocumented).

## 4. Checkout leads / incomplete orders
Starter captures leads locally (`checkout_leads`). Delivery to EcoMate:
```
POST {callback}/api/webhooks/stores/custom/:storeKey   topic: checkout.lead
{ "id": "...", "name": "...", "phone": "+8801...", "email": null,
  "items": [{ "sku": "SKU-1", "quantity": 1, "price": "250.00" }],
  "subtotal": "250.00", "attribution": { "fbp": "..." }, "created_at": "ISO" }
```
Same HMAC signing as order webhooks. EcoMate: accept topic + ingest as
incomplete order. Starter: capture on checkout (name+mobile), manifest declares
`checkout.lead`, sending via outbox when connected. One active lead per phone
(open or synced, unique-enforced); material changes re-send a versioned
payload (same lead id), and on order placement a final payload with
`"status": "converted"` is sent so the incomplete order can be closed.
Payload carries `status` (open|synced|converted) and `updated_at`.

## 5. Reviews + moderation sync
Starter collects reviews (anyone, moderated). Sync both ways:
```
POST /bridge/v1/reviews            EcoMate -> starter (approved review push)
{ "id": "...", "product_sku": "SKU-1", "author_name": "...", "rating": 5,
  "title": "...", "body": "...", "status": "approved|pending|rejected" }
topic: review.created               starter -> EcoMate webhook, same shape
```
Starter: `POST /bridge/v1/reviews` upserts by `external_id`; local review
submission AND admin moderation enqueue `review.created` when connected
(no phone in payload; payload `status` carries the moderation verdict).

## 6. Size chart channel
Option A (works today): EcoMate sends `custom_fields.size_chart` (starter
allowlists it) as JSON rows. Option B: dedicated
`POST /bridge/v1/size-charts { id, title, category_id?, product_sku?, rows }`.
Recommendation: A now, B if charts need independent lifecycle.

## 7. Order-tracking journey
Status push targets: cancelled, completed, on-hold, confirmed, processing,
shipped, delivered, returned, refunded (manifest-declared). Payload:
```
POST /bridge/v1/orders/{id}/status
{ "target": "confirmed|processing|shipped|delivered|returned|refunded",
  "courier": { "name": "Steadfast", "tracking_id": "...", "tracking_url": "..." },
  "note": "optional customer-facing note" }
```
Starter stores courier + note (migration 0005) and shows them on the
customer order-tracking page; repeat pushes are idempotent (compared
against the CURRENT status), unsupported targets fail loud with 422, and
invalid transitions (e.g. cancelled -> shipped, delivered -> cancelled)
fail with 422 `invalid_transition`. Explicit `null` courier fields / note
CLEAR stored values; absent keys keep them. Entering
cancelled/returned/refunded restocks tracked stock, decrements sold_count
and releases the coupon use exactly once. Delivered COD becomes paid;
refunded marks payment refunded. Payment verdicts are guarded (reject
requires manual + pending_verification; verified_at stamped on paid AND
rejected).

## 8. Phase 2 integrity (2026-12-11)
- `DELETE /bridge/v1/products/{id}/variants/{variantId}` and
  `DELETE /bridge/v1/variants/{id}` implemented (manifest `variantDelete`
  is now honest). Placeholder default variant retires when the first real
  variant syncs. Variant/product SKU collisions across products return
  409 `sku_conflict` — no silent adoption/hijack; SKU changes apply when
  the new SKU is free.
- Product/variant shapes: `price` = regular, `sale_price` = sale (null
  when no sale). Prices are strict decimal strings (grouped/negative/
  3-decimal -> 422). Category ids/parent ids are external ids. Media sync
  diffs by external id/URL (local uploads preserved), validates src,
  stores external id + alt + hash.
- Topics actually sent: `order.created`, `order.updated` (admin status/
  payment changes), `product.updated` (local product save/delete,
  coalesced), `checkout.lead`, `review.created`. Delivery id is stable
  per outbox row across retries — dedupe on it. Inbound deliveries with
  `x-ecomate-delivery-id` are deduped (`{ok:true, duplicate:true}`).
- Webhook registration REPLACES the topic set; unknown topics -> 422.
  Registration backfills orders/leads placed while standalone or
  disconnected; the outbox pauses (no attempts burned) while unregistered.
- Orders pull: `updated_since` + `cursor` (`{updated_at ISO}|{id}`,
  response `next_cursor`) for incremental sync; invalid params -> 422.
- Order payload adds `ip_address`, `user_agent`, `event_time` (epoch
  seconds) and `purchase_owner` (starter|ecomate, stamped at placement)
  for Purchase attribution/suppression.

## Inbound request signing (HMAC grace -> enforcement)
Bridge v1 inbound (EcoMate -> starter) requires the bearer key, and the
webhook secret is always configured (generated together with the key).
EcoMate should sign every mutating inbound call with the outbound-webhook
scheme: headers `x-ecomate-signature` (hex HMAC-SHA256 over
`{deliveryId}.{timestamp}.{rawBody}` with the webhook secret),
`x-ecomate-delivery-id`, `x-ecomate-timestamp` (unix seconds, 5-minute
replay window; delivery ids are deduped). A present-but-invalid or stale
signature is rejected 401 even with a valid bearer.

Grace period: unsigned mutating calls are currently accepted and logged
(`auth.unsigned` in the bridge log); the manifest advertises
`inboundHmac: { required, grace, scheme, replayWindowSec }` and
`/api/health` notes the state. Once EcoMate signs inbound calls, the
merchant sets `BRIDGE_REQUIRE_HMAC=true` and unsigned mutating calls are
rejected 401. Manifest/health reads stay bearer-only.
