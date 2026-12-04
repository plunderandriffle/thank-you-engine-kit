# KEYS — Thank You Engine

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


**Names and routes only. Never a value.** Every key below enters through
the recipient's own secure entry or the service's own connect flow —
never in chat, never in a file, never inside the Space. The Space itself
holds no keys: it queues jobs and the member's own Muse executes them
through its own connectors and writes the results back.

| # | Service / key | What the Space uses it for | Required? | Where the recipient gets their own | Verification call (their Muse runs it) |
|---|---|---|---|---|---|
| 1 | **Muse account** | The member's Muse runs the whole scoped setup and operates the Space — drafting, list work, marketing help. | **Required** | Muse app (App Store / Google Play, publisher Meta Platforms, Inc.; web fallback muse.ai) + the giver's own Muse invite code, redeemed in the member's first 48 hours. | The member's Muse answers and can keep the setup checklist (the scoped prompt's Step 1 conversation starts). |
| 2 | **Thanks.io account + API key** | The mail itself: real handwritten-style cards printed and mailed to the member's OWN customers, from the member's OWN account. The key is created in the dashboard under Settings → API and MCP Access, with **Allow MCP access** turned on (a key without that switch is refused by the MCP server). Trying it starts with the free $10 trial (the member's own account fact — the exact mail cost of any batch settles at the preview total on their account). | **Required** | Sign up at thanks.io — through the link the bridge returns in the step-0 exchange **grant** (`grant.attribution.vendorLink`), resolved server-side from the **referrer's** P&R record (the referrer is claimed by the server at the exchange — the code is bound to the gift invite, row 4). The ladder: the referrer's saved thanks.io link → no referrer: the admin default, resolved from the admin's record the same way → referrer with NO saved link: an honest gap — Muse tells the member plainly and the member chooses (sign up un-referred, or wait); never a silent substitution. The link is never printed in this kit and never pasted into any prompt. The member does every password and payment step with their own hands. | `get-account-info` on the thanks.io MCP returns the member's account (plan, test mode, balance). In the Space: the step-1 "I've connected it" read-back (`checkThanksConnection`) stores status + masked hint only. |
| 3 | **The member's own customer list** (not a key — a connection) | Who gets thanked. CSV/spreadsheet, a list inside another tool (Google Sheets, a CRM, an invoicing/job system), or names the member dictates. | **Required** | The member's own records. Their Muse asks where the customers live, sets that source up, and pulls them in — the member never exports by hand if their Muse can reach the source. | The import write-back lands (`saveCustomers`): the board shows the cleaned customer count, ready vs missing-address split. |
| 4 | **Plunder & Riffle bridge record (P&R MCP)** | The **bridge-lite connect** — step 0 of the scoped flow, three jobs only: (1) the server-side attribution claim (who referred this member — first arrival wins, claimed once at the exchange, never overwritten; the outcome rides back in the `onboarding` grant); (2) resolving the thanks.io signup link from the **referrer's** record server-side into that grant (row 2's ladder); (3) the server-tracked Day-0 checklist the member's **own** Thanks.io affiliate code save lands on (`complete_onboarding_step` verifies it against the `list_my_offers` read-back) — joining ≠ owning. The checklist is read with `get_onboarding_state`; `get_onboarding_help` is the recovery command. After the first win it also carries the Affiliate Manager, offer sync + promotion resolution, and one leg of the Find Leads unlock check: **Find Leads is dual-gated — it opens only with BOTH this bridge record AND the $19 one-time Find Leads purchase (Whop production record); either alone stays locked, and an invite never opens it.** | **Required — bridge-lite.** No BYOK spend, no Mission Control, no full onboarding rides on it. Send's mail itself still runs on the member's own thanks.io account (row 2) — the connect is never a payment or usage gate. | The member arrives with a prompt carrying a bridge code: their giver's gift invite (crafted via /bridge-code, which stashes `?gift=` and registers the gift server-side when the setup prompt is crafted), or a code the member mints themselves at /bridge-code when nobody referred them. A cold download of the public kit cannot resolve any link — the connect is the gate. | `list_my_offers` read-back shows the member's own saved Thanks.io link on their record; the signup-link resolution reads back which record the link came from (referrer / admin default / honest gap). |
| 5 | **The member's existing BYOK / P&R key** | Grow-side SEO audits only (Autopilot sweeps): each audit runs on the member's existing key at the standing 1-credit rate, capped per sweep by the brief they set. No separate in-Space BYOK flow exists or is built. | Optional — Grow only | Already on the member's P&R record if they have one; Send never waits on it. | One audit write-back (`saveSeoAudit`) lands with score + tier-stamped findings, or an honest failure with the credit refunded. |

**Environment names the shipped source reads (names only, never
values):** `THANKS_IO_CLIENT_PATH` — optional explicit path to the
member's own thanks.io connector helper; `SPACE_WORKSPACE_ROOT` —
optional override for the member's workspace root (defaults to
`~/workspace`), from which the connector helper, the paint-lane
reference paintings, and the executor's painting files all resolve
(PRIVILEGED.md §"Vendor client — the cold route"). Neither is a
credential; both are the member's own machine layout.

**Explicitly NOT needed:** no Whop purchase **for Send** (Send is free —
the $19 Whop purchase is only one of the two legs of the Find Leads
dual gate, alongside the row-4 bridge record; neither leg alone opens
Find Leads, and no purchase is ever pitched during Send setup), no Agent37,
no Fish Audio, no Upload-Post, no second SEO engine, no paid address
lookups (a customer without a street address is listed as
missing-address and left out of sends — never looked up for pay).

Costs: the only mail price ever quoted is the exact total returned by
`preview-order` on the member's own account. Per-piece figures are
thanks.io's published starting prices on their own pages — re-verify
there at build time; this kit states no mail price of its own.
