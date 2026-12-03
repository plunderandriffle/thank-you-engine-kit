# Local action-test harness — Thank You Engine (I4)

Built 2026-12-03 to close Phase E invention I4: until now nothing described
running `server/src/actions.ts` outside the host runtime, so VERIFY.md
Fixtures 1/2/4 could not be executed locally.

## Run it

```bash
cd ~/workspace/ts-spaces/thank-you-engine
bun run tools/local-harness/harness.ts
```

Exit 0 = all checks passed. It writes only to `/tmp/tye-local-harness.db`
(deleted at start) — never to the Space's `app.db`, never to `.space-build/`.

## What it CAN run (verified 2026-12-03, all 12 checks PASS)

- Applies all 14 drizzle migrations to a fresh temp SQLite DB
  (result: 19 tables — matches the Phase E coordinator count).
- Imports the real `Actions` from `server/src/actions.ts` and invokes
  handlers directly. Each call is wrapped exactly like the host worker:
  the action's own Zod `request` schema parses the args, the handler runs,
  the Zod `response` schema parses the result.
- `ctx.db` is a real drizzle-orm/bun-sqlite database over the migrated
  schema — the same `SpaceDb` method surface (select/insert/update/…).
- `ctx.inference.complete` is stubbed with fixture responses (no LLM call,
  no cost). The draft test deliberately feeds a *violating* fixture
  (90-word DM with a URL, 160-word email with a typed URL and no
  placeholder, 60-word card message) and asserts the stored/returned
  drafts satisfy the code-enforced constraints (D3).
- `ctx.executePrivileged` is stubbed per contract name (`contract.name`)
  with fixtures for `thanksPreviewOrder` and `thanksAccountInfo`. No
  thanks.io call is made; nothing is previewed for real, sent, or charged.
  An unstubbed contract throws loudly instead of passing silently.
- `ctx.agent.spawnTask` is stubbed to record missions and return
  `{ ok: true }`.
- Exercises, end to end:
  - `saveProspects` — a single 50-lead write-back saves 50 rows; the
    request schema still rejects 51 (D9 caps).
  - `saveAutopilotBrief` — `batch_size: 50` accepted (D9).
  - `draftOutreach` → `draftForProspect` — DM <60 words + no URL, email
    <120 words + no literal URL + exactly one
    `[offer link from my record]` placeholder, card message <40 words,
    and the stored row matches the returned drafts (D3).
  - `previewSendBatch` — response is exactly `{ total, proof_urls }`
    (the D5 shape), total summed from the privileged fixture.

## What it CANNOT run

- **The host worker / dispatch layer.** It calls handlers directly; it
  does not prove the built bundle, the worker's action scanning, cron
  scheduling (`space.json` `managedCronJobs`), or entitlement checks —
  those live in the host runtime, not in this source tree.
- **Real privileged handlers.** `server/src/privileged.ts` implementations
  (thanks.io API calls, here.now publishing) are replaced by fixtures;
  the harness proves the *action-side* contract use, not the vendor lane.
- **Real inference.** Fixture completions prove post-processing and
  storage, not model behaviour or prompt quality.
- **`probe-ctx.js` is not a substitute** (`/opt/hatch/skills/spaces/
  ts-runtime/dist/probe-ctx.js`): its own usage text states `ctx.db` and
  `ctx.agent` throw in probe mode and its inference client is live, so it
  cannot execute DB-backed actions against fixtures. This harness exists
  because direct invocation from the source tree *does* work — the SDK's
  `defineAction` returns plain `{ request, response, handler }` objects.
- **Client rendering.** Nothing here renders `client/src/App.tsx`;
  client correctness is covered by `bun x tsc --noEmit -p
  client/tsconfig.json` only.

## Requirements

The Space's `node_modules` must be installed (the SDK is consumed from
`@hatch/space-sdk` in `node_modules`, and `@space/privileged` resolves via
the tsconfig path to `server/.generated/privileged.contract.ts` — bun
resolves it through the server tsconfig when running under the Space
tree). No network, no credentials, no keys are needed or read.
