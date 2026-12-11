ALTER TABLE `two_factor` ADD `failed_verification_count` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `two_factor` ADD `locked_until` datetime;