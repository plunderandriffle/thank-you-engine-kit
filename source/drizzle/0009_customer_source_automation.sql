ALTER TABLE `setup` ADD COLUMN `customer_source` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `setup` ADD COLUMN `automation_enabled` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `setup` ADD COLUMN `automation_source` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `setup` ADD COLUMN `last_customer_pull_at` text DEFAULT '' NOT NULL;
