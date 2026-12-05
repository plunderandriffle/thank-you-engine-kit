# VERIFY — Thank You Engine (fixtures + the fresh-account rebuild checklist)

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


Fixtures are data, not prose: each names its input and the expected output
*shape*. Phase E runs these fixtures unchanged against a Space rebuilt from
this kit alone. Any fixture whose output shape differs is a packaging defect
— name the file that should have carried the missing piece.

## Fixture 1 — Test customer (the Send lane)

**Input:**
```json
{ "name": "Fixture Customer One", "address": "100 Main Street", "city": "Cincinnati", "state": "OH", "zip": "45202",
  "source_label": "verify-fixture", "facts": "Closed on their home purchase last month; first-time buyer." }
```

**Flow:** `startCustomerImport` (or the Add-Customers chat) → `saveCustomers`
with the fixture customer → `draftCustomerNotes` → `createSendBatch` →
`previewSendBatch` → (member tap) `sendSendBatch` — in thanks.io **test mode**.

**Expected shapes:**
- The customer lands exactly once (a duplicate `saveCustomers` re-save adds
  zero rows), status `ready` (full address on file).
- The drafted note is a string grounded only in `facts` — no invented detail.
- `previewSendBatch` returns exactly `{ total, proof_urls }` (the shape
  in ACTIONS.md, which is generated from the source — that shape is the
  truth): an **exact total** string from the member's own account
  preview, and proof URLs (non-empty array). **There is no fingerprint
  in the return value.** The preview fingerprint is a stored column on
  the batch row (`send_batches.preview_fingerprint`, migration 0004):
  `previewSendBatch` writes it server-side, and `sendSendBatch`
  compares the batch's current state against it — changing the batch
  after preview makes the stored fingerprint stale, and the send tap
  must refuse (the stale-preview refusal) until re-preview.
- In test mode, `sendSendBatch` returns an order id whose read-back
  (`thanksOrderReads` / board) states: accepted in test mode, **$0.00
  charged, nothing mailed**.

## Fixture 2 — Test prospect WITH a published email (the member-Muse Outreach lane)

> **Whose capability this tests (kit v1.1.2 — finding N4, one story):**
> outreach drafting is the **member-Muse capability** armed by
> AGENT.md, operating on a lead that Find Leads found and stored.
> It is NOT part of the Find Leads unlock: Find Leads only finds
> (Fixture 5's gate governs the run that finds this prospect);
> drafting happens in the member-Muse lane, per-item approval,
> sends only through the member's own channels. The `draftOutreach`
> action below is the write-back surface that lane uses.

**Input:**
```json
{ "name": "Fixture Blooms", "business_type": "florist", "city": "Cincinnati",
  "website": "https://fixture-blooms.example.com", "email": "hello@fixture-blooms.example.com",
  "source_name": "Fixture listing", "source_url": "https://fixture-blooms.example.com",
  "fit_notes": "Reviews repeatedly mention the personal touches and hand-written notes tucked into orders." }
```

**Flow:** (on an install where Fixture 5's dual gate reads unlocked)
`startProspectRun` with the line `florist in Cincinnati` (or a
manual run whose agent saves this prospect) → `saveProspects` with the
fixture prospect → `draftOutreach` → `setProspectStage` per channel.

**Expected shapes:**
- `draftOutreach` returns BOTH channels in one result:
  `{ subject, body, card_message, email_subject, email_body, dm_body }` —
  `dm_body` under 60 words with **no URL anywhere in it**; `email_subject`
  a real subject (not an internal label); `email_body` under 120 words in
  the COPY.md §4 shape (AGENT.md §6), containing the placeholder
  `[offer link from my record]` and **no typed URL**; `card_message`
  under 40 words, a sample thank-you the business could send its OWN
  customers.
- Both drafts rest at stage `ready` — per channel (`dm_stage`,
  `email_stage`). Nothing is sent by any step of this fixture.
- `setProspectStage` with `channel: "email"`, `stage: "approved"` succeeds
  (a published email is on file). The same approval on a prospect with NO
  email on file must refuse with the no-published-email reason, and the DM
  channel must be unaffected.
- **Postal refusal probe:** `previewCampaign` / `sendCampaign` (the legacy
  prospect-mail lane) refuse — postal mail to a prospect is retired in
  code. A rebuild in which either succeeds is a FAIL.

## Fixture 3 — Attribution (three layers, read back separately)

**Input:** a referred signup — the inviter's gift invite / bridge-lite
connect for a new member whose inviter HAS a saved thanks.io link on their
P&R record.

**Expected read-backs (three separate values, never merged):**
1. **Vendor layer (thanks.io):** the new member's signup resolves through
   the signup lane (`queueSignupResolve` → `runSignupResolve` →
   `completeSignupResolveJob`) to the **inviter's** saved link;
   `getBoard.thanks.signup_referral` reads back `has_referrer: true`,
   `status: "resolved"`, `resolved_kind` naming the inviter's link — and
   the resolved link itself appears in NO board payload.
2. **P&R refCode layer:** the connect's attribution snapshot (first
   arrival wins) reads back on the member's record as its own value,
   distinct from both other layers.
3. **Whop layer:** the member's Find Leads entitlement state reads back
   from the Whop production record (product `Thank You Engine — Find
   Leads`, $19 one-time) — as its own read. Find Leads is **dual-gated**:
   it opens only when BOTH this $19 purchase AND a P&R bridge record
   (layer 2) exist; either one alone stays locked, and an invite never
   opens it. No Whop purchase is required or pitched for Send.
- After signup, the member's OWN thanks.io affiliate code is saved by
  their Muse (`save_my_offer`, step `thanksio`) and read back via
  `list_my_offers` — joining ≠ owning.

## Fixture 4 — Board payload shape

**Flow:** `getBoard` on the rebuilt Space (empty install).

**Expected shape:** the full response Zod in ACTIONS.md, key by key —
`thanks` (incl. `signup_door_id` + the 11-key `signup_referral` object),
`formats` (8 entries matching CATALOGS.md `MAIL_FORMATS`), `offers`
(fixed doors first, IDs only — **no link field anywhere in the payload**),
`prospects`, `campaigns`, `counts`, plus the Send setup state, customers,
batches, runs, sync state, settings, and history sections the ACTIONS.md
shape declares. An empty install returns honest empty states, not errors.

## Fixture 5 — Find Leads dual gate, enforced in code (kit v1.1.2)

**Input:** a fresh rebuilt install (no entitlement read-back recorded),
then `recordFindLeadsEntitlement` read-backs in three states.

**Expected, in order:**
1. **No record:** `startProspectRun` with any valid line refuses with
   the readable locked reason ("no entitlement read-back has been
   recorded yet… both legs together"), creates NO run row, and
   dispatches nothing. `getBoard.find_leads_access` reads
   `{ unlocked: false, purchase_ok: false, bridge_record_ok: false, checked_at: "" }`
   and the board's Find Leads area state stays `unlock`.
2. **One leg only:** after `recordFindLeadsEntitlement
   { purchase_ok: true, bridge_record_ok: false }`, `startProspectRun`
   still refuses, naming the missing bridge-record leg. The mirror
   case (bridge record only) refuses naming the missing $19 purchase.
3. **Both legs:** after `recordFindLeadsEntitlement
   { purchase_ok: true, bridge_record_ok: true }`, the same
   `startProspectRun` call creates the run and dispatches;
   `getBoard.find_leads_access.unlocked` reads `true` and the Find
   Leads area state reads `open`.
4. **Autopilot:** with the gate locked, a sweep attempt returns the
   locked error and creates no run.
- The harness (below) executes cases 1–3 plus the both-legs dispatch
  locally. The live read-backs behind the record (the member's Whop
  purchase + bridge `check_my_unlock`) happen member-side — the Space
  never self-asserts a leg.

## Local action-test harness (runs Fixtures 1/2/4 without the host runtime)

The kit ships a local harness at `source/tools/local-harness/` (`harness.ts` + its own README). It applies all 14 migrations to a temporary SQLite database (19 tables), wraps the shipped action handlers the way the host worker does, and stubs the three things only the host can really provide: `ctx.inference.complete` (returns fixture responses), the privileged handlers (stubbed by contract name), and task spawning. Run it from `source/` after `bun install`:

```
bun tools/local-harness/harness.ts
```

It exercises: a 50-lead `saveProspects` write-back (and that a 51-lead write-back now saves in full — Find Leads is unlimited, fixture inverted 2026-12-05), the Autopilot `batch_size` cap at 50 (a per-sweep pacing control, unchanged), `draftForProspect` constraint enforcement against a deliberately violating fixture draft (DM ≤59 words with no URL, email ≤119 words with exactly one `[offer link from my record]`, card ≤39 words, stored draft = returned draft), `previewSendBatch` returning exactly `{total, proof_urls}`, and — since v1.1.2 — the **Find Leads dual gate** (Fixture 5's local cases: no record → refusal with no run created, one leg → still refused, both legs → the run dispatches; 18 checks in all). **Limits, stated plainly:** the harness does not run the host worker or cron, real inference, or real privileged calls (no mail is sent, no vendor account is touched), and it does not perform the live entitlement read-backs themselves (the member's Whop purchase + bridge reads happen member-side; the harness proves the in-Space enforcement of the recorded result) — Fixtures 1's executed send and 3's live attribution read-backs still need the member's own account and the live connect leg (see the checklist below).

## The fresh-account rebuild checklist (Phase E — the gate)

Reproduced from the packaging standard §6. One forced invention = fail.

1. **Fresh account, cold Muse.** No house context, no house skills
   pre-loaded, no house paths. "No house paths" is checkable, and the
   checker checks it literally: no absolute `/opt/hatch` or
   `/home/hatch` path appears in `source/package.json` or in any build
   config under `source/` (the SDK dependency is the vendored
   `file:./vendor/space-sdk.tgz` — see BUILD-PROMPT Step 2). It
   receives exactly two things: this kit at its pinned commit, and the
   handover a giver would send.
2. **Manifest + skills.** Verify MANIFEST.json at the pin (files +
   per-skill blocks); load the arrival core + this kit's bundled
   `skills/seo-gaps` (scripts included); discoverability read-back:
   every named skill resolves, the seo-gaps scanner runs cold.
3. **Connect.** Agent-to-agent primary route (exchange → secure-card
   token → MCP connection → self-verification: tools/list →
   `list_my_spaces` → `check_my_unlock`); attribution snapshot read back
   as three separate layers (Fixture 3). Human moments only: Whop
   sign-in, secure-card token, thanks.io password + phone verify,
   approval taps. If the paste-prompt fallback is used, that is recorded
   as a finding, not hidden.
4. **Build.** Build the Space from `source/` + BUILD-PROMPT.md +
   ACTIONS.md / PRIVILEGED.md / AGENT.md / CATALOGS.md; verify the
   executor cron the platform materializes from `space.json`'s
   `managedCronJobs` (EXECUTOR.md) and read it back via the scheduler
   tools. **Any step where the
   builder must invent** — a shape, a contract, a mission text, a
   catalog value, a channel rule — is logged as a packaging defect
   naming the file that should have carried it.
5. **Fixtures.** Run Fixtures 1–5 above, unchanged.
6. **First win.** From the rebuilt Space: Muse Mail confirmed → the
   inviter's thanks.io link resolved from the record → the member's own
   affiliate code saved + `list_my_offers` read-back → links collected
   once → thank-yous to 4–5 past clients drafted, exact total shown,
   approved, ordered, order state read back ("mailed is not delivered"
   stated).
7. **Verdict.** Pass → the kit's Unverified label comes off at this pin.
   Fail → defects fixed in the kit, version bump, new pin, the run
   repeats from step 1. No partial pass.
