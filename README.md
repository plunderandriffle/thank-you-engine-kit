# The Gratitude Agent — a Thank You Engine kit

**Who doesn't want more gratitude in their life?**

This kit rebuilds the **Thank You Engine** — the home of the
**Gratitude Agent**. Not a card tool: a department. The agent watches
for the moments a thank-you is owed, drafts the note, gets the owner's
yes, mails a real card to their customers, and tracks every one.

**Version 1.0.0** · Repo: `plunderandriffle/thank-you-engine-kit` ·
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

## How a member's Muse runs it (the scoped setup)

Scoped means scoped: this Space runs inside the member's Muse on
its own. No bridge route, no unlocks, no bigger setup before the
first win — the ecosystem arrives after, as an invitation.

1. **Learn the business** — what they sell, who their customers are,
   how a customer buys. One question at a time.
2. **Connect thanks.io** — the member signs up for their own account
   (the free $10 trial starts it; the exact cost of any batch settles
   at the preview total on their account), does the password/payment
   steps with their own hands, and enters their API key through
   secure entry only. Muse verifies with `get-account-info`.
3. **Chat about where the customers live** — Muse *asks*: Google
   Sheets? A CRM — which one? The invoicing or job system? A file?
   Then Muse sets that source up itself and pulls the customers in
   (cleaned, deduped, missing-address flagged, never looked up for
   pay).
4. **Ask about automation** — same chat: pull closed deals
   automatically as they close? A yes sets up a standing sync on the
   member's source, so each new closed deal lands as a gratitude
   moment with its note drafted. A no rests. Either way, **nothing
   ever auto-sends.**
5. **Save the brand once** — business name, website, sign-off name,
   stored as structured fields and read back as proof. The card art
   and note sign-offs use it from then on; nobody re-pastes a website.
6. **The first batch** — Muse drafts warm, specific notes for 4–5
   past clients, shows ALL the drafts and the exact total, and waits.
   The member's tap orders it; Muse reads the order state back and
   says plainly what happened (mailed is not delivered).
7. **Then the department runs** — Muse watches for the moments,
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
| `VERSION` | The kit version: 1.0.0. |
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
  signup (through their giver's saved link when one exists — it comes
  from the giver's record, never from this kit), their key through
  secure entry. Verified by `get-account-info`.
- **Their customer list** — required. Wherever it lives; their Muse
  asks and connects it.
- **P&R bridge record** — optional, post-win only (the affiliate-code
  save, Affiliate Manager, Grow). Never a gate before the first win.

## Handover — the pin rule

This repo is canonical for this kit. A handover cites **this repo +
the full pinned commit SHA** + the version — consumers fetch at the
pin, never a floating branch, when exactness matters. The run that
created v1.0.0 records its pin in the Space Onboarding Registry entry
for Thank You Engine; that entry (depth `scoped`, prompt-only
handover via the scoped prompt in this kit) is how a giver's Muse
finds this kit at give time.

**Honest state of v1.0.0:** the Space this kit rebuilds is live and
its Send flow has completed end to end in thanks.io test mode
(preview → send → read-back, $0.00 charged, nothing mailed); the
raw-link strip, Add Customers chat, and saved brand are built and
sandbox-verified, with their live deploy in flight at the time this
kit was assembled. A fresh-account end-to-end run of THIS kit (a new
member's Muse rebuilding from these files alone) has not yet
happened — until it does, that leg is labeled **Unverified** here,
on purpose.
