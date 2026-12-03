ALTER TABLE `customers` ADD COLUMN `home_photo_url` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `setup` ADD COLUMN `art_route` text DEFAULT 'simple' NOT NULL;
--> statement-breakpoint
ALTER TABLE `setup` ADD COLUMN `artwork_id` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `send_batches` ADD COLUMN `art_route` text DEFAULT 'simple' NOT NULL;
--> statement-breakpoint
ALTER TABLE `send_batches` ADD COLUMN `image_template_id` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE `artworks` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `customer_id` integer DEFAULT 0 NOT NULL,
  `route` text DEFAULT 'studio' NOT NULL,
  `status` text DEFAULT 'drawing' NOT NULL,
  `prompt` text DEFAULT '' NOT NULL,
  `style` text DEFAULT '' NOT NULL,
  `design_id` integer DEFAULT 0 NOT NULL,
  `design_status` text DEFAULT '' NOT NULL,
  `preview_url` text DEFAULT '' NOT NULL,
  `image_template_id` integer DEFAULT 0 NOT NULL,
  `source_photo_url` text DEFAULT '' NOT NULL,
  `render_blob_key` text DEFAULT '' NOT NULL,
  `render_url` text DEFAULT '' NOT NULL,
  `qa_verdict` text DEFAULT '' NOT NULL,
  `qa_detail` text DEFAULT '' NOT NULL,
  `inspection` text DEFAULT '' NOT NULL,
  `qr_note` text DEFAULT '' NOT NULL,
  `attempts` integer DEFAULT 1 NOT NULL,
  `failure_reason` text DEFAULT '' NOT NULL,
  `created_at` integer DEFAULT 0 NOT NULL,
  `updated_at` integer DEFAULT 0 NOT NULL
);
