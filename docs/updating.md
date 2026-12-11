# Updating

How to update a running store to a new version of the starter kit safely.
The theme layer is separated from commerce/bridge code (see
[theme-customisation.md](theme-customisation.md)), so if you only customised
the theme and admin settings, updates should apply without conflicts.

## Before you update

1. **Read the release notes** for the new version — note any new environment
   variables, manual steps, or breaking changes.
2. **Back up the database.** On shared hosting use the panel's backup/phpMyAdmin
   export; on a VPS:
   ```bash
   mysqldump --single-transaction --routines --events -u <user> -p <database> > backup-$(date +%F).sql
   ```
3. **Back up uploads.** If you use local storage, copy `public/uploads/`
   (and `public/demo/` if still present). If you use R2/S3 storage, your media
   is already outside the app folder — still confirm the bucket is intact.
4. **Back up your configuration:** environment variables (hosting panel values
   or `.env.local`) and any files you changed (theme customisations). Note
   your current version (admin dashboard / `/api/health`) so you can roll
   back. Keep a recovery kit somewhere safe and offline: the env values
   (especially `APP_SECRET` — without it, stored bridge/R2/SMTP secrets
   cannot be decrypted), where backups live, and how to restore them.
   Test a restore into a scratch database at least once; an untested
   backup is a hope, not a backup. Schedule backups (daily DB + uploads,
   keep at least 7 daily + 4 weekly, one copy off the hosting account)
   and encrypt archives that leave the server.
5. Pick a low-traffic time. The store is briefly unavailable during restart;
   orders cannot be placed while the app is down, but no data is lost.

> Keep `APP_SECRET` unchanged across updates. It encrypts secrets stored in
> the database (bridge key, webhook secret, R2/SMTP credentials); changing it
> makes those values unreadable and you would have to re-enter/regenerate them.

## Update steps

### Shared hosting (standalone bundle)

1. Build the new version on your computer or CI:
   ```bash
   npm ci
   npm run build
   ```
2. Assemble the deploy folder as in
   [getting-started.md](getting-started.md#a1-standalone-build-upload-a-ready-made-bundle)
   (`.next/standalone/` contents + `public/` + `.next/static/`).
   **Important:** do not overwrite `public/uploads/` on the server with the
   empty folder from the build — exclude `uploads/` from the upload, or
   restore it from backup afterwards.
3. Upload the new bundle over the old app folder (or to a new folder and point
   the Node.js app at it — this makes rollback trivial).
4. Restart the Node.js app in the hosting panel. **Migrations run
   automatically** on the first request after restart (the standalone
   bundle carries them; a bundle-only customer has no `scripts/` to run
   and needs none). `npm run db:migrate:prod` exists only for VPS/SSH
   checkouts where you prefer migrating manually before starting.
5. Verify (checklist below), including `/api/health` showing the new
   version and `database: ok`.

### VPS / build on server

```bash
git pull                 # or unpack the new release over the old code
npm ci
npm run build
npm run db:migrate:prod
# restart the process, e.g.:
sudo systemctl restart fashion-store
# or: pm2 restart fashion-store
```

If you run the standalone server, re-copy `public/` and `.next/static/` next
to `server.js` after each build (again, preserving `public/uploads/`).

### Migrations

- Migrations are Drizzle SQL files in `src/server/db/migrations/`, applied
  in order automatically on first request (advisory-locked, so two
  processes never migrate at once), or manually via
  `npm run db:migrate:prod` from a full checkout. Already-applied
  migrations are skipped.
- Always take the database backup **before** updating. Migrations are
  forward-only — there is no automatic "down" migration.
- If a migration fails, the store shows a migration error instead of
  running on a broken schema. Fix the cause and reload, or restore the
  backup + previous bundle (see "If a migration fails half-way" below).
- CSV export (Admin → Reports) is a reporting extract, **not** a backup:
  it omits order items, addresses and settings. Only the database dump
  + uploads + env recovery kit can restore the store.

## Backup and restore drill

A backup is only real once a restore has been tested. At least once (and
after any host change), rehearse:

1. Take a consistent database dump (`mysqldump --single-transaction
   --routines --events ...`, or the panel backup) and copy `public/uploads/`
   at the same moment — the pair is your consistency point. Note the app
   version (`/api/health`) and keep the env recovery kit (especially
   `APP_SECRET`) with it, encrypted and off the hosting account.
2. Restore the dump into a **scratch database** (never over the live one),
   point a throwaway copy of the app at it with the same env values, and
   start it.
3. Verify: `/api/health` shows `database: ok` and the expected version,
   admin sign-in works, a known order/product is present, uploaded images
   load, and stored secrets still decrypt (EcoMate/SMTP settings open
   without error). Then delete the scratch copy.
4. Schedule the real thing: daily database + uploads, keep at least 7 daily
   + 4 weekly copies, one copy off the hosting account, archives encrypted.
   CSV exports are reporting extracts, **not** a backup (see Migrations).

## Verify after updating

- [ ] Storefront homepage, a category page and a product page load; images show.
- [ ] Admin sign-in works; dashboard numbers look sane.
- [ ] Place a test order (COD) end to end.
- [ ] If EcoMate-connected: **Admin → EcoMate** checklist is still all ticked,
      and the test order arrives in EcoMate within one cron interval.
- [ ] `GET /api/health` shows the new `version`, `database: ok`, a recent
      `lastCronAt`, and no growing outbox `pending`/`dead` counts or warnings.
- [ ] Outbox cron still runs (webhook log shows recent activity; no growing
      failed count).
- [ ] Theme/branding still correct (colour, logo, favicon, image ratio).

## Rollback

If the new version misbehaves:

1. Stop the app.
2. Restore the previous code/bundle (or point the Node app back to the old
   folder).
3. If migrations ran and the old version cannot work with the new schema,
   restore the database backup taken before the update. Note: orders placed
   after the backup would be lost by a restore — export them first
   (**Admin → Reports → Export orders CSV**) if the store traded in between.
4. Restore `public/uploads/` if it was disturbed.
5. Restart and re-verify with the checklist above.

Because of this, the safest pattern on shared hosting is: upload each release
to a **new folder**, switch the Node app to it (migrations auto-apply on
first request), verify,
and keep the previous folder until you are confident. Delete old folders only
after the new version has run cleanly for a while.

## Keeping customisations update-safe

- Prefer admin settings over code changes where possible (theme, delivery,
  payments, content).
- Keep code changes inside the theme layer (`src/theme/`,
  `src/components/storefront/`, `src/components/ui/`, storefront pages).
  Changes in `src/commerce/`, `src/bridge/` or `src/server/` are the most
  likely to conflict with upstream updates and to break EcoMate sync.
- Never edit migration files that have already been applied to a live
  database; schema changes belong in new migrations.

## If a migration fails half-way

Migrations run automatically on first request after an update, under a
database advisory lock so two app processes never migrate at once. MySQL
DDL commits statement-by-statement, so a failure (power loss, disk full,
killed process) can leave a migration half-applied; the store then shows
a "database migration failed" screen instead of running on a broken schema.

Repair, in order of preference:

1. **Fix the cause and reload.** Permission/disk/connection failures are
   the common case; once fixed, reloading retries the migration. Some
   migrations are written to be safely re-runnable.
2. **Restore the pre-update database backup** (step 2 above), redeploy the
   previous app version, and retry the update in a low-traffic window.
   This is the safe path when the half-applied state is unclear.
3. **Finish it by hand (advanced).** In phpMyAdmin, compare the failing
   migration file in `src/server/db/migrations/` with the live schema
   (`SHOW CREATE TABLE ...`), apply only the statements that have not run
   yet, then insert the migration's row into `__drizzle_migrations` only
   if you are certain every statement applied. When in doubt, use option 2.

Never delete rows from `__drizzle_migrations` to "force" a re-run of a
migration whose statements partially applied — that is how schemas wedge.
