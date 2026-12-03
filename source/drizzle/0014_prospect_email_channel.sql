ALTER TABLE `prospects` ADD COLUMN `email_subject` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `email_body` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `dm_stage` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `email_stage` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `dm_receipt` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `email_receipt` text DEFAULT '' NOT NULL;
