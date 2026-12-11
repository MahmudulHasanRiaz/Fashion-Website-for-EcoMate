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
   mysqldump -u <user> -p <database> > backup-$(date +%F).sql
   ```
3. **Back up uploads.** If you use local storage, copy `public/uploads/`
   (and `public/demo/` if still present). If you use R2/S3 storage, your media
   is already outside the app folder — still confirm the bucket is intact.
4. **Back up your configuration:** environment variables (hosting panel values
   or `.env.local`) and any files you changed (theme customisations). Note
   your current version so you can roll back.
5. Pick a low-traffic time. The store is briefly unavailable during restart;
   orders cannot be placed while the app is down, but no data is lost.

> Keep `APP_SECRET` unchanged across updates. It encrypts secrets stored in
> the database (bridge key, webhook secret, R2/SMTP credentials); changing it
> makes those values unreadable and you would have to re-enter/regenerate them.

## Update steps

### Shared hosting (standalone bundle)

1. Build the new version on your computer or CI:
   ```bash
   npm install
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
4. Run database migrations against the production database:
   ```bash
   npm run db:migrate:prod
   ```
   (from a repo checkout with `DATABASE_URL` set — via the panel terminal/SSH,
   or remotely if your host allows remote MySQL).
5. Restart the Node.js app in the hosting panel.
6. Verify (checklist below).

### VPS / build on server

```bash
git pull                 # or unpack the new release over the old code
npm install
npm run build
npm run db:migrate:prod
# restart the process, e.g.:
sudo systemctl restart fashion-store
# or: pm2 restart fashion-store
```

If you run the standalone server, re-copy `public/` and `.next/static/` next
to `server.js` after each build (again, preserving `public/uploads/`).

### Migrations

- Migrations are Drizzle SQL files in `src/server/db/migrations/`, applied in
  order by `npm run db:migrate:prod`. Already-applied migrations are skipped, so
  running it when nothing changed is harmless.
- Always migrate **before** starting the new version, and always after taking
  the database backup. Migrations are forward-only — there is no automatic
  "down" migration, which is why the backup matters.
- If a migration fails, do not start the new version. Restore the database
  backup, put the old code back, restart, and investigate the error first.

## Verify after updating

- [ ] Storefront homepage, a category page and a product page load; images show.
- [ ] Admin sign-in works; dashboard numbers look sane.
- [ ] Place a test order (COD) end to end.
- [ ] If EcoMate-connected: **Admin → EcoMate** checklist is still all ticked,
      and the test order arrives in EcoMate within one cron interval.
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
to a **new folder**, migrate, switch the Node app to the new folder, verify,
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
