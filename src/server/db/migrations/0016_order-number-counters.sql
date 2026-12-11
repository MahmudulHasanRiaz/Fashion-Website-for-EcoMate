-- Daily order-number sequence (261212-0001): one row per Asia/Dhaka day.
CREATE TABLE IF NOT EXISTS `order_number_counters` (
  `day` varchar(6) NOT NULL,
  `seq` int NOT NULL DEFAULT 0,
  PRIMARY KEY (`day`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
