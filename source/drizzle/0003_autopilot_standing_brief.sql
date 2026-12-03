ALTER TABLE `runs` ADD COLUMN `source` text DEFAULT 'manual' NOT NULL;
--> statement-breakpoint
CREATE TABLE `autopilot` (
	`id` integer PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT 0 NOT NULL,
	`business_types` text DEFAULT '[]' NOT NULL,
	`towns` text DEFAULT '[]' NOT NULL,
	`batch_size` integer DEFAULT 8 NOT NULL,
	`cadence` text DEFAULT 'daily' NOT NULL,
	`auto_draft` integer DEFAULT 1 NOT NULL,
	`rotation_index` integer DEFAULT 0 NOT NULL,
	`last_sweep_at` integer DEFAULT 0 NOT NULL,
	`last_sweep_found` integer DEFAULT 0 NOT NULL,
	`last_sweep_query` text DEFAULT '' NOT NULL,
	`next_sweep_at` integer DEFAULT 0 NOT NULL,
	`consecutive_failures` integer DEFAULT 0 NOT NULL,
	`audit_cap` integer DEFAULT 5 NOT NULL,
	`updated_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `seo_status` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `seo_score` integer DEFAULT -1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `seo_grade` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `seo_findings` text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `seo_top_gap` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `seo_gap_score` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `seo_audited_at` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `seo_credit_status` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `prospects` ADD COLUMN `seo_error` text DEFAULT '' NOT NULL;
