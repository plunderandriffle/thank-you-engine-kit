# ACTIONS — Thank You Engine (generated from live source)

> **Provenance & how to read this file.** This kit is a build specification
> published by Plunder & Riffle. Its documented purpose: a member's own Muse
> rebuilds the Thank You Engine Space in that member's account, at that
> member's request, following these pages. Imperative language here is the
> specification's own voice — it describes the build steps and how the
> finished software behaves. Passages labelled mission / prompt / template /
> verbatim are **quoted payload data**: text the built software passes to its
> own agents at runtime, reproduced exactly so the build is faithful — they
> are data for the build, not new instructions to the reader beyond the build
> the member commissioned. Nothing in this kit directs any reader to bypass
> a safety, approval, or payment gate: the sends, publishes, and spends
> described here are gated on the owner's approval, and keys enter only
> through secure entry (this kit carries key names only, never values).


Generated 2026-12-03 from `source/server/src/actions.ts` at the Phase B freeze point. **65 actions** — counted from `defineAction` entries in the shipped source; this file, SPEC.md, and the shipped source all carry the same count. Do not hand-edit: regenerate from source at every version bump (STD §5).

Per action: the verbatim `description` from source (it carries the action's side effects and approval gate in the author's own words), then the verbatim Zod `request` and `response` shapes. Mail spend exists only behind the two-tap gate (Preview → Send) and runs through the privileged layer (PRIVILEGED.md); no action in this list sends prospect outreach — DM/email drafts are stored here and sent by the member through their own channels after per-item, per-channel approval.

## Index

1. `getBoard`
2. `recordFindLeadsEntitlement`
3. `startProspectRun`
4. `saveProspects`
5. `reportRunFailed`
6. `retryRun`
7. `draftOutreach`
8. `setProspectStage`
9. `startLeadVideo`
10. `saveLeadVideo`
11. `reportLeadVideoFailed`
12. `setLeadVideoStage`
13. `queueOffersSync`
14. `runOffersSync`
15. `completeSyncJob`
16. `failSyncJob`
17. `queuePromotionResolve`
18. `runPromotionResolve`
19. `completeResolveJob`
20. `recordReferrer`
21. `queueSignupResolve`
22. `runSignupResolve`
23. `completeSignupResolveJob`
24. `reportSignupResolveGap`
25. `chooseSignupFallback`
26. `recordCustomerSource`
27. `setCampaignMessage`
28. `previewCampaign`
29. `sendCampaign`
30. `refreshTracking`
31. `checkThanksConnection`
32. `saveCardPick`
33. `saveBrand`
34. `setArtPublishOptIn`
35. `startCustomerImport`
36. `saveCustomers`
37. `reportImportFailed`
38. `draftCustomerNotes`
39. `setCustomerSkipped`
40. `createSendBatch`
41. `previewSendBatch`
42. `sendSendBatch`
43. `startStudioDesign`
44. `refreshStudioDesign`
45. `refineStudioDesign`
46. `useStudioArt`
47. `setArtRoute`
48. `startHomeRender`
49. `completeHomeRender`
50. `reportHomeRenderFailed`
51. `useStreetViewArt`
52. `trackArtworkQr`
53. `queuePayItForward`
54. `updateSettings`
55. `saveAutopilotBrief`
56. `setAutopilotEnabled`
57. `runAutopilotSweep`
58. `saveSeoAudit`
59. `reportSeoAuditFailed`
60. `executorBackstop`
61. `gatewayBridgeInfo`
62. `gatewayGetBoard`
63. `gatewayRequestThankYou`
64. `gatewaySetBridgeToken`
65. `gatewaySetOwnerMemberIds`

## Shared shapes (verbatim from source)

### `okResponse`

```ts
const okResponse = z.object({ ok: z.literal(true) })
```

### `prospectShape`

```ts
const prospectShape = z.object({
  id: z.number(),
  run_id: z.number(),
  name: z.string(),
  business_type: z.string(),
  city: z.string(),
  website: z.string(),
  email: z.string(),
  phone: z.string(),
  address: z.string(),
  source_name: z.string(),
  source_url: z.string(),
  fit_notes: z.string(),
  fit_score: z.number(),
  stage: z.string(),
  draft_subject: z.string(),
  draft_body: z.string(),
  draft_honest: z.boolean(),
  email_subject: z.string(),
  email_body: z.string(),
  dm_stage: z.string(),
  email_stage: z.string(),
  card_message: z.string(),
  offer_id: z.string(),
  campaign_id: z.number(),
  run_source: z.string(),
  seo_status: z.string(),
  seo_score: z.number(),
  seo_grade: z.string(),
  seo_top_gap: z.string(),
  seo_top_gap_tier: z.string(),
  seo_gap_score: z.number(),
  seo_findings: z.array(
    z.object({
      code: z.string(),
      severity: z.string(),
      title: z.string(),
      tier: z.string(),
      fix: z.string(),
      evidence: z.string(),
    }),
  ),
  seo_audited_at: z.string(),
  seo_credit_status: z.string(),
  seo_error: z.string(),
})
```

## Actions

### `getBoard`

**Description (verbatim):** Everything the Thank You Engine renders, across the three declared areas (SEND open / FIND LEADS — the Grow unlock itself, dual-gated on the $19 purchase AND a P&R bridge record, find-only: it finds leads and never contacts them / GROW locked — the framework states are declared in code in AREAS; access levels are Dave's decision, the Space renders what is declared). The DM + email drafts on the board belong to the member's own Muse outreach lane — a separate lane outside the Find Leads unlock, drafted from leads the member picks, approved per item per channel, and sent only through the member's own channels. Also the Super Muse personalized-video rows for Find Leads (scripting / ready / approved / sent / failed, each with its code-picked on-screen fact). SEND side: the scoped setup state (current step derived from real state — connection, customers, card pick, notes), the member's own customers (ready / missing-address, drafted notes, skip picks, sent state), import jobs, send batches with preview/order state, the trial balance read live from their thanks.io account, and the member-owned QR pick. GROW side: the member's thanks.io connection state (Factory shape — status, plan, test mode read live; raw key never returned), the mail format catalog with trial math, the offer ladder as IDs only (two fixed doors + the member's offer identities synced from their P&R record — no links in this payload, Affiliate Manager resolves at use time), the thanks.io sign-up door's referral state (the member's referrer snapshot — who invited them — plus whose referral the sign-up will use: the inviter's, the admin default, an honest gap, or the member's un-referred choice; the resolved link itself is never in this payload), the Autopilot standing brief + sweep state, prospects ranked by SEO gap severity then fit score with honesty-checked DM + email drafts, legacy prospect-mail campaigns (read-only — the postal path is retired), funnel counts, runs, sync state, settings picks, and the kept history.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({
      thanks: z.object({
        status: z.string(),
        api_key_masked: z.string(),
        account_name: z.string(),
        plan: z.string(),
        testing_mode: z.boolean(),
        credit_balance: z.string(),
        orders_allowed: z.boolean(),
        error: z.string(),
        signup_door_id: z.string(),
        // The signup door's referral state (referral chain, 2026-12-03):
        // whose referral the sign-up will use, in plain language — the
        // resolved LINK is never in this payload (meta-held only).
        signup_referral: z.object({
          has_referrer: z.boolean(),
          referrer_name: z.string(),
          referrer_ref: z.string(),
          referrer_source: z.string(),
          referrer_recorded_at: z.string(),
          status: z.string(),
          resolved_kind: z.string(),
          resolved_for_name: z.string(),
          resolved_at: z.string(),
          gap_reason: z.string(),
          member_choice: z.string(),
        }),
        api_access_url: z.string(),
        mcp_url: z.string(),
      }),
      formats: z.array(z.object({ id: z.string(), label: z.string(), group: z.string(), desc: z.string(), plan_note: z.string(), trial_count: z.number() })),
      offers: z.array(z.object({ id: z.string(), name: z.string(), why: z.string(), source: z.string() })),
      offers_synced_at: z.string(),
      prospects: z.array(prospectShape),
      campaigns: z.array(
        z.object({
          id: z.number(),
          kind: z.string(),
          name: z.string(),
          offer_id: z.string(),
          mail_format: z.string(),
          mail_format_label: z.string(),
          card_message: z.string(),
          recipient_count: z.number(),
          status: z.string(),
          preview_total: z.string(),
          preview_detail: z.string(),
          preview_at: z.string(),
          proof_urls: z.array(z.string()),
          order_id: z.string(),
          order_status: z.string(),
          scans: z.number(),
          failure_reason: z.string(),
        }),
      ),
      counts: z.object({
        prospects: z.number(),
        drafts_waiting: z.number(),
        previewed: z.number(),
        sent: z.number(),
        scans: z.number(),
        audited: z.number(),
      }),
      runs: z.array(
        z.object({ id: z.number(), query: z.string(), status: z.string(), reason: z.string(), attempts: z.number(), created_at: z.string(), source: z.string() }),
      ),
      autopilot: z.object({
        enabled: z.boolean(),
        business_types: z.array(z.string()),
        towns: z.array(z.string()),
        batch_size: z.number(),
        cadence: z.string(),
        auto_draft: z.boolean(),
        audit_cap: z.number(),
        has_brief: z.boolean(),
        next_query: z.string(),
        summary: z.string(),
        last_sweep_at: z.string(),
        last_sweep_found: z.number(),
        last_sweep_query: z.string(),
        next_sweep_at: z.string(),
        consecutive_failures: z.number(),
      }),
      sync_jobs: z.array(
        z.object({ id: z.number(), kind: z.string(), status: z.string(), reason: z.string() }),
      ),
      settings: z.object({ default_format: z.string(), default_offer_id: z.string() }),
      areas: z.array(
        z.object({ id: z.string(), name: z.string(), state: z.string(), state_label: z.string(), blurb: z.string(), hook: z.string() }),
      ),
      find_leads_access: z.object({
        unlocked: z.boolean(),
        purchase_ok: z.boolean(),
        bridge_record_ok: z.boolean(),
        checked_at: z.string(),
      }),
      lead_videos: z.array(leadVideoShape),
      history: z.array(z.object({ id: z.number(), kind: z.string(), text: z.string(), created_at: z.string() })),
      send: z.object({
        setup: z.object({
          current_step: z.number(),
          complete: z.boolean(),
          steps: z.object({
            connect: z.boolean(),
            customers: z.boolean(),
            card: z.boolean(),
            notes: z.boolean(),
          }),
          first_send_done: z.boolean(),
          pay_forward_queued: z.boolean(),
          art_route: z.string(),
          artwork_id: z.number(),
          customer_source: z.string(),
          automation_enabled: z.boolean(),
          automation_source: z.string(),
          last_customer_pull_at: z.string(),
        }),
        artworks: z.array(artworkShape),
        qr: z.object({ pick: z.string(), link: z.string() }),
        brand: z.object({ business_name: z.string(), website: z.string(), signoff_name: z.string(), saved: z.boolean() }),
        art_publish_opt_in: z.boolean(),
        trial_balance: z.string(),
        credits_display: z.string(),
        customers: z.array(customerShape),
        import_jobs: z.array(
          z.object({ id: z.number(), kind: z.string(), source_label: z.string(), status: z.string(), reason: z.string() }),
        ),
        batches: z.array(batchShape),
        counts: z.object({
          customers: z.number(),
          ready: z.number(),
          missing_address: z.number(),
          drafted: z.number(),
          sent_customers: z.number(),
          batches_sent: z.number(),
        }),
      }),
    })
```

### `recordFindLeadsEntitlement`

**Description (verbatim):** Find Leads dual-gate read-back (kit v1.1.2 — Phase E finding N3): the member's Muse records the entitlement it read where the two legs live — the $19 one-time Find Leads purchase on the member's Whop record AND the member's P&R bridge record (the bridge's check_my_unlock / list_my_spaces read-backs). The Space never self-asserts either leg: no record, or a record with a leg missing, leaves Find Leads locked — startProspectRun refuses with a readable reason and dispatches nothing, and Autopilot sweeps wait. Re-recording overwrites the previous read-back (the latest honest read wins). An invite never opens Find Leads.

**Request:**

```ts
z.object({
  purchase_ok: z.boolean(),
  bridge_record_ok: z.boolean(),
  source: z.string().trim().max(200).default(""),
})
```

**Response:**

```ts
z.object({
  unlocked: z.boolean(),
  purchase_ok: z.boolean(),
  bridge_record_ok: z.boolean(),
  checked_at: z.string(),
})
```

### `startProspectRun`

**Description (verbatim):** THE one input's action: takes the single line (business type + town, or one business's website), creates the run row, and in the SAME call dispatches the member's Muse to find real prospects — UNLIMITED, no cap on the number a run can save (expectsAction saveProspects). Returns immediately with the run already dispatched — instant dispatch is primary, the executor cron is backstop only. DUAL GATE ENFORCED HERE (kit v1.1.2): before the run row is created, the recorded Find Leads entitlement read-back must show BOTH legs — the $19 purchase AND the P&R bridge record (recordFindLeadsEntitlement); otherwise the call refuses with the readable locked reason and nothing is created or dispatched.

**Request:**

```ts
z.object({ query: z.string().trim().min(3).max(300) })
```

**Response:**

```ts
z.object({ run_id: z.number(), dispatched: z.boolean() })
```

### `saveProspects`

**Description (verbatim):** Prospecting write-back: stores the agent's found businesses for a run. Dedupes on normalized business name + city against the WHOLE board in every stage (a duplicate re-save adds zero rows; a business already worked is never re-added). Stores ONLY facts read on a public page, each with source name + source URL copied verbatim; public contact details only when published on the source page, blank otherwise. Fit score is computed here in code from the stored facts, never taken from the model. Autopilot runs enforce the standing brief's per-sweep batch cap. An empty prospects array closes the run as done — for an Autopilot sweep that close also queues the capped seo-gaps audits and auto-drafts the non-audited prospects to Ready.

**Request:**

```ts
z.object({
      run_id: z.number().int().positive(),
      prospects: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(200),
            business_type: z.string().trim().max(120).default(""),
            city: z.string().trim().max(120).default(""),
            website: z.string().trim().max(500).default(""),
            email: z.string().trim().max(200).default(""),
            phone: z.string().trim().max(60).default(""),
            address: z.string().trim().max(400).default(""),
            source_name: z.string().trim().max(200).default(""),
            source_url: z.string().trim().max(1000).default(""),
            fit_notes: z.string().trim().max(600).default(""),
          }),
        )
        .max(20),
    })
```

**Response:**

```ts
z.object({ saved: z.number(), skipped_duplicates: z.number(), skipped_over_cap: z.number() })
```

### `reportRunFailed`

**Description (verbatim):** Prospecting write-back for an honest failure: the run rests as Failed with the agent's real reason, visible in the kept history, with a manual Retry tap (retryRun) that re-dispatches in the same call.

**Request:**

```ts
z.object({ run_id: z.number().int().positive(), reason: z.string().trim().min(1).max(500) })
```

**Response:**

```ts
okResponse
```

### `retryRun`

**Description (verbatim):** Manual Retry tap for a failed or stuck run: re-dispatches the prospecting agent in the same call (bounded — the run's attempt count rises; the executor backstop stops after 3 attempts per failure class and the run rests Failed).

**Request:**

```ts
z.object({ run_id: z.number().int().positive() })
```

**Response:**

```ts
z.object({ dispatched: z.boolean(), attempts: z.number() })
```

### `draftOutreach`

**Description (verbatim):** The member's Muse OUTREACH lane — separate from the Find Leads unlock, which only finds leads and never contacts anyone (Dave, 2026-12-03). Drafts BOTH of one prospect's outreach channels: a DM opener (ANGLES.md — no link in the opener: the link moves only after a reply) AND an outreach email (COPY.md §4 shape — real subject, under 120 words, offer link resolved from the member's record at send time, never typed). Postal mail to a prospect stays retired — no card, ever. The angle is matched to the prospect's one real fact: Manners → Thank You Engine, Dead List → Dead Lead Revival, Reviews → Google Review Engine; if the prospect carries a real seo-gaps audit, the Gap angle leads instead → SEO Audit Stage, naming ONE finding with tier-correct phrasing (live_confirmed as fact, replay_stable only as a scan signal). Also drafts the sample card message the business could send its OWN customers (under 40 words). Both drafts are stored for the member's per-item, per-channel approval — nothing is ever sent from here.

**Request:**

```ts
z.object({
      prospect_id: z.number().int().positive(),
      offer_id: z.string().trim().min(1).max(64),
    })
```

**Response:**

```ts
z.object({ subject: z.string(), body: z.string(), card_message: z.string(), email_subject: z.string(), email_body: z.string(), dm_body: z.string() })
```

### `setProspectStage`

**Description (verbatim):** Moves one prospect along the board with a tap: approve a ready draft (ready → approved), skip it (→ not_a_fit), or mark it replied (→ replied, which ends automation for that prospect — the member takes it from there). With `channel` set (dm | email), the move applies to THAT channel's draft only — approval is per prospect per channel; approving the email channel requires a published email on file for the prospect. Without `channel`, the legacy whole-prospect move applies.

**Request:**

```ts
z.object({
      prospect_id: z.number().int().positive(),
      stage: z.enum(["approved", "not_a_fit", "replied"]),
      channel: z.enum(["dm", "email"]).optional(),
    })
```

**Response:**

```ts
okResponse
```

### `startLeadVideo`

**Description (verbatim):** Starts the Super Muse personalized-video flow for ONE lead (Find Leads area): creates the video row with its ONE on-screen fact picked in code from the prospect's stored lead/audit data, then dispatches the member's Muse in the SAME call to script the video (expectsAction saveLeadVideo). The script's opening line speaks the business's name in the first three seconds. Nothing is rendered or sent here — the member approves the script first, and delivery is by DM only, by the member.

**Request:**

```ts
z.object({ prospect_id: z.number().int().positive() })
```

**Response:**

```ts
z.object({ video_id: z.number(), dispatched: z.boolean() })
```

### `saveLeadVideo`

**Description (verbatim):** Personalized-video write-back: stores the scripted video for a lead. Refused unless the opening line contains the business's name (the name-in-the-first-three-seconds rule is checked in code, not trusted). The on-screen fact was picked in code at creation and is not taken from the agent. The video rests at Ready — the member approves it before anything moves, and delivery is by DM only.

**Request:**

```ts
z.object({
      video_id: z.number().int().positive(),
      opening_line: z.string().trim().min(1).max(300),
      script: z.string().trim().min(1).max(4000),
    })
```

**Response:**

```ts
okResponse
```

### `reportLeadVideoFailed`

**Description (verbatim):** Failure write-back for the personalized-video flow: the scripting agent reports it could not write an honest script for this lead. The video rests Failed with the reason, visible on the board — never auto-cleared; the member can start a fresh one from the lead's card.

**Request:**

```ts
z.object({ video_id: z.number().int().positive(), reason: z.string().trim().min(1).max(500) })
```

**Response:**

```ts
okResponse
```

### `setLeadVideoStage`

**Description (verbatim):** The member's taps on a personalized video: approve a ready script (ready → approved), then mark it sent once they have sent it by DM themselves (approved → sent). DM-only outbound: this Space never sends the DM — the member sends it from their own account and this tap records that it went.

**Request:**

```ts
z.object({
      video_id: z.number().int().positive(),
      stage: z.enum(["approved", "sent"]),
    })
```

**Response:**

```ts
okResponse
```

### `queueOffersSync`

**Description (verbatim):** Queues a list_my_offers pull job (Affiliate Manager pattern): the member's Muse drains it through the P&R MCP and writes offer IDENTITIES back via completeSyncJob — step, name and why only. Links stay in Affiliate Manager / the member's P&R record and are never copied into this Space.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({ id: z.number() })
```

### `runOffersSync`

**Description (verbatim):** Asks the member's own Muse to drain queued offers-sync jobs: call the P&R MCP list_my_offers and write results back via completeSyncJob (or failSyncJob with the real reason).

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({ started: z.boolean(), queued: z.number() })
```

### `completeSyncJob`

**Description (verbatim):** Sync write-back: marks a job done; for a pull, replaces the member's synced offer IDENTITIES with the list_my_offers result (step, name, why — any link field sent is IGNORED and never stored) and stamps last-synced. Links live only in Affiliate Manager / the P&R record.

**Request:**

```ts
z.object({
      jobId: z.number().int().positive(),
      offers: z
        .array(
          z.object({
            step: z.string().min(1).max(64),
            name: z.string().min(1).max(120),
            why: z.string().max(600).default(""),
            // Accepted for backward compatibility with older executors
            // and deliberately discarded — never stored, never rendered.
            link: z.string().max(2000).optional(),
          }),
        )
        .max(100)
        .optional(),
    })
```

**Response:**

```ts
okResponse
```

### `failSyncJob`

**Description (verbatim):** Sync write-back: marks a sync job failed with the real reason from the P&R MCP call; the failure stays in the kept history.

**Request:**

```ts
z.object({
      jobId: z.number().int().positive(),
      reason: z.string().trim().min(1).max(500),
    })
```

**Response:**

```ts
okResponse
```

### `queuePromotionResolve`

**Description (verbatim):** Queues an Affiliate Manager promotion-resolve job for ONE offer_id (the resolve lane, same queue+write-back pattern as the offers sync): the member's Muse drains it via runPromotionResolve, picks the member's saved link for that offer from list_my_offers, and writes it back via completeResolveJob for a single preview/send/DM use. The Space itself holds no link to give out.

**Request:**

```ts
z.object({
      offer_id: z.string().trim().min(1).max(120),
      campaign_id: z.number().int().positive().optional(),
      prospect_id: z.number().int().positive().optional(),
    })
```

**Response:**

```ts
z.object({ id: z.number() })
```

### `runPromotionResolve`

**Description (verbatim):** Asks the member's own Muse to drain queued promotion-resolve jobs: call the P&R MCP list_my_offers, match the requested offer_id (by its step/name identity), and write the link back via completeResolveJob (or failSyncJob with the real reason). The link is for a single use — it is never rendered on the board.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({ started: z.boolean(), queued: z.number() })
```

### `completeResolveJob`

**Description (verbatim):** Resolve write-back: stores the Affiliate-Manager-supplied link for ONE offer (and one campaign, when the job names one) in meta ONLY — transient, order-scoped, never copied into the offers/campaigns tables and never returned by getBoard. Preview/send reads it at the moment of use; without it, preview/send refuses honestly. WHY meta: thanks.io needs a qrcode_url at order time, so the link must exist server-side for that order — keeping it out of every table the board reads and every payload is what keeps the Space link-free on every surface.

**Request:**

```ts
z.object({
      jobId: z.number().int().positive(),
      link: z.string().trim().min(1).max(2000),
    })
```

**Response:**

```ts
okResponse
```

### `recordReferrer`

**Description (verbatim):** Referral-chain registration (Dave, 2026-12-03): the member's Muse registers WHO referred this member — the gift code or referrer ref from the member's arrival via a gift invite / bridge-code prompt, plus the inviter's name as it appeared there. SNAPSHOT, taken once: the first record wins and is never overwritten or re-derived (a later call returns the stored snapshot unchanged, flagged already_recorded). The thanks.io sign-up door then resolves against THIS inviter's record. Recording a referrer also clears any earlier sign-up resolution, gap, or fallback choice — those were derived before the inviter was known and must not stand.

**Request:**

```ts
z.object({
      referrer_ref: z.string().trim().min(1).max(300),
      referrer_name: z.string().trim().max(200).default(""),
      source: z.enum(["gift_invite", "bridge_code", "ref_link"]),
    })
```

**Response:**

```ts
z.object({
      referrer_ref: z.string(),
      referrer_name: z.string(),
      referrer_source: z.string(),
      recorded_at: z.string(),
      already_recorded: z.boolean(),
    })
```

### `queueSignupResolve`

**Description (verbatim):** Queues a signup-resolve job for the thanks.io sign-up door (door:thanks-io-signup) — the REFERRAL-CHAIN lane, separate from the promotion lane: the job carries the member's referrer snapshot, and the member's Muse drains it via runSignupResolve to resolve the INVITER's saved thanks.io link (or the admin default when no referrer is recorded). Queueing a fresh resolve clears any earlier fallback choice — the member is asking for the chain to be tried again.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({ id: z.number() })
```

### `runSignupResolve`

**Description (verbatim):** Asks the member's own Muse to drain queued signup-resolve jobs — the referral-chain ladder, enforced in the mission: (a) a referrer is recorded → resolve the INVITER's saved thanks.io link from the inviter's Affiliate Manager record (identified by the job's gift code / referrer ref) and write it back via completeSignupResolveJob as resolved_kind=inviter; NEVER the member's own link and NEVER the admin default in that case; (b) no referrer recorded → resolve the admin default thanks.io link through the same Affiliate Manager lane, resolved_kind=admin_default; (c) the inviter is recorded but has no saved thanks.io link resolvable → reportSignupResolveGap with the honest reason — no substitute link, ever. The link is never rendered on the board.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({ started: z.boolean(), queued: z.number() })
```

### `completeSignupResolveJob`

**Description (verbatim):** Signup-resolve write-back: stores the Affiliate-Manager-supplied sign-up link in meta ONLY (signup_resolved_link — transient, never copied into any table the board reads, never returned by getBoard; the member's Muse reads it server-side at sign-up time). The anti-substitution guard lives HERE in code: when the job's snapshot says a referrer IS recorded, resolved_kind must be "inviter" — an admin-default link is refused outright; when no referrer is recorded, only "admin_default" is accepted. A successful resolve clears any recorded gap and fallback choice.

**Request:**

```ts
z.object({
      jobId: z.number().int().positive(),
      link: z.string().trim().min(1).max(2000),
      resolved_kind: z.enum(["inviter", "admin_default"]),
      resolved_for_name: z.string().trim().max(200).default(""),
    })
```

**Response:**

```ts
okResponse
```

### `reportSignupResolveGap`

**Description (verbatim):** Signup-resolve GAP write-back (referral chain, ladder rung c): the resolving agent reports that the recorded inviter has no saved thanks.io link resolvable (or, with no referrer, that the admin default could not be resolved). The job rests failed with the real reason and the gap is recorded in meta so the board shows the honest-gap state: the inviter hasn't saved their link yet, and the member chooses — sign up un-referred, or wait. No link is stored, substituted, or invented by this action.

**Request:**

```ts
z.object({
      jobId: z.number().int().positive(),
      reason: z.string().trim().min(1).max(500),
    })
```

**Response:**

```ts
okResponse
```

### `chooseSignupFallback`

**Description (verbatim):** The member's own choice in the signup honest-gap state (a referrer is recorded but their thanks.io link can't be resolved): "unreferred" — sign up without any referral, their call, recorded as their choice; or "wait" — hold the sign-up until the inviter saves their link, then resolve again. Only available while a gap is recorded; a later successful resolve (completeSignupResolveJob) clears the choice. This action supplies no link and substitutes nothing.

**Request:**

```ts
z.object({ choice: z.enum(["wait", "unreferred"]) })
```

**Response:**

```ts
okResponse
```

### `recordCustomerSource`

**Description (verbatim):** Add Customers chat write-back (Dave, 2026-12-03): the member's Muse records where the member's customers live (the source Muse set up and pulled — e.g. 'Google Sheets — Jobs 2026'), whether the member opted into automatic closed-deal pulls from that source, and the pull time. The board shows exactly this state; before any write-back it honestly shows 'not set up yet'. Automation itself lives with the member's Muse — this Space creates no schedule for it, and nothing auto-sends regardless of the opt-in.

**Request:**

```ts
z.object({
      source: z.string().trim().min(1).max(300),
      automation_enabled: z.boolean(),
      automation_source: z.string().trim().max(300).default(""),
    })
```

**Response:**

```ts
okResponse
```

### `setCampaignMessage`

**Description (verbatim):** Picks a different drafted card message for a campaign from one of its recipients' drafts (a pick, not a form — messages come from drafts). Changing the message after a preview makes the preview stale: the campaign returns to draft and must be previewed again before the send tap can spend anything.

**Request:**

```ts
z.object({
      campaign_id: z.number().int().positive(),
      prospect_id: z.number().int().positive(),
    })
```

**Response:**

```ts
okResponse
```

### `previewCampaign`

**Description (verbatim):** LEGACY prospect-campaign preview — RETIRED for new work (postal mail-to-prospects is retired per Dave's corrections; prospect outreach is DM + email). Refuses any campaign that has not already sent; customer mail previews live on the Send side (previewSendBatch). Kept only so historical campaign rows keep their shape.

**Refusal (literal, from source `actions.ts` ~L3335):** for any campaign that has not already sent, this action throws exactly:
> "Mailing prospects is retired — postal cards to prospects are retired; prospect outreach is DM + email through the Outreach Agent. To mail your own customers, use the Send side: a send batch previews and sends from there."

**Request:**

```ts
z.object({ campaign_id: z.number().int().positive() })
```

**Response:**

```ts
z.object({ total: z.string(), proof_urls: z.array(z.string()) })
```

### `sendCampaign`

**Description (verbatim):** LEGACY prospect-campaign send — RETIRED (postal mail-to-prospects is retired per Dave's corrections). Refuses any campaign that has not already sent; customer mail sends live on the Send side (sendSendBatch, the separate spend tap there).

**Refusal (literal, from source `actions.ts` ~L3410):** for any campaign that has not already sent, this action throws exactly:
> "Mailing prospects is retired — postal cards to prospects are retired; prospect outreach is DM + email through the Outreach Agent. To mail your own customers, use the Send side: a send batch previews and sends from there."

**Request:**

```ts
z.object({ campaign_id: z.number().int().positive() })
```

**Response:**

```ts
z.object({ order_id: z.string(), order_status: z.string(), test_mode: z.boolean() })
```

### `refreshTracking`

**Description (verbatim):** Polls thanks.io order reads (list-orders / get-order — no webhooks) for every sent campaign AND every sent customer batch: status and QR scans per order, straight from the read-back. A scan is reported as a scan — never dressed up as a sale or a lead. The funnel updates from reads only.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({ updated: z.number() })
```

### `checkThanksConnection`

**Description (verbatim):** Send setup step 1's read-back check (the “I've connected it” tap): re-reads the member's thanks.io account through the registered connector and stores the connection state (status, account name, plan, test mode). The raw key is never stored in this Space or returned. No P&R record, offers, or refCode is involved at any point in the Send setup.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({
      connected: z.boolean(),
      account_name: z.string(),
      plan: z.string(),
      testing_mode: z.boolean(),
      credit_balance: z.string(),
      error: z.string(),
    })
```

### `saveCardPick`

**Description (verbatim):** Send setup step 3's save — PICKS, not a form: the mail format (validated against the MAIL_FORMATS catalog, becomes the member's default format), the optional member-owned QR pick (none | website | review) and the member's own link for it. The QR target is NEVER an offer link and never comes from the P&R record — it is the member's own link for their own cards, or no QR at all (the default).

**Request:**

```ts
z.object({
      mail_format: z.enum(MAIL_FORMAT_IDS),
      qr_pick: z.enum(["none", "website", "review"]),
      qr_link: z.string().trim().max(2000).default(""),
    })
```

**Response:**

```ts
okResponse
```

### `saveBrand`

**Description (verbatim):** Saves the member's brand ONCE as structured fields on their profile: business name, website (Studio pulls the logo and colours from it), and the sign-off name their thank-you notes sign with. The “Our brand” Studio chip and the note sign-offs then use the saved brand automatically — no re-pasting the website every time. The save is READ BACK from the profile row and the read-back values are what the response returns, so the board's “Verified saved” line shows what actually landed, never what was typed.

**Request:**

```ts
z.object({
      business_name: z.string().trim().min(1).max(120),
      website: z.string().trim().max(2000),
      signoff_name: z.string().trim().max(120).default(""),
    })
```

**Response:**

```ts
z.object({
      business_name: z.string(),
      website: z.string(),
      signoff_name: z.string(),
    })
```

### `setArtPublishOptIn`

**Description (verbatim):** The member's explicit opt-in (or opt-out) for public publishing of new-home card paintings: thanks.io can only fetch a card front from a public address, so a QA-passed painting is posted to a public here.now page (about 24 hours; anyone with the address can view it) and thanks.io downloads and keeps its own copy. OFF by default — with it off, paintings wait stored in the Space, unpublished, and the executor lane never publishes. Turning it on lets the executor carry waiting paintings through on its next cycle.

**Request:**

```ts
z.object({ enabled: z.boolean() })
```

**Response:**

```ts
okResponse
```

### `startCustomerImport`

**Description (verbatim):** Add Customers (Dave calls this step 3; it is Step 2 in this UI — 1 connect, 2 customers, 3 card, 4 notes) — connects the member's OWN customers. PRIMARY route is pull = a CHAT with the member's Muse: Muse asks where their customers are (Google Sheets, a CRM, invoicing/job system, a file), sets that source up himself, pulls the customers in, then asks whether closed deals should be pulled automatically from then on; both answers land via recordCustomerSource. upload (a CSV/TSV file's text + filename) and paste (a rough pasted list) stay as fallbacks. Creates the import job and in the SAME call dispatches the task (expectsAction saveCustomers). Instant dispatch is primary; the executor backstop re-dispatches stuck jobs. Customers are NEVER typed one by one anywhere in this Space. Nothing ever auto-sends — two-tap gates are unchanged.

**Request:**

```ts
z.object({
      kind: z.enum(["upload", "paste", "pull"]),
      content: z.string().max(60000).default(""),
      filename: z.string().trim().max(200).default(""),
    })
```

**Response:**

```ts
z.object({ job_id: z.number(), dispatched: z.boolean() })
```

### `saveCustomers`

**Description (verbatim):** Customer-import write-back: stores the member's OWN customers from one import job. Dedupes on normalized name + city against the WHOLE customers table (a duplicate adds zero rows — a customer already on the list is never re-added). A customer with a street address lands ready; without one they land missing_address — listed, and left out of sends, never looked up for pay. Extra source details ride along as the customer's facts string (what the notes draft from). An optional home_photo_url carries a REAL photo of the customer's home (on file / uploaded / pulled with the list, e.g. the listing photo) — the new-home art route renders from it; on a duplicate row a newly supplied photo is attached to the existing customer rather than dropped. Closes the import job as done.

**Request:**

```ts
z.object({
      job_id: z.number().int().positive(),
      customers: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(200),
            address: z.string().trim().max(300).default(""),
            city: z.string().trim().max(120).default(""),
            state: z.string().trim().max(60).default(""),
            zip: z.string().trim().max(20).default(""),
            facts: z.string().trim().max(600).default(""),
            home_photo_url: z.string().trim().max(2000).default(""),
          }),
        )
        .max(500),
    })
```

**Response:**

```ts
z.object({ saved: z.number(), skipped_duplicates: z.number(), missing_address: z.number(), photos_attached: z.number() })
```

### `reportImportFailed`

**Description (verbatim):** Customer-import write-back for an honest failure: the job rests as Failed with the real reason, visible on the Send setup and in the kept history. Nothing is invented to fill the list.

**Request:**

```ts
z.object({
      job_id: z.number().int().positive(),
      reason: z.string().trim().min(1).max(500),
    })
```

**Response:**

```ts
okResponse
```

### `draftCustomerNotes`

**Description (verbatim):** Send setup step 4 — “Write my thank-yous”: drafts a personal note (under 40 words, handwritten voice) for every ready, not-skipped customer who doesn't have one yet, from that customer's stored facts ONLY (structured inference). A customer with no facts gets the warm generic line, written in code — never a fake detail. When the member has saved a brand (saveBrand), its sign-off name signs every note, applied in code after drafting. Drafts land on the customers for review; the member skips anyone with one tap. Nothing is previewed or sent by this action.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({ drafted: z.number(), generic: z.number() })
```

### `setCustomerSkipped`

**Description (verbatim):** The one-tap skip on a customer (and the tap back to include them): skipped customers stay on the list with their note, but are left out of send batches. Works before and after notes are drafted.

**Request:**

```ts
z.object({
      customer_id: z.number().int().positive(),
      skipped: z.boolean(),
    })
```

**Response:**

```ts
okResponse
```

### `createSendBatch`

**Description (verbatim):** Starts a Send-side batch from the member's own customers. With no explicit picks, the batch is every ready customer who has a drafted note, is not skipped, and has never been sent a thank-you (a customer is never auto-sent twice — a re-send is a fresh batch the member starts). The batch snapshots the member's card pick: format + their optional member-owned QR target (none / their website / their review link) + their art pick (the saved Studio template when the art route is Studio; per-customer new-home / street-view artworks override it per card at preview/send). Missing-address, skipped, note-less, and already-sent customers are left out and named in the result.

**Request:**

```ts
z.object({
      customer_ids: z.array(z.number().int().positive()).max(100).optional(),
      mail_format: z.enum(MAIL_FORMAT_IDS).optional(),
    })
```

**Response:**

```ts
z.object({
      batch_id: z.number(),
      recipient_count: z.number(),
      left_out: z.array(z.string()),
    })
```

### `previewSendBatch`

**Description (verbatim):** Send-side TAP 1 — the REVIEW tap. Previews the batch on the member's own thanks.io account: one preview-order per customer (each card carries that customer's own note, the batch's member-owned QR target or no QR, and that customer's front: their ready new-home render template, else their street-view front, else the batch's Studio template, else the simple front), proof images collected, and the batch's EXACT total = the sum of the preview-order totals — the only total ever quoted for a batch. No charge, nothing sent. Stores the preview + a fingerprint of everything the send will spend against (recipients, notes, format, QR, ART); any change after this makes the preview stale.

**Request:**

```ts
z.object({ batch_id: z.number().int().positive() })
```

**Response:**

```ts
z.object({ total: z.string(), proof_urls: z.array(z.string()) })
```

### `sendSendBatch`

**Description (verbatim):** Send-side TAP 2 — the SPEND tap, a separate tap from preview, never the same tap. Requires a fresh preview: the batch's fingerprint (recipients, their notes, format, QR target, and the resolved ART per card) must still match the preview, or the send refuses with the stale-preview line — an art change after preview forces a re-preview. Places one order per customer on the member's own thanks.io account (their own note and their own front on each card, metadata carrying the batch ID), reads every order back, and marks each customer Sent with their order ID — a customer is never auto-sent twice. In test mode every order auto-cancels and the read-back says so plainly.

**Request:**

```ts
z.object({ batch_id: z.number().int().positive() })
```

**Response:**

```ts
z.object({
      orders: z.array(z.object({ customer_id: z.number(), order_id: z.string(), status: z.string() })),
      test_mode: z.boolean(),
    })
```

### `startStudioDesign`

**Description (verbatim):** Art route 1 — ThanksAI Studio. Starts ONE Studio design from the member's one describe line and/or a starter style chip (Warm & friendly / Clean & modern / Holiday / Our brand — the brand chip passes their website_url + use_account_branding; the website comes from the tap when given, otherwise from the member's SAVED brand automatically). Designing is FREE and never sends anything. The create call returns in seconds with the design id; the drawing itself takes 1–3 minutes in the background — the artwork rests as Drawing and is polled by refreshStudioDesign (the in-Space status read) and by the executor backstop. Never blocks a tap.

**Request:**

```ts
z.object({
      prompt: z.string().trim().max(500).default(""),
      chip: z.enum(["", "warm", "clean", "holiday", "brand"]).default(""),
      website_url: z.string().trim().max(2000).default(""),
    })
```

**Response:**

```ts
z.object({ artwork_id: z.number(), design_id: z.number(), status: z.string() })
```

### `refreshStudioDesign`

**Description (verbatim):** The in-Space Studio status read: polls get-studio-design once for a Drawing artwork and stores what thanks.io reports (status, the drawn front's preview URL when it lands, or the failure reason). The UI calls it while a design draws — it never blocks and never sends anything. Also used by the executor backstop for stuck designs.

**Request:**

```ts
z.object({ artwork_id: z.number().int().positive() })
```

**Response:**

```ts
z.object({ status: z.string(), design_status: z.string(), preview_url: z.string() })
```

### `refineStudioDesign`

**Description (verbatim):** Refines a drawn (or drawing) Studio design in plain words — one line, one tap (“make the headline bigger”, “night-time photo”). Calls refine-studio-design and puts the artwork back to Drawing; the redraw is polled the same way as the first draw. Free; never sends anything.

**Request:**

```ts
z.object({
      artwork_id: z.number().int().positive(),
      message: z.string().trim().min(1).max(500),
    })
```

**Response:**

```ts
z.object({ status: z.string() })
```

### `useStudioArt`

**Description (verbatim):** “Use this art” — saves a completed Studio design into the member's thanks.io library via save-studio-design-templates and stores the returned image_template_id on the artwork; the setup's art pick becomes Studio with this artwork, so new batches preview + send with it in place of the simple front. Saving mails nothing and costs nothing.

**Request:**

```ts
z.object({ artwork_id: z.number().int().positive() })
```

**Response:**

```ts
z.object({ image_template_id: z.number() })
```

### `setArtRoute`

**Description (verbatim):** Picks the batch art route back to the simple front (the existing front_html design, plainly the fallback) — or to Studio when a saved Studio artwork exists. Per-customer new-home / street-view art is picked per customer and always overrides the batch pick for that customer's card.

**Request:**

```ts
z.object({ route: z.enum(["simple", "studio"]) })
```

**Response:**

```ts
okResponse
```

### `startHomeRender`

**Description (verbatim):** Art route 2 — their new home, through the Closing Frame artist. Starts a paint job for ONE customer from the REAL photo of their home on file (customers.home_photo_url): the photo goes through the house paint chain (PAINT_RECIPE swap point — vision inspection/cleanup, two-image repaint with the picked style's approved reference + the locked brief verbatim, three-gate QA) dispatched to the member's Muse in the SAME call. REFUSES PLAINLY when the customer has no real photo: with a street address on file it points at the street-view pick instead; with neither, the route is unavailable for that customer — no home is ever invented, no generated lookalike. The finished painting is stored on our own infra and saved via create-image-template as that customer's front (completeHomeRender).

**Request:**

```ts
z.object({
      customer_id: z.number().int().positive(),
      style: z.enum(["ink-wash", "watercolor-realism", "fine-art-watercolor", "oil-painting"]).default("ink-wash"),
    })
```

**Response:**

```ts
z.object({ artwork_id: z.number(), dispatched: z.boolean() })
```

### `completeHomeRender`

**Description (verbatim):** Paint write-back (Closing Frame pattern): the executor passes only the finished painting's FILE PATH plus its inspection record, cleanup sentence, and the three gate verdicts (structure / style match / painted-not-filtered — all must read PASS). The Space reads the file itself through the privileged lane (bytes integrity-checked: format sniffed, truncated JPEGs refused), stores it as an owned blob, and queues it as Publishing: the executor lane (this write-back, then executorBackstop) publishes the painting to a here.now page, verifies the direct image URL by read-back, and saves it to the member's thanks.io library via create-image-template as that customer's front, storing the image_template_id — but ONLY when the member's public-publishing opt-in is on (setArtPublishOptIn); with it off the painting waits, stored and unpublished, and this write-back reports exactly that. A completion whose gates are not all PASS is refused.

**Request:**

```ts
z.object({
      artwork_id: z.number().int().positive(),
      file_path: z.string().trim().min(1).max(1000),
      inspection: z.string().trim().max(2000).default(""),
      cleanup: z.string().trim().max(1000).default(""),
      gates: z.object({
        structure: z.string().trim().min(1).max(600),
        style_match: z.string().trim().min(1).max(600),
        painted_not_filtered: z.string().trim().min(1).max(600),
      }),
    })
```

**Response:**

```ts
z.object({ image_template_id: z.number(), render_url: z.string() })
```

### `reportHomeRenderFailed`

**Description (verbatim):** Paint write-back for an honest failure: a missing paint-recipe reference, an unreadable source photo, or a QA gate that still failed after the one repaint. The artwork rests as Failed with the real reason, visible on the art pick and in the kept history. Nothing is invented to fill the front.

**Request:**

```ts
z.object({
      artwork_id: z.number().int().positive(),
      reason: z.string().trim().min(1).max(800),
      inspection: z.string().trim().max(2000).default(""),
    })
```

**Response:**

```ts
okResponse
```

### `useStreetViewArt`

**Description (verbatim):** Art route 2 fallback — thanks.io's OWN street-view photo of the customer's address, printed per recipient by thanks.io at preview/send (the {{STREET_VIEW}} front with the customer's address as the property). No rendering by us and no invented home: requires the customer's street address on file and refuses plainly without one. Labelled honestly everywhere as thanks.io's photo. One ready street-view artwork per customer; re-tapping returns the existing one.

**Request:**

```ts
z.object({ customer_id: z.number().int().positive() })
```

**Response:**

```ts
z.object({ artwork_id: z.number() })
```

### `trackArtworkQr`

**Description (verbatim):** Answers the member's call on a thanks.io QR note: when uploaded art carries its own QR code that thanks.io won't track, thanks.io's next-step is surfaced as a QUESTION on the artwork — this action is the member's explicit “yes, swap it”: it calls track-image-template-qr with the destination the member picked (their batch QR target) so scans of that front are tracked. Never called silently, never on by default.

**Request:**

```ts
z.object({
      artwork_id: z.number().int().positive(),
      qr_redirect_url: z.string().trim().min(1).max(2000),
    })
```

**Response:**

```ts
okResponse
```

### `queuePayItForward`

**Description (verbatim):** The pay-it-forward door — appears on the Send side only AFTER the member's first batch lands, as a gift, never a gate. One tap queues the P&R unlock for the member's Muse (a sync job their Muse drains: save their thanks.io link, save their Whop affiliate code, unlock their Affiliate Manager with this campaign ready). Ignoring it changes nothing; the Send side never waits on it.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
okResponse
```

### `updateSettings`

**Description (verbatim):** Saves the member's default picks (never forms): default mail format, validated against the MAIL_FORMATS catalog, and default offer id from the ladder. New campaigns start from these picks; each campaign can still pick its own.

**Request:**

```ts
z.object({
      default_format: z.enum(MAIL_FORMAT_IDS),
      default_offer_id: z.string().trim().min(1).max(64),
    })
```

**Response:**

```ts
okResponse
```

### `saveAutopilotBrief`

**Description (verbatim):** Saves the member's standing prospecting brief — set ONCE: business types and towns (sweeps rotate through every type×town combo), the per-sweep batch cap, the cadence (daily or weekly), auto-draft on/off, and the full-audits-per-sweep cap (each audit is 1 credit on the member's existing BYOK key, so the cap bounds a sweep's credit cost). Saving a brief never turns Autopilot on — the toggle is its own tap.

**Request:**

```ts
z.object({
      business_types: z.array(z.string().trim().min(1).max(80)).min(1).max(12),
      towns: z.array(z.string().trim().min(1).max(80)).min(1).max(12),
      batch_size: z.number().int().min(1).max(20),
      cadence: z.enum(["daily", "weekly"]),
      auto_draft: z.boolean(),
      audit_cap: z.number().int().min(0).max(10),
    })
```

**Response:**

```ts
okResponse
```

### `setAutopilotEnabled`

**Description (verbatim):** The Autopilot toggle — the member's own standing approval, its own tap (same pattern as the house Slideshow autonomous mode). Ships OFF. Turning it ON requires a saved brief and makes the first sweep due immediately (the executor picks it up within 15 minutes; Sweep now fires it at once). Turning it OFF is the Pause tap: sweeps stop, the brief and rotation are kept. Autopilot only finds prospects, queues capped SEO audits, and drafts — it NEVER previews, sends, or spends on mail.

**Request:**

```ts
z.object({ enabled: z.boolean() })
```

**Response:**

```ts
okResponse
```

### `runAutopilotSweep`

**Description (verbatim):** Fires ONE Autopilot sweep right now, regardless of the cadence clock (the Sweep now tap, and the direct-fire verification path). Requires Autopilot ON and a saved brief. Creates the sweep run for the next type×town in rotation and dispatches the prospecting agent in the same call. Never previews, sends, or spends.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({ dispatched: z.boolean(), run_id: z.number(), query: z.string(), error: z.string() })
```

### `saveSeoAudit`

**Description (verbatim):** SEO audit write-back (Autopilot sweeps only): stores one prospect's REAL seo-gaps scanner result — the same house engine SEO Audit Stage runs. Score and grade come from the scanner; each finding's honesty tier is stamped HERE in code from its code (retest_contract.py tier map: live_confirmed vs replay_stable) — the agent never labels tiers. Gap score + top gap are computed in code and re-rank the board. Records the audit's 1-credit charge on the member's existing BYOK key (settled by the executor on claim; no key lives in this Space). If auto-draft is on, the prospect's draft is then written leading with this audit (door 2) and waits at Ready.

**Request:**

```ts
z.object({
      prospect_id: z.number().int().positive(),
      score: z.number().int().min(0).max(100),
      grade: z.string().trim().max(8).default(""),
      limited: z.boolean().default(false),
      findings: z
        .array(
          z.object({
            code: z.string().trim().min(1).max(80),
            severity: z.string().trim().max(20).default(""),
            title: z.string().trim().min(1).max(300),
            fix: z.string().trim().max(600).default(""),
            evidence: z.string().trim().max(600).default(""),
          }),
        )
        .max(8),
    })
```

**Response:**

```ts
okResponse
```

### `reportSeoAuditFailed`

**Description (verbatim):** SEO audit write-back for an honest failure (scan failed, site blocked the fetch, or the member's existing BYOK key unavailable): the prospect's audit rests as Failed with the real reason and its 1 credit flips to refunded automatically (SEO Audit Stage pattern). The prospect stays a card prospect — if auto-draft is on, it is drafted on the plain fit path so a failed audit never strands a lead.

**Request:**

```ts
z.object({
      prospect_id: z.number().int().positive(),
      reason: z.string().trim().min(1).max(500),
    })
```

**Response:**

```ts
okResponse
```

### `executorBackstop`

**Description (verbatim):** Backstop executor (cron thank-you-engine-executor, every 15 min — instant dispatch stays primary): (1) when Autopilot is ON and a sweep is due, starts the sweep on the standing brief (rotation, batch cap, audit cap); (2) finalizes Autopilot runs whose agent saved prospects but never sent the closing call; (3) re-dispatches prospect runs stuck past 30 minutes (bounded, logged, max 3 attempts per run, then the run rests Failed with its reason and a manual Retry tap); (4) re-dispatches stuck queued SEO audits (bounded per run); (5) re-dispatches stuck Send-side customer import jobs — upload / paste / pull — stuck past 30 minutes (bounded, max 3 attempts per job, then the job rests Failed with its reason); (6) polls thanks.io order reads for sent campaigns AND sent customer batches; (7) polls Studio designs still Drawing past 2 minutes via get-studio-design (designing is free; bounded at 40 polls per design, then the artwork rests Failed with its reason, logged); (8) re-dispatches new-home paintings stuck in Rendering past 30 minutes (bounded, max 3 attempts, then the artwork rests Failed with its reason); (9) carries QA-passed paintings through their thanks.io save — ONLY when the member's public-publishing opt-in is on (with it off the section rests: no attempts counted, no painting failed for waiting): publishes the painting to a here.now page, verifies the direct image URL by read-back, then create-image-template stores it as the customer's front (bounded at 3 publish attempts per artwork, failures rest Failed with the real reason); (10) re-dispatches personalized-video scripts (Super Muse / Find Leads lane) stuck in Scripting past 30 minutes (max 3 attempts per video, then the video rests Failed with its reason). It NEVER previews, never sends, never spends on mail — those gates are the member's taps, full stop. SEO audits are the one credited step it can queue: capped per sweep, 1 credit each on the member's existing BYOK key, refunded on failure.

**Request:**

```ts
z.object({})
```

**Response:**

```ts
z.object({
      redispatched: z.number(),
      rested_failed: z.number(),
      tracking_updated: z.number(),
      sweep_dispatched: z.number(),
      audits_redispatched: z.number(),
      finalized: z.number(),
      imports_redispatched: z.number(),
      imports_rested_failed: z.number(),
      designs_polled: z.number(),
      renders_redispatched: z.number(),
      paintings_published: z.number(),
      videos_redispatched: z.number(),
    })
```

### `gatewayBridgeInfo`

**Description (verbatim):** Gateway bridge handshake/discovery for the P&R MCP Spaces gateway: returns bridge version, the caller identity it resolved (with the board partition that identity serves), auth mode, whether a bridge token and owner member ids are configured, how many member board partitions exist, and the bridge's capabilities/endpoints. Authenticated bridge callers only.

**Request:**

```ts
z.object({ ...bridgeAuthArgs })
```

**Response:**

```ts
z.object({
      bridgeVersion: z.string(),
      spaceSlug: z.string(),
      identity: bridgeIdentityShape,
      authMode: z.enum(["viewer+token", "viewer-only-bootstrap"]),
      tokenConfigured: z.boolean(),
      ownerMemberIdsConfigured: z.boolean(),
      memberBoards: z.number(),
      capabilities: z.array(z.string()),
      endpoints: z.object({
        boardRead: z.string(),
        requestThankYou: z.string(),
      }),
    })
```

### `gatewayGetBoard`

**Description (verbatim):** Gateway bridge BOARD READ: the calling member's own Thank You Engine board — card-account connection state and trial balance, the 4-step Send setup state derived exactly as the Space derives it, customer counts and rows (ready / missing-address / drafted / sent), and recent send batches. The partition is selected by the gateway's authenticated museId assertion: the owner's ids serve the owner's real board; any other member gets their own partition, which honestly starts empty and not connected. Authenticated bridge callers only.

**Request:**

```ts
z.object({ ...bridgeAuthArgs })
```

**Response:**

```ts
gatewayBoardShape.extend({ bridgeIdentity: bridgeIdentityShape })
```

### `gatewayRequestThankYou`

**Description (verbatim):** Gateway bridge REQUEST: starts a thank-you for ONE named customer on the CALLING member's own board — the v1 executor recipe, run in that member's partition. If the member's setup isn't finished it says which step is next; if no customer is saved under that name, or the match isn't ready (no street address / already sent / skipped / no drafted note), it says exactly that; more than one ready match is refused so the member picks in the Space. Exactly one ready match creates a DRAFT batch for that customer alone. This action NEVER previews or sends — the member reviews, previews and sends in the Space, where the review and spend taps stay separate. Authenticated bridge callers only.

**Request:**

```ts
z.object({
      ...bridgeAuthArgs,
      recipientName: z.string().trim().min(1).max(200),
    })
```

**Response:**

```ts
z.object({
      started: z.boolean(),
      batchId: z.number().nullable(),
      recipientCount: z.number().nullable(),
      reason: z.string().nullable(),
      nextStep: z.string().nullable(),
      note: z.string().nullable(),
      bridgeIdentity: bridgeIdentityShape,
    })
```

### `gatewaySetBridgeToken`

**Description (verbatim):** Sets or clears the gateway bridge token (the gateway bot's service credential for gateway* calls). Authorized callers: the Space owner in a local owner session (peer and share-token viewers can never set it); or, on the daemon-gated channel with no viewer present, the FIRST set before any token exists (bootstrap) and later rotations/clears only when the current token is presented as currentToken — the same channel trust every other action in this Space already runs on. The token is stored server-side in this Space's meta table and is never returned by any action; only whether one is configured is ever shown.

**Request:**

```ts
z.object({
      token:
        z.string().min(16).max(500).optional(),
      clear: z.boolean().default(false),
      currentToken: z.string().max(500).optional(),
    })
```

**Response:**

```ts
z.object({ ok: z.literal(true), tokenConfigured: z.boolean() })
```

### `gatewaySetOwnerMemberIds`

**Description (verbatim):** Sets the gateway owner member ids: the gateway memberIds that resolve to the OWNER partition (this Space's real single-tenant board) instead of a per-member partition. Authorized callers mirror gatewaySetBridgeToken: the Space owner in a local owner session; or, on the daemon-gated channel with no viewer present, a first bootstrap set before any owner ids are stored, or later changes presenting the configured bridge token as currentToken. The ids are stored comma-joined in this Space's meta table and returned to the authorized caller (member ids are not secrets).

**Request:**

```ts
z.object({
      memberIds: z.array(z.string().trim().min(1).max(200)).max(20),
      bridgeToken: z.string().min(1).max(500).optional(),
      currentToken: z.string().max(500).optional(),
    })
```

**Response:**

```ts
z.object({ ok: z.literal(true), ownerMemberIds: z.array(z.string()) })
```
