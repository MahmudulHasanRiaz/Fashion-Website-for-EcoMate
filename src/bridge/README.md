# Bridge layer
EcoMate Bridge v1 (protocol: EcoMate repo docs/central-commerce/BRIDGE-V1-PROTOCOL.md).
- `handler.ts` — inbound EcoMate→starter dispatch (manifest, products/variants/
  categories/media/stock/publication/delete, order pull/read-back/status push,
  webhook registration, config receive, payment sync-back).
- `outbound.ts` — signed order webhooks, durable outbox drain + backoff,
  EcoMate contact-check client.
- `config.ts` — encrypted bridge config; webhook secret mandatory, generated
  with the key. `crypto.ts` — HMAC signing/verification, replay window.
- `tracking.ts` — tracking switch: standalone full; connected = pre-purchase
  from starter, Purchase suppressed (EcoMate sends), attribution on order.
Routes: `/.well-known/ecomate-bridge`, `/bridge/v1/*`, `/api/cron/outbox`
(protected by CRON_SECRET), `/api/tracking` (server event mirror).
Conformance: `scripts/bridge-conformance.ts` against stub EcoMate + MySQL.
Extensions spec: `docs/ecomate-bridge-extensions.md`.
Nothing in theme/ or components/ may import EcoMate protocol details directly.
