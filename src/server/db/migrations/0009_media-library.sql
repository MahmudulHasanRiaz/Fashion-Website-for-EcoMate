-- Media library: reusable assets for admin Media page + picker.
-- Product `media` rows stay as attachments; `media_assets` is the library
-- record (url/storage key/driver/mime/size/dimensions/alt/uploader).
-- Deleting an asset is blocked in app code while its URL is still
-- referenced (products/categories/blocks/settings/size charts).
-- MariaDB-safe, utf8mb4 pinned explicitly (MariaDB default can be latin1).
CREATE TABLE IF NOT EXISTS `media_assets` (
  `id` varchar(36) NOT NULL,
  `url` text NOT NULL,
  `url_hash` varchar(64) NOT NULL,
  `storage_key` varchar(512),
  `driver` varchar(16) NOT NULL DEFAULT 'local',
  `mime` varchar(128),
  `size_bytes` int,
  `width` int,
  `height` int,
  `alt` varchar(255),
  `original_name` varchar(255),
  `uploaded_by` varchar(36),
  `is_demo` boolean NOT NULL DEFAULT false,
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `media_assets_url_hash_uq` (`url_hash`),
  KEY `media_assets_created_idx` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `size_charts` ADD `image` text;--> statement-breakpoint
-- Backfill library records for already-uploaded files referenced by
-- products/categories/content blocks so they appear in the library and
-- get usage protection. External (non-uploads) URLs are not backfilled.
INSERT IGNORE INTO `media_assets`
  (`id`, `url`, `url_hash`, `storage_key`, `driver`, `alt`, `is_demo`, `created_at`, `updated_at`)
SELECT UUID(), `url`, SHA2(`url`, 256),
  CONCAT('uploads/', SUBSTRING_INDEX(`url`, '/uploads/', -1)),
  IF(`url` LIKE '/uploads/%', 'local', 'r2'),
  MAX(`alt`), MAX(`is_demo`), MIN(`created_at`), NOW()
FROM (
  SELECT `url`, `alt`, `is_demo`, `created_at` FROM `media`
  UNION ALL
  SELECT `image`, NULL, `is_demo`, `created_at` FROM `categories` WHERE `image` IS NOT NULL
  UNION ALL
  SELECT `image`, NULL, `is_demo`, `created_at` FROM `content_blocks` WHERE `image` IS NOT NULL
) AS refs
WHERE `url` LIKE '%/uploads/%'
GROUP BY `url`;
