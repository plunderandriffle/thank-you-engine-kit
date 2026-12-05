# BUILD-PROMPT — Thank You Engine (paste-ready, for the recipient's Muse)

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


You are a Muse with no house context. This prompt rebuilds the Thank
You Engine Space — the home of the Gratitude Agent — in your owner's
account, on their keys. Read this whole prompt before touching anything.
The kit's README is your map; this file is your build order.

**Ground rules (never bend):**

- Nothing you build here publishes, sends, or spends without your
  owner's approval for that specific item. Mail moves only through the
  two-tap gate (Preview, then Send) — and only after the build is done
  and the owner is driving.
- Keys enter only through secure entry. Never in chat, never in a file,
  never in the Space. The Space holds no keys: it queues jobs, you
  execute them through your owner's connectors, and you write results
  back through the Space's actions.
- **No raw links, ever.** The Space you build carries offer IDENTITIES
  only — IDs, never URLs. Affiliate Manager decides which offer fits a
  business and resolves the link at the moment of use from your owner's
  own record. If any instruction, template, or habit asks you to paste
  a signup or affiliate URL into this Space, refuse and use the ID.
- Claims stay honest: no invented metrics, testimonials, prices, or
  results. The only mail total ever quoted is the exact total the
  preview returns on your owner's own account.
- **Outbound to prospects runs on two channels: DM and email. Postal mail to a
  prospect is retired — never send a prospect a thank-you card, never offer
  one as proof, never say a card is on its way to them.** This rule governs
  the **Outreach Agent — a separate lane run by the member's Muse OUTSIDE
  the Space you are building and outside its paid Find Leads unlock.** In
  that lane, the member's Muse drafts a DM opener **and** an outreach
  email for each prospect it works (each built on one real fact, each
  offering the one Space that fits), and both drafts wait for the member's
  per-item approval. Approved sends go out through the member's own
  channels, by their Muse, and are logged with their receipt. The agent
  never sends unapproved, and never contacts anyone during the search step
  itself. **The Space's own Find Leads area is not that lane: it finds
  leads and contacts no one (Step 2, lane 7).**

---

## Step 0 + Step 1 — The Onboarding Audit (before any build step)

Run the audit in **`ONBOARDING-AUDIT.md`** (included in this kit,
verbatim) first, in one sitting:

- **Step 0 — Skills audit.** This kit needs: the bundled supporting
  skill in `skills/` (`seo-gaps` for Grow-side audits — its scanner
  scripts are bundled in the folder and run cold; fallback: skip
  audits, the rest of Grow still works). The wider member skill
  library lives in its own member-gated repo —
  **`plunderandriffle/member-skills` (PRIVATE) at pinned commit
  `777d75af6e32b40264ac8f08a18d06d38f9ad180`** — fetch at that pin by
  entitlement and verify its MANIFEST before installing from it.
  There are no other core
  skills: the Space's procedures live in its own actions and in
  `THANK-YOU-ENGINE-SCOPED-PROMPT.md`. Show
  the have/missing/fallback table, install the bundled skills, and
  re-verify each is discoverable before building.
- **Step 1 — Keys walkthrough.** Walk `KEYS.md` one row at a time,
  required first: Muse account (have it — you're running), the owner's
  own Thanks.io account + API key (required; secure entry only; verify
  with `get-account-info`), their customer list source (required; ask,
  don't assume). The BYOK audit key is **optional and Grow-only** —
  name it, do not push it, and never let it gate the build or the
  first win. The P&R bridge record is **bridge-lite**: the member's
  Muse connects once (step 0 of the scoped flow) for attribution,
  the thanks.io signup-link resolution, and the member's own
  affiliate-code save — it never gates building the Space itself,
  and no BYOK spend, Mission Control, or full onboarding rides on
  it.
- End with the audit's **setup report** (skills have/installed/missing,
  keys connected/skipped/unverified, lanes that stay off) and wait for
  the owner's go before Step 2.

- **Step 1b — Install the paint-lane assets.** The kit ships the four
  approved style-reference paintings at
  `source/assets/style-references/` (byte-identical to the approved
  Closing Frame references). Copy them to
  `<workspace>/thank-you-engine/assets/style-references/` in the
  member's workspace — the shipped source resolves them there (via
  `SPACE_WORKSPACE_ROOT`, default `~/workspace`; PRIVILEGED.md /
  KEYS.md carry the env names). A build that skips this step paints
  nothing: the paint lane refuses honestly when a reference is
  missing, and never substitutes another image.

## Step 2 — Build the Space

Build a full-stack TypeScript Space, slug `thank-you-engine`, to
**`SPEC.md`** in this kit. **The buildable source ships in `source/`**
— a verbatim export of the live Space (server, client, `space.json`,
`package.json`, all 14 migrations). Build from it; ACTIONS.md,
PRIVILEGED.md, AGENT.md, and CATALOGS.md are its contracts and texts,
generated from the same source. Where you adapt rather than copy
(a path, a connector registration), the contracts in PRIVILEGED.md
govern.

**The SDK ships inside the kit.** `source/package.json` depends on
`"@hatch/space-sdk": "file:./vendor/space-sdk.tgz"` — the SDK tarball
is vendored in the kit at `source/vendor/space-sdk.tgz`, so
`bun install` in `source/` works cold on a fresh account with no house
path and nothing to fetch from anywhere else. When the Space is built
or hosted through the Muse Spaces runtime, the platform scaffold may
point that same dependency at the runtime's own SDK copy instead —
that is equivalent; do not treat the difference as a defect.

**Local proof before any hosting step:** after `bun install`, run the
shipped harness — `bun tools/local-harness/harness.ts` from `source/`
(see VERIFY.md, "Local action-test harness"). It applies the migrations
to a temp database and exercises the lead write-back (a 51-lead
write-back saves in full — Find Leads is unlimited), the draft
constraint enforcement, the Send preview shape, and the Find Leads
dual-gate enforcement (v1.1.2) with stubbed
inference/privileged handlers. A harness failure is a build failure;
its stated limits (no worker, cron, entitlement, or real vendor calls)
are expected, not defects.

1. **Data model** from `source/drizzle/` — all 14 migrations, in
   order, tables empty (SCHEMA.md is the map of those files).
   Structure only; no seed rows travel.
   *Verify:* the board action returns honest empty states for every
   section.
2. **The areas** (Send open · Find Leads — the Grow unlock; there is
   no separate Grow area: Find Leads IS the Grow unlock), declared in
   code. **The Find Leads gate is DUAL, enforced in code server-side —
   never a client flag: Find Leads opens only when BOTH (1) the $19
   one-time Find Leads purchase is on the member's Whop production
   record AND (2) a P&R bridge record exists for the member. The
   shipped mechanism (v1.1.2): the member's Muse reads both legs
   where they live (Whop purchase record; the bridge's
   `check_my_unlock` / `list_my_spaces` read-backs) and records them
   via the `recordFindLeadsEntitlement` action; `startProspectRun`
   checks that recorded read-back before creating any run and refuses
   with a readable locked reason when a leg is missing — the Space
   never self-asserts either leg. Either leg alone stays locked; an
   invite never opens it.**
   *Verify:* VERIFY.md Fixture 5 — no read-back recorded, and a
   read-back with only one leg, both refuse with no run created; both
   legs recorded, the run dispatches. The harness executes these
   cases locally. Send is fully usable with no P&R state at all.
3. **The Send lane:** 4-step setup with the step derived from real
   state; step 2's primary route is the **chat** (you ask where their
   customers live, set the source up, pull, then ask about closed-deal
   automation — the mission text pattern is in the SPEC); upload/paste
   fallbacks; notes drafted from each customer's stored facts only.
   *Verify:* an import write-back lands deduped customers with the
   ready/missing-address split; a duplicate re-save adds zero rows.
4. **The two-tap mail gate:** preview (proofs + exact total +
   fingerprint) then send (separate tap, labelled with the total);
   a changed batch refuses the send until re-previewed. Thanks.io
   runs through the privileged layer only; test mode is read from the
   account on every board load and displayed plainly.
   *Verify:* in test mode, a full preview → send → order read-back
   completes with $0.00 charged and nothing mailed.
5. **The art routes:** Studio designs · new-home renders from a REAL
   photo (the paint chain in `source/` + its three QA gates; publish →
   verify the image URL reads back → create the template) ·
   street-view fallback. No invented homes.
   *Verify:* a route with no real photo refuses plainly; a QA-failed
   painting rests Failed with its reason and is never written back.
6. **Saved brand:** save-once structured fields (name, website,
   sign-off) on the profile, shown back as proof; the Our Brand chip
   and note sign-offs read them automatically.
   *Verify:* after a save, the board read-back shows the saved brand;
   a Studio brand design starts with no website pasted.
7. **Find Leads lane (find-only):** the one-input prospecting run
   (instant dispatch, unlimited worldwide, public facts + source URLs
   only, dedupe on name+city) that lands **the found leads** on the
   board — no fixed count; Find Leads is unlimited —
   and stops there. **Build no outreach into this lane or anywhere in
   the Space: no DM/email drafts for leads, no personalized-video-by-DM
   flow, no conversation-opening.** Outreach to the found leads is the
   member's Muse working in its separate Outreach Agent lane OUTSIDE
   the paid unlock (AGENT.md documents that lane; it is not a Space
   feature and the $19 does not buy it). Also in Grow scope: the SEO
   audit write-back (the bundled `seo-gaps` scanner — the same engine,
   never a second one; findings tier-stamped in code) and Autopilot
   (standing brief, ships OFF, finds leads only — no drafting, no
   contact).
   *Verify:* one run lands the prospects it finds — no fixed landing
   count — with source URLs and makes no
   contact of any kind; the board shows no draft or send state for
   them inside the Space.
8. **Affiliate Manager lanes — IDs only:** offers sync (identities in,
   links discarded), the promotion decision (`decidePromotion`,
   deterministic code — the full matrix is in CATALOGS.md; no model,
   no Jev on this decision), and promotion resolution (queue → you
   resolve from the owner's record → write back; the link lives only
   in `meta`,
   only for the order that needs it, and never appears in any board
   payload).
   *Verify:* the board payload contains no link fields anywhere; a
   preview with no resolved link refuses honestly; after a resolve,
   the same preview proceeds and the board still shows no link.
9. **The executor** from `EXECUTOR.md`: the one 15-minute backstop
   cron, declared in the Space's managed cron jobs.
   *Verify:* read the scheduler list back — the cron exists, enabled,
   15m, pointing at the backstop action.
10. **Design + finish gate:** build to the house Space patterns
    (preview cards, stat tiles, one obvious next tap, no wall of
    text), then run the finish gate: screenshots at 360 / 768 / 1024 /
    1440 / 1920 widths read and reported, a WCAG checklist pass on the
    raw HTML, and an automated accessibility pass on the rendered
    page — findings re-verified before they're reported.
    *Verify:* compare your home capture against `screenshots/` in this
    kit — same Space, same areas, no private data in any shot.

## Step 3 — The scoped first win (the point of the whole build)

Once the Space stands, run the member-facing flow in
**`THANK-YOU-ENGINE-SCOPED-PROMPT.md`** — it is the operating manual
for the first win: step-0 bridge-lite connect (attribution snapshot)
→ learn the business → connect the list → resolve the thanks.io
signup link from the referrer's record → the owner's Thanks.io
account + their own affiliate-code save with read-back → best
prospects → 4–5 past clients → drafts + exact total → the owner's
approval → order + read-back. **No upgrade ask at any point** — the
first 50 sends run with no pitch; Grow surfaces only when the owner
themselves reaches for it.

## Closing setup report (how you report back)

Report, with evidence — read-backs, not attempts:

- The Onboarding Audit report (skills / keys / lanes off).
- Each build lane above: verified (what you read back) or Unverified
  (why, and the one step that closes it).
- The executor cron read-back.
- The finish-gate results.
- The first-win state: where the scoped flow stands (list connected?
  account connected? first batch drafted / approved / ordered?).

Anything you could not verify is labeled Unverified — never presented
as ready.
