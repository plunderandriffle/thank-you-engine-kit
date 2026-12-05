# The Gratitude Agent — a Thank You Engine kit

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


**Who doesn't want more gratitude in their life?**

This kit rebuilds the **Thank You Engine** — the home of the
**Gratitude Agent**. Not a card tool: a department. The agent watches
for the moments a thank-you is owed, drafts the note, gets the owner's
yes, mails a real card to their customers, and tracks every one.

**Version 1.1.4** · Repo: `plunderandriffle/thank-you-engine-kit` ·
**Lane:** this is a free house Space given away as a first-win door —
Lane 1's shelf, at no price: the Send side is free, and the Grow /
Find Leads unlock is a separate ecosystem step that is never part of
this kit's sale and never pitched during setup.

## The mission (read this first — it is why the kit exists)

**Muse has a standing goal: find businesses who need more gratitude
in their daily sales processes.**

Here is what that looks like from a business's real facts. A sale
closes. A job finishes. An invoice gets paid. And then — silence. No
thank-you step in the process at all. Nobody decided to be ungrateful;
the moment just has no owner, so it never happens.

The Gratitude Agent's job is to spot that gap and close it. It reads
the public facts — reviews that keep mentioning the personal touches,
a business that plainly runs on referrals and repeat work, an owner
who thanks customers in posts but has no system behind it — and it
**finds** those businesses: that is what this Space's Find Leads area
does (leads with their sources — unlimited, no cap — and it contacts no one). Opening
the conversation is a separate step the member's Muse takes outside
this Space, in its Outreach Agent lane (a DM and an email, each
drafted for the owner's approval; it never mails a prospect a card).
For the businesses that take it on, the agent then runs the
whole department: it keeps the customer list connected, notices the
moments, writes the notes, designs the cards, and reports — sent,
scanned, replied, cost — like a department head. The owner does one
thing: approve.

That is a goal Muse works toward, stated plainly — never a promised
outcome for any business. No guaranteed replies, referrals, or income
appear anywhere in this kit, because none exist to promise.

## READ FIRST — the start-here order

You are a Muse with no house context. Read in this order:

1. **MANIFEST.json** — verify your copy: recompute sha256 + byte size
   for every file and compare. A copy that doesn't match its manifest
   doesn't ship.
2. **This README** — what this is, who it's for, the rules.
3. **ONBOARDING-AUDIT.md** — Step 0 + Step 1, run before any build.
4. **KEYS.md** — the keys/connections checklist (names only).
5. **BUILD-PROMPT.md** — the build order, one verification per lane.
6. **SPEC.md** + **SCHEMA.md** + **EXECUTOR.md** — what to build, the
   data model (SCHEMA is a map; the real DDL ships in `source/drizzle/`),
   the one cron.
7. **source/** — the buildable source itself: a verbatim, pinned export
   of the live Space (server, client, `space.json`, `package.json`,
   all 14 migrations). The Space SDK ships inside the kit:
   `package.json` depends on `"@hatch/space-sdk":
   "file:./vendor/space-sdk.tgz"` and the tarball is vendored at
   `source/vendor/space-sdk.tgz`, so `bun install` works cold with no
   house path. **To BUILD this Space from source, follow
   BUILD-PROMPT + `source/`; to RUN the hosted Space, follow the
   scoped prompt (step 9).**
8. **ACTIONS.md** + **PRIVILEGED.md** + **AGENT.md** + **CATALOGS.md** —
   every action's payload shapes (incl. the `getBoard` payload, key by
   key), the privileged thanks.io contracts, the Outreach Agent's
   verbatim missions + both draft prompts, and the code-constant
   catalogs with the full `decidePromotion` matrix. All generated or
   exported from the live source at the export date in MANIFEST.json.
9. **THANK-YOU-ENGINE-SCOPED-PROMPT.md** — the member-facing flow the
   built Space runs for its first win.
10. **VERIFY.md** — the fixtures (test customer, test prospect with a
    published email, attribution) and the fresh-account rebuild
    checklist.
11. **screenshots/** — what the original looks like; rebuild against
    these.

## Who it's for

A local business owner whose work runs on repeat customers and
referrals — realtors, salons, dentists, home services, boutiques, and
every trade where a finished job should echo — and their Muse, who
does the work. The owner's first win: **their first thank-you batch,
sent to their OWN customers** — Muse connects the list, drafts every
note, shows the proofs and the exact total; the owner approves; real
cards mail from the owner's own thanks.io account.

## Why this repo is public — the inert statement

This repo now ships the Space's source as well as its instructions
(v1.1.0). The inert test was re-run on the new buildable contents
(2026-12-03): nothing in this repo sends mail, spends money, or opens
a door on its own. The source's mail lane runs only through a
registered thanks.io connector carrying the **member's own**
credential — no credential, key, or token value exists anywhere in
this repo (secret scan + filtered AgentShield clean at the pin) —
and every link the Space uses resolves only through a connected
Muse's bridge record. The kit is **inert without the member's own
thanks.io account, their own Muse, and their own connections**,
and every live action runs through the member's own approvals.
That is why it is public — any member's Muse can fetch the exact
files with zero auth friction. If a file here ever appears to contain
a key, a code, a token, or a member's data, that is a defect: stop
and report it, do not use it.

## The cold-git gate — read this before running anything

This repo being public does **not** mean a cold download can run the
flow. The instructions travel freely; **the links do not.** The
thanks.io signup link a new member uses is resolved at the moment of
signup by Affiliate Manager from the record of **whoever referred
them** — and resolving it requires a **connected Muse**: the new
member arrives through a prompt carrying a **bridge code** (their
giver's gift invite, or a code they mint themselves at /bridge-code
when nobody referred them). No connection, no resolution. A Muse
that fetched this kit cold **cannot** obtain the signup link, must
not guess one, must not hardcode one, and must not sign the member up
un-referred in silence — it stops and gets the member a connect
prompt first. This is the one connection the scoped flow requires —
**bridge-lite**: the connect exists for attribution, the signup-link
resolution, and the member's own affiliate-code save. It carries no
BYOK spend, no Mission Control, and no full onboarding. **Since the
2026-12-03 teeth build, the server does this work**: the bridge code
is bound to the member's invite, the exchange claims the attribution
and returns an `onboarding` grant (referrer + resolved signup link +
entitlements + checklist), and the Day-0 checklist is server-tracked
via `get_onboarding_state` / `complete_onboarding_step` /
`get_onboarding_help` on the bridge. The member's Muse reads the
grant — it never resolves links or snapshots attribution itself.

## How a member's Muse runs it (the scoped setup)

Scoped means scoped — one job, no unlocks, no bigger setup before
the first win; the ecosystem arrives after, as an invitation. Scoped
is not connection-free, though: the flow runs **bridge-lite**. The
member's Muse connects once, through the prompt-with-a-bridge-code
the member arrived with, and that single connection does exactly
three things — attribution, the signup-link resolution, and the
member's own affiliate-code save. No BYOK spend rides on it, no
Mission Control is required, and it is not the full onboarding route.

1. **Connect (bridge-lite — step 0)** — the member pastes the prompt
   carrying their bridge code: from their giver's gift invite (the
   code is minted bound to that invite), or a code they mint
   themselves at /bridge-code when nobody referred them. At the
   exchange the SERVER claims who referred them — first arrival
   wins, claimed once, never overwritten — and returns the
   `onboarding` grant; the member's Muse reads it back with
   `get_onboarding_state` and asks `get_onboarding_help` whenever
   it is unsure. A dead or expired invite refuses the exchange.
   Arrived cold, with no code? Stop here and get one (see the
   cold-git gate above); an unconnected signup cannot be attributed
   and cannot be fixed afterward.
2. **Learn the business** — what they sell, who their customers are,
   how a customer buys. One question at a time.
3. **Resolve the signup link, then connect thanks.io** — before any
   signup, Muse resolves the thanks.io signup link from the
   **referrer's** record via Affiliate Manager — never from the
   member's own record (they have none yet), never from this kit,
   never hardcoded, never pasted in by anyone. The ladder: the
   referrer's saved thanks.io link → use it. No referrer → the admin
   default, resolved from the admin's record the same way. A referrer
   who has NOT saved their thanks.io link → an honest gap: Muse
   tells the member plainly ("your inviter hasn't saved their
   thanks.io link yet — you can sign up un-referred, or wait") and
   the member chooses; a wrong-attribution signup is never made
   silently. Then the member signs up **through the resolved link**
   (the free $10 trial starts it; the exact cost of any batch settles
   at the preview total on their account), does the password/payment
   steps with their own hands, and enters their API key through
   secure entry only. Muse verifies with `get-account-info`. Once
   the account exists, Muse reads the member's **own** affiliate
   code (bottom-left of the thanks.io screen) and saves it on the
   member's record over the bridge (`save_my_offer`, step
   `thanksio`), read back with `list_my_offers` — **joining ≠
   owning**: they signed up under their referrer's link; the code
   they save is their own, for the people they will refer.
4. **Chat about where the customers live** — Muse *asks*: Google
   Sheets? A CRM — which one? The invoicing or job system? A file?
   Then Muse sets that source up itself and pulls the customers in
   (cleaned, deduped, missing-address flagged, never looked up for
   pay).
5. **Ask about automation** — same chat: pull closed deals
   automatically as they close? A yes sets up a standing sync on the
   member's source, so each new closed deal lands as a gratitude
   moment with its note drafted. A no rests. Either way, **nothing
   ever auto-sends.**
6. **Save the brand once** — business name, website, sign-off name,
   stored as structured fields and read back as proof. The card art
   and note sign-offs use it from then on; nobody re-pastes a website.
7. **The first batch** — Muse drafts warm, specific notes for 4–5
   past clients, shows ALL the drafts and the exact total, and waits.
   The member's tap orders it; Muse reads the order state back and
   says plainly what happened (mailed is not delivered).
8. **Then the department runs** — Muse watches for the moments,
   brings drafts, tracks every card, and reports. The member's first
   **50 sends run with no upgrade ask of any kind** — the work runs on
   their own Muse, their own search, their own account.

And in the background, the mission continues: the same Muse, working
its owner's Find Leads board, keeps finding the *next* businesses
whose sales process ends in silence — run after run, with sources, and
no contact made. Whether and how to open a conversation with any of
them is the member's call, carried out by their Muse in the separate
Outreach Agent lane outside this Space.

## Kit deviations from the live house Space (2026-12-03 correction cycle)

This kit's `source/` began as a verbatim export of the live house
Space. The packaging deviations below are deliberate and documented —
the live house Space itself is unchanged (its deploy is held), and
each deviation exists so a cold build from this kit alone works and
tells the truth:

1. **`source/package.json`** — the Space SDK dependency points at the
   vendored tarball (`file:./vendor/space-sdk.tgz`, shipped in this kit)
   instead of a house install path, so the build works cold.
2. **Find Leads is UNLIMITED** — `startProspectRun`'s description and
   the prospecting mission carry no run-size cap in this kit, and
   `saveProspects` accepts write-backs of any size (Dave, 2026-12-05:
   the 50 limitation is removed; this supersedes the 2026-12-03 run
   size of 50), where the live house Space still carries its older
   6–10 / batch-10 text. Autopilot sweeps keep their own member-set
   batch size — a per-sweep pacing control — unchanged.
3. **Vendor-client cold route (v1.1.2, Phase E finding N1)** — the
   privileged layer resolves the mail-vendor client from the MEMBER's
   own connector registration (`THANKS_IO_CLIENT_PATH`, else
   `<SPACE_WORKSPACE_ROOT>/custom-connectors/custom.thanks-io/bin/client.py`),
   never a hardcoded house path; the two file-reading handlers confine
   to the member's workspace root the same way. PRIVILEGED.md
   §"Vendor client — the cold route" is the contract.
4. **Paint-lane assets ship in the kit (v1.1.2, finding N2)** — the
   four approved style-reference paintings are IN the kit at
   `source/assets/style-references/` (byte-identical to the approved
   Closing Frame references) and install to
   `<workspace>/thank-you-engine/assets/style-references/` at build
   time (BUILD-PROMPT Step 1b); `PAINT_FILE_DIR` resolves under the
   member's workspace too. No house path remains in the shipped
   server/client source.
5. **Find Leads dual gate enforced in the kit source (v1.1.2,
   finding N3)** — `startProspectRun` checks a recorded entitlement
   read-back (`recordFindLeadsEntitlement`: both the $19 Whop
   purchase leg AND the P&R bridge-record leg, read by the member's
   Muse where they live) before creating a run, and refuses with a
   readable locked reason when either is missing; Autopilot sweeps
   wait the same way, and `getBoard` exposes `find_leads_access`.
   The hosted house architecture resolves the same two legs
   bridge-side in whoparmy (`resolveFindLeadsAccess`); this is the
   identical rule, enforced in-Space for a cold rebuild.

## The rules that never bend

- **Two taps, always:** Preview (proofs + exact total) and Send (a
  separate tap, labelled with that total) never share a tap. Nothing
  mails without the owner's approval of that specific batch.
- **No raw links — Affiliate Manager decides.** This kit, and the
  Space it builds, carry offer IDENTITIES only: IDs, never URLs.
  Affiliate Manager picks the ONE offer that fits a business — from
  its type and its real facts — and resolves the link at the moment
  of use from the member's own record. The decision is deterministic
  code, not a model's guess. No saved link means the action refuses
  honestly; there is no hardcoded fallback anywhere.
- **DM + email outbound — postal to prospects retired.** In the
  Outreach Agent lane — the member's Muse working **outside** this
  Space and its Find Leads unlock — a prospect gets a DM opener **and**
  an outreach email, each built on one real fact, each waiting for the
  owner's per-item, per-channel approval, and each sent only through
  the owner's own channels. Never a card to a prospect. One bump at 48
  hours on DMs, then rest. Silence is not acceptance. **Find Leads
  itself sends none of this: it finds leads and contacts no one.**
- **A scan is a scan.** QR scans are reported as scans — never dressed
  up as sales, leads, or results. Mail state words come only from
  order read-backs.
- **No upgrade pitch in onboarding.** Grow / Find Leads is never
  mentioned while a member sets up or sends. It surfaces once, in
  context, only when the member themselves tries to use it.
- **Keys are names, never values** — secure entry only, and read-back
  shows saved-or-not, never the value.

## What's in here

| File | What it is |
|---|---|
| `README.md` | This front door — the mission, the procedure, the rules. |
| `MANIFEST.json` | sha256 + byte size for every file, plus the version. Verify before relying on a copy. |
| `VERSION` | The kit version: 1.1.4. |
| `ONBOARDING-AUDIT.md` | Step 0 + Step 1 of every build: skills need-vs-have, keys need-vs-have, the setup report that gates the build. |
| `BUILD-PROMPT.md` | The paste-ready build order for a recipient's Muse — audit first, then the build, one verification per lane, closing setup report. |
| `SPEC.md` | What the Space is: the areas (Send open; Find Leads — the Grow unlock), the flows, the action contract, the rules in build form. |
| `SCHEMA.md` | A map of the shipped SQL (table → migration file → purpose), incl. the per-channel prospect fields. The DDL itself ships in `source/drizzle/`. |
| `EXECUTOR.md` | The one scheduled lane: the 15-minute backstop cron and what it does (and never does). |
| `KEYS.md` | The keys/connections checklist — service, purpose, required/optional, where the recipient gets their own, the verification call. Names only. |
| `THANK-YOU-ENGINE-SCOPED-PROMPT.md` | The member-facing scoped prompt: the first-win walkthrough a member pastes into their own Muse. |
| `source/` | The buildable source: verbatim pinned export of the live Space — `space.json`, `package.json`, `server/src/` (actions, schema, privileged), `client/src/`, and `drizzle/` (all 14 migrations). Byte-identical to the live tree at the export date in MANIFEST.json (sha256-verified). |
| `ACTIONS.md` | All 65 actions: verbatim descriptions + Zod request/response shapes, generated from `source/server/src/actions.ts`; the `getBoard` payload spelled out key by key. |
| `PRIVILEGED.md` | The 12 privileged-layer contracts (thanks.io account, preview-order, send, Studio, image templates, order reads, painting publish): shapes, capabilities, registration, and the test-mode read that proves each. |
| `AGENT.md` | The Outreach Agent verbatim: search mission, both draft prompts (DM + email), ANGLES opener shapes, COPY §4 email shape, follow-up/reply rules, the channel rule. |
| `CATALOGS.md` | Code-constant catalogs verbatim: `MAIL_FORMATS` with per-format trial counts, `FIXED_OFFERS`, and the full `decidePromotion` matrix. |
| `VERIFY.md` | Fixtures (test customer, test prospect with a published email, attribution, board payload) with expected output shapes, plus the fresh-account rebuild checklist. |
| `skills/seo-gaps/` | Supporting skill (Grow audits): the deterministic SEO/AI-visibility gap scanner, **scripts bundled in the folder** — it runs cold from this kit. Fallback: skip audits; the rest of Grow still works. The Space calls the skill, never a second engine. |

**The wider skill library — `member-skills` (pinned reference, Wave 1 Phase C7):** the full member skill library (arrival core + this Space's pack + library + graduation sets) ships as its own member-gated repo: **`plunderandriffle/member-skills` (PRIVATE), pinned commit `777d75af6e32b40264ac8f08a18d06d38f9ad180`**. It is private because third-party license fields are still Unverified (D2) — members fetch it by entitlement, never anonymously. This kit's bundled `skills/seo-gaps/` is the canonical scrubbed copy for this Space; the rest of the member's skills come from that pin, verified against its MANIFEST (1,188/1,188 files at assembly). Fetch at the pin, never a floating branch.
| `screenshots/` | Real captures of the original Space (home, full page, mobile) with a caption file — the rebuild is matched against these. |

## Keys it needs (summary — KEYS.md is the checklist)

- **Muse account** — required. The member's Muse runs everything.
- **Thanks.io account + API key** — required. Their account, their
  signup — through the link Affiliate Manager resolves from their
  **referrer's** record at signup time (the ladder is in the setup
  above; the link never comes from this kit and is never pasted in
  by anyone), their key through secure entry. Verified by
  `get-account-info`.
- **Their customer list** — required. Wherever it lives; their Muse
  asks and connects it.
- **P&R bridge record (bridge-lite)** — required for the flow, light
  by design: the step-0 exchange claims the attribution server-side,
  resolves the signup link into the grant, and pre-stages the
  server-tracked Day-0 checklist the member's own affiliate-code
  save lands on. No BYOK spend, no Mission Control, no full
  onboarding rides on it. (Affiliate Manager's wider surface and
  Grow arrive after the first win, as an invitation.)

## Handover — the pin rule

This repo is canonical for this kit. A handover cites **this repo +
the full pinned commit SHA** + the version — consumers fetch at the
pin, never a floating branch, when exactness matters. The run that
created v1.1.0 records its pin in the Space Onboarding Registry entry
for Thank You Engine; that entry (depth `scoped`, prompt-only
handover via the scoped prompt in this kit) is how a giver's Muse
finds this kit at give time.

**Honest state of v1.1.4:** v1.1.4 carries two member-facing changes on top of v1.1.3. (1) **Find Leads is UNLIMITED** (Dave, 2026-12-05): the 50-lead cap is removed end to end — the `saveProspects` schema has no count cap, member prospecting missions batch-save until the full result set is saved (no silent truncation at any number), and all current-model copy reads unlimited; the dual gate ($19 purchase AND a P&R bridge record, either alone locked) is unchanged and still enforced in code; the Autopilot per-sweep batch cap remains as a pacing control, not a member limit. (2) **The Telegram Bot upsell card** ships in the Grow section only — never in onboarding, never on the Send side, never during sending: the $19 one-time Telegram Bot offer (Whop plan `plan_I6y0fFdQePcuK`) presented as this Space's upgrade, with BotFather named as the buyer's one manual step. Verified from the kit tree at this release: cold `bun install`, server + client typechecks clean, server bundle built, local harness **19/19 PASS** (the v1.1.3 fixture set plus the inverted unlimited fixture — a 51-lead write-back saves all 51, `skipped_over_cap: 0`), manifest 63/63. The client bundle is produced by the Space build pipeline at redeploy, not from the kit tree. F1 (agent-to-agent connect) and F5 (first win) still have not run — the kit stays Unverified. v1.1.3 is a docs-only teeth-alignment release on top of v1.1.2 — no source changes: README, KEYS.md and the scoped prompt now speak the live teeth build's language (the bridge code is bound to the invite, the exchange claims attribution server-side and returns the `onboarding` grant, and the Day-0 checklist is server-tracked via `get_onboarding_state` / `complete_onboarding_step` / `get_onboarding_help`). The v1.1.2 source at this release was re-verified cold in two separate sessions (Phase E Run 4, and a re-run in a fresh chat on 2026-12-03): manifest 63/63, cold `bun install`, server + client typechecks clean, harness 18/18 PASS, dual gate PASS, 0 inventions; F1 (agent-to-agent connect) and F5 (first win) still have not run. v1.1.2 is the N-fix release on top of v1.1.1: the Phase E cold re-run's deeper findings are fixed in the shipped source — the privileged vendor client resolves from the member's own environment (no house path, N1), the paint lane's four style-reference paintings ship in the kit with member-relative paths (N2), the Find Leads dual gate is enforced in code via a recorded entitlement read-back with a VERIFY fixture and harness checks (N3), VERIFY Fixture 2 and the docs tell one story about the outreach lane (N4), and the harness README is kit-relative (N5). Verified in this cycle from the kit tree itself: cold `bun install`, server + client typechecks clean, local harness 18/18 PASS. v1.1.1 was the correction-cycle release on top of v1.1.0 (which made the kit buildable): every document now carries a provenance header framing it as this kit's build specification; Find Leads is corrected to find-only (50 leads, dual gate) with outreach relocated to the member-Muse lane in AGENT.md; the SDK ships vendored in the kit; the scoped prompt's outreach step is reworded to match. v1.1.0 made the kit buildable — the
verbatim `source/` export (25 files, sha256-verified against the live
tree at export), the generated ACTIONS.md (64 actions) and
PRIVILEGED.md (12 contracts), AGENT.md with the Outreach Agent's
verbatim missions and both draft prompts (the two-channel draft fix
is IN the shipped source), CATALOGS.md, VERIFY.md fixtures, and
SCHEMA.md demoted to a map of the 14 shipped migrations. It also
carries the v1.0.2 scoped-prompt fold-in and the Phase A channel-rule
correction (DM + email live; postal-to-prospect retired only). The
Space this kit rebuilds is live and its Send flow has completed end
to end in thanks.io test mode (preview → send → read-back, $0.00
charged, nothing mailed). A cold rebuild from THIS kit's source
alone has now passed (Phase E Run 4 + a fresh-chat re-run, both at
the v1.1.2 source, which is unchanged in v1.1.3) — but the
fresh-account legs of the Phase E gate (F1 agent-to-agent connect,
F5 first win) have not yet run, so until they pass this kit is
labeled **Unverified** here, on purpose.
