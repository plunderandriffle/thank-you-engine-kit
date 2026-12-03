# The Gratitude Agent — a Thank You Engine kit

**Who doesn't want more gratitude in their life?**

This kit rebuilds the **Thank You Engine** — the home of the
**Gratitude Agent**. Not a card tool: a department. The agent watches
for the moments a thank-you is owed, drafts the note, gets the owner's
yes, mails a real card to their customers, and tracks every one.

**Version 1.0.2** · Repo: `plunderandriffle/thank-you-engine-kit` ·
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
opens the conversation (a DM, always; it never mails a prospect a
card). For the businesses that take it on, the agent then runs the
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
   data model, the one cron.
7. **THANK-YOU-ENGINE-SCOPED-PROMPT.md** — the member-facing flow the
   built Space runs for its first win.
8. **screenshots/** — what the original looks like; rebuild against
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

Everything here is instructions. Nothing in this repo sends mail,
spends money, or opens a door on its own: the kit is **inert without
the member's own thanks.io account and their own Muse**, and every
live action runs through the member's own connections and approvals.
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
BYOK spend, no Mission Control, and no full onboarding.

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
   gift is registered server-side when the setup prompt is crafted),
   or a code they mint themselves at /bridge-code when nobody
   referred them. The connect snapshots who referred them — first
   arrival wins, snapshotted once, never re-derived. Arrived cold,
   with no code? Stop here and get one (see the cold-git gate above);
   an unconnected signup cannot be attributed and cannot be fixed
   afterward.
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
its owner's Grow board, keeps finding the *next* businesses whose
sales process ends in silence — and opens with a DM angle matched to
their one real fact.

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
- **DM-only outbound.** A prospect gets a DM built on one real fact —
  never a card, never an email. One bump at 48 hours, then rest.
  Silence is not acceptance.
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
| `VERSION` | The kit version: 1.0.2. |
| `ONBOARDING-AUDIT.md` | Step 0 + Step 1 of every build: skills need-vs-have, keys need-vs-have, the setup report that gates the build. |
| `BUILD-PROMPT.md` | The paste-ready build order for a recipient's Muse — audit first, then the build, one verification per lane, closing setup report. |
| `SPEC.md` | What the Space is: the three areas, the flows, the action contract, the rules in build form. |
| `SCHEMA.md` | The data model as structure — every table, no data. |
| `EXECUTOR.md` | The one scheduled lane: the 15-minute backstop cron and what it does (and never does). |
| `KEYS.md` | The keys/connections checklist — service, purpose, required/optional, where the recipient gets their own, the verification call. Names only. |
| `THANK-YOU-ENGINE-SCOPED-PROMPT.md` | The member-facing scoped prompt: the first-win walkthrough a member pastes into their own Muse. |
| `skills/seo-gaps/` | Supporting skill (Grow audits): the deterministic SEO/AI-visibility gap scanner. Fallback: skip audits; the rest of Grow still works. Its scanner scripts live in the house skills library under the same name — the Space calls the skill, never a second engine. |
| `skills/home-portrait-artist/` | Supporting skill (art route 2): the locked paint chain for new-home card fronts. Fallback: the Studio and simple-front art routes. |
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
  by design: the step-0 connect carries the attribution snapshot,
  the signup-link resolution, and the member's own affiliate-code
  save. No BYOK spend, no Mission Control, no full onboarding rides
  on it. (Affiliate Manager's wider surface and Grow arrive after
  the first win, as an invitation.)

## Handover — the pin rule

This repo is canonical for this kit. A handover cites **this repo +
the full pinned commit SHA** + the version — consumers fetch at the
pin, never a floating branch, when exactness matters. The run that
created v1.0.2 records its pin in the Space Onboarding Registry entry
for Thank You Engine; that entry (depth `scoped`, prompt-only
handover via the scoped prompt in this kit) is how a giver's Muse
finds this kit at give time.

**Honest state of v1.0.2:** v1.0.2 changes no behavior — it folds
the Day-0 Muse Mail lines and the SEO Lite giver's-note bullet
(Dave, 2026-12-03) into this kit's scoped prompt, so the kit copy
and the onboarding-kit copy of the prompt are byte-identical again;
the v1.0.1 signup-leg text is unchanged. v1.0.1 changed the signup
leg only — the referral chain and the bridge-code gate (Dave,
2026-12-03): the new member signs up through their referrer's
resolved link, and the link is only ever obtained through the
bridge-lite connect. The
Space this kit rebuilds is live and its Send flow has completed end
to end in thanks.io test mode (preview → send → read-back, $0.00
charged, nothing mailed); the raw-link strip, Add Customers chat,
and saved brand shipped live 2026-12-03. A fresh-account end-to-end
run of THIS kit (a new member's Muse rebuilding from these files
alone) has not yet happened — until it does, that leg is labeled
**Unverified** here, on purpose.
