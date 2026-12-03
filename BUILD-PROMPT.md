# BUILD-PROMPT — Thank You Engine (paste-ready, for the recipient's Muse)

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
  one as proof, never say a card is on its way to them.** The Outreach Agent
  finds prospects in search, drafts a DM opener **and** an outreach email for
  each (each built on one real fact, each offering the one Space that fits),
  and both drafts wait for the member's per-item approval. Approved sends go
  out through the member's own channels, by their Muse, and are logged with
  their receipt. The agent never sends unapproved, and never contacts anyone
  during the search step itself.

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

## Step 2 — Build the Space

Build a full-stack TypeScript Space, slug `thank-you-engine`, to
**`SPEC.md`** in this kit. **The buildable source ships in `source/`**
— a verbatim export of the live Space (server, client, `space.json`,
`package.json`, all 14 migrations). Build from it; ACTIONS.md,
PRIVILEGED.md, AGENT.md, and CATALOGS.md are its contracts and texts,
generated from the same source. Where you adapt rather than copy
(a path, a connector registration), the contracts in PRIVILEGED.md
govern.

1. **Data model** from `source/drizzle/` — all 14 migrations, in
   order, tables empty (SCHEMA.md is the map of those files).
   Structure only; no seed rows travel.
   *Verify:* the board action returns honest empty states for every
   section.
2. **The three areas** (Send open · Find Leads unlock · Grow locked),
   declared in code, with the Grow lock enforced server-side by an
   entitlement read — never a client flag.
   *Verify:* a profile with no ecosystem entitlement sees Grow locked
   and cannot run a Grow action (the refusal reads back); Send is
   fully usable with no P&R state at all.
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
7. **Grow lanes:** the one-input prospecting run (instant dispatch,
   public facts + source URLs only, dedupe on name+city), DM **and**
   email drafts matched to each prospect's one real fact (per-channel
   approval), the SEO audit write-back
   (the bundled `seo-gaps` scanner — the same engine, never a second
   one; findings tier-stamped in code), Autopilot (standing brief,
   ships OFF, finds + drafts only), and the Super Muse
   personalized-video flow for leads (name in the first three seconds,
   one code-picked real fact on screen, DM-only — the video itself is
   a DM piece; the separate email draft lane is lane 7's draft step).
   *Verify:* one run lands prospects with source URLs; one draft names
   its prospect's real fact and contains no link.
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
    kit — same Space, same three areas, no private data in any shot.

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
