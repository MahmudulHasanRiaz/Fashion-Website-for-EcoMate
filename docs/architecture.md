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
  server/         Server-only: db/ (Drizzle schema), auth/ (Better Auth), settings/.
  lib/            Small shared utilities (money, cn).
tests/            Vitest smoke/unit tests.
docs/             Customer + developer guides.
```

## Rules
- Money is integer poisha everywhere. Never float.
- Server Components by default; client JS only where interaction needs it.
- Secrets encrypted at rest; never in files or client bundles.
- Background work = DB outbox + protected cron endpoint. No Redis.
- Storage: local by default; R2/S3 via admin config.
- Currency is a setting (default BDT), synced from EcoMate when connected.

## Performance budgets
- Homepage client JS target < 120 KB gzip; Lighthouse mobile performance >= 90
  on shared-hosting-class hardware. Checked in CI review each phase.
