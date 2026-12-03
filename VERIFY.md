# VERIFY — Thank You Engine (fixtures + the fresh-account rebuild checklist)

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
- `previewSendBatch` returns: proof URLs (non-empty array), an **exact total**
  string from the member's own account preview, and a preview fingerprint.
  Changing the batch after preview invalidates the fingerprint — the send
  tap must refuse until re-preview.
- In test mode, `sendSendBatch` returns an order id whose read-back
  (`thanksOrderReads` / board) states: accepted in test mode, **$0.00
  charged, nothing mailed**.

## Fixture 2 — Test prospect WITH a published email (the Outreach Agent)

**Input:**
```json
{ "name": "Fixture Blooms", "business_type": "florist", "city": "Cincinnati",
  "website": "https://fixture-blooms.example.com", "email": "hello@fixture-blooms.example.com",
  "source_name": "Fixture listing", "source_url": "https://fixture-blooms.example.com",
  "fit_notes": "Reviews repeatedly mention the personal touches and hand-written notes tucked into orders." }
```

**Flow:** `startProspectRun` with the line `florist in Cincinnati` (or a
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
   Leads`, $19 one-time) — locked before purchase, unlocked after, as its
   own read; no Whop purchase is required or pitched for Send.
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

## The fresh-account rebuild checklist (Phase E — the gate)

Reproduced from the packaging standard §6. One forced invention = fail.

1. **Fresh account, cold Muse.** No house context, no house skills
   pre-loaded, no house paths. It receives exactly two things: this kit
   at its pinned commit, and the handover a giver would send.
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
   ACTIONS.md / PRIVILEGED.md / AGENT.md / CATALOGS.md; create the
   executor cron from EXECUTOR.md and read it back. **Any step where the
   builder must invent** — a shape, a contract, a mission text, a
   catalog value, a channel rule — is logged as a packaging defect
   naming the file that should have carried it.
5. **Fixtures.** Run Fixtures 1–4 above, unchanged.
6. **First win.** From the rebuilt Space: Muse Mail confirmed → the
   inviter's thanks.io link resolved from the record → the member's own
   affiliate code saved + `list_my_offers` read-back → links collected
   once → thank-yous to 4–5 past clients drafted, exact total shown,
   approved, ordered, order state read back ("mailed is not delivered"
   stated).
7. **Verdict.** Pass → the kit's Unverified label comes off at this pin.
   Fail → defects fixed in the kit, version bump, new pin, the run
   repeats from step 1. No partial pass.
