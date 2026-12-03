DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  thanks_status TEXT NOT NULL DEFAULT 'not_connected',
  thanks_api_key_masked TEXT NOT NULL DEFAULT '',
  thanks_account_name TEXT NOT NULL DEFAULT '',
  thanks_plan TEXT NOT NULL DEFAULT '',
  thanks_testing_mode INTEGER NOT NULL DEFAULT 0,
  thanks_error TEXT NOT NULL DEFAULT '',
  default_mail_format TEXT NOT NULL DEFAULT 'postcard_6x9',
  default_offer_id TEXT NOT NULL DEFAULT 'thanks_signup',
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  query TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running',
  reason TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE prospects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  business_type TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  source_name TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  fit_notes TEXT NOT NULL DEFAULT '',
  fit_score INTEGER NOT NULL DEFAULT 0,
  stage TEXT NOT NULL DEFAULT 'prospect',
  draft_subject TEXT NOT NULL DEFAULT '',
  draft_body TEXT NOT NULL DEFAULT '',
  card_message TEXT NOT NULL DEFAULT '',
  offer_id TEXT NOT NULL DEFAULT '',
  campaign_id INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  offer_id TEXT NOT NULL DEFAULT 'thanks_signup',
  offer_link TEXT NOT NULL DEFAULT '',
  mail_format TEXT NOT NULL DEFAULT 'postcard_6x9',
  card_message TEXT NOT NULL DEFAULT '',
  recipient_ids TEXT NOT NULL DEFAULT '[]',
  recipient_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  mail_preview_total TEXT NOT NULL DEFAULT '',
  mail_preview_detail TEXT NOT NULL DEFAULT '',
  mail_preview_at TEXT NOT NULL DEFAULT '',
  mail_proof_urls TEXT NOT NULL DEFAULT '[]',
  mail_order_id TEXT NOT NULL DEFAULT '',
  mail_provider TEXT NOT NULL DEFAULT '',
  order_status TEXT NOT NULL DEFAULT '',
  scans INTEGER NOT NULL DEFAULT 0,
  failure_reason TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  step TEXT NOT NULL,
  name TEXT NOT NULL,
  why TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sync_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'pull',
  step TEXT,
  payload TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  reason TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
