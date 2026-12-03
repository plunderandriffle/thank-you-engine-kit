# SCHEMA — Thank You Engine (structure only)

The Space's data model, as structure. **No data travels with this kit** —
no rows, no customers, no prospects, no history from the original
install. A rebuild creates these tables empty (Drizzle/SQLite, one
`app.db` per install) and they fill from the new owner's own work.

Migrations in the original run 0001–0010 in order; a rebuild reproduces
the same end state. Timestamps are epoch-ms unless noted.

| Table | Shape (columns that matter) | Notes |
|---|---|---|
| `profile` | single row (id=1): thanks.io connection DISPLAY state (`thanks_status`, `thanks_api_key_masked`, `thanks_account_name`, `thanks_plan`, `thanks_testing_mode`, `thanks_error`), default picks (`default_mail_format`, `default_offer_id`), Send QR pick (`qr_pick` none/website/review + the member's own `qr_link`), **saved brand** (`brand_name`, `brand_website`, `brand_signoff`) | The raw thanks.io key is NEVER stored here — the registered connector holds it; the Space stores status + masked hint only. Saved brand is structured fields, saved once, read back as proof. |
| `setup` | single row (id=1): `format_picked`, `first_send_done`, `pay_forward_queued`, art pick (`art_route`, `artwork_id`), Add-Customers chat state (`customer_source`, `automation_enabled`, `automation_source`, `last_customer_pull_at`) | The Send setup's current step is DERIVED from real state, not stored — resumable after any reload. |
| `customers` | the member's OWN customers: name, address/city/state/zip, `source_label`, `facts`, optional real `home_photo_url`, `status` (ready / missing_address), `skipped`, drafted `note`, `sent_order_id`, `sent_at` | Never prospected, never typed one by one. A customer with a sent order is never auto-sent twice. |
| `import_jobs` | kind (upload / paste / pull), `source_label`, payload, status (queued/running/done/failed), reason, attempts | Instant dispatch; executor backstop re-dispatches stuck jobs (max 3). |
| `send_batches` | a picked set of ready customers: format, QR snapshot, customer ids, art snapshot (`art_route`, `image_template_id`), status (draft/previewed/sent/failed), preview total/detail/at + proof URLs + preview fingerprint, order ids, order status, scans, failure reason | Two-tap gate state lives here: a stale fingerprint refuses the send tap. |
| `artworks` | one row per art job: `route` (studio / home / street_view), status (drawing/rendering/publishing/ready/failed/refused), design + template ids, preview/source/render URLs, QA verdict + detail, attempts, failure reason | Failures keep their reason and stay visible — never auto-cleared. |
| `runs` | one prospecting run per one-input submission: query, source (manual/autopilot), status, reason, attempts | Dispatched in the same call as the submission. |
| `prospects` | found businesses: name, type, city, website, public contact fields (only when published on a page actually read), source name + URL, fit notes/score, board stage, draft fields, `offer_id`, campaign id, SEO audit state (status, score, grade, tier-stamped findings, top gap, credit status) | Stores ONLY facts read on a public page, each with its source. Deduped on normalized name + city. |
| `campaigns` | legacy prospect-mail campaigns (read-only history): `offer_id`, mail fields (format, preview total/detail/at, proof URLs, order id, provider), status, scans, failure reason | Mail-to-prospects is RETIRED — outbound is DM-only. New campaigns are not created; Send batches are the live mail lane. `offer_link` exists as a legacy column and is never written or read (IDs only since the 2026-12-03 strip). |
| `offers` | offer IDENTITIES synced from the member's P&R record: `step`, `name`, `why` (+ a legacy `link` column that sync write-backs now store as `""` and nothing reads) | IDs only. The member's actual links never leave Affiliate Manager / their P&R record except as a transient, single-use resolve held in `meta`. |
| `sync_jobs` | the queue behind offers sync + promotion resolution: kind (pull / resolve), step, payload, status (queued/done/failed), reason | The member's Muse drains it through the P&R MCP and writes back. |
| `autopilot` | single row (id=1): the member's standing prospecting brief — enabled (ships OFF), business types, towns, batch size, cadence, auto-draft, rotation index, last/next sweep stamps, consecutive failures, per-sweep audit cap | The member's own standing approval, set once. Autopilot finds and drafts only — never previews, sends, or spends. |
| `lead_videos` | Find Leads personalized videos: prospect id, status (scripting/ready/approved/sent/failed), opening line, the ONE on-screen fact line + its source (lead/audit), script, reason, attempts | The fact is picked in code from stored data; the opening line must speak the business's name in the first three seconds (checked in code at write-back). |
| `meta` | key/value: resolved promotion links (transient, single-use, never rendered), last-synced stamps | The only place a resolved link exists server-side, and only for the order that needs it. |
| `history` | kind + text + timestamp, append-only | Every run, draft, preview, send and failure lands here with its reason. Never auto-cleared. |

**Public seed:** none. The Space ships with empty tables and honest
empty states; the mail-format catalog and the fixed offer-door
identities are code constants in the build (see BUILD-PROMPT), not
seed data.
