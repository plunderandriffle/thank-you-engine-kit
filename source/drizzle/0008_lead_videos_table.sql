CREATE TABLE `lead_videos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`prospect_id` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'scripting' NOT NULL,
	`opening_line` text DEFAULT '' NOT NULL,
	`fact_line` text DEFAULT '' NOT NULL,
	`fact_source` text DEFAULT 'lead' NOT NULL,
	`script` text DEFAULT '' NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`attempts` integer DEFAULT 1 NOT NULL,
	`created_at` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT 0 NOT NULL
);
