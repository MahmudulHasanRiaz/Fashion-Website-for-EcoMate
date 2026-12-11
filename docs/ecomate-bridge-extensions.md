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
  "min_subtotal": 0, "max_discount": null, "active": true, "usage_limit": null }] }
```
Values in poisha for fixed/min/max. Full-list replace semantics per code
(upsert by code; `active:false` disables). Starter endpoint: implemented.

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
`checkout.lead`, sending via outbox when connected, deduped per lead id.

## 5. Reviews + moderation sync
Starter collects reviews (anyone, moderated). Sync both ways:
```
POST /bridge/v1/reviews            EcoMate -> starter (approved review push)
{ "id": "...", "product_sku": "SKU-1", "author_name": "...", "rating": 5,
  "title": "...", "body": "...", "status": "approved|pending|rejected" }
topic: review.created               starter -> EcoMate webhook, same shape
```
Starter: `POST /bridge/v1/reviews` upserts by `external_id`; local review
submission enqueues `review.created` when connected (no phone in payload).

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
customer order-tracking page; repeat pushes are idempotent, unsupported
targets still fail loud with 422.

## Inbound request signing (recommendation, starter already verifies)
Bridge v1 inbound (EcoMate -> starter) is bearer-key only. The starter now
also verifies an optional HMAC signature when EcoMate sends one, using the
exact outbound-webhook scheme: headers `x-ecomate-signature` (hex
HMAC-SHA256 over `{deliveryId}.{timestamp}.{rawBody}` with the webhook
secret), `x-ecomate-delivery-id`, `x-ecomate-timestamp` (unix seconds,
5-minute replay window). Bearer-only requests remain accepted for protocol
compatibility; a present-but-invalid or stale signature is rejected 401
even with a valid bearer key. Recommendation: EcoMate signs every inbound
bridge call this way, then a future protocol revision can make it mandatory.
