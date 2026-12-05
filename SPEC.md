# SPEC — Thank You Engine (what the rebuild must be)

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


A full-stack TypeScript Space, slug `thank-you-engine`. The home of the
**Gratitude Agent**: a member's Muse runs their gratitude department —
watches for the moments a thank-you is owed, drafts the note, gets the
owner's yes, mails a real card through the member's own thanks.io
account, and tracks every one.

## The areas (declared in code; the Space renders what is declared)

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
2. **FIND LEADS — the Grow unlock (one area, locked).** "Grow" is not
   a separate area: Find Leads IS the Grow unlock. It does exactly one
   thing: **find leads.** One run (the one input: business type +
   town — or any place on earth; the search is unlimited worldwide)
   finds **leads — unlimited, no cap on how many** (Dave, 2026-12-05),
   each with its public facts and source URLs,
   saved to the board. **Find Leads contacts no one** — no DM drafts,
   no email drafts, no videos-by-DM, no conversation-opening of any
   kind happens inside this area — Find Leads finds and stores,
   full stop. (The board does hold the member-Muse outreach lane's
   drafts for approval — stored via the `draftOutreach` write-back —
   but that lane is the member's Muse working outside this unlock;
   see the outreach paragraph below. One story, stated once: the
   unlock finds, the member's Muse drafts, the member approves,
   the member's own channels send.)
   **The dual gate (never bend): Find Leads opens only when BOTH are
   true — (1) the member has bought the $19 one-time Find Leads unlock
   (Whop production record), AND (2) a P&R bridge record exists for
   the member. Either one alone stays locked. An invite never opens
   it — an invite carries attribution only.** The lock is enforced
   in code, server-side (kit v1.1.2): `startProspectRun` checks the
   recorded entitlement read-back BEFORE creating a run — the
   member's Muse reads both legs where they live (the Whop purchase
   record; the bridge's `check_my_unlock` / `list_my_spaces`) and
   records them via `recordFindLeadsEntitlement`; no record, or
   either leg missing, refuses with a readable locked reason and
   dispatches nothing, and Autopilot sweeps wait. (In the hosted
   house architecture whoparmy resolves the same two legs
   bridge-side, `resolveFindLeadsAccess` — the identical rule, read
   at the identical two sources.) The gate is **never pitched
   during onboarding**: it surfaces only when the member themselves
   tries to use Find Leads.
   *Outreach is a different lane, outside this unlock:* if the member
   wants the found leads contacted, their own Muse does that
   separately, outside the paid Space — DM + email through the
   member's own channels, per-item approval (the Outreach Agent,
   AGENT.md). That lane is not part of Find Leads, is not unlocked by
   the $19, and never runs inside this area.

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
- **Find Leads runs:** one input → instant dispatch → **real
  businesses — as many as the run finds; there is no run-size cap**
  with public facts + source URLs, saved to the board.
  The run ends there: nothing is drafted, sent, or opened. Any
  outreach the member wants happens later, in the separate Outreach
  Agent lane run by their Muse outside this Space (AGENT.md) — DM
  **and** email drafts matched to each prospect's one real fact
  (ANGLES: Manners/Gratitude, Gap, Dead List, Reviews), member
  approves or skips, per item, per channel, through the member's own
  channels.
- **Autopilot (Grow):** the member's standing brief, OFF by default;
  sweeps find leads only (no drafting, no contact), on the member's
  cadence, inside their caps.

## The rules that never bend

- **Two-tap send gate, everywhere mail moves.** Tap 1 Preview (proof
  images + the exact total) → Tap 2 Send (a separate tap, labelled with
  that exact total). Review and spend never share a tap. A changed
  batch invalidates its preview (fingerprint) and must re-preview.
- **The only total ever quoted** is the exact total `preview-order`
  returns on the member's own account.
- **Outbound to prospects runs on two channels: DM and email. Postal mail to a
  prospect is retired — never send a prospect a thank-you card, never offer
  one as proof, never say a card is on its way to them.** This outbound
  rule governs the **Outreach Agent lane, which lives OUTSIDE this
  Space's paid Find Leads unlock** (see area 2): the member's Muse,
  working separately from the Space, drafts a DM opener **and** an
  outreach email for each prospect it works (each built on one real
  fact, each offering the one Space that fits), and both drafts wait
  for the member's per-item approval. Approved sends go out through
  the member's own channels, by their Muse, and are logged with their
  receipt. The agent never sends unapproved, and never contacts anyone
  during the search step itself. Find Leads itself — the area inside
  this Space — finds and saves leads only; it drafts nothing and
  contacts no one.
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

**65 actions, counted from `source/server/src/actions.ts` at export (2026-12-03).**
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
