# Architecture

Maximally organised from day one. Layers never leak into each other:

```
src/
  app/            Routes only (storefront / admin / api). Thin pages.
  theme/          Design tokens. Whole look replaceable here + components/.
  components/     UI: storefront/ admin/ ui/
  features/       Feature modules (catalog, checkout, ...) — types + logic per feature.
  commerce/       Cart/checkout/pricing/delivery/payment rules (pure logic).
  bridge/         EcoMate Bridge v1 protocol. Isolated; theme never imports it.
  server/         Server-only: db/ (Drizzle schema + bundled migrations,
                  auto-applied on first request under an advisory lock;
                  utf8mb4/utf8mb4_unicode_ci pinned), auth/ (Better Auth),
                  settings/, storage/, orders/, retention, version stamp.
  lib/            Small shared utilities (money, slug, phone, validate, cn).
tests/            Vitest smoke/unit tests.
docs/             Customer + developer guides.
```

## Rules
- Money is integer poisha everywhere. Never float.
- Server Components by default; client JS only where interaction needs it.
- Secrets encrypted at rest; never in files or client bundles.
- Background work = DB outbox + cron endpoint (`Authorization: Bearer`
  header only, never a secret in the URL); the same call prunes retention.
  No Redis. `GET /api/health` reports version, DB, outbox backlog and last
  cron run for monitors.
- Tracking: pre-purchase events from this store in both modes; server
  mirror is Meta CAPI only; Purchase standalone-only (EcoMate sends it when
  connected). `content_id` = SKU.
- Storage: local by default; R2/S3 via admin config.
- Currency is a setting (default BDT), synced from EcoMate when connected.

## Performance budgets
- Homepage client JS target < 120 KB gzip; Lighthouse mobile performance >= 90
  on shared-hosting-class hardware. Checked in CI review each phase.
