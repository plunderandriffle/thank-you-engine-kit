ALTER TABLE `profile` ADD COLUMN `referrer_ref` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `profile` ADD COLUMN `referrer_name` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `profile` ADD COLUMN `referrer_source` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `profile` ADD COLUMN `referrer_recorded_at` text DEFAULT '' NOT NULL;
