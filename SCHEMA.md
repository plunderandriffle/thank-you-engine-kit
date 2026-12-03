# SCHEMA — Thank You Engine (a map of the shipped SQL)

The real DDL ships as files in `source/drizzle/` — **14 migrations, 0001–0014** — and the table definitions in `source/server/src/schema.ts`. This file is only a map of those files (table → file → purpose); it is never the schema itself. **No data travels with this kit** — a rebuild creates the tables empty and they fill from the new owner's own work.

## Migration map

| File | Creates | Alters | Purpose |
|---|---|---|---|
| `source/drizzle/0001_initial.sql` | `entries` | — | 0001 initial |
| `source/drizzle/0002_thank_you_engine_tables.sql` | `profile`, `runs`, `prospects`, `campaigns`, `offers`, `sync_jobs`, `meta`, `history` | — | > statement-breakpoint |
| `source/drizzle/0003_autopilot_standing_brief.sql` | — | — | > statement-breakpoint |
| `source/drizzle/0004_send_split_customers_batches_setup.sql` | — | — | > statement-breakpoint |
| `source/drizzle/0005_custom_art_artworks.sql` | — | — | > statement-breakpoint |
| `source/drizzle/0006_artwork_mailer_type.sql` | — | — | 0006 artwork mailer type |
| `source/drizzle/0007_artwork_public_url.sql` | — | — | 0007 artwork public url |
| `source/drizzle/0008_lead_videos_table.sql` | — | — | 0008 lead videos table |
| `source/drizzle/0009_customer_source_automation.sql` | — | — | > statement-breakpoint |
| `source/drizzle/0010_add_saved_brand_to_profile.sql` | — | — | > statement-breakpoint |
| `source/drizzle/0011_add_art_publish_opt_in_to_profile.sql` | — | — | 0011 add art publish opt in to profile |
| `source/drizzle/0012_add_referrer_context_to_profile.sql` | — | — | > statement-breakpoint |
| `source/drizzle/0013_gateway_bridge_member_partitions.sql` | — | — | > statement-breakpoint |
| `source/drizzle/0014_prospect_email_channel.sql` | — | — | > statement-breakpoint |

## Tables (19 in `source/server/src/schema.ts`)

| Drizzle export | Table |
|---|---|
| `profile` | `profile` |
| `runs` | `runs` |
| `prospects` | `prospects` |
| `campaigns` | `campaigns` |
| `offers` | `offers` |
| `syncJobs` | `sync_jobs` |
| `autopilot` | `autopilot` |
| `customers` | `customers` |
| `importJobs` | `import_jobs` |
| `sendBatches` | `send_batches` |
| `setup` | `setup` |
| `artworks` | `artworks` |
| `leadVideos` | `lead_videos` |
| `meta` | `meta` |
| `bridgeCalls` | `bridge_calls` |
| `gatewayMemberBoards` | `gateway_member_boards` |
| `gatewayCustomers` | `gateway_customers` |
| `gatewaySendBatches` | `gateway_send_batches` |
| `history` | `history` |

Notes a builder needs:

- `profile` and `setup` and `autopilot` are single-row tables (id=1). The raw thanks.io key is NEVER stored — the registered connector holds it; `profile` stores connection display state + masked hint only. Timestamps are epoch-ms unless the DDL says otherwise.
- 0011 adds the profile's art-publish opt-in; 0012 adds the profile's referrer-context fields (the referral-chain snapshot: referrer name/ref/source/recorded-at). Both are in the map above and in the shipped DDL — earlier kit versions' SCHEMA omitted them; that drift is closed.
- `campaigns` is legacy prospect-mail history (read-only): postal mail to prospects is RETIRED and the legacy actions hard-refuse new sends. Outbound to prospects is DM + email (AGENT.md §1); Send batches (`send_batches`) are the live mail lane, to the member's OWN customers.
- `offers` carries offer IDENTITIES only (step, name, why); a legacy `link` column exists and sync write-backs store `""` in it — nothing reads it. Resolved links live only in `meta`, transient and single-use.

## The prospects table — per-channel draft fields (0014)

Migration `0014_prospect_email_channel.sql` (the A2 two-channel split) ships verbatim:

```sql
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
```

So each prospect carries, per channel: the DM draft (`draft_body` / legacy `draft_subject` label) with `dm_stage` + `dm_receipt`, and the email draft (`email_subject`, `email_body`) with `email_stage` + `email_receipt`. Approval is per prospect per channel (`setProspectStage` with `channel`); approving the email channel requires a published email on file. Full prospects column list in the shipped `schema.ts`: `id`, `runId`, `name`, `businessType`, `city`, `website`, `email`, `phone`, `address`, `sourceName`, `sourceUrl`, `fitNotes`, `fitScore`, `stage`, `draftSubject`, `draftBody`, `cardMessage`, `emailSubject`, `emailBody`, `dmStage`, `emailStage`, `dmReceipt`, `emailReceipt`, `offerId`, `campaignId`, `seoStatus`, `seoScore`, `seoGrade`, `seoFindings`, `seoTopGap`, `seoGapScore`, `seoAuditedAt`, `seoCreditStatus`, `seoError`, `createdAt`, `updatedAt`.

The mail-format catalog and the fixed offer-door identities are code constants, not seed data — see CATALOGS.md.
