# Cloudflare (vinext) — plan

> **Status: planned, not implemented.** Nothing in this document is available
> yet. The supported deployments today are shared hosting and VPS (see
> [getting-started.md](getting-started.md)). This page records the intended
> sequence and the checks that must pass before Cloudflare becomes a supported
> target, so nobody deploys there prematurely. Vercel is not a target at any stage.

## Sequence

1. **Shared-hosting proof first.** The store must run correctly on ordinary
   shared hosting (Node + MySQL + local storage): install, setup wizard,
   catalogue, checkout, EcoMate connection, cron outbox, updates. This is the
   baseline every other target is compared against.
2. **Compatibility check.** Only after the shared-hosting proof, evaluate the
   vinext adapter (Next.js on Cloudflare Workers) against this codebase on a
   throwaway deployment — not a customer store.
3. **Pilot.** One staging store on Cloudflare, full regression (below), then a
   decision on whether it becomes a supported option.

## vinext beta caution

vinext is a young/beta-grade adapter. Before any commitment, verify against the
then-current vinext and Next.js versions:

- App Router coverage used here: server components, route handlers
  (`/api/*`, `/bridge/v1/*`, `/.well-known/ecomate-bridge`), middleware/proxy
  behaviour, image handling, and the standalone-output assumptions in
  `next.config.ts` (Workers does not run `server.js`).
- Node.js API compatibility in Workers (`nodejs_compat`): this codebase uses
  `node:crypto` (HMAC signing, secret encryption), filesystem writes for local
  storage (not available on Workers — see R2 below), and `mysql2`.
- Better Auth + Drizzle adapter behaviour in the Workers runtime.
- Build size / Worker limits, cold-start behaviour, and CPU-time limits on the
  target Cloudflare plan — checkout and bridge sync must fit comfortably.
- Whether security headers and cache headers currently set in `next.config.ts`
  carry over, or must move to Worker code.

If any of these fail, Cloudflare waits. The shared-hosting/VPS path remains the
product; Cloudflare is an optimisation, never a blocker.

## Database: external MySQL via Hyperdrive

Workers cannot host MySQL, and a direct TCP connection per request from the
edge is not viable. The plan:

- Keep MySQL/MariaDB as the sole primary database, hosted externally
  (existing shared-hosting/VPS database, or a managed MySQL).
- Connect through **Cloudflare Hyperdrive** for connection pooling and query
  caching where safe. Verify Drizzle + `mysql2` (or the driver Hyperdrive
  recommends at the time) works through Hyperdrive, including transactions
  used at checkout and bridge sync.
- Migrations still run from outside Workers (`npm run db:migrate:prod` against the
  external database), exactly as today.
- Watch latency: the Worker region and the MySQL region should be close;
  measure checkout and product-page timings against the shared-hosting baseline.

## Storage: R2 becomes mandatory

Workers has no persistent local filesystem, so local storage
(`public/uploads/`) cannot work there.

- On Cloudflare, **R2 (or S3-compatible) storage configured in
  Admin → Settings → Storage is effectively mandatory**. The admin should warn
  when running on Workers with local storage selected.
- Existing local uploads must be migrated to the bucket and URLs verified
  before cutover.
- Public media URLs come from the bucket's public URL / custom domain, as
  already supported by the storage settings.

## Image optimisation caveats

- Next.js image optimisation (`/_next/image`) relies on a Node server feature
  that does not translate directly to Workers. Options to evaluate: Cloudflare
  Images / image resizing, serving pre-sized variants from R2, or plain
  `<img>` with responsive `srcset` generated at upload time.
- Product imagery is portrait (3:4 default); whatever replaces optimisation
  must preserve aspect-ratio cropping and not regress mobile page weight.
  Re-check the performance budgets (homepage JS, Lighthouse mobile) on the
  pilot before calling it done.

## Cron: Cron Triggers replace the hosting cron

The outbox pattern stays; only the caller changes:

- A **Cloudflare Cron Trigger** (every minute) calls the same protected
  endpoint, `GET /api/cron/outbox` with `Authorization: Bearer <CRON_SECRET>`
  (secret stored as a Worker secret), or invokes the drain logic directly from
  a `scheduled` handler if the adapter supports it cleanly.
- Webhook delivery, backoff retries and the **Retry failed now** admin action
  must behave identically to the shared-hosting setup.
- No Redis is introduced on Cloudflare either; the DB outbox remains the queue.

## Environment and secrets on Workers

- `DATABASE_URL` (via Hyperdrive binding), `BETTER_AUTH_SECRET`,
  `BETTER_AUTH_URL`, `APP_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL` and
  optional `META_CAPI_TOKEN` become Worker secrets/variables.
- `APP_SECRET` must be carried over unchanged from the previous deployment, or
  stored secrets (bridge key, webhook secret, R2/SMTP credentials) become
  unreadable.
- Custom domain + TLS are handled by Cloudflare; `BETTER_AUTH_URL` must match
  the final public URL, and the EcoMate bridge endpoint URL changes if the
  domain changes (update it in EcoMate).

## Regression checklist for the pilot

- [ ] Setup wizard, admin sign-in, 2FA.
- [ ] Catalogue browse/search, product page, cart, guest checkout (COD +
      manual gateway), order confirmation and tracking.
- [ ] EcoMate connection: manifest, product sync, order webhook via Cron
      Trigger, status push-back, manual-payment verdict sync.
- [ ] Tracking switch: standalone Purchase vs connected Purchase-from-EcoMate.
- [ ] Image upload to R2 from admin; storefront image rendering and page weight.
- [ ] CSV exports, invoice print, reports.
- [ ] Performance budgets vs the shared-hosting baseline.
- [ ] Update + rollback procedure documented for Workers deploys.

Until every box passes on a pilot, Cloudflare/vinext stays a plan, and
customer stores stay on shared hosting or VPS.
