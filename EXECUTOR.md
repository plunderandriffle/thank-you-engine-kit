# EXECUTOR — Thank You Engine

A queue without its executor is dead buttons. This Space ships with
exactly one scheduled lane; instant dispatch on submission is primary
everywhere, and the executor is backstop only.

## The one cron

| Field | Value |
|---|---|
| id | `thank-you-engine-executor` |
| kind | space_action — slug `thank-you-engine`, action `executorBackstop`, args `{}` |
| schedule | interval **15m** (America/New_York anchor) |
| declared in | the Space's `space.json` → `managedCronJobs` (the canonical declaration a rebuild reproduces) |

## What `executorBackstop` does (and never does)

1. **Autopilot lane:** when the member's Autopilot is ON and a sweep is
   due, fires the sweep from their standing brief (type×town rotation,
   per-sweep batch cap, per-sweep SEO-audit cap). Finalizes sweeps whose
   agent saved prospects but never sent the closing write-back.
2. **Re-dispatch, bounded:** stuck prospecting runs, SEO audits, Send-side
   customer-import jobs, new-home paintings, and Super Muse
   personalized-video scripts — max **3 attempts per failure class**,
   logged; after that the item rests Failed with its real reason and a
   manual Retry tap in the Space.
3. **Tracking polls:** polls thanks.io order reads (no webhooks) for
   sent campaigns and sent customer batches — status + QR scans.
4. **Art lane:** polls ThanksAI Studio designs still Drawing; carries
   QA-passed new-home paintings through their thanks.io save (publish
   the painting file to a public page, verify the direct image URL
   reads back 200 + image content type, then `create-image-template`).

**It never previews, never sends, and never spends on mail.** Preview
and send are the member's two separate taps, always.

## Proof of existence (rebuild verification)

After creating the cron, read the scheduler list back and confirm
`thank-you-engine-executor` is present, enabled, on the 15m interval,
pointing at `executorBackstop`. "Cron added" without the read-back is
not done.
