# EXECUTOR — Thank You Engine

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

## How this cron comes to exist (the mechanism — read this before building)

You do **not** create this job by hand, and there is no kit command,
script, or API call that creates it. The declaration in `space.json` is
the mechanism:

- The Muse Spaces TypeScript runtime's own Space template ships a
  `managedCronJobs` array in `space.json` (see the platform template at
  `/opt/hatch/skills/spaces/templates/space-ts/space.json` on a house
  install — the field is part of the Space manifest format, not a
  house invention). This kit's `source/space.json` carries the one
  entry in the table above.
- When the Space is published/deployed through the Muse Spaces
  runtime, the platform materializes each `managedCronJobs` entry as a
  scheduler job **owned by the artifact**, whose execution target is
  the typed `space_action` form: `execution.kind = space_action`,
  `execution.slug = thank-you-engine`, `execution.action =
  executorBackstop`, `execution.args = {}`. The platform's own upgrade
  notes describe exactly this shape for artifact-owned crons and name
  `cron.view` as the verification surface ("Scheduled artifact actions
  bypass the cron agent wrapper", `upgrades.json` v21,
  `2026-08-18-native-scheduled-artifact-actions`, in
  `/opt/hatch/skills/spaces/`). The scheduler invokes the action
  directly — no agent turn is spent wrapping it.
- Because the job is platform-managed from the manifest, hand-creating
  a second job with the scheduler tools would double-fire the
  backstop. Never do it. If the read-back below finds no such job
  after the Space is published, that is a platform/deploy defect:
  report it as Unverified with the read-back output, do not improvise
  a duplicate.

## Proof of existence (rebuild verification — the read-back)

"Cron declared" is not done. After the Space is published, perform
this read-back with the scheduler tools and record the output:

1. **List:** `cron.list` — find the job owned by this Space (title/id
   `thank-you-engine-executor`).
2. **View:** `cron.view` on that job — confirm ALL of: enabled;
   schedule = interval 15m; `execution.kind = space_action`;
   `execution.slug = thank-you-engine`; `execution.action =
   executorBackstop`; `execution.args = {}`.
3. **Run history:** `cron.runs` for the job — after the first interval
   (or one manual `cron.run`), a run record exists. The schedule alone
   is not proof it ran; the run history is the truth
   (`~/docs/scheduling-and-watching.md`: "Check the run history, not
   the schedule"). `cron.status` additionally shows any block and
   `next_run_at_local`.
4. **Effect check:** a backstop run leaves its trace in the Space
   itself — the board's history/runs sections reflect the pass (e.g. a
   finalized sweep or a re-dispatch attempt logged). No trace + no run
   record = the lane is not proven.

No other documented read-back for managed Space crons exists in the
platform docs available to this kit (`~/docs/spaces.md`,
`~/docs/artifacts.md`, `~/docs/scheduling-and-watching.md`, and the
Spaces runtime files under `/opt/hatch/skills/spaces/` were all
checked at kit time); the `cron.*` read-back above is the closest
verifiable check, and it is sufficient: it reads the scheduler's own
record of the job, not the manifest's promise.
