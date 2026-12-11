# Fashion Website for EcoMate

A production-ready fashion e-commerce starter kit: beautiful, mobile-first,
cheap to host, and connectable to EcoMate via Bridge v1. It works in two modes:

- **Standalone** — a complete store on its own: catalogue, orders, payments,
  tracking and admin all built in.
- **EcoMate-connected** — catalogue syncs from EcoMate, orders flow into
  EcoMate for management/courier/payment verification, and Purchase tracking
  is sent by EcoMate (no double-counting).

Start standalone and connect later, or connect from day one — no reinstall.

## Features

- **Storefront** — mobile-first fashion design (clean, ASOS-inspired structure,
  Bangladesh-adapted), homepage hero/sections, shop archive with filters and
  sorting, search, product pages with variants (size/colour), gallery, size
  charts and moderated reviews, wishlist, cart, one-page guest checkout,
  optional customer accounts, order tracking by phone + order ID, CMS pages,
  PWA, SEO (meta/OG/sitemap/schema).
- **Checkout & payments** — Cash on delivery plus manual gateways (bKash,
  Nagad, …) configured in admin, each switchable on/off; zone/district-based
  delivery charges with free-delivery threshold; coupons; blocked phone/IP
  protection; checkout-lead capture.
- **Admin panel** — dashboard, orders with A4 invoice print, products,
  customers, categories/brands/tags, content (pages, hero, banners,
  testimonials, store locations), marketing (coupons, size charts, review
  moderation), basic sales reports, CSV export (products/orders/customers),
  staff roles (Owner/Manager/Staff), optional 2FA per user.
- **Theming** — brand/accent colour, font, logo, favicon, product image ratio
  (3:4 portrait default) and light/dark/system mode from admin settings; the
  whole look is replaceable in the theme layer without touching commerce or
  bridge code.
- **EcoMate Bridge v1** — product/variant/category/media sync, stock status,
  signed order webhooks with durable outbox + retries, order status and
  manual-payment verdict sync-back, currency/delivery/coupon config push,
  contact-check, and an automatic tracking switch (standalone: full tracking
  from this store; connected: pre-purchase here, Purchase from EcoMate with
  attribution on the order; `content_id` = SKU).
- **Cheap, simple hosting** — MySQL is the only database, local file storage by
  default (R2/S3 configurable in admin), no Redis (DB outbox + protected cron
  endpoint), standalone Node build for shared hosting. Deployment order:
  shared hosting first, VPS if you want it, Cloudflare (vinext) last —
  see [docs/cloudflare-vinext.md](docs/cloudflare-vinext.md). No Vercel.
- **Demo data** — optional seeded fashion catalogue, removable in one click
  from the admin.

## Stack

Next.js 16.5 · TypeScript (strict) · Tailwind CSS 4 · MySQL 8 / MariaDB ·
Drizzle ORM · Better Auth (email/password, TOTP 2FA) · Lucide icons.
Money is integer poisha everywhere. Server Components by default; client JS
only where interaction needs it.

## Quick start (local development)

```bash
npm install
cp .env.example .env.local   # fill DATABASE_URL + secrets
docker compose up -d          # local MySQL (or use your own)
npm run db:migrate
npm run db:seed               # optional demo catalogue
npm run dev
```

Storefront: http://localhost:3000 · Admin: http://localhost:3000/admin ·
First-run setup: http://localhost:3000/setup

For production on shared hosting or a VPS, follow
[docs/getting-started.md](docs/getting-started.md).

## Scripts

| Script | Purpose |
|---|---|
| `dev` / `build` / `start` | Develop / production build (standalone) / run |
| `lint` / `typecheck` | ESLint / TypeScript check |
| `test` / `test:e2e` | Vitest unit tests / Playwright E2E |
| `db:migrate` | Apply database migrations |
| `db:generate` / `db:studio` | Generate migrations / Drizzle Studio |
| `db:seed` | Load removable demo data |

## Documentation

- [Getting started](docs/getting-started.md) — requirements, shared-hosting
  install step by step, VPS notes, local dev, cron setup, setup wizard.
- [Connecting to EcoMate](docs/ecomate-connection.md) — bridge keys, test
  checklist, what syncs, limitations, tracking switch, manual payments.
- [Theme customisation](docs/theme-customisation.md) — admin branding settings
  and full theme replacement (safe folders, design tokens, light/dark).
- [Admin guide](docs/admin-guide.md) — every admin section explained.
- [Updating](docs/updating.md) — backup, update, migrate, verify, rollback.
- [Cloudflare (vinext) plan](docs/cloudflare-vinext.md) — planned last step;
  not implemented yet.
- [Architecture](docs/architecture.md) — layers and folder structure.
- [EcoMate bridge extensions](docs/ecomate-bridge-extensions.md) — extension
  spec for EcoMate-side implementation.

## Architecture summary

Layers never leak into each other, so the theme can be replaced and updates
merge cleanly:

```
src/
  app/            Routes only (storefront / admin / api / bridge). Thin pages.
  theme/          Design tokens (CSS variables). Whole look replaceable here
                  + components/, without touching commerce/ or bridge/.
  components/     UI: storefront/ admin/ ui/
  features/       Feature modules (cart, catalog, checkout) — logic per feature.
  commerce/       Cart/checkout/pricing/delivery/payment rules (pure logic).
  bridge/         EcoMate Bridge v1 protocol, isolated from the theme.
  server/         Server-only: db/ (Drizzle), auth/ (Better Auth), settings/,
                  storage/ (local default, R2/S3 via admin), orders/, content/.
  lib/            Small shared utilities (money, crypto, cn).
tests/            Vitest + Playwright tests.
docs/             Customer + developer guides.
```

Rules: money is integer poisha, never float; secrets are encrypted at rest and
never shipped to the client; background work is a DB outbox drained by a
protected cron endpoint (no Redis); currency is a setting (default BDT),
synced from EcoMate when connected.
