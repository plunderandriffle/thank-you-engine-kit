# SPEC — Thank You Engine (what the rebuild must be)

A full-stack TypeScript Space, slug `thank-you-engine`. The home of the
**Gratitude Agent**: a member's Muse runs their gratitude department —
watches for the moments a thank-you is owed, drafts the note, gets the
owner's yes, mails a real card through the member's own thanks.io
account, and tracks every one.

## The three areas (declared in code; the Space renders what is declared)

1. **SEND — open, keyless.** The scoped door. A member sends
   thank-yous to their OWN customers: 4-step setup (1 connect thanks.io ·
   2 connect your customers · 3 pick the card · 4 Muse writes the
   notes), then batches with the two-tap gate. Sending itself needs
   no P&R key and no BYOK — the mail runs on the member's own
   thanks.io account. The one bridge touch in this path is the
   **signup door** (`door:thanks-io-signup`): the link a NEW member
   signs up through is resolved at signup time from the
   **referrer's** P&R record via Affiliate Manager (bridge-lite —
   see the referral-chain rule below), because a member with no
   account yet has no record of their own to resolve from.
2. **FIND LEADS — the unlock area.** Prospecting (the one input:
   business type + town), SEO audits of prospects' sites, DM opener
   drafts, and the Super Muse personalized-video flow (a short video
   from the member to a lead: the business's name in the first three
   seconds, one real fact on screen, member approves, sent by DM only).
3. **GROW — locked.** Joins the Plunder & Riffle ecosystem (Affiliate
   Manager, the referral loop, agents). The lock is enforced server-side
   by an entitlement read — and it is **never pitched during
   onboarding**: it surfaces only when the member themselves tries to
   use Grow / Find Leads.

## The flows

- **Send setup, step 2 is a chat.** "Chat with Muse about your
  customers": the member's Muse asks where their customers live
  (Google Sheets, their CRM, invoicing/job system, a file), sets that
  source up itself, pulls the customers in, and — in the same chat —
  asks about automation: pull closed deals automatically as they close?
  Yes = a standing sync on their source (a new closed deal lands as a
  gratitude moment, note drafted); no = rests, no nagging. Upload and
  paste stay as fallback routes. **Nothing ever auto-sends.**
- **Saved brand.** The member saves their brand once (business name,
  website, sign-off name — structured fields on the profile). The
  board shows it back as proof ("Verified saved"); the Our Brand art
  route and the note sign-offs use it automatically.
- **Card art, three routes:** ThanksAI Studio designs (free to draw) ·
  a render of the customer's new home from a REAL photo on file (the
  paint chain in `source/`, three QA gates) · thanks.io's
  own street-view photo of the customer's address. No home is ever
  invented; a route with no real photo refuses plainly.
- **Prospecting:** one input → instant dispatch → 6–10 real businesses
  with public facts + source URLs → DM **and** email drafts matched to
  each prospect's one real fact (ANGLES: Manners/Gratitude, Gap, Dead
  List, Reviews) → member approves or skips, per item, per channel.
- **Autopilot (Grow):** the member's standing brief, OFF by default;
  sweeps find + draft only, on the member's cadence, inside their caps.

## The rules that never bend

- **Two-tap send gate, everywhere mail moves.** Tap 1 Preview (proof
  images + the exact total) → Tap 2 Send (a separate tap, labelled with
  that exact total). Review and spend never share a tap. A changed
  batch invalidates its preview (fingerprint) and must re-preview.
- **The only total ever quoted** is the exact total `preview-order`
  returns on the member's own account.
- **Outbound to prospects runs on two channels: DM and email. Postal mail to a
  prospect is retired — never send a prospect a thank-you card, never offer
  one as proof, never say a card is on its way to them.** The Outreach Agent
  finds prospects in search, drafts a DM opener **and** an outreach email for
  each (each built on one real fact, each offering the one Space that fits),
  and both drafts wait for the member's per-item approval. Approved sends go
  out through the member's own channels, by their Muse, and are logged with
  their receipt. The agent never sends unapproved, and never contacts anyone
  during the search step itself.
  A scan is a scan — never dressed up as a sale or a lead.
- **NO raw links (Dave, 2026-12-03).** The Space carries offer
  IDENTITIES only — IDs, never URLs. Affiliate Manager decides which
  offer/Space fits a business and resolves the link at the moment of
  use from the member's P&R record; the resolved link is held
  transiently server-side for that one order and never rendered,
  listed, or stored on a campaign. No saved link = the action refuses
  honestly. No hardcoded fallback, ever.
- **The promotion decision is code, not a model** (`decidePromotion`,
  deterministic): signals from the business's real facts →
  live-confirmed SEO gap → **SEO Audit Stage**; gratitude/referral
  signals → **Thank You Engine**; dead/quiet list → **Dead Lead
  Revival**; thin/stale reviews → **Google Review Engine**;
  replay-stable-only signals rank below gratitude; no fit → nothing
  is promoted. Exactly one offer, or none. No Jev on this decision.
  (The full matrix, as a matrix, is in CATALOGS.md.)
- **The thanks.io signup door resolves to the referrer (Dave,
  2026-12-03).** A new member signs up through their REFERRER's
  saved thanks.io link, resolved from the referrer's record at the
  moment of signup (the referrer comes from the gift-invite /
  referredBy snapshot taken at the bridge-lite connect). Ladder:
  referrer's saved link → no referrer: the admin default, resolved
  from the admin's record → referrer with no saved link: an honest
  gap — the member is told plainly and chooses (un-referred signup,
  or wait); never a silent substitution, never a hardcoded link.
  The link is only ever obtained through a connected Muse — a cold
  download of the public kit cannot resolve one. After signup, the
  member's OWN affiliate code is saved on their own record and read
  back — joining ≠ owning.
- **No upgrade ask in onboarding.** The member's first 50 sends run
  with no upgrade pitch of any kind.
- **Test mode discipline.** The Space reads thanks.io test mode from
  the account on every board load and displays it plainly. Turning
  test mode off is the owner's dashboard action alone.
- **Pending work persists.** Runs, jobs, drafts and batches stay
  visible across reloads with their failure reasons; failures self-heal
  with bounded logged attempts (max 3 per failure class), then rest
  Failed with a manual Retry tap.

## Actions (the rebuild's contract, by lane)

**64 actions, counted from `source/server/src/actions.ts` at export (2026-12-03).**
Every action's verbatim description + Zod request/response shapes are in
**ACTIONS.md** (generated from the same source — the counts cannot drift
apart). The board payload (`getBoard`) is spelled out key by key there.

- **Board:** `getBoard`, `gatewayGetBoard`, `gatewayBridgeInfo`.
- **Send:** `checkThanksConnection`, `recordCustomerSource`,
  `startCustomerImport`, `saveCustomers`, `reportImportFailed`,
  `draftCustomerNotes`, `setCustomerSkipped`, `createSendBatch`,
  `previewSendBatch`, `sendSendBatch`, `saveCardPick`, `saveBrand`,
  `setArtPublishOptIn`.
- **Art:** `startStudioDesign`, `refreshStudioDesign`,
  `refineStudioDesign`, `useStudioArt`, `setArtRoute`, `startHomeRender`,
  `completeHomeRender`, `reportHomeRenderFailed`, `useStreetViewArt`,
  `trackArtworkQr`.
- **Grow / Find Leads:** `startProspectRun`, `saveProspects`,
  `reportRunFailed`, `retryRun`, `draftOutreach`, `setProspectStage`,
  `saveSeoAudit`, `reportSeoAuditFailed`, `startLeadVideo`,
  `saveLeadVideo`, `reportLeadVideoFailed`, `setLeadVideoStage`,
  `saveAutopilotBrief`, `setAutopilotEnabled`, `runAutopilotSweep`.
- **Affiliate Manager lanes:** `queueOffersSync`, `runOffersSync`,
  `completeSyncJob`, `failSyncJob`, `queuePromotionResolve`,
  `runPromotionResolve`, `completeResolveJob`, `recordReferrer`,
  `queueSignupResolve`, `runSignupResolve`, `completeSignupResolveJob`,
  `reportSignupResolveGap`, `chooseSignupFallback`, `queuePayItForward`,
  `updateSettings`.
- **Legacy (read-only history):** `setCampaignMessage`, `previewCampaign`,
  `sendCampaign`, `refreshTracking` — the retired prospect-mail lane; the
  rebuild keeps the refusals, not the function.
- **Gateway (Mission Control / bridge):** `gatewayRequestThankYou`,
  `gatewaySetBridgeToken`, `gatewaySetOwnerMemberIds`.
- **Executor:** `executorBackstop`.
