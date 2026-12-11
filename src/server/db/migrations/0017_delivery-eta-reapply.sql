-- Re-apply 0013_delivery-eta idempotently + retention-prune indexes.
--
-- Why: 0013's journal `when` (1797300000000) was earlier than 0012's
-- (1797600000000). The Drizzle migrator only applies migrations whose
-- `when` is newer than the last applied one, so any DB that applied
-- 0012/0014+ before 0013 existed skipped 0013 forever and is missing
-- delivery_zones.eta_min/eta_max/eta_unit/free_min. The journal `when`
-- is fixed to monotonic order for fresh DBs, and this migration (newest
-- `when`) re-applies the 0013 columns on DBs that skipped it. Every
-- statement is guarded via information_schema + prepared statement
-- (MySQL and MariaDB compatible), so it is a no-op where 0013 ran.
--
-- Snapshot note: meta/0017_snapshot.json also reconciles snapshot drift
-- from hand-written migrations 0007-0016 (their SQL already created the
-- tables/columns/indexes in the DB; only the snapshots lagged). No SQL
-- for that reconciliation is needed or included here.
SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE `delivery_zones` ADD `eta_min` int', 'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'delivery_zones' AND COLUMN_NAME = 'eta_min');--> statement-breakpoint
PREPARE stmt FROM @ddl;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE `delivery_zones` ADD `eta_max` int', 'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'delivery_zones' AND COLUMN_NAME = 'eta_max');--> statement-breakpoint
PREPARE stmt FROM @ddl;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE `delivery_zones` ADD `eta_unit` varchar(8)', 'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'delivery_zones' AND COLUMN_NAME = 'eta_unit');--> statement-breakpoint
PREPARE stmt FROM @ddl;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
SET @ddl := (SELECT IF(COUNT(*) = 0,
  'ALTER TABLE `delivery_zones` ADD `free_min` int NOT NULL DEFAULT 0', 'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'delivery_zones' AND COLUMN_NAME = 'free_min');--> statement-breakpoint
PREPARE stmt FROM @ddl;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
-- Enforce the 0013 definition even if free_min was added by hand as
-- nullable: NULL means "no free-delivery threshold" = 0.
UPDATE `delivery_zones` SET `free_min` = 0 WHERE `free_min` IS NULL;--> statement-breakpoint
ALTER TABLE `delivery_zones` MODIFY `free_min` int NOT NULL DEFAULT 0;--> statement-breakpoint
-- Retention pruning (src/server/retention.ts) deletes by these columns
-- every cron run; they had no index, so each prune scanned the table.
SET @ddl := (SELECT IF(COUNT(*) = 0,
  'CREATE INDEX `session_expires_idx` ON `session` (`expires_at`)', 'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'session' AND INDEX_NAME = 'session_expires_idx');--> statement-breakpoint
PREPARE stmt FROM @ddl;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
SET @ddl := (SELECT IF(COUNT(*) = 0,
  'CREATE INDEX `verification_expires_idx` ON `verification` (`expires_at`)', 'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'verification' AND INDEX_NAME = 'verification_expires_idx');--> statement-breakpoint
PREPARE stmt FROM @ddl;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
SET @ddl := (SELECT IF(COUNT(*) = 0,
  'CREATE INDEX `bridge_deliveries_received_idx` ON `bridge_deliveries` (`received_at`)', 'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bridge_deliveries' AND INDEX_NAME = 'bridge_deliveries_received_idx');--> statement-breakpoint
PREPARE stmt FROM @ddl;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
SET @ddl := (SELECT IF(COUNT(*) = 0,
  'CREATE INDEX `outbox_status_updated_idx` ON `outbox` (`status`, `updated_at`)', 'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'outbox' AND INDEX_NAME = 'outbox_status_updated_idx');--> statement-breakpoint
PREPARE stmt FROM @ddl;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
SET @ddl := (SELECT IF(COUNT(*) = 0,
  'CREATE INDEX `checkout_leads_status_updated_idx` ON `checkout_leads` (`status`, `updated_at`)', 'SELECT 1')
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'checkout_leads' AND INDEX_NAME = 'checkout_leads_status_updated_idx');--> statement-breakpoint
PREPARE stmt FROM @ddl;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;
