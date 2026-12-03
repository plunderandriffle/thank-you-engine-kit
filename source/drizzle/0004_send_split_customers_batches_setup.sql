ALTER TABLE `profile` ADD COLUMN `qr_pick` text DEFAULT 'none' NOT NULL;
--> statement-breakpoint
ALTER TABLE `profile` ADD COLUMN `qr_link` text DEFAULT '' NOT NULL;
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`state` text DEFAULT '' NOT NULL,
	`zip` text DEFAULT '' NOT NULL,
	`source_label` text DEFAULT '' NOT NULL,
	`facts` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'ready' NOT NULL,
	`skipped` integer DEFAULT 0 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`sent_order_id` text DEFAULT '' NOT NULL,
	`sent_at` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `import_jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text DEFAULT 'upload' NOT NULL,
	`source_label` text DEFAULT '' NOT NULL,
	`payload` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`reason` text,
	`attempts` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `send_batches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`mail_format` text DEFAULT 'postcard_6x9' NOT NULL,
	`qr_pick` text DEFAULT 'none' NOT NULL,
	`qr_url` text DEFAULT '' NOT NULL,
	`customer_ids` text DEFAULT '[]' NOT NULL,
	`recipient_count` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`preview_total` text DEFAULT '' NOT NULL,
	`preview_detail` text DEFAULT '' NOT NULL,
	`preview_at` text DEFAULT '' NOT NULL,
	`proof_urls` text DEFAULT '[]' NOT NULL,
	`preview_fingerprint` text DEFAULT '' NOT NULL,
	`order_ids` text DEFAULT '[]' NOT NULL,
	`order_status` text DEFAULT '' NOT NULL,
	`scans` integer DEFAULT 0 NOT NULL,
	`failure_reason` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `setup` (
	`id` integer PRIMARY KEY NOT NULL,
	`format_picked` integer DEFAULT 0 NOT NULL,
	`first_send_done` integer DEFAULT 0 NOT NULL,
	`pay_forward_queued` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT 0 NOT NULL
);
