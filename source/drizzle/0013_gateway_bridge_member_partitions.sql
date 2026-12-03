CREATE TABLE `bridge_calls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`action` text NOT NULL,
	`viewer_source` text NOT NULL,
	`viewer_id` text NOT NULL,
	`job_id` integer,
	`ok` integer DEFAULT true NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `gateway_member_boards` (
	`member_id` text PRIMARY KEY NOT NULL,
	`thanks_status` text DEFAULT 'not_connected' NOT NULL,
	`thanks_account_name` text DEFAULT '' NOT NULL,
	`thanks_plan` text DEFAULT '' NOT NULL,
	`thanks_testing_mode` integer DEFAULT 0 NOT NULL,
	`trial_balance` text DEFAULT '' NOT NULL,
	`format_picked` integer DEFAULT 0 NOT NULL,
	`first_send_done` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `gateway_customers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`member_id` text NOT NULL,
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
CREATE INDEX `gateway_customers_member_idx` ON `gateway_customers` (`member_id`);
--> statement-breakpoint
CREATE TABLE `gateway_send_batches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`member_id` text NOT NULL,
	`name` text NOT NULL,
	`mail_format` text DEFAULT 'postcard_6x9' NOT NULL,
	`customer_ids` text DEFAULT '[]' NOT NULL,
	`recipient_count` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `gateway_send_batches_member_idx` ON `gateway_send_batches` (`member_id`);
