// Drizzle schema for the Thank You Engine.
//
// Mirrors the Factory's campaign mail fields (mailFormat, mailPreviewTotal,
// mailPreviewDetail, mailPreviewAt, mailOrderId, mailProvider) and the
// Outreach Bot's prospect/draft split. Pending jobs (runs, sync jobs,
// campaigns) persist server-side, stay visible across reloads, and keep a
// history with failure reasons — they never auto-clear.

import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Single-row member profile (id = 1): thanks.io connection DISPLAY state in
// the Factory shape (status + masked hint only — the raw key is held by the
// registered thanks.io connector, never stored in this Space), plus the
// member's default picks (format + offer), which are picks, never forms.
export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  thanksStatus: text("thanks_status").notNull().default("not_connected"),
  thanksApiKeyMasked: text("thanks_api_key_masked").notNull().default(""),
  thanksAccountName: text("thanks_account_name").notNull().default(""),
  thanksPlan: text("thanks_plan").notNull().default(""),
  thanksTestingMode: integer("thanks_testing_mode").notNull().default(0),
  thanksError: text("thanks_error").notNull().default(""),
  defaultMailFormat: text("default_mail_format").notNull().default("postcard_6x9"),
  defaultOfferId: text("default_offer_id").notNull().default("thanks_signup"),
  // Send-side QR pick (member-owned, NEVER an offer link): none | website |
  // review, plus the member's own link entered once in setup.
  qrPick: text("qr_pick").notNull().default("none"),
  qrLink: text("qr_link").notNull().default(""),
  // The member's SAVED BRAND (Dave, 2026-12-03): saved ONCE as structured
  // fields — business name, website (Studio pulls logo/colours from it),
  // sign-off name. The "Our brand" Studio chip and the note sign-offs read
  // these automatically; the member never re-pastes their website. Empty
  // strings = no brand saved yet (the board says so plainly).
  brandName: text("brand_name").notNull().default(""),
  brandWebsite: text("brand_website").notNull().default(""),
  brandSignoff: text("brand_signoff").notNull().default(""),
  // Public-publishing opt-in for route-2 card art (audit correction,
  // 2026-12-03): a QA-passed home painting reaches thanks.io only via a
  // public here.now page (~24h, anyone with the address can view it).
  // That publication happens ONLY when the member has explicitly turned
  // this on — default 0 (OFF); paintings wait, stored in the Space,
  // until the member opts in.
  artPublishOptIn: integer("art_publish_opt_in").notNull().default(0),
  // REFERRER CONTEXT (referral-chain rethink, Dave 2026-12-03): who
  // referred THIS member — the inviter's identity captured when the
  // member arrives via a gift invite / bridge-code prompt. The member's
  // Muse registers it ONCE via recordReferrer (the gift code or
  // referrer ref from their arrival); it is a SNAPSHOT — first record
  // wins, never overwritten, never re-derived. The thanks.io signup
  // door resolves against THIS inviter's record, not the member's own.
  // Empty strings = no referrer recorded (the admin default applies).
  referrerRef: text("referrer_ref").notNull().default(""),
  referrerName: text("referrer_name").notNull().default(""),
  referrerSource: text("referrer_source").notNull().default(""), // gift_invite | bridge_code | ref_link
  referrerRecordedAt: text("referrer_recorded_at").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// One prospecting run per submission of the ONE input. Dispatched instantly
// via spawnTask in the same call; the executor cron is backstop only.
// Autopilot sweeps create runs too, marked source = "autopilot".
export const runs = sqliteTable("runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  query: text("query").notNull(),
  source: text("source").notNull().default("manual"),
  status: text("status", {
    enum: ["running", "done", "failed"],
  })
    .notNull()
    .default("running"),
  reason: text("reason").notNull().default(""),
  attempts: integer("attempts").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const prospects = sqliteTable("prospects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  runId: integer("run_id").notNull().default(0),
  name: text("name").notNull(),
  businessType: text("business_type").notNull().default(""),
  city: text("city").notNull().default(""),
  website: text("website").notNull().default(""),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  address: text("address").notNull().default(""),
  sourceName: text("source_name").notNull().default(""),
  sourceUrl: text("source_url").notNull().default(""),
  fitNotes: text("fit_notes").notNull().default(""),
  fitScore: integer("fit_score").notNull().default(0),
  // Board column: prospect | drafting | ready | approved | previewed | sent | replied | not_a_fit
  stage: text("stage").notNull().default("prospect"),
  draftSubject: text("draft_subject").notNull().default(""),
  draftBody: text("draft_body").notNull().default(""),
  cardMessage: text("card_message").notNull().default(""),
  // Outreach channels (Dave, 2026-12-03 — DM + email, per-channel
  // approval): draftBody above is the DM opener; the email draft lives
  // here. dmStage/emailStage track each channel's own approval state
  // ("" | ready | approved | not_a_fit | replied); the receipts record
  // how/when an approved send went out through the member's own
  // channels (the Space itself never sends either channel).
  emailSubject: text("email_subject").notNull().default(""),
  emailBody: text("email_body").notNull().default(""),
  dmStage: text("dm_stage").notNull().default(""),
  emailStage: text("email_stage").notNull().default(""),
  dmReceipt: text("dm_receipt").notNull().default(""),
  emailReceipt: text("email_receipt").notNull().default(""),
  offerId: text("offer_id").notNull().default(""),
  campaignId: integer("campaign_id").notNull().default(0),
  // SEO-gap audit state (Autopilot sweeps only; manual runs leave these
  // empty). Filled by the saveSeoAudit write-back from the house seo-gaps
  // scanner run by the member's Muse — the SAME engine as SEO Audit
  // Stage, never a second one. seoScore -1 = not audited. Findings are
  // stored with their honesty tier stamped IN CODE from the scanner's
  // code (retest_contract.py tier map): live_confirmed | replay_stable.
  seoStatus: text("seo_status").notNull().default(""), // "" | queued | audited | failed | no_website
  seoScore: integer("seo_score").notNull().default(-1),
  seoGrade: text("seo_grade").notNull().default(""),
  seoFindings: text("seo_findings").notNull().default("[]"),
  seoTopGap: text("seo_top_gap").notNull().default(""),
  seoGapScore: integer("seo_gap_score").notNull().default(0),
  seoAuditedAt: text("seo_audited_at").notNull().default(""),
  seoCreditStatus: text("seo_credit_status").notNull().default(""), // "" | charged | refunded
  seoError: text("seo_error").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const campaigns = sqliteTable("campaigns", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  offerId: text("offer_id").notNull().default("thanks_signup"),
  // Legacy column (2026-12-03 strip): campaigns carry offer_id only.
  // Nothing writes or reads this anymore — the QR target is resolved
  // transiently at preview/send via Affiliate Manager (meta-held).
  offerLink: text("offer_link").notNull().default(""),
  mailFormat: text("mail_format").notNull().default("postcard_6x9"),
  cardMessage: text("card_message").notNull().default(""),
  recipientIds: text("recipient_ids").notNull().default("[]"),
  recipientCount: integer("recipient_count").notNull().default(0),
  // draft | previewed | sent | failed
  status: text("status").notNull().default("draft"),
  mailPreviewTotal: text("mail_preview_total").notNull().default(""),
  mailPreviewDetail: text("mail_preview_detail").notNull().default(""),
  mailPreviewAt: text("mail_preview_at").notNull().default(""),
  mailProofUrls: text("mail_proof_urls").notNull().default("[]"),
  mailOrderId: text("mail_order_id").notNull().default(""),
  mailProvider: text("mail_provider").notNull().default(""),
  orderStatus: text("order_status").notNull().default(""),
  scans: integer("scans").notNull().default(0),
  failureReason: text("failure_reason").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Offer IDENTITIES pulled from the member's own P&R record via
// list_my_offers (Affiliate Manager pattern). IDs only (2026-12-03
// strip): the `link` column is legacy — new sync write-backs store ""
// in it and nothing reads it; the member's actual link never leaves
// Affiliate Manager / their P&R record except as a transient,
// single-use resolve held in meta (see completeResolveJob).
export const offers = sqliteTable("offers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  step: text("step").notNull(),
  name: text("name").notNull(),
  why: text("why").notNull().default(""),
  link: text("link").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// The Affiliate Manager sync-job queue (pull only in this Space).
export const syncJobs = sqliteTable("sync_jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull().default("pull"),
  step: text("step"),
  payload: text("payload"),
  status: text("status", { enum: ["queued", "done", "failed"] })
    .notNull()
    .default("queued"),
  reason: text("reason"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Single-row Autopilot standing brief (id = 1). The member sets it ONCE:
// business types + towns (rotated through as type×town combos), a per-sweep
// batch cap, a cadence, and auto-draft on/off. `enabled` ships 0 (OFF) —
// the member flips it on per their own standing approval. Sweep times are
// stored as epoch ms (0 = never / not scheduled). Autopilot NEVER previews,
// sends, or spends — it only finds prospects and drafts them to Ready.
export const autopilot = sqliteTable("autopilot", {
  id: integer("id").primaryKey(),
  enabled: integer("enabled").notNull().default(0),
  businessTypes: text("business_types").notNull().default("[]"),
  towns: text("towns").notNull().default("[]"),
  batchSize: integer("batch_size").notNull().default(8),
  cadence: text("cadence").notNull().default("daily"),
  autoDraft: integer("auto_draft").notNull().default(1),
  rotationIndex: integer("rotation_index").notNull().default(0),
  lastSweepAt: integer("last_sweep_at").notNull().default(0),
  lastSweepFound: integer("last_sweep_found").notNull().default(0),
  lastSweepQuery: text("last_sweep_query").notNull().default(""),
  nextSweepAt: integer("next_sweep_at").notNull().default(0),
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),
  // Full seo-gaps audits per sweep cap (default 5) — each audit is a P&R
  // call on the member's existing BYOK key at the standing 1-credit rate,
  // so a sweep's credit cost is bounded by this number and shown on the board.
  auditCap: integer("audit_cap").notNull().default(5),
  updatedAt: integer("updated_at").notNull().default(0),
});

// SEND side — the member's OWN customers, from the member's own source
// (CSV upload, paste, or a pull by the member's own Muse). Never typed
// one by one, never prospected. status: ready (street address on file) |
// missing_address (listed, left out of sends — never looked up for pay).
// note = the drafted personal thank-you (step 4). A customer with a
// sent_order_id is never auto-sent twice.
export const customers = sqliteTable("customers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  address: text("address").notNull().default(""),
  city: text("city").notNull().default(""),
  state: text("state").notNull().default(""),
  zip: text("zip").notNull().default(""),
  sourceLabel: text("source_label").notNull().default(""),
  facts: text("facts").notNull().default(""),
  // Optional REAL photo of the customer's home (on file / uploaded /
  // pulled with their list). The new-home art route renders ONLY from a
  // real photo like this — never an invented house.
  homePhotoUrl: text("home_photo_url").notNull().default(""),
  status: text("status").notNull().default("ready"),
  skipped: integer("skipped").notNull().default(0),
  note: text("note").notNull().default(""),
  sentOrderId: text("sent_order_id").notNull().default(""),
  sentAt: text("sent_at").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Send-setup import jobs: upload | paste | pull. Dispatched instantly via
// spawnTask in the same call as the tap; the executor backstop re-dispatches
// stuck jobs (bounded, logged). The member's Muse cleans/maps and writes
// customers back via saveCustomers — the Space never parses addresses itself.
export const importJobs = sqliteTable("import_jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull().default("upload"),
  sourceLabel: text("source_label").notNull().default(""),
  payload: text("payload").notNull().default(""),
  status: text("status", { enum: ["queued", "running", "done", "failed"] })
    .notNull()
    .default("queued"),
  reason: text("reason"),
  attempts: integer("attempts").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Send batches: a picked set of ready customers mailed through the member's
// own thanks.io account — one order per customer (each carries their own
// personal note). Same two-tap gate as campaigns: Preview (proofs + exact
// total, summed from per-customer preview-order totals) then Send.
export const sendBatches = sqliteTable("send_batches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  mailFormat: text("mail_format").notNull().default("postcard_6x9"),
  qrPick: text("qr_pick").notNull().default("none"),
  qrUrl: text("qr_url").notNull().default(""),
  customerIds: text("customer_ids").notNull().default("[]"),
  recipientCount: integer("recipient_count").notNull().default(0),
  // The batch's art snapshot: simple | studio (imageTemplateId is the
  // saved Studio template). Per-customer home/street-view artworks
  // override this per card at preview/send time.
  artRoute: text("art_route").notNull().default("simple"),
  imageTemplateId: integer("image_template_id").notNull().default(0),
  // draft | previewed | sent | failed
  status: text("status").notNull().default("draft"),
  previewTotal: text("preview_total").notNull().default(""),
  previewDetail: text("preview_detail").notNull().default(""),
  previewAt: text("preview_at").notNull().default(""),
  proofUrls: text("proof_urls").notNull().default("[]"),
  previewFingerprint: text("preview_fingerprint").notNull().default(""),
  orderIds: text("order_ids").notNull().default("[]"),
  orderStatus: text("order_status").notNull().default(""),
  scans: integer("scans").notNull().default(0),
  failureReason: text("failure_reason").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Single-row Send setup state (id = 1). The current step is DERIVED from
// real state (connection, customers, picks, notes) so the setup is
// resumable at the step left off after any reload; this row only carries
// the flags that aren't derivable: the card pick was made, the first send
// landed, the pay-it-forward door was queued.
export const setup = sqliteTable("setup", {
  id: integer("id").primaryKey(),
  formatPicked: integer("format_picked").notNull().default(0),
  firstSendDone: integer("first_send_done").notNull().default(0),
  payForwardQueued: integer("pay_forward_queued").notNull().default(0),
  // The member's current art pick for Send batches: simple (front_html
  // fallback) | studio (artworkId points at the saved Studio artwork).
  // Per-customer new-home / street-view artworks override it per card.
  artRoute: text("art_route").notNull().default("simple"),
  artworkId: integer("artwork_id").notNull().default(0),
  // Add Customers chat state (Dave, 2026-12-03): where the member's
  // customers live + the closed-deal automation opt-in, written back
  // by the member's Muse (recordCustomerSource). Empty/false until
  // that write-back lands — the board shows "not set up yet".
  customerSource: text("customer_source").notNull().default(""),
  automationEnabled: integer("automation_enabled").notNull().default(0),
  automationSource: text("automation_source").notNull().default(""),
  lastCustomerPullAt: text("last_customer_pull_at").notNull().default(""),
  updatedAt: integer("updated_at").notNull().default(0),
});

// Custom art state (ART-BRIEF): one row per art job. route: studio
// (ThanksAI Studio design, customerId 0 — one front for the batch) |
// home (a render of ONE customer's home from its real photo) |
// street_view (thanks.io's own street-view photo of the customer's
// address, resolved per recipient at preview/send). status: drawing |
// rendering | publishing (QA passed + stored; the executor lane is
// publishing it to a here.now page and saving it as a thanks.io image
// template) | ready | failed | refused. Failures keep their reason and
// stay visible — never auto-cleared.
export const artworks = sqliteTable("artworks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  customerId: integer("customer_id").notNull().default(0),
  route: text("route").notNull().default("studio"),
  status: text("status").notNull().default("drawing"),
  prompt: text("prompt").notNull().default(""),
  style: text("style").notNull().default(""),
  designId: integer("design_id").notNull().default(0),
  designStatus: text("design_status").notNull().default(""),
  // The thanks.io mailer type the design was drawn for (Studio artworks).
  // Letter types (letter / windowlessletter) save a MESSAGE template only
  // at thanks.io — they can never carry a Studio front, so the Space
  // refuses them for Studio art instead of offering a dead "Use this art".
  mailerType: text("mailer_type").notNull().default(""),
  previewUrl: text("preview_url").notNull().default(""),
  imageTemplateId: integer("image_template_id").notNull().default(0),
  sourcePhotoUrl: text("source_photo_url").notNull().default(""),
  renderBlobKey: text("render_blob_key").notNull().default(""),
  renderUrl: text("render_url").notNull().default(""),
  // The DIRECT image URL of the painting on its here.now page — the
  // public address thanks.io fetched when it created the image
  // template. The page expires in ~24h; nothing downstream reads this
  // URL after the template exists (thanks.io stores its own copy).
  publicUrl: text("public_url").notNull().default(""),
  qaVerdict: text("qa_verdict").notNull().default(""),
  qaDetail: text("qa_detail").notNull().default(""),
  inspection: text("inspection").notNull().default(""),
  qrNote: text("qr_note").notNull().default(""),
  attempts: integer("attempts").notNull().default(1),
  failureReason: text("failure_reason").notNull().default(""),
  createdAt: integer("created_at").notNull().default(0),
  updatedAt: integer("updated_at").notNull().default(0),
});

// FIND LEADS — the Super Muse personalized-video flow (BRIDGE-PLAN /
// SPEC §7.3: the video flow lives in Find Leads). One row per video
// scripted for one prospect. The script's opening line speaks the
// business's name in the first three seconds; `factLine` is the ONE real
// fact from the prospect's lead/audit data shown on screen — computed in
// code from stored data at creation, never invented by the scripting
// agent. status: scripting | ready | approved | sent | failed. Approved
// is the member's tap; sent means the member confirms they sent it by DM
// (DM-only outbound — this Space never sends a DM itself). Failures keep
// their reason and stay visible — never auto-cleared.
export const leadVideos = sqliteTable("lead_videos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  prospectId: integer("prospect_id").notNull().default(0),
  status: text("status").notNull().default("scripting"),
  openingLine: text("opening_line").notNull().default(""),
  factLine: text("fact_line").notNull().default(""),
  factSource: text("fact_source").notNull().default("lead"), // audit | lead
  script: text("script").notNull().default(""),
  reason: text("reason").notNull().default(""),
  attempts: integer("attempts").notNull().default(1),
  createdAt: integer("created_at").notNull().default(0),
  updatedAt: integer("updated_at").notNull().default(0),
});

export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// Audit log for the P&R MCP Spaces gateway bridge (gateway* actions).
// One row per bridge call: which authenticated viewer identity called,
// which job (if any) it touched, and whether it succeeded. The bridge
// token itself is never logged — only that auth passed.
export const bridgeCalls = sqliteTable("bridge_calls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  action: text("action").notNull(),
  viewerSource: text("viewer_source").notNull(),
  viewerId: text("viewer_id").notNull(),
  jobId: integer("job_id"),
  ok: integer("ok", { mode: "boolean" }).notNull().default(true),
  detail: text("detail").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// GATEWAY BRIDGE — per-member board partitions (v2, Dave 2026-12-03).
// The P&R Spaces gateway serves MANY members through this one Space:
// each gateway call asserts the CALLING member's gateway memberId, and
// that member's board lives in these partition tables, keyed by
// member_id — never the owner's single-tenant rows above. The owner's
// own board stays exactly where it always was (profile / setup /
// customers / send_batches); gateway memberIds listed in the
// gateway_owner_member_ids meta resolve to that owner partition.
// A member partition is created lazily on first read and honestly
// starts not_connected with no customers.
export const gatewayMemberBoards = sqliteTable("gateway_member_boards", {
  memberId: text("member_id").primaryKey(),
  thanksStatus: text("thanks_status").notNull().default("not_connected"),
  thanksAccountName: text("thanks_account_name").notNull().default(""),
  thanksPlan: text("thanks_plan").notNull().default(""),
  thanksTestingMode: integer("thanks_testing_mode").notNull().default(0),
  trialBalance: text("trial_balance").notNull().default(""),
  formatPicked: integer("format_picked").notNull().default(0),
  firstSendDone: integer("first_send_done").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// A gateway member's OWN customers — the Send slice of the customers
// table (no home_photo_url, no artworks: out of scope for the gateway
// actions). status: ready | missing_address, same semantics as the
// owner partition. A customer with a sent_order_id is never auto-sent
// twice.
export const gatewayCustomers = sqliteTable(
  "gateway_customers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    memberId: text("member_id").notNull(),
    name: text("name").notNull(),
    address: text("address").notNull().default(""),
    city: text("city").notNull().default(""),
    state: text("state").notNull().default(""),
    zip: text("zip").notNull().default(""),
    sourceLabel: text("source_label").notNull().default(""),
    facts: text("facts").notNull().default(""),
    status: text("status").notNull().default("ready"),
    skipped: integer("skipped").notNull().default(0),
    note: text("note").notNull().default(""),
    sentOrderId: text("sent_order_id").notNull().default(""),
    sentAt: text("sent_at").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("gateway_customers_member_idx").on(t.memberId)],
);

// A gateway member's send batches: a picked set of their own gateway
// customers, created as a DRAFT by gatewayRequestThankYou. The gateway
// never previews or sends — the member reviews, previews and sends in
// the Space behind its own two taps.
export const gatewaySendBatches = sqliteTable(
  "gateway_send_batches",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    memberId: text("member_id").notNull(),
    name: text("name").notNull(),
    mailFormat: text("mail_format").notNull().default("postcard_6x9"),
    customerIds: text("customer_ids").notNull().default("[]"),
    recipientCount: integer("recipient_count").notNull().default(0),
    // draft | previewed | sent | failed
    status: text("status").notNull().default("draft"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("gateway_send_batches_member_idx").on(t.memberId)],
);

// Kept history: every run, draft, preview, send and failure lands here with
// its reason. Never auto-cleared.
export const history = sqliteTable("history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
