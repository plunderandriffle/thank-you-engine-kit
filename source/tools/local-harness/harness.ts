// Local action-test harness for the Thank You Engine Space (I4).
//
// Runs the REAL action handlers from ../../server/src/actions.ts outside
// the host runtime:
//   - a temp SQLite DB (bun:sqlite) with ALL drizzle migrations applied,
//     wrapped in a drizzle-orm/bun-sqlite db matching the ctx.db shape;
//   - ctx.inference.complete stubbed with fixture responses (no LLM call);
//   - ctx.executePrivileged stubbed per contract name with fixtures
//     (no thanks.io call, nothing sent, nothing charged);
//   - ctx.agent.spawnTask stubbed to record the mission and return ok;
//   - each action's request is validated through its real Zod schema
//     (the same parse the host worker performs) before the handler runs.
//
// Run:  bun run tools/local-harness/harness.ts
// Exit code 0 = every check passed. Output is plain PASS/FAIL lines.

import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { Actions } from "../../server/src/actions";
import * as schema from "../../server/src/schema";

const SPACE_DIR = join(import.meta.dir, "..", "..");
const DB_PATH = "/tmp/tye-local-harness.db";
rmSync(DB_PATH, { force: true });

// ---------- DB: apply every migration, in filename order ----------
const sqlite = new Database(DB_PATH, { create: true });
const migrationFiles = readdirSync(join(SPACE_DIR, "drizzle"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
for (const f of migrationFiles) {
  sqlite.exec(readFileSync(join(SPACE_DIR, "drizzle", f), "utf8"));
}
const tableCount = (
  sqlite
    .query("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .get() as { n: number }
).n;
const db = drizzle(sqlite, { schema });

// ---------- Stub ctx ----------
const spawnedTasks: { mission: string; expectsAction?: string }[] = [];
let inferenceFixture: Record<string, string> = {
  dm_label: "DM — Manners angle",
  dm_body: "",
  email_subject: "",
  email_body: "",
  card_message: "",
};

const ctx = {
  slug: "thank-you-engine",
  invocationId: "local-harness",
  spaceDir: SPACE_DIR,
  db: () => db,
  agent: {
    async spawnTask(mission: string, opts?: { expectsAction?: string }) {
      spawnedTasks.push({ mission, expectsAction: opts?.expectsAction });
      return { ok: true };
    },
    async send() {
      throw new Error("harness: ctx.agent.send is not stubbed");
    },
    async status() {
      throw new Error("harness: ctx.agent.status is not stubbed");
    },
  },
  inference: {
    async complete(_prompt: string, _opts: unknown) {
      return { ...inferenceFixture };
    },
  },
  tool: {},
  blobs: {},
  async executePrivileged(contract: { name: string }, _args: unknown) {
    switch (contract.name) {
      case "thanksPreviewOrder":
        return {
          ok: true,
          total: "$1.00",
          proof_urls: ["https://proofs.example.invalid/card-front.png"],
          detail: "harness fixture preview",
          error: "",
        };
      case "thanksAccountInfo":
        return {
          ok: true,
          account_name: "Harness Fixture",
          plan: "fixture",
          test_mode: true,
          credit_balance: "$10.00",
          orders_allowed: true,
          error: "",
        };
      default:
        throw new Error(`harness: no privileged fixture for contract '${contract.name}'`);
    }
  },
  emit(_data: unknown) {},
  invalidateQueries(_input?: unknown) {},
};

// ---------- Tiny check runner ----------
let failures = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) {
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures++;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}
const words = (t: string) => (t.trim() === "" ? 0 : t.trim().split(/\s+/).length);
const URL_RE = /https?:\/\/|www\./;

/** Invoke an action exactly like the host worker: Zod-parse the request,
 *  run the handler, Zod-parse the response. */
async function invoke(name: keyof typeof Actions, args: unknown) {
  const def = Actions[name] as unknown as {
    request: { parse: (a: unknown) => unknown };
    response: { parse: (a: unknown) => unknown };
    handler: (c: unknown, a: unknown) => Promise<unknown>;
  };
  const parsedArgs = def.request.parse(args);
  const out = await def.handler(ctx, parsedArgs);
  return def.response.parse(out);
}

console.log(`migrations applied: ${migrationFiles.length} files, ${tableCount} tables`);

// ---------- 1. saveProspects: unlimited write-backs (D9; unlimited model, Dave 2026-12-05) ----------
const runInsert = await db
  .insert(schema.runs)
  .values({ query: "Coffee shops in Cincinnati", status: "running", attempts: 1 })
  .returning({ id: schema.runs.id });
const runId = runInsert[0]!.id;

const fifty = Array.from({ length: 50 }, (_, i) => ({
  name: `Fixture Coffee ${i + 1}`,
  business_type: "Coffee shop",
  city: "Cincinnati",
  website: "",
  email: "",
  phone: "",
  address: "",
  source_name: "Fixture listing",
  source_url: "https://listings.example.invalid/coffee",
  fit_notes: "Family-owned line on their public page.",
}));
const saveOut = (await invoke("saveProspects", { run_id: runId, prospects: fifty })) as {
  saved: number;
  skipped_duplicates: number;
  skipped_over_cap: number;
};
check("saveProspects accepts a 50-lead write-back", saveOut.saved === 50, JSON.stringify(saveOut));

// INVERTED 2026-12-05 (unlimited model): a write-back carrying MORE than
// the old 50 cap must now SAVE in full — 51 brand-new businesses in one
// call, all 51 rows land. No write-back is refused for count.
const fiftyOneNew = Array.from({ length: 51 }, (_, i) => ({
  name: `Fixture Bakery ${i + 1}`,
  business_type: "Bakery",
  city: "Cincinnati",
  website: "",
  email: "",
  phone: "",
  address: "",
  source_name: "Fixture listing",
  source_url: "https://listings.example.invalid/bakery",
  fit_notes: "Family-owned line on their public page.",
}));
const saveOut51 = (await invoke("saveProspects", { run_id: runId, prospects: fiftyOneNew })) as {
  saved: number;
  skipped_duplicates: number;
  skipped_over_cap: number;
};
check(
  "saveProspects accepts a 51-lead write-back (unlimited — no count cap)",
  saveOut51.saved === 51,
  JSON.stringify(saveOut51),
);

let overRejected = false;
try {
  (Actions.saveProspects as unknown as { request: { parse: (a: unknown) => unknown } }).request.parse({
    run_id: runId,
    prospects: fiftyOneNew,
  });
} catch {
  overRejected = true;
}
check("saveProspects request schema does not reject 51 leads", !overRejected);

const briefOut = await invoke("saveAutopilotBrief", {
  business_types: ["Coffee shops"],
  towns: ["Cincinnati"],
  batch_size: 50,
  cadence: "weekly",
  auto_draft: false,
  audit_cap: 0,
});
check("saveAutopilotBrief accepts batch_size 50", (briefOut as { ok: boolean }).ok === true);

// ---------- 2. draftOutreach: code-enforced draft constraints (D3) ----------
const prospectRows = await db.select().from(schema.prospects);
const prospect = prospectRows[0]!;
// Deliberately violating fixture: DM 90 words WITH a URL; email 160 words
// with a typed URL and NO placeholder; card message 60 words.
inferenceFixture = {
  dm_label: "DM — Manners angle",
  dm_body:
    "Hi there, quick note about your shop and this link https://spam.example.invalid/offer " +
    "word ".repeat(90) +
    "thanks so much for reading this far today friend",
  email_subject: "A short note for your shop",
  email_body:
    "Hello, I found your shop listed at https://typed.example.invalid/landing and wanted to write. " +
    "filler ".repeat(160) +
    "Warmly, Sam",
  card_message: "Thank you so much for being a wonderful customer of ours " + "really ".repeat(60) + "truly",
};
const draftOut = (await invoke("draftOutreach", { prospect_id: prospect.id, offer_id: "thanks_signup" })) as {
  dm_body: string;
  email_body: string;
  card_message: string;
};
check("draft DM body is under 60 words", words(draftOut.dm_body) < 60, `${words(draftOut.dm_body)} words`);
check("draft DM body contains no URL", !URL_RE.test(draftOut.dm_body));
check("draft email body is under 120 words", words(draftOut.email_body) < 120, `${words(draftOut.email_body)} words`);
check("draft email body contains no literal URL", !URL_RE.test(draftOut.email_body));
check(
  "draft email body carries the '[offer link from my record]' placeholder exactly once",
  draftOut.email_body.split("[offer link from my record]").length - 1 === 1,
);
check("draft card message is under 40 words", words(draftOut.card_message) < 40, `${words(draftOut.card_message)} words`);
const stored = (await db.select().from(schema.prospects)).find((p) => p.id === prospect.id)!;
check(
  "stored drafts match the enforced return values",
  stored.draftBody === draftOut.dm_body && stored.emailBody === draftOut.email_body,
);

// ---------- 3. previewSendBatch: response shape { total, proof_urls } ----------
const custInsert = await db
  .insert(schema.customers)
  .values({
    name: "Fixture Customer",
    address: "1 Main St",
    city: "Cincinnati",
    state: "OH",
    zip: "45202",
    note: "Thanks for your order!",
    status: "ready",
  })
  .returning({ id: schema.customers.id });
const batchInsert = await db
  .insert(schema.sendBatches)
  .values({
    name: "Harness fixture batch",
    customerIds: JSON.stringify([custInsert[0]!.id]),
    mailFormat: "postcard_6x9",
    status: "draft",
  })
  .returning({ id: schema.sendBatches.id });
const previewOut = (await invoke("previewSendBatch", { batch_id: batchInsert[0]!.id })) as {
  total: string;
  proof_urls: string[];
};
check(
  "previewSendBatch returns exactly { total, proof_urls }",
  Object.keys(previewOut).sort().join(",") === "proof_urls,total",
  JSON.stringify(previewOut),
);
check("previewSendBatch total comes from the privileged fixture", previewOut.total === "$1.00");

// ---------- 4. Find Leads dual gate, enforced in code (N3, kit v1.1.2) ----------
// No entitlement read-back recorded yet in this fresh DB.
const spawnedBeforeGate = spawnedTasks.length;
let lockedMsg = "";
try {
  await invoke("startProspectRun", { query: "Florists in Cincinnati" });
} catch (e) {
  lockedMsg = e instanceof Error ? e.message : String(e);
}
check(
  "startProspectRun refuses with no entitlement read-back recorded",
  lockedMsg.includes("Find Leads is locked"),
  lockedMsg.slice(0, 80),
);
const runsAfterLocked = await db.select().from(schema.runs);
check("the locked refusal created no run and dispatched nothing", runsAfterLocked.length === 1 && spawnedTasks.length === spawnedBeforeGate);

const oneLeg = (await invoke("recordFindLeadsEntitlement", {
  purchase_ok: true,
  bridge_record_ok: false,
  source: "harness fixture",
})) as { unlocked: boolean };
check("one leg recorded (purchase only) still reads locked", oneLeg.unlocked === false);
let oneLegRefused = false;
try {
  await invoke("startProspectRun", { query: "Florists in Cincinnati" });
} catch {
  oneLegRefused = true;
}
check("startProspectRun still refuses with only the purchase leg", oneLegRefused);

const bothLegs = (await invoke("recordFindLeadsEntitlement", {
  purchase_ok: true,
  bridge_record_ok: true,
  source: "harness fixture",
})) as { unlocked: boolean };
check("both legs recorded reads unlocked", bothLegs.unlocked === true);
const runOut = (await invoke("startProspectRun", { query: "Florists in Cincinnati" })) as {
  run_id: number;
  dispatched: boolean;
};
check(
  "startProspectRun dispatches once both legs read back present",
  runOut.dispatched === true && runOut.run_id > 0,
  JSON.stringify(runOut),
);

console.log(failures === 0 ? "HARNESS RESULT: ALL CHECKS PASSED" : `HARNESS RESULT: ${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
