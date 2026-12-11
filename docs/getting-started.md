# Getting started

Install and run the Fashion Website for EcoMate starter kit. The supported
deployment order is: **shared hosting first** (Node + MySQL + local storage),
then optionally a VPS, and Cloudflare (vinext) last — see
[cloudflare-vinext.md](cloudflare-vinext.md). Vercel is not a supported target.

## Requirements

- **Node.js 24 or newer** (26 LTS recommended where available; some shared hosts such as Hostinger currently cap at 24, which is fully supported).
- **MySQL 8 or MariaDB 10.6+** — the only database. No Redis is needed or used;
  background work runs from a database outbox plus a cron endpoint (below).
- A host that can run a long-lived Node.js process. On shared hosting this
  means a plan with Node.js app support (cPanel "Setup Node.js App", Plesk
  Node.js, or similar). Plain PHP-only shared hosting will not work.
- HTTPS on your domain (required for admin login cookies and for the EcoMate
  bridge). Most hosts provide free Let's Encrypt certificates.

## Environment variables

Copy `.env.example` to `.env.local` (local dev) or set the same values in your
hosting panel's environment-variable screen (production). Never commit real
secrets.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | MySQL connection string, e.g. `mysql://user:password@host:3306/dbname` |
| `BETTER_AUTH_SECRET` | Yes | Secret for admin/customer auth sessions. Generate a long random value. |
| `BETTER_AUTH_URL` | Yes | Public base URL of the store, e.g. `https://yourstore.com` (no trailing path). |
| `APP_SECRET` | Yes | Encrypts secrets stored in the database (bridge key, webhook secret, R2/SMTP credentials). If you lose or change it, those stored secrets can no longer be decrypted and must be re-entered. |
| `CRON_SECRET` | Yes | Protects the outbox cron endpoint (below). Long random value. |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Public site URL used for canonical/SEO links. |
| `META_CAPI_TOKEN` | Optional | Meta Conversions API token for server-side tracking in standalone mode. |

Generate secrets with e.g. `openssl rand -base64 32`.

## Option A — Shared hosting (recommended first deployment)

Two ways to get the code onto the host; the standalone build is smaller and
does not need `node_modules` on the server.

### A1. Standalone build (upload a ready-made bundle)

The project is configured with `output: "standalone"`, so `npm run build`
produces a self-contained server.

1. On your computer (or CI), run:
   ```bash
   npm install
   npm run build
   ```
2. Assemble the deploy folder:
   - everything inside `.next/standalone/` (contains `server.js`),
   - `public/` copied next to `server.js`,
   - `.next/static/` copied to `.next/static/` inside the deploy folder
     (i.e. `<deploy>/.next/static/`).
3. Upload the deploy folder to your hosting account (File Manager zip upload,
   FTP/SFTP, or the host's Git deploy if available), outside or inside the
   domain's document root according to your host's Node.js app setup.
4. In the hosting panel, create a Node.js application:
   - **Application root:** the uploaded folder.
   - **Startup file:** `server.js`.
   - **Node version:** 26 or newer.
   - **Environment variables:** set everything from the table above.
     Also set `PORT` if your host assigns one (the standalone server reads
     `PORT`, default 3000) and `HOSTNAME=0.0.0.0` if the host requires it.
5. Create the MySQL database and user in the hosting panel, then put the
   credentials into `DATABASE_URL`. **Create the database with charset
   `utf8mb4` and collation `utf8mb4_unicode_ci`** (in phpMyAdmin/panel
   options, or `CREATE DATABASE db_name CHARACTER SET utf8mb4 COLLATE
   utf8mb4_unicode_ci;`). This matters on MariaDB hosts whose default is
   latin1 — without utf8mb4, Bangla names/addresses and emoji corrupt.
   The app also pins every table to utf8mb4 via migration, but a utf8mb4
   database from the start avoids any conversion of existing data. On most shared hosts (Hostinger
   included) the host part is `localhost`:
   `mysql://db_user:db_password@localhost:3306/db_name`.
   If the password contains characters like `;`, `!`, `@` or `#`, either
   URL-encode them (`;` → `%3B`, `!` → `%21`) or use a letters-and-numbers
   password.
6. Start/restart the Node.js app from the panel, then open
   `https://yourstore.com/setup`. **No terminal needed:** database tables
   are created automatically on first visit (bundled migrations run once;
   later deploys apply only new migrations the same way). Until setup is
   complete the homepage shows a "set up your store" screen instead of an
   error. `npm run db:migrate:prod` still exists for VPS/SSH setups where
   you prefer running migrations manually.

### A2. Build on the server

If the host provides SSH and enough memory (builds can need ~1–2 GB RAM):

```bash
npm install
npm run build
npm run db:migrate:prod
npm start          # next start; or use the panel's start button
```

On low-memory shared plans this often fails or is very slow — prefer A1.

### Domain, reverse proxy and SSL notes

- The Node app listens on its own port (3000 or the host-assigned `PORT`).
  The web server (Apache/LiteSpeed/Nginx) must reverse-proxy your domain to
  that port. cPanel/Plesk Node.js apps configure this automatically when you
  assign the domain to the app; on a manual setup, proxy all paths (`/`) to
  `http://127.0.0.1:<PORT>` and forward the `Host`, `X-Forwarded-For` and
  `X-Forwarded-Proto` headers.
- Do not serve the app folder as static files; only the proxy should reach it.
- Because a proxy sits in front, set `TRUST_PROXY=true` so rate limiting,
  blocked-IP checks and tracking use the real client IP from
  `X-Forwarded-For`. Leave it `false` (default) only when Node is exposed
  directly — the header is spoofable without a trusted proxy.
- Enable the free SSL certificate for the domain and force HTTPS redirects.
  Set `BETTER_AUTH_URL` and `NEXT_PUBLIC_SITE_URL` to the final `https://`
  URL — auth cookies and bridge URLs depend on it.
- Uploaded images (local storage) live in `public/uploads/` and are served by
  the app with long cache headers. Make sure that folder is writable by the
  Node process and included in your backups (see [updating.md](updating.md)).
  Alternatively configure R2/S3 storage in **Admin → Settings → Storage**.

### Cron: outbox endpoint (required)

There is no Redis and no background worker process. Order webhooks to EcoMate
(and other queued deliveries) sit in a database outbox and are sent when the
protected cron endpoint is called:

```
GET https://yourstore.com/api/cron/outbox?secret=<CRON_SECRET>
```

or with an `Authorization: Bearer <CRON_SECRET>` header (preferred, keeps the
secret out of logs). It returns a JSON summary of what was drained.

Set up a cron job in your hosting panel to call it **every minute** (every
5 minutes is acceptable; order sync to EcoMate is delayed by that interval):

```bash
curl -fsS -H "Authorization: Bearer <CRON_SECRET>" https://yourstore.com/api/cron/outbox
```

If your panel only supports URL-based cron, use the `Authorization: Bearer` header form. A wrong
or missing secret returns `401`. Failed deliveries retry with backoff; you can
also press **Retry failed now** on **Admin → EcoMate**.

### First-run setup wizard

With the app running, open `https://yourstore.com/setup`. Migrations run
automatically before the form appears — on shared hosting you never need
terminal access for first-run setup.
The wizard asks for:

- store name,
- your name, email and password (minimum 8 characters) — this creates the
  **Owner** admin account.

After that, sign in at `/admin`. There is no setup token: setup is open
only until the first owner account exists, then it is permanently closed
to everyone except a session logged in as an owner. Complete setup
immediately after first deploy — do not leave a fresh store unclaimed. Then, in order:

1. **Admin → Settings** — store info, theme (brand colour, font, logo,
   favicon, image ratio), delivery charges, payment gateways, storage, SMTP,
   SEO and tracking IDs. See [admin-guide.md](admin-guide.md).
2. Optional demo data: `npm run db:seed` loads a sample fashion catalogue
   (marked as demo). Remove it any time from **Admin → Products → Remove demo
   data**.
3. Optional: connect EcoMate — see [ecomate-connection.md](ecomate-connection.md).

## Option B — VPS

On a VPS you control the whole stack:

1. Install Node.js 26+ and MySQL 8 / MariaDB, or run MySQL in Docker.
2. Clone/upload the project, set environment variables, then:
   ```bash
   npm install
   npm run build
   npm run db:migrate:prod
   ```
3. Run the standalone server under a process manager so it restarts on crash
   and boot, e.g. systemd or PM2:
   ```bash
   PORT=3000 node .next/standalone/server.js
   # remember: copy public/ and .next/static/ next to server.js first
   ```
   (`npm start` also works from a full checkout.)
4. Put Nginx or Caddy in front as a reverse proxy with HTTPS (Caddy gets
   certificates automatically; with Nginx use Certbot).
5. Add the outbox cron call to the system crontab, every minute:
   ```cron
   * * * * * curl -fsS -H "Authorization: Bearer <CRON_SECRET>" https://yourstore.com/api/cron/outbox >/dev/null
   ```
6. Back up the database and `public/uploads/` on a schedule.

## Local development

```bash
npm install
cp .env.example .env.local     # fill in DATABASE_URL + secrets
docker compose up -d           # local MySQL 8.4 (database: fashion_store)
npm run db:migrate:prod
npm run db:seed                # optional demo catalogue
npm run dev
```

Storefront: http://localhost:3000 · Admin: http://localhost:3000/admin ·
Setup wizard: http://localhost:3000/setup

The bundled `docker-compose.yml` runs only MySQL (port 3306, named volume
`mysql-data`); point `DATABASE_URL` at it, e.g.
`mysql://root:<password>@localhost:3306/fashion_store` using the password set
in the compose file — or use your own MySQL/MariaDB server instead.

Other scripts: `lint`, `typecheck`, `test` (Vitest), `test:e2e` (Playwright),
`db:generate`, `db:studio`.

## Database migrations

Schema changes ship as Drizzle migrations in `src/server/db/migrations/`.
Apply them with:

```bash
npm run db:migrate:prod
```

Run this on first install and after every update, before starting the new
version. It needs `DATABASE_URL` set in the environment. Migrations are
forward-only; take a database backup first (see [updating.md](updating.md)).

## Removing demo data

Demo products/categories from `npm run db:seed` are flagged in the database.
Remove them in one click: **Admin → Products → Remove demo data** (with
confirmation). Real products you added are not touched. Do this before going
live if you seeded demo data.
