# KEYS — Thank You Engine

**Names and routes only. Never a value.** Every key below enters through
the recipient's own secure entry or the service's own connect flow —
never in chat, never in a file, never inside the Space. The Space itself
holds no keys: it queues jobs and the member's own Muse executes them
through its own connectors and writes the results back.

| # | Service / key | What the Space uses it for | Required? | Where the recipient gets their own | Verification call (their Muse runs it) |
|---|---|---|---|---|---|
| 1 | **Muse account** | The member's Muse runs the whole scoped setup and operates the Space — drafting, list work, marketing help. | **Required** | Muse app (App Store / Google Play, publisher Meta Platforms, Inc.; web fallback muse.ai) + the giver's own Muse invite code, redeemed in the member's first 48 hours. | The member's Muse answers and can keep the setup checklist (the scoped prompt's Step 1 conversation starts). |
| 2 | **Thanks.io account + API key** | The mail itself: real handwritten-style cards printed and mailed to the member's OWN customers, from the member's OWN account. The key is created in the dashboard under Settings → API and MCP Access, with **Allow MCP access** turned on (a key without that switch is refused by the MCP server). Trying it starts with the free $10 trial (the member's own account fact — the exact mail cost of any batch settles at the preview total on their account). | **Required** | Sign up at thanks.io — via the giver's own saved Thanks.io signup link when the giver has one on their record (the link comes from the giver's record at give time; it is never printed in this kit). The member does every password and payment step with their own hands. | `get-account-info` on the thanks.io MCP returns the member's account (plan, test mode, balance). In the Space: the step-1 "I've connected it" read-back (`checkThanksConnection`) stores status + masked hint only. |
| 3 | **The member's own customer list** (not a key — a connection) | Who gets thanked. CSV/spreadsheet, a list inside another tool (Google Sheets, a CRM, an invoicing/job system), or names the member dictates. | **Required** | The member's own records. Their Muse asks where the customers live, sets that source up, and pulls them in — the member never exports by hand if their Muse can reach the source. | The import write-back lands (`saveCustomers`): the board shows the cleaned customer count, ready vs missing-address split. |
| 4 | **Plunder & Riffle bridge record (P&R MCP)** | **NOT required for Send.** Arrives only after the first win, when the member chooses it: the Thanks.io affiliate-code save (`save_my_offer`, step `thanksio`, read back with `list_my_offers`), the Affiliate Manager, offer sync + promotion resolution, and the Grow / Find Leads unlock check. | Optional — post-win only | The member's own P&R connect route, when they take it. Never a gate before the first win. | `list_my_offers` read-back shows the member's own saved Thanks.io link on their record. |
| 5 | **The member's existing BYOK / P&R key** | Grow-side SEO audits only (Autopilot sweeps): each audit runs on the member's existing key at the standing 1-credit rate, capped per sweep by the brief they set. No separate in-Space BYOK flow exists or is built. | Optional — Grow only | Already on the member's P&R record if they have one; Send never waits on it. | One audit write-back (`saveSeoAudit`) lands with score + tier-stamped findings, or an honest failure with the credit refunded. |

**Explicitly NOT needed:** no Whop purchase (Send is free), no Agent37,
no Fish Audio, no Upload-Post, no second SEO engine, no paid address
lookups (a customer without a street address is listed as
missing-address and left out of sends — never looked up for pay).

Costs: the only mail price ever quoted is the exact total returned by
`preview-order` on the member's own account. Per-piece figures are
thanks.io's published starting prices on their own pages — re-verify
there at build time; this kit states no mail price of its own.
