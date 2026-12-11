-- Phase 3 security/ops: admin audit log (who did what). MariaDB-safe,
-- utf8mb4 pinned explicitly (MariaDB default can be latin1).
CREATE TABLE IF NOT EXISTS `admin_audit_log` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `actor_id` varchar(36),
  `actor_email` varchar(255),
  `actor_role` varchar(32),
  `action` varchar(64) NOT NULL,
  `target` varchar(255),
  `detail` text,
  `ip_address` varchar(64),
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `admin_audit_created_idx` (`created_at`),
  KEY `admin_audit_actor_idx` (`actor_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
