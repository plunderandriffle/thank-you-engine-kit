// Thank You Engine — actions.
//
// The board, the queue, the approval gate, and the tracking funnel for the
// member's thank-you card outreach. The member's own Muse finds prospects
// and drafts outreach; this Space dispatches instantly (spawnTask in the
// same call as the submission — never queued waiting on a schedule),
// stores, gates, and tracks. Mail sends through the member's own
// thanks.io account via the privileged connector lane, and NOTHING mails
// without the member's two separate taps: Preview (review — proof + exact
// total, no charge), then Send (spend — labelled with that exact total).
//
// NO RAW LINKS (Dave, 2026-12-03 — AFFILIATE-MANAGER-DECIDES-SPEC):
// this Space carries NO offer/signup link strings — not in constants,
// not in stored rows it renders, not in board payloads. It carries IDs
// only (offer_id / space_id / door id). Affiliate Manager is the
// decision brain (decidePromotion, below) and the link resolver: a link
// is supplied by the member's Muse via the resolve write-back
// (completeResolveJob) for a single order/DM use, used transiently, and
// never rendered by getBoard or persisted as an offer/campaign link.
//
// Shipped copy is COPY.md verbatim (Brand Guardian passed 2026-12-02).
// The $10-free line for NEW thanks.io accounts is Unverified, so the
// FALLBACK line ships in its place.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { ThanksPrivileged } from "@space/privileged";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { homedir } from "node:os";
import { join } from "node:path";

/* ---------------- THANKS.IO CONSTANTS (copied from Pat's Factory) -------- */

export const THANKS_MCP_URL = "https://mcp.thanks.io/mcp";
export const THANKS_API_ACCESS_URL = "https://dashboard.thanks.io/app/settings/api-access";
// STRIPPED 2026-12-03: there is NO sign-up URL constant anymore. The
// thanks.io sign-up door is an ID only; Affiliate Manager resolves the
// sign-up link at the moment of use.
//
// REFERRAL CHAIN (Dave, 2026-12-03 — THANKSIO-REFERRAL-CHAIN-RETHINK):
// the sign-up link is NOT the member's own. A new member signs up under
// whoever referred THEM: the door resolves against the INVITER's record
// (the referrer snapshot on the profile — recordReferrer), through the
// signup resolve lane (queueSignupResolve / runSignupResolve /
// completeSignupResolveJob). Ladder: (a) the inviter's saved thanks.io
// link; (b) no referrer recorded → the admin default link, resolved
// through the same lane; (c) a referrer IS recorded but has no saved
// thanks.io link → the honest gap (reportSignupResolveGap): the board
// says so plainly and the member chooses — sign up un-referred, or
// wait. NEVER a silent substitution: completeSignupResolveJob refuses
// an admin-default link when a referrer is recorded. The resolved link
// is held ONLY in meta, never in the board payload — same as the
// promotion lane. Promotion/campaign resolution (decidePromotion +
// queuePromotionResolve) is UNCHANGED: that one stays on the member's
// own record.
export const SIGNUP_DOOR_ID = "door:thanks-io-signup";

// trial_count = Dave's 4–8 range by format weight (SEND-SPLIT-BRIEF §3
// step 3): postcards at the high end, letters/notecards at the low end.
// It is an ESTIMATE shown beside the pick — the preview total is the truth.
export const MAIL_FORMATS = [
  { id: "postcard_4x6", label: "Postcard 4×6", group: "Postcards", type: "postcard", desc: "The classic card — front art, your note and the QR on the back.", plan_note: "", trial_count: 8 },
  { id: "postcard_6x9", label: "Postcard 6×9", group: "Postcards", type: "postcard", desc: "A bigger card — more room for the art and the note.", plan_note: "", trial_count: 8 },
  { id: "postcard_6x11", label: "Postcard 6×11", group: "Postcards", type: "postcard", desc: "The largest postcard — billboard presence in the mailbox.", plan_note: "", trial_count: 7 },
  { id: "letter_windowless", label: "Handwritten-style letter — windowless envelope", group: "Letters", type: "windowlessletter", desc: "A letter that looks hand-written, in a plain (windowless) envelope. Feels personal, gets opened.", plan_note: "", trial_count: 5 },
  { id: "letter_windowed", label: "Handwritten-style letter — windowed envelope", group: "Letters", type: "letter", desc: "The same handwritten-style letter, in a windowed envelope showing the address from the letter inside.", plan_note: "", trial_count: 5 },
  { id: "notecard_folded", label: "Folded notecard", group: "Notecards", type: "notecard", desc: "A folded card with your note inside — warm, short, and kept. The QR sits inside with the link.", plan_note: "", trial_count: 5 },
  { id: "magnacard", label: "Magnacard", group: "Magnacards", type: "magnacard", desc: "A postcard with a magnet on the back — it lands on the fridge and stays there, QR and all.", plan_note: "", trial_count: 7 },
  { id: "giftcard", label: "Gift card", group: "Gift cards", type: "giftcard", desc: "A real gift card mailed with your note — the strongest thank-you in the catalog.", plan_note: "Gift cards need a Business or Professional thanks.io plan — that's thanks.io's rule. On a lower plan the preview will refuse this format.", trial_count: 4 },
] as const;

export type MailFormatId = (typeof MAIL_FORMATS)[number]["id"];
export const MAIL_FORMAT_IDS = MAIL_FORMATS.map((f) => f.id) as unknown as [MailFormatId, ...MailFormatId[]];

export function mailFormat(id: string) {
  return MAIL_FORMATS.find((f) => f.id === id) ?? MAIL_FORMATS[1];
}
export function mailFormatLabel(id: string): string {
  return mailFormat(id).label;
}

/* ---------------- THE OFFER LADDER (exactly three doors, in order) ------ */

// Door 1 ships with the FALLBACK line — the $10-new-account claim is
// Unverified (COPY.md §2 gate). Door 2 is the free SEO audit. Door 3 is
// the member's own offers from their P&R record (synced rows in `offers`).
export const FIXED_OFFERS = [
  {
    id: "thanks_signup",
    space_id: "thank-you-engine",
    name: "The first proof — a thank-you card of their own",
    why: "Open a free thanks.io account and start free — test mode lets you practice the whole send, proofs and all, and it costs nothing and mails nothing. When you're ready, real cards start at thanks.io's published prices.",
    source: "fixed" as const,
  },
  {
    id: "seo_audit",
    space_id: "seo-audit-stage",
    name: "The free SEO audit of their website",
    why: "We'll run a free audit of your website and show you exactly what we find — what's measured fact, and what's a signal our scan keeps reproducing. No pitch dressed up as a report.",
    source: "fixed" as const,
  },
] as const;

/* ---------------- HELPERS ------------------------------------------------ */

type Db = ReturnType<Ctx["db"]>;

async function logHistory(db: Db, kind: string, text: string): Promise<void> {
  await db.insert(schema.history).values({ kind, text: text.slice(0, 600) });
}

async function getProfile(db: Db) {
  const rows = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
  if (rows[0]) return rows[0];
  await db.insert(schema.profile).values({ id: 1 });
  const again = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
  return again[0]!;
}

async function getMeta(db: Db, key: string): Promise<string> {
  const rows = await db.select().from(schema.meta).where(eq(schema.meta.key, key));
  return rows[0]?.value ?? "";
}

async function setMeta(db: Db, key: string, value: string): Promise<void> {
  await db
    .insert(schema.meta)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.meta.key, set: { value } });
}

/* ----- FIND LEADS DUAL GATE — enforced in code (kit v1.1.2, Phase E
 * finding N3). Find Leads opens only with BOTH legs, and the Space never
 * self-asserts either one:
 *   (a) the $19 one-time Find Leads purchase (the member's Whop record), and
 *   (b) the member's P&R bridge record.
 * The member's Muse reads both legs where they live — the Whop purchase
 * record and the bridge read-backs (check_my_unlock / list_my_spaces) —
 * and records the result through recordFindLeadsEntitlement. No record,
 * or a record with either leg missing, = LOCKED: startProspectRun refuses
 * with the readable reason below and dispatches nothing, and Autopilot
 * sweeps wait. In the hosted house architecture whoparmy resolves the
 * same two legs bridge-side (resolveFindLeadsAccess); this in-Space check
 * enforces the identical rule for a build from this kit alone. An invite
 * never opens Find Leads. */
const FIND_LEADS_PURCHASE_META_KEY = "find_leads_purchase_ok";
const FIND_LEADS_BRIDGE_META_KEY = "find_leads_bridge_record_ok";
const FIND_LEADS_CHECKED_AT_META_KEY = "find_leads_entitlement_checked_at";

async function findLeadsAccess(db: Db): Promise<{
  unlocked: boolean;
  purchase_ok: boolean;
  bridge_record_ok: boolean;
  checked_at: string;
}> {
  const purchase_ok = (await getMeta(db, FIND_LEADS_PURCHASE_META_KEY)) === "1";
  const bridge_record_ok = (await getMeta(db, FIND_LEADS_BRIDGE_META_KEY)) === "1";
  const checked_at = await getMeta(db, FIND_LEADS_CHECKED_AT_META_KEY);
  return { unlocked: purchase_ok && bridge_record_ok, purchase_ok, bridge_record_ok, checked_at };
}

async function requireFindLeadsAccess(db: Db): Promise<void> {
  const a = await findLeadsAccess(db);
  if (a.unlocked) return;
  const missing = [
    !a.purchase_ok ? "the $19 Find Leads purchase (Whop)" : "",
    !a.bridge_record_ok ? "your Plunder & Riffle bridge record" : "",
  ]
    .filter(Boolean)
    .join(" and ");
  throw new Error(
    a.checked_at
      ? `Find Leads is locked: the recorded entitlement read-back is missing ${missing}. Both legs together open it — either alone stays locked, and an invite never opens it.`
      : "Find Leads is locked: no entitlement read-back has been recorded yet. It takes both legs together — the $19 Find Leads purchase (Whop) AND your Plunder & Riffle bridge record; either alone stays locked, and an invite never opens it. Your Muse records the read-back (recordFindLeadsEntitlement) after checking both where they live. Nothing was dispatched.",
  );
}

/** Fit score computed IN CODE from stored facts — never by the model.
 *  Address (the first card can mail) + website + public contact + a real
 *  fit note grounded in a read page + a verbatim source URL. */
export function computeFitScore(p: {
  address: string; website: string; email: string; phone: string;
  fitNotes: string; sourceUrl: string;
}): number {
  let score = 0;
  if (p.address.trim()) score += 30;
  if (p.website.trim()) score += 20;
  if (p.email.trim() || p.phone.trim()) score += 20;
  if (p.fitNotes.trim().length >= 20) score += 20;
  if (p.sourceUrl.trim()) score += 10;
  return score;
}

function normalizeKey(name: string, city: string): string {
  return `${name.trim().toLowerCase().replace(/\s+/g, " ")}|${city.trim().toLowerCase()}`;
}

/* ---------------- SEO-GAPS: tiers, gap ranking, audit context ----------- */

// Finding tiers, ported byte-for-byte from the house seo-gaps engine's own
// tier map (~/workspace/custom-skills/seo-gaps/scripts/retest_contract.py,
// adopted 2026-11-27). live_confirmed = a direct presence/absence
// measurement on an independent fetch — may be stated as fact.
// replay_stable = a sample-, threshold- or timing-derived signal — may
// only be phrased as a signal ("our scan keeps flagging…"), never as
// proven harm. Unclassified codes take the stricter replay_stable rule.
// The tier is stamped HERE in code from the finding's code — the auditing
// agent never labels tiers itself.
const LIVE_CONFIRMED_CODES = new Set([
  "little-schema", "no-local-schema", "no-canonical", "no-llms-txt",
  "og-tags", "no-hours",
]);
const REPLAY_STABLE_CODES = new Set([
  "slow-ttfb", "thin-home", "thin-pages", "title-length", "duplicate-titles",
  "few-question-headings", "script-bloat", "no-lazy-loading", "few-h2",
]);

export function tierForCode(code: string): "live_confirmed" | "replay_stable" {
  if (LIVE_CONFIRMED_CODES.has(code)) return "live_confirmed";
  if (REPLAY_STABLE_CODES.has(code)) return "replay_stable";
  return "replay_stable";
}

export type SeoFinding = {
  code: string;
  severity: string;
  title: string;
  tier: "live_confirmed" | "replay_stable";
  fix: string;
  evidence: string;
};

const SEVERITY_WEIGHT: Record<string, number> = { critical: 40, high: 25, medium: 10, low: 4 };

/** Gap score computed IN CODE: how bad the fixable problems are. Higher =
 *  higher-value lead. (100 − audit score) plus severity-weighted findings.
 *  Only ever computed from a real stored audit — never invented. */
export function computeGapScore(seoScore: number, findings: SeoFinding[]): number {
  if (seoScore < 0) return 0;
  const weighted = findings.reduce((n, f) => n + (SEVERITY_WEIGHT[f.severity.toLowerCase()] ?? 2), 0);
  return Math.max(0, 100 - seoScore) + weighted;
}

/** The 2–3 findings an opener may name: live_confirmed facts first (they
 *  can be stated plainly), then by severity. Deterministic, in code. */
export function openerFindings(findings: SeoFinding[]): SeoFinding[] {
  const sev = (f: SeoFinding) => SEVERITY_WEIGHT[f.severity.toLowerCase()] ?? 0;
  return [...findings]
    .sort((a, b) => {
      const tierRank = (f: SeoFinding) => (f.tier === "live_confirmed" ? 0 : 1);
      return tierRank(a) - tierRank(b) || sev(b) - sev(a);
    })
    .slice(0, 3);
}

/** Pre-phrased, tier-correct lines for the draft prompt. The model is told
 *  to use these lines for the findings — it never re-phrases a finding in
 *  its own words, so a signal can never come out dressed as proven harm. */
export function seoOpenerLines(findings: SeoFinding[]): string[] {
  return openerFindings(findings).map((f) => {
    const fix = f.fix ? ` Fix: ${f.fix}` : "";
    return f.tier === "live_confirmed"
      ? `Measured fact (state it as fact, exactly this finding): "${f.title}" — we checked their site directly.${fix}`
      : `Scan signal (phrase it ONLY as a signal, e.g. "our scan keeps flagging…", never as proven harm, lost traffic, or lost rankings): "${f.title}".${fix}`;
  });
}

const HARM_CLAIM = /(costing you|losing (you )?(traffic|customers|rankings|revenue|sales)|hurting your (rankings|traffic|business)|lost (traffic|revenue|rankings|customers))/i;

/** Deterministic SEO honesty check on a finished draft: if the draft
 *  names a replay_stable finding, the sentence naming it must carry
 *  signal phrasing, and no sentence may attach a harm claim to it. */
export function seoDraftIsHonest(body: string, findings: SeoFinding[]): boolean {
  if (!body.trim() || findings.length === 0) return true;
  const replay = findings.filter((f) => f.tier === "replay_stable");
  if (replay.length === 0) return true;
  const sentences = body.match(/[^.!?\n]+[.!?\n]*/g) ?? [body];
  for (const f of replay) {
    const titleCore = f.title.replace(/[^a-z0-9 ]/gi, "").trim().split(/\s+/).slice(0, 4).join(" ");
    if (!titleCore) continue;
    for (const s of sentences) {
      const mentions =
        s.toLowerCase().includes(f.title.toLowerCase().slice(0, 24)) ||
        (titleCore.length > 8 && s.toLowerCase().includes(titleCore.toLowerCase()));
      if (!mentions) continue;
      if (HARM_CLAIM.test(s)) return false;
      if (!/(scan|flag|signal|keeps (flagging|showing)|shows up)/i.test(s)) return false;
    }
  }
  return true;
}

function parseFindings(raw: string): SeoFinding[] {
  try {
    const arr = JSON.parse(raw || "[]") as SeoFinding[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

/* ---------------- AUTOPILOT: the standing brief -------------------------- */

type AutopilotRow = typeof schema.autopilot.$inferSelect;

async function getAutopilot(db: Db): Promise<AutopilotRow> {
  const rows = await db.select().from(schema.autopilot).where(eq(schema.autopilot.id, 1));
  if (rows[0]) return rows[0];
  await db.insert(schema.autopilot).values({ id: 1, updatedAt: Date.now() });
  const again = await db.select().from(schema.autopilot).where(eq(schema.autopilot.id, 1));
  return again[0]!;
}

function parseList(raw: string): string[] {
  try {
    const arr = JSON.parse(raw || "[]") as string[];
    return Array.isArray(arr) ? arr.filter((s) => typeof s === "string" && s.trim() !== "") : [];
  } catch {
    return [];
  }
}

export function cadenceMs(cadence: string): number {
  return cadence === "weekly" ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
}

/** Rotation combos: business types × towns, in order. The sweep takes the
 *  combo at rotationIndex and advances — every type gets every town. */
export function rotationCombos(types: string[], towns: string[]): { type: string; town: string; query: string }[] {
  const out: { type: string; town: string; query: string }[] = [];
  for (const type of types) for (const town of towns) out.push({ type, town, query: `${type} in ${town}` });
  return out;
}

function autopilotOut(a: AutopilotRow) {
  const types = parseList(a.businessTypes);
  const towns = parseList(a.towns);
  const combos = rotationCombos(types, towns);
  const next = combos.length > 0 ? combos[a.rotationIndex % combos.length]! : null;
  return {
    enabled: a.enabled === 1,
    business_types: types,
    towns,
    batch_size: a.batchSize,
    cadence: a.cadence,
    auto_draft: a.autoDraft === 1,
    audit_cap: a.auditCap,
    has_brief: combos.length > 0,
    next_query: next ? next.query : "",
    summary:
      combos.length > 0
        ? `${types.join(", ")} — rotating through ${towns.join(", ")} · up to ${a.batchSize} per sweep · ${a.cadence} · up to ${a.auditCap} full SEO audits per sweep (1 credit each, your BYOK key)`
        : "No standing brief yet — set your business types and towns once, below.",
    last_sweep_at: a.lastSweepAt > 0 ? new Date(a.lastSweepAt).toISOString() : "",
    last_sweep_found: a.lastSweepFound,
    last_sweep_query: a.lastSweepQuery,
    next_sweep_at: a.nextSweepAt > 0 ? new Date(a.nextSweepAt).toISOString() : "",
    consecutive_failures: a.consecutiveFailures,
  };
}

/* Draft honesty (Outreach Bot pattern, adapted): a stored draft may only
 * claim what is true of its real state. Deterministic, in code, no model
 * call — strip mailed/on-its-way claims unless a send read-back exists
 * for that prospect's campaign; in test mode nothing was ever mailed. */
const MAIL_CLAIM = /(card|letter|note|postcard)[^.!?\n]{0,60}(on its way|in the mail|has been mailed|was mailed|is being mailed|headed to you)/i;
const DELIVERED_CLAIM = /(card|letter|note|postcard)[^.!?\n]{0,40}(delivered|arrived)/i;

export function draftIsHonest(body: string, mailed: boolean): boolean {
  if (!body.trim()) return true;
  if (mailed) return true;
  return !MAIL_CLAIM.test(body) && !DELIVERED_CLAIM.test(body);
}

export function reHonestDraft(body: string, mailed: boolean): string {
  if (!body.trim() || mailed) return body;
  const sentences = body.match(/[^.!?\n]+[.!?\n]*\s*/g) ?? [body];
  return sentences
    .filter((s) => !MAIL_CLAIM.test(s) && !DELIVERED_CLAIM.test(s))
    .join("")
    .trim();
}

/** Stable offer identity for a synced record row: derived from its
 *  step/name (never from its link — links are not stored here anymore). */
export function syncedOfferId(step: string, name: string): string {
  const slug = `${step || ""} ${name || ""}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `offer_${slug || "record"}`;
}

/** The offer list the board renders: the two fixed ladder doors + the
 *  member's synced offer identities. IDs + name + why + source ONLY —
 *  no link field exists in this payload (2026-12-03 strip). */
async function ladderOffers(db: Db) {
  const synced = await db.select().from(schema.offers).orderBy(asc(schema.offers.id));
  const fixed = FIXED_OFFERS.map((o) => ({
    id: o.id as string,
    name: o.name as string,
    why: o.why as string,
    source: "fixed" as string,
  }));
  const mine = synced.map((o) => ({
    id: syncedOfferId(o.step, o.name),
    name: o.name,
    why: o.why,
    source: "record" as string,
  }));
  return [...fixed, ...mine];
}

async function offerById(db: Db, offerId: string) {
  const all = await ladderOffers(db);
  return all.find((o) => o.id === offerId) ?? all[0]!;
}

/* ---------------- AFFILIATE MANAGER DECISION (spec §3 matrix v1) -------
 * Pure decision helper: business facts/signals in, exactly ONE
 * offer/space ID out — or null when nothing fits (no promotion).
 * Priority (spec §6): a live_confirmed SEO gap outranks a soft
 * gratitude signal; gratitude outranks a replay_stable signal.
 *   live_confirmed SEO  -> seo-audit-stage
 *   gratitude/referral/repeat -> thank-you-engine (the Gratitude Agent)
 *   dead / quiet list   -> dead-lead-revival
 *   thin/stale reviews  -> google-review-engine
 *   replay_stable only  -> seo-audit-stage (signal-phrased, lowest SEO rung)
 *   no fit              -> null */
export type PromotionSignals = {
  fitNotes?: string;
  businessType?: string;
  seoTier?: "live_confirmed" | "replay_stable" | "";
  seoFindings?: { tier: string }[];
  gratitude?: boolean;
  deadList?: boolean;
  thinReviews?: boolean;
};

export function decidePromotion(sig: PromotionSignals): string | null {
  const tiers = new Set((sig.seoFindings ?? []).map((f) => f.tier));
  const seoTier = sig.seoTier || (tiers.has("live_confirmed") ? "live_confirmed" : tiers.has("replay_stable") ? "replay_stable" : "");
  const notes = `${sig.fitNotes ?? ""} ${sig.businessType ?? ""}`.toLowerCase();
  const gratitude =
    sig.gratitude === true ||
    /(personal touch|thank(s|ing)? (their|your|customers)|gratitude|referral|repeat customer|repeat business|word of mouth)/.test(notes);
  const deadList =
    sig.deadList === true ||
    /(slow week|quiet (week|phone|quote)|old (lead|quote|estimate)|dead list|past[- ]customer list|no follow[- ]?up)/.test(notes);
  const thinReviews =
    sig.thinReviews === true ||
    /(thin reviews|few (google )?reviews|stale reviews|only \d+ (google )?reviews|not being asked)/.test(notes);
  if (seoTier === "live_confirmed") return "seo-audit-stage";
  if (gratitude) return "thank-you-engine";
  if (deadList) return "dead-lead-revival";
  if (thinReviews) return "google-review-engine";
  if (seoTier === "replay_stable") return "seo-audit-stage";
  return null;
}

/** Map a decided Space ID onto this Space's ladder offer IDs where one
 *  exists; otherwise the Space ID itself is the draft's offer_id. */
export function ladderIdForSpace(spaceId: string): string {
  if (spaceId === "seo-audit-stage") return "seo_audit";
  if (spaceId === "thank-you-engine") return "thanks_signup";
  return spaceId;
}

/** The transient resolved link for one offer/campaign, supplied by the
 *  member's Muse through completeResolveJob and kept ONLY in meta —
 *  never in the offers/campaigns tables, never in any board payload. */
async function resolvedLinkFor(db: Db, offerId: string, campaignId?: number): Promise<string> {
  if (campaignId) {
    const perCampaign = await getMeta(db, `resolved_campaign:${campaignId}`);
    if (perCampaign) return perCampaign;
  }
  return getMeta(db, `resolved_offer:${offerId}`);
}

/* ---------------- SIGNUP REFERRAL CHAIN (Dave, 2026-12-03) ---------------
 * The board-facing state of the thanks.io sign-up door's referral
 * resolution. Derived from the profile's referrer SNAPSHOT + the
 * signup lane's meta (the resolved LINK itself lives in meta key
 * `signup_resolved_link` and is NEVER part of this output or any board
 * payload — the member's Muse reads it server-side at sign-up time).
 * Status ladder:
 *   unreferred  — the member chose to sign up without a referral (gap)
 *   resolved    — a link is held: the inviter's, or the admin default
 *   waiting     — gap, and the member chose to wait for the inviter
 *   gap         — a referrer is recorded but has no resolvable link
 *   resolving   — a signup-resolve job is queued/in flight
 *   not_resolved— nothing resolved yet (the door tap starts the lane) */
type ProfileRow = Awaited<ReturnType<typeof getProfile>>;

async function signupReferralOut(db: Db, profile: ProfileRow) {
  const hasReferrer = profile.referrerRef !== "";
  const resolvedLink = await getMeta(db, "signup_resolved_link");
  const resolvedKind = await getMeta(db, "signup_resolved_kind");
  const resolvedFor = await getMeta(db, "signup_resolved_for");
  const resolvedAt = await getMeta(db, "signup_resolved_at");
  const gapReason = await getMeta(db, "signup_gap_reason");
  const memberChoice = await getMeta(db, "signup_member_choice");
  let status = "not_resolved";
  if (memberChoice === "unreferred") status = "unreferred";
  else if (resolvedLink !== "") status = "resolved";
  else if (gapReason !== "") status = memberChoice === "wait" ? "waiting" : "gap";
  else {
    const queued = await db
      .select()
      .from(schema.syncJobs)
      .where(eq(schema.syncJobs.status, "queued"));
    if (queued.some((j) => j.kind === "signup_resolve")) status = "resolving";
  }
  return {
    has_referrer: hasReferrer,
    referrer_name: profile.referrerName,
    referrer_ref: profile.referrerRef,
    referrer_source: profile.referrerSource,
    referrer_recorded_at: profile.referrerRecordedAt,
    status,
    resolved_kind: resolvedLink !== "" ? resolvedKind : "",
    resolved_for_name: resolvedLink !== "" ? resolvedFor : "",
    resolved_at: resolvedLink !== "" ? resolvedAt : "",
    gap_reason: gapReason,
    member_choice: memberChoice,
  };
}

/** Parse a stored street address into thanks.io recipient parts. The
 *  agent saves addresses as published: "123 Main St, Cincinnati, OH 45202"
 *  (parts optional — a recipient without a street address is left out). */
export function parseAddress(raw: string, fallbackName: string) {
  const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
  const street = parts[0] ?? "";
  const city = parts[1] ?? "";
  let province = "";
  let postal = "";
  const tail = parts.slice(2).join(" ");
  const m = /([A-Za-z]{2})\s+(\d{5}(?:-\d{4})?)/.exec(tail);
  if (m) {
    province = m[1]!.toUpperCase();
    postal = m[2]!;
  } else if (tail) {
    province = tail;
  }
  return {
    name: fallbackName, address: street, city, province, postal_code: postal, country: "US",
    absentee_address: "", absentee_city: "", absentee_province: "", absentee_postal_code: "",
  };
}

const okResponse = z.object({ ok: z.literal(true) });

const prospectShape = z.object({
  id: z.number(),
  run_id: z.number(),
  name: z.string(),
  business_type: z.string(),
  city: z.string(),
  website: z.string(),
  email: z.string(),
  phone: z.string(),
  address: z.string(),
  source_name: z.string(),
  source_url: z.string(),
  fit_notes: z.string(),
  fit_score: z.number(),
  stage: z.string(),
  draft_subject: z.string(),
  draft_body: z.string(),
  draft_honest: z.boolean(),
  email_subject: z.string(),
  email_body: z.string(),
  dm_stage: z.string(),
  email_stage: z.string(),
  card_message: z.string(),
  offer_id: z.string(),
  campaign_id: z.number(),
  run_source: z.string(),
  seo_status: z.string(),
  seo_score: z.number(),
  seo_grade: z.string(),
  seo_top_gap: z.string(),
  seo_top_gap_tier: z.string(),
  seo_gap_score: z.number(),
  seo_findings: z.array(
    z.object({
      code: z.string(),
      severity: z.string(),
      title: z.string(),
      tier: z.string(),
      fix: z.string(),
      evidence: z.string(),
    }),
  ),
  seo_audited_at: z.string(),
  seo_credit_status: z.string(),
  seo_error: z.string(),
});

type ProspectRow = typeof schema.prospects.$inferSelect;

function prospectOut(p: ProspectRow, mailedIds: Set<number>, runSource = "manual") {
  const mailed = p.campaignId > 0 && mailedIds.has(p.campaignId);
  const findings = parseFindings(p.seoFindings);
  const top = openerFindings(findings)[0];
  return {
    id: p.id,
    run_id: p.runId,
    name: p.name,
    business_type: p.businessType,
    city: p.city,
    website: p.website,
    email: p.email,
    phone: p.phone,
    address: p.address,
    source_name: p.sourceName,
    source_url: p.sourceUrl,
    fit_notes: p.fitNotes,
    fit_score: p.fitScore,
    stage: p.stage,
    draft_subject: p.draftSubject,
    draft_body: reHonestDraft(p.draftBody, mailed),
    email_subject: p.emailSubject,
    email_body: reHonestDraft(p.emailBody, mailed),
    dm_stage: p.dmStage,
    email_stage: p.emailStage,
    draft_honest: draftIsHonest(p.draftBody, mailed) && seoDraftIsHonest(p.draftBody, findings),
    card_message: p.cardMessage,
    offer_id: p.offerId,
    campaign_id: p.campaignId,
    run_source: runSource,
    seo_status: p.seoStatus,
    seo_score: p.seoScore,
    seo_grade: p.seoGrade,
    seo_top_gap: p.seoTopGap,
    seo_top_gap_tier: top ? top.tier : "",
    seo_gap_score: p.seoGapScore,
    seo_findings: findings,
    seo_audited_at: p.seoAuditedAt,
    seo_credit_status: p.seoCreditStatus,
    seo_error: p.seoError,
  };
}

/* ----- The three declared areas (BRIDGE-PLAN contract item 5) -----
 * Every Space declares its sections: OPEN / UNLOCK / LOCKED. The bridge
 * checks entitlement server-side; this Space renders what is declared
 * here. ACCESS LEVELS PER AREA ARE DAVE'S DECISION — these are the
 * framework states he ordered built (2026-12-02): SEND open with zero
 * requirements, FIND LEADS the unlock area (Dave, 2026-12-03: the $19
 * Grow unlock — dual-gated on the $19 purchase AND a P&R bridge record,
 * either alone stays locked; it FINDS leads — UNLIMITED, no cap on
 * how many (Dave, 2026-12-05) — and contacts no one),
 * GROW locked (it joins the P&R ecosystem). Changing a state is a
 * one-line change here once he decides.
 *
 * RELAXED 2026-12-03 (Dave): no upgrade asks during onboarding — not for
 * Grow, not for Send, not repeatedly. The first 50 sends run with no
 * upgrade ask (the work runs on the member's own Muse and their own
 * account), and any upgrade surfaces only when the member actually
 * reaches for the thing it unlocks. This Space is also the FIRST stop —
 * before Mission Control: the day-zero win (Muse does the marketing,
 * the first sign-up lands) happens here. */
const AREAS = [
  {
    id: "send",
    name: "Send",
    state: "open",
    state_label: "Open — nothing needed",
    blurb:
      "Send thank-yous to your own customers. No BYOK, no voice, no install, no setup — paste in addresses, Muse parses, cleans and dedupes them, drafts every note, you approve, Thanks.io mails.",
    hook: "Starts with the $10 trial — and your first 50 sends run with no upgrade ask: the work runs on your own Muse and your own account. Exact mail cost settles at the preview total.",
  },
  {
    id: "find_leads",
    name: "Find Leads",
    state: "unlock",
    state_label: "Unlock — $19 + your P&R bridge record",
    blurb:
      "Find Leads is the Grow unlock: Muse finds real leads for your business — unlimited, no cap on how many — each saved with the facts found and where they were found — and Super Muse can turn a lead into a short personalized video from you. Find Leads only finds: it never contacts anyone. Outreach is a separate lane — your own Muse drafts DM + email openers from the leads you pick, through your own channels, each one approved by you first; that lane is not part of this unlock, and a prospect is never mailed a card.",
    hook: "One-time $19 unlock — and it takes both gates: the $19 purchase AND your Plunder & Riffle bridge record. Either one alone stays locked.",
  },
  {
    id: "grow",
    name: "Grow",
    state: "locked",
    state_label: "Locked — Find Leads is the Grow unlock",
    blurb:
      "Grow joins the Plunder & Riffle ecosystem: your Affiliate Manager, the referral loop, and agents running the rotator. It comes after the win here — this Space is the first stop, before Mission Control, not underneath it.",
    hook: "Nothing to buy to start. Grow opens up as you use the engine — if an upgrade ever comes up, it comes up when you reach for it, never as a setup question.",
  },
] as const;

const leadVideoShape = z.object({
  id: z.number(),
  prospect_id: z.number(),
  prospect_name: z.string(),
  status: z.string(),
  opening_line: z.string(),
  fact_line: z.string(),
  fact_source: z.string(),
  script: z.string(),
  reason: z.string(),
  created_at: z.string(),
});

type LeadVideoRow = typeof schema.leadVideos.$inferSelect;

function leadVideoOut(v: LeadVideoRow, prospectName: string) {
  return {
    id: v.id,
    prospect_id: v.prospectId,
    prospect_name: prospectName,
    status: v.status,
    opening_line: v.openingLine,
    fact_line: v.factLine,
    fact_source: v.factSource,
    script: v.script,
    reason: v.reason,
    created_at: v.createdAt ? new Date(v.createdAt).toISOString() : "",
  };
}

/** The ONE real fact a personalized video puts on screen — picked IN
 *  CODE from the prospect's stored data, never by the scripting agent:
 *  an audited lead leads with its top gap (the pre-phrased, tier-correct
 *  opener line built from the scanner findings); otherwise the first
 *  sentence of the fit notes read on the source page; otherwise the
 *  plain lead facts themselves (type + town). */
function leadVideoFact(p: ProspectRow): { fact: string; source: "audit" | "lead" } {
  const findings = parseFindings(p.seoFindings);
  if (p.seoStatus === "audited" && findings.length > 0) {
    const line = seoOpenerLines(findings)[0];
    if (line) return { fact: line, source: "audit" };
  }
  const firstSentence = (p.fitNotes || "").split(/(?<=[.!?])\s+/)[0]?.trim() ?? "";
  if (firstSentence) return { fact: firstSentence, source: "lead" };
  const plain = [p.businessType, p.city].filter(Boolean).join(" in ");
  return { fact: plain ? `A ${plain} — found on ${p.sourceName || "a public listing"}.` : "", source: "lead" };
}

/** The Super Muse video mission: script ONE short personalized video
 *  for ONE lead business, from the member. Hard shape (Dave, 2026-12-02):
 *  the business's name is SPOKEN in the first three seconds (the opening
 *  line), exactly ONE real fact from its lead/audit data goes on screen
 *  (already picked in code and stored on the row — the agent quotes it,
 *  never picks or invents another), the member approves before anything
 *  moves, and the video is delivered by DM only. The agent writes the
 *  script only — it never renders, sends, or contacts the business. */
function leadVideoMission(videoId: number, p: ProspectRow, fact: string, factSource: string): string {
  return [
    `You are Super Muse, scripting a personalized video inside the Thank You Engine Space (slug: thank-you-engine), lead video #${videoId}.`,
    "",
    `THE BUSINESS: ${p.name}${p.businessType ? ` — ${p.businessType}` : ""}${p.city ? `, ${p.city}` : ""}.`,
    `THE ONE FACT (from its ${factSource === "audit" ? "seo-gaps audit" : "lead record"} — already picked and stored; quote it, do not replace it, do not add a second fact): ${fact}`,
    "",
    "WRITE THE SCRIPT — a short video (roughly 20–40 seconds spoken, about 60–100 words) recorded by the member, FOR this business:",
    `1. OPENING LINE (spoken first — the business's name must be spoken inside the first three seconds): begin with the business's name, e.g. “${p.name} — quick hello…” The opening line is saved separately and must contain the business's name exactly as written above.`,
    "2. THE FACT goes ON SCREEN as a caption while the member speaks — work it into the spoken script naturally too, but phrase it exactly as given (if it is phrased as a scan signal, keep it a signal — never upgrade it to proven harm, lost traffic, or lost revenue).",
    "3. THE CLOSE: one soft question inviting a reply in the DM thread this video will be sent in. No link in the script. No promise of results, replies, leads, or income. Grade-6 plain words; warm, human, zero marketing nouns.",
    "4. FIRST PERSON as the member throughout (“I”, “my customers”) — never invent the member's name, business, town, or history; if a detail isn't above, leave it out.",
    "",
    `SAVE IT through this Space's saveLeadVideo action with video_id ${videoId}, the opening_line, and the full script (the spoken words, with the on-screen fact caption marked as [ON SCREEN: …] on its own line). If the fact above is empty or you cannot write the script honestly, call reportLeadVideoFailed with video_id ${videoId} and the plain reason instead. Do not contact the business, do not render or send anything — the member approves the script here first, and delivery is by DM only, by the member.`,
  ].join("\n");
}

async function dispatchLeadVideo(ctx: Ctx, videoId: number, p: ProspectRow): Promise<boolean> {
  const { fact, source } = leadVideoFact(p);
  const res = await ctx.agent.spawnTask(leadVideoMission(videoId, p, fact, source), {
    expectsAction: "saveLeadVideo",
    dedupeKey: `tye-video-${videoId}`,
  });
  return res.ok;
}

/** The prospecting mission (brief §8 + playbook §3), verbatim rules.
 *  Autopilot sweeps pass a batch cap + the already-worked names so the
 *  agent skips them up front (the server dedupes again on write-back —
 *  a business already on the board, in ANY stage including Replied /
 *  Not a fit, is never re-added). */
function prospectMission(
  runId: number,
  query: string,
  opts?: { batchSize?: number; autopilot?: boolean; excludeNames?: string[] },
): string {
  // batchSize is set ONLY for Autopilot sweeps, where it is the brief's
  // per-sweep pacing control. Member runs pass no batchSize: Find Leads
  // is UNLIMITED (Dave, 2026-12-05) — the mission carries no ceiling and
  // saveProspects accepts write-backs of any size, in as many batches as
  // the agent needs, until everything found is saved.
  const batch = opts?.batchSize;
  const lines = [
    `You are the prospecting agent for the Thank You Engine Space (slug: thank-you-engine). ${opts?.autopilot ? `This is an AUTOPILOT SWEEP from the member's standing brief. The line is: "${query}".` : `A member submitted ONE line: "${query}".`} Find real businesses for it and save them through this Space's saveProspects action (run_id ${runId}).`,
    "",
    `WHAT TO FIND: ${batch != null ? `up to ${batch} real businesses` : `real businesses`} of that type in that town (or, if the line is one business's website, that business and close peers like it) from public sources only — Google Places / public business listings, the business's own website, its public social pages. Open the actual pages; a search snippet is not a read.`,
    "",
    "FOR EACH BUSINESS, save through saveProspects with: name, business_type, city — exactly as the page states them; public website; public business email / phone / street address ONLY when published on a page you actually opened (the street address matters — it is what a first card mails to); source_name + the exact source_url you read, copied byte-for-byte; fit_notes of 1–2 sentences grounded ONLY in what you found (reviews mentioning personal touches, a family-owned line, a site with no review link — each must trace to the page you read).",
    "",
    "HARD RULES: public information only · do NOT contact, message, or email anyone · never invent a detail — blank beats guessed · do not assert a fit score or a likelihood to buy (the Space computes the score in code from the facts) · no lead purchases, no paid lookups · if you cannot find real candidates, call reportRunFailed with { run_id: " + runId + ", reason } — the honest reason — instead of padding the list.",
  ];
  if (!opts?.autopilot) {
    lines.push(
      "",
      "NO CAP — Find Leads is unlimited: save through saveProspects in batches as you find businesses, and keep going until everything you found is saved. Never stop at a round number and never drop a found business because a batch filled up — call saveProspects again with the next batch. There is no limit on how many leads a run can save.",
    );
  }
  if (opts?.excludeNames && opts.excludeNames.length > 0) {
    lines.push(
      "",
      `ALREADY WORKED — never re-add any of these (the board already holds them, in some stage): ${opts.excludeNames.slice(0, 200).join(" · ")}. The server dedupes on name + city as a backstop, but skip them in your search too and spend the batch on fresh businesses.`,
    );
  }
  if (opts?.autopilot) {
    lines.push(
      "",
      "AUTOPILOT NOTES: after this run closes, the Space itself queues seo-gaps audits for the top website prospects (up to the brief's audit cap) and auto-drafts the rest — you do NOT audit, draft, preview, send, or spend anything. Finding + saving is your whole job.",
    );
  }
  lines.push(
    "",
    `When you have saved what you found, call saveProspects one final time with an empty prospects array to close the run — or, if you saved at least one batch, the run closes when your task ends. Report back through the actions only; do not message the member directly.`,
  );
  return lines.join("\n");
}

async function dispatchRun(ctx: Ctx, runId: number, query: string): Promise<boolean> {
  const res = await ctx.agent.spawnTask(prospectMission(runId, query), {
    expectsAction: "saveProspects",
    dedupeKey: `tye-run-${runId}`,
  });
  return res.ok;
}

/** The SEO audit mission: run the HOUSE seo-gaps scanner — the same
 *  engine SEO Audit Stage uses (~/workspace/custom-skills/seo-gaps/
 *  scripts/seo_gap_scan.py) — never a second engine, never a new key.
 *  The scanner is deterministic and is not an LLM call; the audit's
 *  1-credit P&R charge (member's existing BYOK key) is settled by the
 *  executor on claim, SEO Audit Stage pattern, and recorded by the
 *  write-back (charged; refunded automatically on failure). */
function seoAuditMission(runId: number, targets: { id: number; name: string; city: string; website: string }[]): string {
  const list = targets
    .map((t) => `- Prospect ${t.id}: ${t.name} (${t.city || "city on file"}) — website: ${t.website}`)
    .join("\n");
  return [
    `You are the SEO audit executor for the Thank You Engine Space (slug: thank-you-engine), sweep run #${runId}. Run the house seo-gaps audit on each business below and write the results back through this Space's saveSeoAudit action. This is the SAME seo-gaps engine the SEO Audit Stage Space uses — do not substitute another scanner, another score, or your own judgement of their site.`,
    "",
    "TARGETS:",
    list,
    "",
    "FOR EACH TARGET, run the scanner exactly as the SEO Audit Stage executor does:",
    `  python3 ~/workspace/custom-skills/seo-gaps/scripts/seo_gap_scan.py <website> --location "<city>" --name "<business name>"`,
    "",
    "TIER RULE (hard): a finding labelled replay_stable (sample-, threshold- or timing-derived — slow TTFB, thin pages, title length, script bloat, duplicate titles, few question headings, no lazy loading, few H2s) may only be reported after a SECOND scan reproduces it. So: run the scan; run it a second time; report live_confirmed findings from the scan, and replay_stable findings ONLY when their code appears in both runs. (The Space stamps each finding's tier in code from its code — you never label tiers; you just apply this two-run rule before reporting replay-type codes.) If in doubt about a code's type, treat it as replay-type and require both runs.",
    "",
    "WRITE BACK per target with saveSeoAudit: { prospect_id, score (scores.overall from the scanner), grade, limited, findings: up to 8 from findings[] — each { code, severity, title, fix, evidence } with evidence quoting the scanner's measured values, never paraphrased into new numbers }. No invented metrics: every number in the write-back comes out of the scanner output.",
    "",
    "CREDIT: each audit is a P&R call on the member's ALREADY-SAVED BYOK / P&R key at the standing rate of 1 credit per audit — settle the charge on the P&R side when you claim the target (create_packaging pattern), exactly as the SEO Audit Stage executor does. There is NO new key setup in this Space and never a house key, no fallback. If the member's existing key is unavailable, or the scan fully fails, or the site blocks the fetch so nothing is measurable, call reportSeoAuditFailed { prospect_id, reason } instead — the Space flips that audit's credit to refunded automatically.",
    "",
    "Never contact the business. Never preview, send, or spend on mail — audits and write-backs only.",
  ].join("\n");
}

async function dispatchSeoAudits(
  ctx: Ctx,
  runId: number,
  targets: { id: number; name: string; city: string; website: string }[],
): Promise<boolean> {
  if (targets.length === 0) return false;
  const res = await ctx.agent.spawnTask(seoAuditMission(runId, targets), {
    expectsAction: "saveSeoAudit",
    dedupeKey: `tye-audit-${runId}`,
  });
  return res.ok;
}

/* ----- Draft-constraint enforcement (D3/I5, 2026-12-03) -----
 * The draft rules used to live ONLY in the prompt text below; a violating
 * model output was stored as-is. These helpers enforce the deterministic
 * subset IN CODE on every draft before it is stored or returned:
 *   - DM body: every URL removed, then trimmed to UNDER 60 words.
 *   - Email body: trimmed to UNDER 120 words, and the offer-link rule is
 *     enforced structurally — any literal URL the model typed is replaced
 *     by the '[offer link from my record]' placeholder (the link itself is
 *     resolved from the member's record at send time, never typed here),
 *     and exactly one placeholder is guaranteed present.
 *   - Card message: trimmed to UNDER 40 words.
 * Trimming cuts at a sentence boundary when one falls inside the limit,
 * otherwise at a word boundary with an ellipsis-free hard cut.
 * What stays PROMPT-ONLY (not code-enforced, by nature): the honesty
 * rules (no invented metrics, tier-correct phrasing of audit findings,
 * no promised results), the angle pick, and plain-language style. */
const OFFER_LINK_PLACEHOLDER = "[offer link from my record]";
const URL_PATTERN = /https?:\/\/[^\s)]+|www\.[^\s)]+|\b[a-z0-9-]+\.(?:com|net|org|io|co|biz|info|me|us|uk|ca|au|de|fr|es|it|nl|shop|store|online|site|page|link)\/[^\s)]*/gi;

function countWords(text: string): number {
  const t = text.trim();
  return t === "" ? 0 : t.split(/\s+/).length;
}

/** Trim to at most `maxWords` words, preferring the last sentence end
 *  that fits inside the limit; falls back to a plain word-boundary cut. */
function trimToWordLimit(text: string, maxWords: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (countWords(clean) <= maxWords) return clean;
  const words = clean.split(" ");
  const hardCut = words.slice(0, maxWords).join(" ");
  // Sentence boundary inside the cut (at least half the budget in) wins.
  const sentenceEnd = Math.max(
    hardCut.lastIndexOf(". "),
    hardCut.lastIndexOf("! "),
    hardCut.lastIndexOf("? "),
  );
  if (sentenceEnd > hardCut.length / 2) return hardCut.slice(0, sentenceEnd + 1).trim();
  return hardCut.trim();
}

/** DM enforcement: strip every URL, then hold the body under 60 words. */
function enforceDmBody(raw: string): string {
  const noUrls = raw.replace(URL_PATTERN, " ").replace(/\s+/g, " ").trim();
  return trimToWordLimit(noUrls, 59);
}

/** Email enforcement: under 120 words, no literal URL anywhere — a typed
 *  URL becomes the placeholder — and exactly one placeholder present. */
function enforceEmailBody(raw: string): string {
  let body = raw.replace(URL_PATTERN, OFFER_LINK_PLACEHOLDER);
  body = trimToWordLimit(body, 119);
  const occurrences = body.split(OFFER_LINK_PLACEHOLDER).length - 1;
  if (occurrences === 0) {
    // Reserve room for the door line + placeholder before appending.
    body = `${trimToWordLimit(body, 113)} Worth a look? ${OFFER_LINK_PLACEHOLDER}`.trim();
  } else if (occurrences > 1) {
    let seen = 0;
    body = body.replaceAll(OFFER_LINK_PLACEHOLDER, () =>
      ++seen === 1 ? OFFER_LINK_PLACEHOLDER : "",
    ).replace(/\s+/g, " ").trim();
  }
  return body;
}

/** Draft ONE prospect's outreach and store it at Ready. Shared by the
 *  manual draftOutreach tap and Autopilot auto-drafting. When the
 *  prospect carries a real seo-gaps audit, the draft is the door-2
 *  opener: it leads with THEIR audit, naming the pre-phrased tier-correct
 *  finding lines, with the thank-you card as the vehicle. */
async function draftForProspect(
  ctx: Ctx,
  db: Db,
  p: ProspectRow,
  offerId: string,
): Promise<{ subject: string; body: string; card_message: string; email_subject: string; email_body: string; dm_body: string }> {
  const findings = parseFindings(p.seoFindings);
  const audited = p.seoStatus === "audited" && findings.length > 0;
  // Affiliate Manager decides (2026-12-03): the decision helper reads
  // this prospect's real facts and, when it fits one, its pick OVERRIDES
  // the caller-supplied offer pick. No decision = the existing pick
  // stands (audited prospects still lead with their audit door).
  const decidedSpace = decidePromotion({ fitNotes: p.fitNotes, businessType: p.businessType, seoFindings: findings });
  const offer = decidedSpace
    ? await offerById(db, ladderIdForSpace(decidedSpace))
    : audited
      ? await offerById(db, "seo_audit")
      : await offerById(db, offerId);
  await db
    .update(schema.prospects)
    .set({ stage: "drafting", offerId: offer.id, updatedAt: new Date() })
    .where(eq(schema.prospects.id, p.id));

  const draftSchema = z.object({
    dm_label: z.string(),
    dm_body: z.string(),
    email_subject: z.string(),
    email_body: z.string(),
    card_message: z.string(),
  });
  // DM + EMAIL outbound (Dave's 2026-12-03 correction, superseding the
  // 2026-12-02 DM-only narrowing): the draft step produces BOTH channels
  // for every prospect — a DM opener built on ONE real fact (no link; the
  // link moves after a reply) AND an outreach email in the COPY.md §4
  // shape (real subject, under 120 words, offer link resolved from the
  // member's record at send time — never typed here). POSTAL mail to a
  // prospect stays retired: no card, no proof card, ever. Both drafts are
  // stored only — approval is per prospect PER CHANNEL, and approved
  // sends go out through the member's own channels, never from here.
  const emailShape = [
    "",
    "THE EMAIL (second channel, COPY.md §4 shape): subject = a real email subject naming the matched offer for this business (not an internal label). Body under 120 words: greeting, the SAME one real fact, one plain line about the matched offer, the door line 'Worth a look?', and a sign-off in the member's name via Muse / Plunder & Riffle. Do NOT type any URL — the offer link is resolved from the member's record at send time; write '[offer link from my record]' where it belongs. Same honesty rules as the DM: no invented metrics, no promised results, never say anything has been mailed or sent — nothing has.",
  ];
  const promptLines = audited
    ? [
        "Draft BOTH outreach channels for a local business prospect — the Gap angle from the Thank You Engine playbook (ANGLES.md). This prospect's website was audited with the house seo-gaps scanner; both drafts name ONE real finding and offer the free audit (the SEO Audit Stage Space). Postal mail to this prospect is retired: no card, ever.",
        "",
        `Prospect: ${p.name} (${p.businessType || "local business"}${p.city ? `, ${p.city}` : ""}) — website ${p.website}. Their audit score: ${p.seoScore}/100 (grade ${p.seoGrade || "—"}). You may state the score and grade as measured facts.`,
        "",
        "Name ONE finding from these lines — use the line for the finding itself, do not re-phrase a finding in your own words, do not add findings, do not add numbers that are not in these lines:",
        ...seoOpenerLines(findings).map((l) => `- ${l}`),
        "",
        "HONESTY TIERS (hard rules): a line marked 'Measured fact' may be stated as fact. A line marked 'Scan signal' must stay a signal — phrase it as 'our scan keeps flagging…' — never as proven harm, lost traffic, lost rankings, or lost revenue. No invented metrics, no promised results.",
        "",
        "DM Shape (ANGLES.md, the Gap angle): '[Name] — quick one, I ran a free audit on [site] and found [the one finding]. There's a short list behind it with how to fix each one. Want me to send the audit here?' — one breath, grade-6 plain words, mirror their words where you can. NO link in this opener — the link moves only after they reply. Never offer to send them a thank-you card; the audit is the offer.",
        ...emailShape,
        "",
        "Rules: the DM body is under 60 words; no marketing nouns (no synergy, leverage, solutions); never promise replies, leads, customers, income or referrals; never say anything has been mailed or sent to them — nothing has. The dm_label field is just an internal label: 'DM — Gap angle'. The card_message is a sample thank-you the business could send its OWN customers, under 40 words, handwritten voice, using the business name.",
      ]
    : [
        "Draft BOTH outreach channels for a local business prospect, following the Thank You Engine playbook (ANGLES.md). Postal mail to this prospect is retired: no card, ever. Pick the ONE angle that fits the fact on file:",
        "",
        `Prospect: ${p.name} (${p.businessType || "local business"}${p.city ? `, ${p.city}` : ""})`,
        `One real fact read on their public page (both drafts are built on it; if it is empty, there are no drafts — return empty bodies and say less, never invent a fact): ${p.fitNotes || "(none)"}`,
        "",
        "THE ANGLES (pick exactly one, matched to the fact):",
        "- Manners angle → Thank You Engine: fits repeat-customer / referral businesses whose reviews mention personal touches, or who post thanking customers publicly. Shape: '[Name] — your reviews keep mentioning [the fact]. When did a customer last get an actual thank-you in the mail from you? I can set you up to send the first few free — your Muse drafts them, you approve, they mail real cards to YOUR customers.'",
        "- Dead List angle → Dead Lead Revival / Lead Activation: fits owners posting about slow weeks or quiet quotes, trades with a past-customer list and no follow-up. Shape: '[Name] — who follows up with last year's quotes when you're on the tools? We revive the old list: Muse works it, you approve every message before it goes.'",
        "- Reviews angle → Google Review Engine: fits good service with thin or stale Google reviews. Shape: '[Name] — [the fact]. Customers are happy, they're just not being asked at the right moment. There's a system that asks them for you, properly. Want the short version?'",
        "NEVER the Pay-It-Forward / Affiliate Manager angle in a cold opener — that unlock comes only after a first win. NEVER offer to send the prospect a thank-you card as proof. NO link in the DM opener — the link moves only inside the DM, after a reply.",
        ...emailShape,
        "",
        "Rules: the DM body is under 60 words; one breath, grade-6 plain words, mirror the reader; no marketing nouns (no synergy, leverage, solutions); never promise replies, leads, customers, income or referrals; no testimonials or invented results; never say a card is on its way or anything has been mailed — nothing has. The dm_label field is just an internal label naming the angle picked, e.g. 'DM — Manners angle'. The card_message is a sample thank-you the business could send its OWN customers, under 40 words, handwritten voice, using the business name.",
      ];
  const result = await ctx.inference.complete(promptLines.join("\n"), { schema: draftSchema });
  // Code enforcement (D3/I5): the stored drafts ALWAYS satisfy the DM /
  // email / card constraints, whatever the model returned — see the
  // enforce* helpers above for exactly what is enforced vs prompt-only.
  const body = enforceDmBody(result.dm_body.replace(/^["']|["']$/g, ""));
  const emailBody = enforceEmailBody(result.email_body.replace(/^["']|["']$/g, ""));
  const cardMessage = trimToWordLimit(result.card_message.replace(/^["']|["']$/g, ""), 39).slice(0, 400);
  await db
    .update(schema.prospects)
    .set({
      stage: "ready",
      draftSubject: result.dm_label.slice(0, 200),
      draftBody: body,
      emailSubject: result.email_subject.slice(0, 200),
      emailBody,
      dmStage: "ready",
      emailStage: "ready",
      cardMessage,
      updatedAt: new Date(),
    })
    .where(eq(schema.prospects.id, p.id));
  await logHistory(
    db,
    "draft",
    audited
      ? `DM + email drafts ready for ${p.name} — Gap angle, led by their seo-gaps audit (score ${p.seoScore}/100, top gap: ${p.seoTopGap || "—"}). Drafts only — nothing sent; each channel waits for its own approval.`
      : `DM + email drafts ready for ${p.name} — angle matched to their fact on file. Drafts only — nothing sent; each channel waits for its own approval.`,
  );
  return { subject: result.dm_label, body, card_message: cardMessage, email_subject: result.email_subject, email_body: emailBody, dm_body: body };
}

/** Start one Autopilot sweep NOW (used by the executor when a sweep is
 *  due, and by the runAutopilotSweep direct-fire action). Creates the
 *  run, advances the rotation, schedules the next sweep, and dispatches
 *  the prospecting agent — all in the same call. Never previews, sends,
 *  or spends. Returns null when a sweep cannot start, with the reason. */
async function startSweep(
  ctx: Ctx,
  db: Db,
): Promise<{ run_id: number; query: string } | { error: string }> {
  const a = await getAutopilot(db);
  if (a.enabled !== 1) return { error: "Autopilot is off." };
  const flAccess = await findLeadsAccess(db);
  if (!flAccess.unlocked) {
    return {
      error:
        "Find Leads is locked — Autopilot sweeps are Find Leads runs, and the dual gate (the $19 purchase AND your P&R bridge record, recorded via recordFindLeadsEntitlement) has not read back both legs present. Sweeps wait until it does.",
    };
  }
  const types = parseList(a.businessTypes);
  const towns = parseList(a.towns);
  const combos = rotationCombos(types, towns);
  if (combos.length === 0) return { error: "No standing brief yet — set business types and towns first." };
  const running = await db
    .select()
    .from(schema.runs)
    .where(eq(schema.runs.status, "running"));
  if (running.some((r) => r.source === "autopilot")) {
    return { error: "A sweep is already running — the next one starts when it lands." };
  }
  const combo = combos[a.rotationIndex % combos.length]!;
  const now = Date.now();
  const inserted = await db
    .insert(schema.runs)
    .values({ query: combo.query, status: "running", attempts: 1, source: "autopilot" })
    .returning({ id: schema.runs.id });
  const run = inserted[0];
  if (!run) return { error: "The sweep run could not be created." };
  await db
    .update(schema.autopilot)
    .set({
      rotationIndex: a.rotationIndex + 1,
      lastSweepAt: now,
      lastSweepQuery: combo.query,
      lastSweepFound: 0,
      nextSweepAt: now + cadenceMs(a.cadence),
      updatedAt: now,
    })
    .where(eq(schema.autopilot.id, 1));
  const existing = await db.select().from(schema.prospects);
  const excludeNames = existing.map((p) => `${p.name} (${p.city})`);
  const res = await ctx.agent.spawnTask(
    prospectMission(run.id, combo.query, {
      batchSize: a.batchSize,
      autopilot: true,
      excludeNames,
    }),
    { expectsAction: "saveProspects", dedupeKey: `tye-run-${run.id}` },
  );
  await logHistory(
    db,
    "sweep",
    `Autopilot sweep #${run.id} started: “${combo.query}” — up to ${a.batchSize} fresh prospects, up to ${a.auditCap} SEO audits. ${res.ok ? "Dispatched to your Muse." : "Dispatch did not confirm — the executor backstop will re-dispatch it."}`,
  );
  return { run_id: run.id, query: combo.query };
}

/** Close-out for a finished Autopilot run (idempotent via a meta flag):
 *  record what the sweep found, queue seo-gaps audits for the top
 *  website prospects up to the brief's audit cap, mark no-website
 *  prospects, and auto-draft everything that isn't waiting on an audit.
 *  Drafting is free and reversible; audits are the only credited step
 *  (1 credit each on the member's existing BYOK key, cap-bounded). */
async function finalizeAutopilotRun(ctx: Ctx, db: Db, runId: number): Promise<void> {
  const flagKey = `finalized_run_${runId}`;
  if ((await getMeta(db, flagKey)) === "1") return;
  await setMeta(db, flagKey, "1");
  const a = await getAutopilot(db);
  const rows = await db.select().from(schema.prospects).where(eq(schema.prospects.runId, runId));
  await db
    .update(schema.autopilot)
    .set({ lastSweepFound: rows.length, consecutiveFailures: 0, updatedAt: Date.now() })
    .where(eq(schema.autopilot.id, 1));
  if (rows.length === 0) {
    await logHistory(db, "sweep", `Autopilot sweep #${runId} closed: no new prospects (duplicates are never re-added).`);
    return;
  }
  // Rank website prospects by fit for the audit slots — the audit itself
  // re-ranks the board by gap severity once it lands.
  const withSite = rows
    .filter((p) => p.website.trim() !== "")
    .sort((x, y) => y.fitScore - x.fitScore);
  const targets = withSite.slice(0, Math.max(0, a.auditCap));
  const targetIds = new Set(targets.map((p) => p.id));
  for (const p of rows) {
    if (p.website.trim() === "") {
      await db.update(schema.prospects).set({ seoStatus: "no_website", updatedAt: new Date() }).where(eq(schema.prospects.id, p.id));
    } else if (targetIds.has(p.id)) {
      await db.update(schema.prospects).set({ seoStatus: "queued", updatedAt: new Date() }).where(eq(schema.prospects.id, p.id));
    }
  }
  if (targets.length > 0) {
    await dispatchSeoAudits(
      ctx,
      runId,
      targets.map((p) => ({ id: p.id, name: p.name, city: p.city, website: p.website })),
    );
    await logHistory(
      db,
      "seo_audit",
      `Sweep #${runId}: ${targets.length} full seo-gaps audit${targets.length === 1 ? "" : "s"} queued (cap ${a.auditCap} per sweep · 1 credit each on your existing BYOK key). Their drafts wait for the audit so the opener can lead with it.`,
    );
  }
  if (a.autoDraft === 1) {
    const profile = await getProfile(db);
    for (const p of rows) {
      if (targetIds.has(p.id)) continue; // drafts after its audit lands
      if (p.stage !== "prospect") continue;
      try {
        const fresh = (await db.select().from(schema.prospects).where(eq(schema.prospects.id, p.id)))[0];
        if (fresh) await draftForProspect(ctx, db, fresh, profile.defaultOfferId);
      } catch (e) {
        await logHistory(db, "draft_failed", `Auto-draft for ${p.name} failed: ${e instanceof Error ? e.message : "unknown reason"} — it waits in Prospects for a manual draft.`);
      }
    }
  }
}

/* ---------------- SEND SIDE: customers, imports, batches, setup -------- */

// The warm generic line for a customer with NO facts on file (brief §3
// step 4): never a fake detail. Deterministic, in code.
export const GENERIC_NOTE =
  "Thank you for choosing us. Folks like you are why we do this — we mean that. Thank you.";

/* ---------------- CUSTOM ART (ART-BRIEF) -------------------------------- */

// thanks.io mailer/template type per Space format id. Studio cannot
// design magnacards (its enum has no magnacard) — the Studio create
// omits mailer_type for that format and lets thanks.io infer it.
const STUDIO_MAILER_TYPE: Record<string, string> = {
  postcard_4x6: "postcard",
  postcard_6x9: "postcard6x9",
  postcard_6x11: "postcard6x11",
  letter_windowless: "windowlessletter",
  letter_windowed: "letter",
  notecard_folded: "notecard",
  giftcard: "giftcard",
};
const TEMPLATE_TYPE: Record<string, string> = {
  ...STUDIO_MAILER_TYPE,
  magnacard: "magnacard",
};

// Starter style chips for the Studio route (ART-BRIEF §1 route 1). The
// brand chip passes the member's website_url + use_account_branding —
// handled in startStudioDesign.
export const STUDIO_CHIPS = [
  { id: "warm", label: "Warm & friendly", prompt: "Warm and friendly thank-you card front — soft light, welcoming colours, a hand-made feel, the words “Thank you” in friendly letters." },
  { id: "clean", label: "Clean & modern", prompt: "Clean, modern thank-you card front — lots of white space, one bold colour, simple shapes, the words “Thank you” in a clean modern typeface." },
  { id: "holiday", label: "Holiday", prompt: "Warm holiday thank-you card front — evergreen, soft snow light, a festive but tasteful feel, the words “Thank you” in friendly letters." },
  { id: "brand", label: "Our brand", prompt: "A thank-you card front designed on our brand — use our website's logo, colours and imagery, with the words “Thank you” in our brand's voice." },
] as const;

// ===========================================================================
// THE PAINT RECIPE — THE SWAP POINT (mirrors the Closing Frame Space's
// PAINT_RECIPE block and the home-portrait-artist skill's LOCKED RECIPE,
// Dave 2026-12-01 + the 2026-12-02 steer: EVERY new-home render goes
// through the Closing Frame artist — this chain, on every job, whatever
// style is picked).
//
// The mechanism is locked; the look is swappable. Every dispatch
// (start, executor re-dispatch) builds its paint assignment from THIS
// block — there is no second paint path in this Space. To change the
// approved style later: replace a reference file and/or edit
// `lockedBrief` / `mediumLines` / `references` IN THIS BLOCK ONLY — and
// mirror the same change in the Closing Frame Space's block and the
// skill's tier ladder. Never scatter a reference or brief through the
// assignment builder or the client. A missing reference file fails the
// job honestly ("Paint recipe reference missing…"); a prompt-only
// fallback paint is never allowed.
// ===========================================================================

/** Member-workspace resolution (kit v1.1.2 — Phase E finding N2):
 *  every file this Space reads or writes lives under the MEMBER's
 *  workspace — SPACE_WORKSPACE_ROOT when set, else ~/workspace — never a
 *  hardcoded house path. The paint lane's reference paintings SHIP IN
 *  THIS KIT at source/assets/style-references/ and are installed at
 *  build time to <workspace>/thank-you-engine/assets/style-references/
 *  (BUILD-PROMPT Step 1); executor paintings land in
 *  <workspace>/thank-you-engine/executor/. */
const WORKSPACE_ROOT = process.env.SPACE_WORKSPACE_ROOT || join(homedir(), "workspace");
const PAINT_REFERENCE_DIR = join(WORKSPACE_ROOT, "thank-you-engine", "assets", "style-references");

export const PAINT_RECIPE = {
  version: "tiered-v2",
  // Per-style approved reference paintings — the repaint's SECOND image
  // is the one matching the job's style. All four files ship in this kit
  // at source/assets/style-references/ (byte-identical to the approved
  // Closing Frame references, verified 2026-12-01) and are installed to
  // PAINT_REFERENCE_DIR at build time.
  references: {
    "ink-wash": {
      path: join(PAINT_REFERENCE_DIR, "style-reference-ink-wash.jpg"),
      label: "the approved ink & wash reference painting",
    },
    "fine-art-watercolor": {
      path: join(PAINT_REFERENCE_DIR, "style-reference-fineart-watercolor.jpg"),
      label: "the approved fine-art watercolor reference painting",
    },
    "watercolor-realism": {
      path: join(PAINT_REFERENCE_DIR, "style-reference-pember-watercolor.jpg"),
      label: "the approved loose-watercolor reference painting",
    },
    "oil-painting": {
      path: join(PAINT_REFERENCE_DIR, "style-reference-oil.jpg"),
      label: "the approved oil-painting reference painting",
    },
  } as Record<string, { path: string; label: string }>,
  // The signature default ($89 tier in the skill's ladder): a job whose
  // style has no reference of its own is painted against ink & wash.
  defaultStyle: "ink-wash",
  // The fixed brief, verbatim from the home-portrait-artist skill's
  // locked recipe. Do not paraphrase it anywhere else — the assignment
  // interpolates THIS string.
  lockedBrief:
    "Repaint the house in the FIRST image as a loose, traditional WATERCOLOR painting, matching the SECOND image's painting style exactly — same paper, same wash handling, same looseness, same palette family, same vignette fade to white paper at the edges. Keep the first house's own identity faithfully: its exact shape, roofline, siding or brick, door color and position, window count and placement, garage, trees and yard — a buyer must recognize it as the same home. Broad transparent washes, visible brushwork and granulation, wet-into-wet lost edges, detail suggested not drawn. No text, no lettering, no frame, no mat.",
  // Per-style medium lines — the ONLY part of the brief a style-picker
  // choice may vary. The job's own reference image, the structure rules
  // and the QA gates apply identically to every style.
  mediumLines: {
    "ink-wash":
      "Medium line: ink & wash instead of pure watercolor — fine pen linework carrying the house's structure, with light transparent watercolor washes over it and lots of white paper, exactly as in the reference. This is the signature look.",
    "fine-art-watercolor":
      "Medium line: watercolor with richer, deeper pigment, in the reference's loose wash handling — the $89 tier's alternate.",
    "watercolor-realism":
      "Medium line: loose watercolor in exactly the reference's hand — broad transparent washes, visible brushwork and granulation, the scene vignetting out to white paper.",
    "oil-painting":
      "Medium line: oil painting instead of watercolor — richer body, visible impasto brushwork and golden-hour light, in the reference's hand.",
  } as Record<string, string>,
};

// The member-facing style picks for a new-home render — the skill's
// tier ladder. Ink & wash is the signature default.
export const RENDER_STYLES = [
  { id: "ink-wash", label: "Ink & wash — the signature" },
  { id: "watercolor-realism", label: "Loose watercolor" },
  { id: "fine-art-watercolor", label: "Fine-art watercolor" },
  { id: "oil-painting", label: "Oil painting" },
] as const;

// The reference a render is painted against: its own style's banked
// reference, or the signature ink & wash reference for a style with
// none of its own (Closing Frame's recipeReference, mirrored).
export function recipeReference(style: string): { path: string; label: string } {
  return (
    PAINT_RECIPE.references[style] ??
    PAINT_RECIPE.references[PAINT_RECIPE.defaultStyle] ?? {
      path: join(PAINT_REFERENCE_DIR, "style-reference-ink-wash.jpg"),
      label: "the approved ink & wash reference painting",
    }
  );
}

/** The street-view front (thanks.io's OWN photo of the recipient's
 *  address — a provider feature, quoted as theirs, never as our
 *  rendering). {{STREET_VIEW}} in front_html prints each recipient's
 *  own house photo at send time; absentee fields point it at the
 *  property the card is about when that differs from the mail-to. */
export function streetViewFrontHtml(): string {
  return `<div style="margin:0;padding:0;width:100%;height:100%;"><img src="{{STREET_VIEW}}" alt="" style="display:block;width:100%;height:100%;object-fit:cover;" /></div>`;
}

type SetupRow = typeof schema.setup.$inferSelect;

async function getSetup(db: Db): Promise<SetupRow> {
  const rows = await db.select().from(schema.setup).where(eq(schema.setup.id, 1));
  if (rows[0]) return rows[0];
  await db.insert(schema.setup).values({ id: 1, updatedAt: Date.now() });
  const again = await db.select().from(schema.setup).where(eq(schema.setup.id, 1));
  return again[0]!;
}

const customerShape = z.object({
  id: z.number(),
  name: z.string(),
  address: z.string(),
  city: z.string(),
  state: z.string(),
  zip: z.string(),
  source_label: z.string(),
  facts: z.string(),
  home_photo_url: z.string(),
  status: z.string(),
  skipped: z.boolean(),
  note: z.string(),
  sent_order_id: z.string(),
  sent_at: z.string(),
});

type CustomerRow = typeof schema.customers.$inferSelect;

function customerOut(c: CustomerRow) {
  return {
    id: c.id,
    name: c.name,
    address: c.address,
    city: c.city,
    state: c.state,
    zip: c.zip,
    source_label: c.sourceLabel,
    facts: c.facts,
    home_photo_url: c.homePhotoUrl,
    status: c.status,
    skipped: c.skipped === 1,
    note: c.note,
    sent_order_id: c.sentOrderId,
    sent_at: c.sentAt,
  };
}

const artworkShape = z.object({
  id: z.number(),
  customer_id: z.number(),
  customer_name: z.string(),
  route: z.string(),
  status: z.string(),
  prompt: z.string(),
  style: z.string(),
  design_id: z.number(),
  design_status: z.string(),
  mailer_type: z.string(),
  preview_url: z.string(),
  image_template_id: z.number(),
  source_photo_url: z.string(),
  render_url: z.string(),
  public_url: z.string(),
  qa_verdict: z.string(),
  qa_detail: z.string(),
  inspection: z.string(),
  qr_note: z.string(),
  attempts: z.number(),
  failure_reason: z.string(),
});

type ArtworkRow = typeof schema.artworks.$inferSelect;

/** The mailer type a Studio design was drawn for. Rows created before the
 *  mailer_type column carry "" — for those, thanks.io's own render URL
 *  names the type (…-windowlessletter.png), so read it from there. */
function artworkMailerType(a: ArtworkRow): string {
  if (a.mailerType) return a.mailerType;
  if (a.previewUrl.includes("windowlessletter")) return "windowlessletter";
  if (a.previewUrl.includes("-letter")) return "letter";
  return "";
}

function artworkOut(a: ArtworkRow, customerName = "") {
  return {
    id: a.id,
    customer_id: a.customerId,
    customer_name: customerName,
    route: a.route,
    status: a.status,
    prompt: a.prompt,
    style: a.style,
    design_id: a.designId,
    design_status: a.designStatus,
    mailer_type: artworkMailerType(a),
    preview_url: a.previewUrl,
    image_template_id: a.imageTemplateId,
    source_photo_url: a.sourcePhotoUrl,
    render_url: a.renderUrl,
    public_url: a.publicUrl,
    qa_verdict: a.qaVerdict,
    qa_detail: a.qaDetail,
    inspection: a.inspection,
    qr_note: a.qrNote,
    attempts: a.attempts,
    failure_reason: a.failureReason,
  };
}

/** The front one customer's card carries in a batch, resolved in code:
 *  their ready new-home render's template → their street-view front →
 *  the batch's Studio template → nothing (the simple front default).
 *  Per-customer art always beats batch art: their house is the point. */
type ResolvedFront = { image_template_id: number; front_image_url: string; front_html_override: string };

function resolveFront(
  customerId: number,
  readyArt: ArtworkRow[],
  batchTemplateId: number,
): ResolvedFront {
  const mine = readyArt.filter((a) => a.customerId === customerId);
  const home = mine.find((a) => a.route === "home" && a.imageTemplateId > 0);
  if (home) return { image_template_id: home.imageTemplateId, front_image_url: "", front_html_override: "" };
  const street = mine.find((a) => a.route === "street_view");
  if (street) return { image_template_id: 0, front_image_url: "", front_html_override: streetViewFrontHtml() };
  if (batchTemplateId > 0) return { image_template_id: batchTemplateId, front_image_url: "", front_html_override: "" };
  return { image_template_id: 0, front_image_url: "", front_html_override: "" };
}

/** A short signature of the art a batch's preview spends against — part
 *  of the preview fingerprint, so ANY art change after a preview (a new
 *  pick, a finished render, a swapped template) makes it stale. */
function artSignature(rows: { id: number }[], readyArt: ArtworkRow[], batchTemplateId: number): string {
  const parts = rows.map((c) => {
    const f = resolveFront(c.id, readyArt, batchTemplateId);
    return `${c.id}:${f.image_template_id}:${f.front_html_override ? "sv" : ""}`;
  });
  return `art[${batchTemplateId}|${parts.join(",")}]`;
}

type BatchOrder = { customer_id: number; order_id: string; status: string; charged: string };

const batchShape = z.object({
  id: z.number(),
  name: z.string(),
  mail_format: z.string(),
  mail_format_label: z.string(),
  art_route: z.string(),
  image_template_id: z.number(),
  qr_pick: z.string(),
  qr_url: z.string(),
  customer_ids: z.array(z.number()),
  recipient_count: z.number(),
  status: z.string(),
  preview_total: z.string(),
  preview_detail: z.string(),
  preview_at: z.string(),
  proof_urls: z.array(z.string()),
  orders: z.array(
    z.object({ customer_id: z.number(), order_id: z.string(), status: z.string(), charged: z.string() }),
  ),
  order_status: z.string(),
  scans: z.number(),
  failure_reason: z.string(),
});

type BatchRow = typeof schema.sendBatches.$inferSelect;

function parseBatchOrders(raw: string): BatchOrder[] {
  try {
    const arr = JSON.parse(raw || "[]") as BatchOrder[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function batchOut(b: BatchRow) {
  return {
    id: b.id,
    name: b.name,
    mail_format: b.mailFormat,
    mail_format_label: mailFormatLabel(b.mailFormat),
    art_route: b.artRoute,
    image_template_id: b.imageTemplateId,
    qr_pick: b.qrPick,
    qr_url: b.qrUrl,
    customer_ids: JSON.parse(b.customerIds || "[]") as number[],
    recipient_count: b.recipientCount,
    status: b.status,
    preview_total: b.previewTotal,
    preview_detail: b.previewDetail,
    preview_at: b.previewAt,
    proof_urls: JSON.parse(b.proofUrls || "[]") as string[],
    orders: parseBatchOrders(b.orderIds),
    order_status: b.orderStatus,
    scans: b.scans,
    failure_reason: b.failureReason,
  };
}

/** The setup's derived state: the current step is the FIRST incomplete
 *  step (1 connect · 2 customers · 3 card pick · 4 notes), so a member
 *  resumes exactly where they left off after any reload. Steps are
 *  skippable in the UI; this only drives the progress line. */
function setupOut(
  s: SetupRow,
  connected: boolean,
  customerCount: number,
  readyWithNote: number,
) {
  const steps = {
    connect: connected,
    customers: customerCount > 0,
    card: s.formatPicked === 1,
    notes: readyWithNote > 0,
  };
  const currentStep = !steps.connect ? 1 : !steps.customers ? 2 : !steps.card ? 3 : !steps.notes ? 4 : 4;
  return {
    current_step: currentStep,
    complete: steps.connect && steps.customers && steps.card && steps.notes,
    steps,
    first_send_done: s.firstSendDone === 1,
    pay_forward_queued: s.payForwardQueued === 1,
    art_route: s.artRoute,
    artwork_id: s.artworkId,
    // Add Customers chat state (Dave, 2026-12-03): where the member's
    // customers live + whether closed deals pull automatically — both
    // written back by the member's Muse (recordCustomerSource), both
    // honestly empty/false until that write-back lands.
    customer_source: s.customerSource,
    automation_enabled: s.automationEnabled === 1,
    automation_source: s.automationSource,
    last_customer_pull_at: s.lastCustomerPullAt,
  };
}

/** The import mission: for upload/paste, the member's Muse maps
 *  columns / parses the rough paste, cleans, and writes customers back
 *  via saveCustomers (the Space never parses the file itself). For a
 *  PULL (Dave, 2026-12-03), the mission is conversational: Muse ASKS
 *  the member in chat where their customers are, sets that source up
 *  himself, pulls through saveCustomers, then asks about closed-deal
 *  automation and records both answers via recordCustomerSource. */
function importMission(job: typeof schema.importJobs.$inferSelect): string {
  const head = `You are the customer-import agent for the Thank You Engine Space (slug: thank-you-engine), import job #${job.id} (kind: ${job.kind}). The member is connecting THEIR OWN customers — people who already bought from them. Clean the list and write it back through this Space's saveCustomers action with { job_id: ${job.id}, customers: [...] }.`;
  if (job.kind === "pull") {
    return [
      head,
      "",
      "STEP 1 — ASK WHERE THEIR CUSTOMERS ARE (chat, first — Dave, 2026-12-03). Do NOT silently guess the source and do NOT pull before asking. Open a chat with the member and ask where they keep their customers: Google Sheets? A CRM — which one? Their invoicing or job system? A spreadsheet or file on their computer? One question, plain words. The member answers in chat; passwords and API keys are the only things they handle themselves, through secure entry — everything else is yours to set up.",
      "",
      "STEP 2 — SET THAT SOURCE UP YOURSELF AND PULL. Connect / locate / open the source they named (using the tools available to you), then pull their customers: name, street address, city, state, zip, plus per-customer facts the source carries (last job / purchase / date) as one short facts string. When the source carries a REAL photo of the customer's home (a listing photo, a job photo), pass its URL as home_photo_url — the card-art route renders their thank-you front from it. Never invent a photo URL. Write the customers back through saveCustomers as before, AND call recordCustomerSource with { source: '<the source they named, plainly — e.g. Google Sheets — Jobs 2026>', automation_enabled: false, automation_source: '' } so the board can show where the list came from.",
      "",
      "STEP 3 — ASK ABOUT AUTOMATION (same chat, after the first pull lands). Ask: do they want new CLOSED DEALS pulled automatically as they close — a new closed deal in that same source lands here as a new customer / gratitude moment, with its thank-you note drafted for their approval? If they say yes, set the automation up on THEIR source yourself (the standing sync lives with you, their Muse — this Space creates no schedule for it) and call recordCustomerSource again with { source: '<same source>', automation_enabled: true, automation_source: '<same source>' }. If they say no, record automation_enabled: false and let it rest — no nagging, no second ask. NOTHING EVER AUTO-SENDS: every send still waits for the member's two taps (Preview, then Send), whatever they answer here.",
      "",
      "RULES: the member's own customers only — no prospecting, no purchased lists, no lookups. A customer whose source record has no street address still gets saved (address blank) — the Space flags them missing-address and leaves them out of sends. Never invent an address or a fact. If the member names no source, or you cannot set up or read the source they named, call reportImportFailed with { job_id: " + job.id + ", reason } — the honest reason — instead of inventing a list.",
    ].join("\n");
  }
  return [
    head,
    "",
    `SOURCE (${job.kind === "upload" ? `uploaded file: ${job.sourceLabel || "customer list"}` : "pasted list"}):`,
    "-----",
    job.payload,
    "-----",
    "",
    "Map whatever columns or rough shape you find to: name, address (street address only), city, state, zip. Any extra columns or details (last job, purchase, date, notes) become one short facts string per customer — facts only, exactly as the source states them. Clean obvious mess (extra spaces, ALL-CAPS names, state names spelled out) but never invent or complete an address: a customer with no street address in the source is saved with address blank — the Space flags them missing-address and leaves them out of sends.",
    "",
    "Write EVERY customer back in ONE saveCustomers call (duplicates included — the Space dedupes on name + city and reports the count). If the source is unreadable or holds no customers at all, call reportImportFailed with { job_id: " + job.id + ", reason } — the honest reason.",
  ].join("\n");
}

async function dispatchImport(
  ctx: Ctx,
  job: typeof schema.importJobs.$inferSelect,
): Promise<boolean> {
  const res = await ctx.agent.spawnTask(importMission(job), {
    expectsAction: "saveCustomers",
    dedupeKey: `tye-import-${job.id}-a${job.attempts}`,
  });
  return res.ok;
}

/** The new-home paint assignment — the Closing Frame artist chain
 *  (home-portrait-artist skill), built ENTIRELY from the PAINT_RECIPE
 *  swap-point block above, exactly as Closing Frame's
 *  buildPaintAssignment builds from its block: inspection/cleanup
 *  first, a two-image repaint (source photo + the style's approved
 *  reference) with the locked brief verbatim + the medium line + the
 *  inspection's cleanup sentence, then the three-gate QA with a
 *  gate-by-gate write-back. The finished painting returns as a FILE —
 *  the Space reads it into blob storage itself, so the painting never
 *  passes through the executor's context as base64. NO lettering is
 *  baked into the artwork: the painting is the card front as-is. */
function buildRenderAssignment(a: ArtworkRow, customerName: string): string {
  const reference = recipeReference(a.style);
  const mediumLine =
    PAINT_RECIPE.mediumLines[a.style] ??
    "Medium line: ink & wash in exactly the reference's hand — this is the signature look.";
  const styleLabel = RENDER_STYLES.find((s) => s.id === a.style)?.label ?? a.style;
  const workDir = "~/workspace/thank-you-engine/executor";
  const srcPath = `${workDir}/art-${a.id}-src.jpg`;
  const paintPath = `${workDir}/art-${a.id}-painting.jpg`;
  return [
    `You are the home-portrait artist for the Thank You Engine Space (slug: thank-you-engine). You were dispatched the moment artwork #${a.id} was started — this job is yours; start now, do not wait for anything and do not look for other jobs. Follow the house skill first: read ~/workspace/custom-skills/home-portrait-artist/SKILL.md — its LOCKED RECIPE (vision inspection, the two-image repaint, the fixed brief, the three QA gates) governs this job and matches the recipe locked into this assignment. Work quietly; send no chat report — your write-back through the Space's actions is the report.`,
    ``,
    `THE JOB: artwork #${a.id} — paint the new home of the member's customer ${customerName} from its REAL photo, for the front of their thank-you card. Style: "${a.style}" (${styleLabel}). Source photo URL (the only house you may paint): ${a.sourcePhotoUrl}`,
    ``,
    `THE LOCKED RECIPE (recipe ${PAINT_RECIPE.version} — the ONLY way a painting is made; do not improvise any part of it):`,
    `(a) STYLE REFERENCE ON EVERY REPAINT: the repaint call always carries TWO images — the job's source photo FIRST and ${reference.label} SECOND, at ${reference.path}. A repaint made from the source photo alone (prompt-only) is invalid: it can never complete this job, however good it looks.`,
    `(b) FIXED BRIEF, NEVER IMPROVISED: the repaint text is the locked brief below, verbatim, plus this job's medium line and the inspection's cleanup sentence. Never rewrite, shorten or re-word the brief.`,
    `(c) THREE-GATE QA BEFORE ANY COMPLETION: the finished painting is checked against the SOURCE PHOTO for structure (hard FAIL on drift), against the REFERENCE for style match, and through the painted-not-filtered gate — see step 5. Any FAIL = repaint (once), then rest failed with the reason.`,
    ``,
    `LOCKED BRIEF (verbatim): "${PAINT_RECIPE.lockedBrief}"`,
    `MEDIUM LINE FOR THIS JOB: "${mediumLine}"`,
    ``,
    `1. GET THE SOURCE PHOTO ON DISK: download the source photo URL above to ${srcPath} (curl it; convert to JPEG with PIL if it arrives in another format). Verify the file exists and opens as an image. If the download fails or the URL does not serve a real photo of a house, call artifact.invoke_action on slug "thank-you-engine", action "reportHomeRenderFailed", args {"artwork_id": ${a.id}, "reason": "<exactly what happened, one line>"} and end the run — never substitute another house or invent one.`,
    `2. GET THE STYLE REFERENCE: verify the reference painting exists at ${reference.path} (test -f). If it is MISSING, do not paint at all: call reportHomeRenderFailed {"artwork_id": ${a.id}, "reason": "Paint recipe reference missing at ${reference.path} — the locked style-reference painting is not on disk, so no painting was attempted."} and end the run. Never substitute another image as the reference and never fall back to a prompt-only paint.`,
    `3. INSPECT (vision): look at the source photo and inventory what must be removed or fixed: vehicles, toys, bins, hoses, people, watermarks/logos, dead plants, hard shadows, clutter. Categories that are absent are reported absent — never invented. From the inspection, write (i) the inspection record: one line per category, present-with-detail or absent; (ii) ONE cleanup edit sentence for the repaint (e.g. "Remove the car from the driveway and the bins by the garage; soften the hard shadow across the porch."); (iii) the STRUCTURE SHEET: roofline and massing, door colour and position, window count and placement, garage presence and side, exterior materials — the record step 5's structure gate checks against.`,
    `4. REPAINT with media.generate_image — the call MUST carry exactly this prompt array, in this order: entry 1 {"kind": "image", "value": "${srcPath}"} (the house to paint, FIRST), entry 2 {"kind": "image", "value": "${reference.path}"} (the style reference, SECOND), entry 3 {"kind": "text", "value": "<the repaint text>"}. The repaint text is: the LOCKED BRIEF above, verbatim + the MEDIUM LINE above + the cleanup edit sentence from step 3 + "The painting is the whole card front: fill the frame edge to edge in the reference's hand; no lettering, no text, no blank margin left for lettering." Paint the FIRST house in the SECOND image's hand — never paint the reference house itself, and never merge the two houses. Convert the result to a JPEG no wider than 1600px, quality 85, saved at ${paintPath}. If the generation call did not actually carry both images, discard the result and redo the call correctly — a single-image result is invalid by definition.`,
    `5. QA — ALL THREE GATES, EACH PASS/FAIL, checked by looking at the painting beside the source photo and the reference: GATE 1 STRUCTURE (hard FAIL): compare the painting against the step-3 structure sheet — roofline and massing, door colour and position, window count and placement, garage presence and side, exterior materials; any drift fails, however beautiful the painting is. GATE 2 STYLE MATCH: the painting against ${reference.label} — same paper, medium handling and looseness, palette family, vignette fade. GATE 3 PAINTED-NOT-FILTERED + CLEANUP: FAIL any result that still reads as a photograph or a light photo filter (photographic sharpness, brick/panes drawn one by one, hard photographic edges, dense photographic colour); PASS requires visible brushwork/washes and simplified, suggested detail — and every cleanup item from step 3 actually done. If ALL THREE PASS, go to step 6. If anything FAILs, repaint ONCE: same two images, same locked brief verbatim, with the failed gate's findings APPENDED after the brief (a structure failure names the exact drift to correct; a style-match failure means paint closer to the reference's hand; a painted-not-filtered failure means repaint LOOSER — broader washes, less detail, more lost edges), save over ${paintPath} with the same conversion, and re-run all three gates. If it still FAILs, call reportHomeRenderFailed {"artwork_id": ${a.id}, "reason": "QA failed: <the gate and its finding, one line>"} and end the run — never write back a painting that failed QA.`,
    `6. COMPLETE — FILE-TO-BLOB, NEVER BASE64: call artifact.invoke_action "completeHomeRender" {"artwork_id": ${a.id}, "file_path": "${paintPath}", "inspection": "<the step-3 inspection record, one line>", "cleanup": "<the step-3 cleanup sentence>", "gates": {"structure": "PASS — <one line>", "style_match": "PASS — <one line>", "painted_not_filtered": "PASS — <one line>"}} — you pass only the path; the server reads the file itself and stores the bytes, then — ONLY if the member's public-publishing opt-in is on — the executor lane publishes the painting to a here.now page and saves it to the member's thanks.io library as this customer's card front; with the opt-in off, completeHomeRender tells you the painting is stored and waiting, which is the correct resting state, not a failure to retry. Do not base64-encode the painting. If completeHomeRender REJECTS the file as truncated or corrupt, NOTHING was saved: re-encode the SAME painting over the same path (width 1200, quality 82) and call it again once.`,
    ``,
    `Never place or preview any mail order, never touch any credential, never edit the Space itself, and never edit the locked recipe or the reference files.`,
  ].join("\n");
}

async function dispatchRender(
  ctx: Ctx,
  a: ArtworkRow,
  customerName: string,
): Promise<boolean> {
  const res = await ctx.agent.spawnTask(buildRenderAssignment(a, customerName), {
    expectsAction: "completeHomeRender",
    dedupeKey: `tye-render-${a.id}-a${a.attempts}`,
  });
  return res.ok;
}

/** The executor work dir the paint assignment writes into — the
 *  painting file for artwork N always lands at art-N-painting.jpg.
 *  Member-relative since kit v1.1.2 (finding N2): resolved from
 *  WORKSPACE_ROOT above, alongside PAINT_REFERENCE_DIR. */
const PAINT_FILE_DIR = join(WORKSPACE_ROOT, "thank-you-engine", "executor");

/** Route 2's last step (ART-HOSTING-FIX): publish a QA-passed painting
 *  to a here.now page, then save it as the customer's thanks.io image
 *  template. Runs ONLY from the executor lane — completeHomeRender's
 *  write-back and the executorBackstop art section — never from a
 *  member tap. The direct image URL is stored on the artwork row
 *  BEFORE the template call, so a thanks.io rejection still leaves
 *  the published address on record. Any failure (publish, read-back,
 *  thanks.io fetch) rests the artwork Failed with the real reason —
 *  never a substitute front. Returns the template id on success.
 *
 *  CONSENT GATE (audit correction, 2026-12-03): the painting is an
 *  image of a real customer's home, and a here.now page is PUBLIC —
 *  anyone with the address can view it for its ~24h life. Publication
 *  therefore happens ONLY when the member has explicitly opted in
 *  (profile.artPublishOptIn, set by the setArtPublishOptIn tap whose
 *  copy names the host and the exposure). With the opt-in off this
 *  returns held=true BEFORE any attempt is counted: nothing is
 *  published, nothing fails — the painting waits, stored in the
 *  Space, until the member turns the opt-in on. */
async function publishAndSavePainting(
  ctx: Ctx,
  db: Db,
  a: ArtworkRow,
  customerName: string,
): Promise<{ ok: boolean; held: boolean; image_template_id: number; error: string }> {
  const gateProfile = await getProfile(db);
  if (gateProfile.artPublishOptIn !== 1) {
    return { ok: false, held: true, image_template_id: 0, error: "" };
  }
  // Publish attempts are bounded across BOTH callers (write-back +
  // backstop) by a per-artwork meta counter — max 3, then the artwork
  // rests Failed with the last real reason.
  const counterKey = `art_publish_attempts_${a.id}`;
  const attempts = (Number((await getMeta(db, counterKey)) || "0") || 0) + 1;
  await setMeta(db, counterKey, String(attempts));
  const fail = async (reason: string) => {
    await db
      .update(schema.artworks)
      .set({ status: "failed", failureReason: reason, updatedAt: Date.now() })
      .where(eq(schema.artworks.id, a.id));
    await logHistory(db, "art_failed", `New-home painting for ${customerName} couldn't be saved as a front: ${reason}`);
    return { ok: false, held: false, image_template_id: 0, error: reason };
  };
  let pub: { ok: boolean; page_url: string; image_url: string; content_type: string; error: string };
  try {
    pub = await ctx.executePrivileged(ThanksPrivileged.publishPaintingToHereNow, {
      path: `${PAINT_FILE_DIR}/art-${a.id}-painting.jpg`,
      file_name: `art-${a.id}-painting.jpg`,
    });
  } catch (e) {
    pub = { ok: false, page_url: "", image_url: "", content_type: "", error: e instanceof Error ? e.message : "no reason came back." };
  }
  if (!pub.ok) {
    return fail(`The painting passed QA and is stored here, but publishing it to a here.now page — the public address thanks.io fetches the front from — failed: ${pub.error} Nothing was sent.`);
  }
  await db
    .update(schema.artworks)
    .set({ publicUrl: pub.image_url, updatedAt: Date.now() })
    .where(eq(schema.artworks.id, a.id));
  const profile = await getProfile(db);
  let template: { ok: boolean; image_template_id: number; qr_note: string; error: string };
  try {
    template = await ctx.executePrivileged(ThanksPrivileged.thanksCreateImageTemplate, {
      name: `New home — ${customerName}`,
      type: TEMPLATE_TYPE[profile.defaultMailFormat] ?? "postcard6x9",
      // The ~24h here.now expiry is safe: thanks.io downloads and stores the image at template creation, so nothing downstream ever reads the here.now URL again.
      image_url: pub.image_url,
      dynamic_image_url: "",
    });
  } catch (e) {
    template = { ok: false, image_template_id: 0, qr_note: "", error: e instanceof Error ? e.message : "no reason came back." };
  }
  if (!template.ok) {
    return fail(`The painting was published to a here.now page (${pub.image_url}) and verified there, but thanks.io didn't save it as a card front: ${template.error} Nothing was sent.`);
  }
  await db
    .update(schema.artworks)
    .set({
      status: "ready",
      imageTemplateId: template.image_template_id,
      qrNote: template.qr_note,
      failureReason: "",
      updatedAt: Date.now(),
    })
    .where(eq(schema.artworks.id, a.id));
  await logHistory(db, "art", `New-home painting for ${customerName} passed all three QA gates and is saved as their card front (image template ${template.image_template_id}). It reached thanks.io from a here.now page that expires in about 24 hours — safe, because thanks.io downloaded and stored the image when it made the template; nothing after this reads that address. Check the painting beside the photo before you send.${template.qr_note ? ` thanks.io note: ${template.qr_note}` : ""}`);
  return { ok: true, held: false, image_template_id: template.image_template_id, error: "" };
}

/** Preview fingerprint: everything a send spends against. Any change to
 *  the recipients, their notes, the format, the QR target, or the ART
 *  after a preview makes the preview stale — the send tap refuses it. */
function batchFingerprint(
  format: string,
  qrUrl: string,
  rows: { id: number; note: string }[],
  artSig = "",
): string {
  const raw = `${format}|${qrUrl}|${artSig}|${rows.map((r) => `${r.id}:${r.note}`).join("|")}`;
  let h = 0;
  for (let i = 0; i < raw.length; i++) h = (h * 31 + raw.charCodeAt(i)) | 0;
  return `fp${(h >>> 0).toString(36)}-${raw.length}`;
}

function moneyToCents(s: string): number | null {
  const m = /\$?\s*(\d+)(?:\.(\d{1,2}))?/.exec(s.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0"));
}

function centsToMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/* ------------------------------------------------------------------ */
/* Gateway bridge (v2, Dave 2026-12-03)                                */
/*                                                                     */
/* The Space half of the bot↔Space bridge that lets the P&R MCP        */
/* Spaces gateway serve this Space to MANY members (Joe). v1 invoked   */
/* the raw board actions, which are single-tenant — every member's     */
/* gateway row read the OWNER's board. The bridge actions fix that:    */
/* the gateway executor invokes them with { bridgeToken,               */
/* gatewayIdentity: { museId } } where museId is the CALLING member's  */
/* gateway memberId, and the asserted museId selects that member's     */
/* own board PARTITION (gateway_member_boards / gateway_customers /    */
/* gateway_send_batches). MemberIds listed in the                      */
/* gateway_owner_member_ids meta resolve to the OWNER partition —      */
/* this Space's existing single-tenant board (profile / setup /        */
/* customers / send_batches), read exactly as getBoard reads it.       */
/*                                                                     */
/* Auth model — the most platform-native mechanism a Space has:        */
/* Space actions are NOT public endpoints. The daemon only invokes an  */
/* action for an authenticated viewer and injects it as ctx.viewer     */
/* (local owner session, local agent/schedule delegation — the path    */
/* executor crons and ctx.agent.spawnTask write-backs already use —    */
/* or an admitted peer Muse). Bridge actions therefore:              */
/*   - reject when there is no authenticated viewer;                   */
/*   - reject cloudflare share-token viewers (no member identity);     */
/*   - second factor: a bridge token (gatewaySetBridgeToken,           */
/*     owner-only; stored server-side in the meta table under          */
/*     bridge_token, never returned by any read). The gateway bot      */
/*     holds it as its service credential (bot env / secret store,     */
/*     alongside its P&R service credentials). Who must present it:    */
/*       · Path B — a daemon-internal invocation with NO viewer (an    */
/*         agent task / the gateway executor calling the action        */
/*         channel directly — a daemon-gated channel, never a public   */
/*         endpoint): the token is MANDATORY; no token configured or   */
/*         a wrong one is a refusal, and identity is recorded as the   */
/*         token-authenticated gateway service.                        */
/*       · Path A non-owner viewers (peer Muse, non-owner local):     */
/*         must present it once one is configured.                     */
/*       · Path A local OWNER session: exempt — it already holds full  */
/*         authority over its own Space (it is the session that sets   */
/*         the token).                                                 */
/*     Until a token is set, Path A runs in OWNER-ONLY bootstrap mode   */
/*     (see the hardening note below) and every summary says so          */
/*     (authMode); Path B stays closed.                                */
/* The museId assertion is only trusted AFTER requireBridgeAuth has    */
/* authenticated the caller (owner session or bridge token) — that is  */
/* what makes it a partition selector rather than a data leak: the     */
/* gateway authenticated the member by their P&R key before asserting. */
/* There is NO prRefCode cross-check here (Affiliate Manager has one;  */
/* this Space stores no member refCode) — partition resolution below   */
/* is the identity step instead.                                       */
/* HARDENING vs the Affiliate Manager original (security review,       */
/* 2026-12-03): AM's viewer-only bootstrap lets any admitted viewer    */
/* call while no token is configured. That is NOT safe here — this     */
/* bridge serves per-member partitions selected by an asserted id,     */
/* so bootstrap is OWNER-ONLY: until a bridge token is configured,     */
/* every non-owner caller is refused, and once one is configured a     */
/* non-owner caller must present it. A PEER caller may only ever       */
/* assert its OWN Muse id (the daemon injects it as the viewer id) —  */
/* asserting anyone else's id is an identity mismatch and is refused,  */
/* so one member's Muse can never read or write another member's      */
/* partition through this Space.                                       */
/* Every bridge call (allowed or denied) is audit-logged in            */
/* bridge_calls with the viewer identity — never the token.            */
/* HARD RULES for the whole bridge: it NEVER previews or sends mail    */
/* (gatewayRequestThankYou creates a DRAFT batch only — the review     */
/* and spend taps stay in the Space), and the mail vendor is never     */
/* named in any returned string.                                       */
/* ------------------------------------------------------------------ */

const BRIDGE_VERSION = "1";
const BRIDGE_TOKEN_META_KEY = "bridge_token";
const OWNER_MEMBER_IDS_META_KEY = "gateway_owner_member_ids";

const bridgeIdentityShape = z.object({
  viewerSource: z.string(),
  viewerId: z.string(),
  isOwner: z.boolean(),
  delegate: z.string().nullable(),
  role: z.string().nullable(),
  partition: z.enum(["owner", "member"]),
  memberId: z.string().nullable(),
});

const gatewayIdentityArg = z.object({
  museId: z.string().trim().min(1).max(200).optional(),
});

const bridgeAuthArgs = {
  bridgeToken: z.string().min(1).max(500).optional(),
  gatewayIdentity: gatewayIdentityArg.optional(),
};

type BridgeAuthInput = {
  bridgeToken?: string | undefined;
  gatewayIdentity?: { museId?: string | undefined } | undefined;
};

type BridgeCaller = {
  viewerSource: string;
  viewerId: string;
  isOwner: boolean;
  delegate: string | null;
  role: string | null;
};

type BridgeIdentity = BridgeCaller & {
  partition: "owner" | "member";
  memberId: string | null;
};

type GatewayPartition = { kind: "owner" } | { kind: "member"; memberId: string };

function viewerParts(ctx: Ctx): { source: string; id: string; isOwner: boolean; delegate: string | null; role: string | null } | null {
  const v = ctx.viewer;
  if (!v || !v.authenticated) return null;
  if (v.source === "local") return { source: "local", id: v.userId, isOwner: v.isOwner, delegate: v.delegate ?? null, role: null };
  if (v.source === "peer") return { source: "peer", id: v.museId, isOwner: false, delegate: null, role: v.role };
  return { source: "cloudflare", id: v.shareId, isOwner: v.isOwner, delegate: null, role: null };
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function logBridgeDenial(
  db: Db,
  action: string,
  parts: { source: string; id: string } | null,
  msg: string,
): Promise<never> {
  await db.insert(schema.bridgeCalls).values({
    action,
    viewerSource: parts?.source ?? "none",
    viewerId: parts?.id ?? "no-viewer",
    jobId: null,
    ok: false,
    detail: msg.slice(0, 300),
    createdAt: new Date(),
  });
  throw new Error(msg);
}

async function requireBridgeAuth(
  ctx: Ctx,
  args: BridgeAuthInput,
  opts: { write: boolean; action: string },
): Promise<BridgeCaller> {
  const db = ctx.db<typeof schema>();
  const parts = viewerParts(ctx);
  const configuredToken = (await getMeta(db, BRIDGE_TOKEN_META_KEY)) || null;
  const tokenOk = !!configuredToken && !!args.bridgeToken && timingSafeEqualStr(args.bridgeToken, configuredToken);

  // Path B — daemon-internal invocation with NO viewer (an agent task or the
  // gateway executor calling the action channel directly; this channel is
  // daemon-gated, never a public endpoint). The bridge token is the ONLY
  // credential on this path and it is mandatory: no token configured, or a
  // missing/wrong one, is a refusal. Identity is the token-authenticated
  // gateway service.
  if (!parts) {
    if (!configuredToken) {
      await logBridgeDenial(
        db,
        opts.action,
        null,
        "Bridge: this call arrived with no authenticated viewer and no bridge token is configured on this Space. Set a bridge token first (owner, gatewaySetBridgeToken) so server-to-server callers can authenticate, or call through an authenticated Muse session/delegation.",
      );
    }
    if (!tokenOk) {
      await logBridgeDenial(
        db,
        opts.action,
        null,
        "Bridge: this call arrived with no authenticated viewer, so the bridge token is mandatory on this path — missing or invalid token. The token is set by the Space owner via gatewaySetBridgeToken and held by the gateway bot as its service credential.",
      );
    }
    return {
      viewerSource: "gateway-token",
      viewerId: args.gatewayIdentity?.museId ?? "bridge-service",
      isOwner: false,
      delegate: "gateway",
      role: null,
    };
  }

  // Path A — authenticated viewer (daemon-injected ctx.viewer).
  if (parts.source === "cloudflare") {
    await logBridgeDenial(db, opts.action, parts, "Bridge: share-token (cloudflare) viewers carry no member identity and cannot use the gateway bridge.");
  }
  if (opts.write && parts.source === "peer" && parts.role === "view") {
    await logBridgeDenial(db, opts.action, parts, "Bridge: this peer viewer is read-only (role=view) and cannot write through the bridge.");
  }
  // The local OWNER session is full authority over the owner's own Space
  // (it can already call every action, including setting the token), so the
  // token is not demanded of it. Every OTHER viewer (peer Muse, non-owner
  // local) must present the token once one is configured — and until one
  // IS configured the bridge is CLOSED to them (hardening, see the block
  // comment above): the partition served is selected by an asserted
  // member id, and an unauthenticated assertion is never trusted.
  const isLocalOwner = parts.source === "local" && parts.isOwner;
  if (!isLocalOwner && !configuredToken) {
    await logBridgeDenial(
      db,
      opts.action,
      parts,
      "Bridge: no bridge token is configured on this Space, so the bridge is closed to non-owner callers — the board it serves is selected by an asserted member id, and an unauthenticated assertion is never trusted. The owner sets a bridge token via gatewaySetBridgeToken; until then only the owner's own session can use the bridge.",
    );
  }
  if (!isLocalOwner && configuredToken && !tokenOk) {
    await logBridgeDenial(
      db,
      opts.action,
      parts,
      "Bridge: missing or invalid bridge token. The token is set by the Space owner via gatewaySetBridgeToken, stored server-side in this Space, and held by the gateway bot as its service credential.",
    );
  }
  return {
    viewerSource: parts.source,
    viewerId: parts.id,
    isOwner: parts.isOwner,
    delegate: parts.delegate,
    role: parts.role,
  };
}

async function storedOwnerMemberIds(db: Db): Promise<string[]> {
  const raw = await getMeta(db, OWNER_MEMBER_IDS_META_KEY);
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/** Partition resolution: the gateway's museId assertion (trusted only
 *  because requireBridgeAuth already authenticated the caller) selects
 *  the board. An asserted id on the stored owner list → the OWNER
 *  partition (this Space's real single-tenant board); any other
 *  asserted id → that member's own partition. No assertion: only the
 *  local owner viewer defaults to the owner partition — anyone else is
 *  refused rather than guessed at. */
async function resolveGatewayPartition(
  ctx: Ctx,
  args: BridgeAuthInput,
  caller: BridgeCaller,
  action: string,
): Promise<{ identity: BridgeIdentity; partition: GatewayPartition }> {
  const db = ctx.db<typeof schema>();
  const asserted = args.gatewayIdentity?.museId?.trim() ?? "";
  // Peer binding (hardening): a peer caller's own Muse id IS its
  // authenticated viewer id — it may assert only itself. Asserting any
  // other member's id (or an owner-listed id that isn't its own) is an
  // identity mismatch, refused and logged.
  if (caller.viewerSource === "peer" && asserted !== "" && asserted !== caller.viewerId) {
    await logBridgeDenial(
      db,
      action,
      { source: caller.viewerSource, id: caller.viewerId },
      "Bridge: identity mismatch — a peer caller may only assert its own Muse id as the gateway identity. Refusing to serve another member's board.",
    );
  }
  if (asserted !== "") {
    const ownerIds = await storedOwnerMemberIds(db);
    if (ownerIds.includes(asserted)) {
      return {
        identity: { ...caller, partition: "owner", memberId: null },
        partition: { kind: "owner" },
      };
    }
    return {
      identity: { ...caller, partition: "member", memberId: asserted },
      partition: { kind: "member", memberId: asserted },
    };
  }
  if (caller.viewerSource === "local" && caller.isOwner) {
    return {
      identity: { ...caller, partition: "owner", memberId: null },
      partition: { kind: "owner" },
    };
  }
  await logBridgeDenial(
    db,
    action,
    { source: caller.viewerSource, id: caller.viewerId },
    "Bridge: no gateway identity asserted and the caller is not the Space owner — refusing to guess whose board to serve.",
  );
  // logBridgeDenial always throws; this is unreachable but satisfies TS.
  throw new Error("Bridge: no gateway identity asserted.");
}

function toIdentityShape(identity: BridgeIdentity): z.infer<typeof bridgeIdentityShape> {
  return {
    viewerSource: identity.viewerSource,
    viewerId: identity.viewerId,
    isOwner: identity.isOwner,
    delegate: identity.delegate,
    role: identity.role,
    partition: identity.partition,
    memberId: identity.memberId,
  };
}

async function logBridgeCall(ctx: Ctx, identity: BridgeIdentity, action: string, jobId: number | null, detail: string): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db.insert(schema.bridgeCalls).values({
    action,
    viewerSource: identity.viewerSource,
    viewerId: identity.viewerId,
    jobId,
    ok: true,
    detail: detail.slice(0, 300),
    createdAt: new Date(),
  });
}

/** The gateway board's setup block — derivation matches setupOut
 *  exactly: steps = { connect, customers, card, notes }, complete = all
 *  four, current_step = first incomplete step (1 connect · 2 customers
 *  · 3 card · 4 notes), 4 when all complete. */
function gatewaySetupOut(steps: { connect: boolean; customers: boolean; card: boolean; notes: boolean }, firstSendDone: boolean) {
  const currentStep = !steps.connect ? 1 : !steps.customers ? 2 : !steps.card ? 3 : !steps.notes ? 4 : 4;
  return {
    current_step: currentStep,
    complete: steps.connect && steps.customers && steps.card && steps.notes,
    steps,
    first_send_done: firstSendDone,
  };
}

const gatewayBoardShape = z.object({
  thanks: z.object({
    status: z.string(),
    credit_balance: z.string(),
  }),
  send: z.object({
    setup: z.object({
      current_step: z.number(),
      complete: z.boolean(),
      steps: z.object({
        connect: z.boolean(),
        customers: z.boolean(),
        card: z.boolean(),
        notes: z.boolean(),
      }),
      first_send_done: z.boolean(),
    }),
    counts: z.object({
      customers: z.number(),
      ready: z.number(),
      drafted: z.number(),
      missing_address: z.number(),
      sent_customers: z.number(),
    }),
    customers: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        status: z.string(),
        skipped: z.boolean(),
        has_note: z.boolean(),
        sent: z.boolean(),
      }),
    ),
    batches: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        recipient_count: z.number(),
        status: z.string(),
      }),
    ),
  }),
});

type GatewayBoard = z.infer<typeof gatewayBoardShape>;

/** Builds the board for ONE partition. OWNER: the real profile / setup /
 *  customers / send_batches rows, with the connection state + trial
 *  balance read LIVE exactly as getBoard does (including writing the
 *  refreshed display state back to profile). MEMBER: the member's
 *  gateway_* rows only — no live account read; a partition that was
 *  never connected here honestly reads not_connected / "". */
async function buildGatewayBoard(ctx: Ctx, partition: GatewayPartition): Promise<GatewayBoard> {
  const db = ctx.db<typeof schema>();
  if (partition.kind === "owner") {
    const profile = await getProfile(db);
    let thanksStatus = profile.thanksStatus;
    let creditBalance = "";
    try {
      const info = await ctx.executePrivileged(ThanksPrivileged.thanksAccountInfo, {});
      if (info.ok) {
        thanksStatus = "connected";
        creditBalance = info.credit_balance;
        await db
          .update(schema.profile)
          .set({
            thanksStatus: "connected",
            thanksAccountName: info.account_name,
            thanksPlan: info.plan,
            thanksTestingMode: info.test_mode ? 1 : 0,
            thanksError: "",
            updatedAt: new Date(),
          })
          .where(eq(schema.profile.id, 1));
      }
    } catch {
      // Live read failed — the stored display state stands, exactly as
      // getBoard falls back to it.
    }
    const setupRow = await getSetup(db);
    const customerRows = await db.select().from(schema.customers).orderBy(asc(schema.customers.id));
    const batchRows = await db.select().from(schema.sendBatches).orderBy(desc(schema.sendBatches.id)).limit(20);
    const readyWithNote = customerRows.filter((c) => c.status === "ready" && c.note.trim() !== "").length;
    const derived = setupOut(setupRow, thanksStatus === "connected", customerRows.length, readyWithNote);
    return {
      thanks: { status: thanksStatus, credit_balance: creditBalance },
      send: {
        setup: {
          current_step: derived.current_step,
          complete: derived.complete,
          steps: derived.steps,
          first_send_done: derived.first_send_done,
        },
        counts: {
          customers: customerRows.length,
          ready: customerRows.filter((c) => c.status === "ready").length,
          drafted: customerRows.filter((c) => c.note.trim() !== "").length,
          missing_address: customerRows.filter((c) => c.status === "missing_address").length,
          sent_customers: customerRows.filter((c) => c.sentOrderId !== "").length,
        },
        customers: customerRows.map((c) => ({
          id: c.id,
          name: c.name,
          status: c.status,
          skipped: c.skipped === 1,
          has_note: c.note.trim() !== "",
          sent: c.sentOrderId !== "",
        })),
        batches: batchRows.map((b) => ({
          id: b.id,
          name: b.name,
          recipient_count: b.recipientCount,
          status: b.status,
        })),
      },
    };
  }

  // MEMBER partition — lazily created on first read.
  const memberId = partition.memberId;
  let boardRows = await db
    .select()
    .from(schema.gatewayMemberBoards)
    .where(eq(schema.gatewayMemberBoards.memberId, memberId));
  if (!boardRows[0]) {
    await db
      .insert(schema.gatewayMemberBoards)
      .values({ memberId })
      .onConflictDoNothing();
    boardRows = await db
      .select()
      .from(schema.gatewayMemberBoards)
      .where(eq(schema.gatewayMemberBoards.memberId, memberId));
  }
  const board = boardRows[0]!;
  const customerRows = await db
    .select()
    .from(schema.gatewayCustomers)
    .where(eq(schema.gatewayCustomers.memberId, memberId))
    .orderBy(asc(schema.gatewayCustomers.id));
  const batchRows = await db
    .select()
    .from(schema.gatewaySendBatches)
    .where(eq(schema.gatewaySendBatches.memberId, memberId))
    .orderBy(desc(schema.gatewaySendBatches.id))
    .limit(20);
  const readyWithNote = customerRows.filter((c) => c.status === "ready" && c.note.trim() !== "").length;
  return {
    thanks: { status: board.thanksStatus, credit_balance: board.trialBalance },
    send: {
      setup: gatewaySetupOut(
        {
          connect: board.thanksStatus === "connected",
          customers: customerRows.length > 0,
          card: board.formatPicked === 1,
          notes: readyWithNote > 0,
        },
        board.firstSendDone === 1,
      ),
      counts: {
        customers: customerRows.length,
        ready: customerRows.filter((c) => c.status === "ready").length,
        drafted: customerRows.filter((c) => c.note.trim() !== "").length,
        missing_address: customerRows.filter((c) => c.status === "missing_address").length,
        sent_customers: customerRows.filter((c) => c.sentOrderId !== "").length,
      },
      customers: customerRows.map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        skipped: c.skipped === 1,
        has_note: c.note.trim() !== "",
        sent: c.sentOrderId !== "",
      })),
      batches: batchRows.map((b) => ({
        id: b.id,
        name: b.name,
        recipient_count: b.recipientCount,
        status: b.status,
      })),
    },
  };
}

/* ---------------- ACTIONS ------------------------------------------------- */

export const Actions = {
  getBoard: defineAction({
    description: "Everything the Thank You Engine renders, across the three declared areas (SEND open / FIND LEADS — the Grow unlock itself, dual-gated on the $19 purchase AND a P&R bridge record, find-only: it finds leads and never contacts them / GROW locked — the framework states are declared in code in AREAS; access levels are Dave's decision, the Space renders what is declared). The DM + email drafts on the board belong to the member's own Muse outreach lane — a separate lane outside the Find Leads unlock, drafted from leads the member picks, approved per item per channel, and sent only through the member's own channels. Also the Super Muse personalized-video rows for Find Leads (scripting / ready / approved / sent / failed, each with its code-picked on-screen fact). SEND side: the scoped setup state (current step derived from real state — connection, customers, card pick, notes), the member's own customers (ready / missing-address, drafted notes, skip picks, sent state), import jobs, send batches with preview/order state, the trial balance read live from their thanks.io account, and the member-owned QR pick. GROW side: the member's thanks.io connection state (Factory shape — status, plan, test mode read live; raw key never returned), the mail format catalog with trial math, the offer ladder as IDs only (two fixed doors + the member's offer identities synced from their P&R record — no links in this payload, Affiliate Manager resolves at use time), the thanks.io sign-up door's referral state (the member's referrer snapshot — who invited them — plus whose referral the sign-up will use: the inviter's, the admin default, an honest gap, or the member's un-referred choice; the resolved link itself is never in this payload), the Autopilot standing brief + sweep state, prospects ranked by SEO gap severity then fit score with honesty-checked DM + email drafts, legacy prospect-mail campaigns (read-only — the postal path is retired), funnel counts, runs, sync state, settings picks, and the kept history.",
    request: z.object({}),
    response: z.object({
      thanks: z.object({
        status: z.string(),
        api_key_masked: z.string(),
        account_name: z.string(),
        plan: z.string(),
        testing_mode: z.boolean(),
        credit_balance: z.string(),
        orders_allowed: z.boolean(),
        error: z.string(),
        signup_door_id: z.string(),
        // The signup door's referral state (referral chain, 2026-12-03):
        // whose referral the sign-up will use, in plain language — the
        // resolved LINK is never in this payload (meta-held only).
        signup_referral: z.object({
          has_referrer: z.boolean(),
          referrer_name: z.string(),
          referrer_ref: z.string(),
          referrer_source: z.string(),
          referrer_recorded_at: z.string(),
          status: z.string(),
          resolved_kind: z.string(),
          resolved_for_name: z.string(),
          resolved_at: z.string(),
          gap_reason: z.string(),
          member_choice: z.string(),
        }),
        api_access_url: z.string(),
        mcp_url: z.string(),
      }),
      formats: z.array(z.object({ id: z.string(), label: z.string(), group: z.string(), desc: z.string(), plan_note: z.string(), trial_count: z.number() })),
      offers: z.array(z.object({ id: z.string(), name: z.string(), why: z.string(), source: z.string() })),
      offers_synced_at: z.string(),
      prospects: z.array(prospectShape),
      campaigns: z.array(
        z.object({
          id: z.number(),
          kind: z.string(),
          name: z.string(),
          offer_id: z.string(),
          mail_format: z.string(),
          mail_format_label: z.string(),
          card_message: z.string(),
          recipient_count: z.number(),
          status: z.string(),
          preview_total: z.string(),
          preview_detail: z.string(),
          preview_at: z.string(),
          proof_urls: z.array(z.string()),
          order_id: z.string(),
          order_status: z.string(),
          scans: z.number(),
          failure_reason: z.string(),
        }),
      ),
      counts: z.object({
        prospects: z.number(),
        drafts_waiting: z.number(),
        previewed: z.number(),
        sent: z.number(),
        scans: z.number(),
        audited: z.number(),
      }),
      runs: z.array(
        z.object({ id: z.number(), query: z.string(), status: z.string(), reason: z.string(), attempts: z.number(), created_at: z.string(), source: z.string() }),
      ),
      autopilot: z.object({
        enabled: z.boolean(),
        business_types: z.array(z.string()),
        towns: z.array(z.string()),
        batch_size: z.number(),
        cadence: z.string(),
        auto_draft: z.boolean(),
        audit_cap: z.number(),
        has_brief: z.boolean(),
        next_query: z.string(),
        summary: z.string(),
        last_sweep_at: z.string(),
        last_sweep_found: z.number(),
        last_sweep_query: z.string(),
        next_sweep_at: z.string(),
        consecutive_failures: z.number(),
      }),
      sync_jobs: z.array(
        z.object({ id: z.number(), kind: z.string(), status: z.string(), reason: z.string() }),
      ),
      settings: z.object({ default_format: z.string(), default_offer_id: z.string() }),
      areas: z.array(
        z.object({ id: z.string(), name: z.string(), state: z.string(), state_label: z.string(), blurb: z.string(), hook: z.string() }),
      ),
      find_leads_access: z.object({
        unlocked: z.boolean(),
        purchase_ok: z.boolean(),
        bridge_record_ok: z.boolean(),
        checked_at: z.string(),
      }),
      lead_videos: z.array(leadVideoShape),
      history: z.array(z.object({ id: z.number(), kind: z.string(), text: z.string(), created_at: z.string() })),
      send: z.object({
        setup: z.object({
          current_step: z.number(),
          complete: z.boolean(),
          steps: z.object({
            connect: z.boolean(),
            customers: z.boolean(),
            card: z.boolean(),
            notes: z.boolean(),
          }),
          first_send_done: z.boolean(),
          pay_forward_queued: z.boolean(),
          art_route: z.string(),
          artwork_id: z.number(),
          customer_source: z.string(),
          automation_enabled: z.boolean(),
          automation_source: z.string(),
          last_customer_pull_at: z.string(),
        }),
        artworks: z.array(artworkShape),
        qr: z.object({ pick: z.string(), link: z.string() }),
        brand: z.object({ business_name: z.string(), website: z.string(), signoff_name: z.string(), saved: z.boolean() }),
        art_publish_opt_in: z.boolean(),
        trial_balance: z.string(),
        credits_display: z.string(),
        customers: z.array(customerShape),
        import_jobs: z.array(
          z.object({ id: z.number(), kind: z.string(), source_label: z.string(), status: z.string(), reason: z.string() }),
        ),
        batches: z.array(batchShape),
        counts: z.object({
          customers: z.number(),
          ready: z.number(),
          missing_address: z.number(),
          drafted: z.number(),
          sent_customers: z.number(),
          batches_sent: z.number(),
        }),
      }),
    }),
    privileged: [ThanksPrivileged.thanksAccountInfo],
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const profile = await getProfile(db);

      // Connection state is read live from the account on every board
      // load (brief §7) — test mode is displayed plainly, never assumed.
      let thanksStatus = profile.thanksStatus;
      let accountName = profile.thanksAccountName;
      let plan = profile.thanksPlan;
      let testingMode = profile.thanksTestingMode === 1;
      let creditBalance = "";
      let ordersAllowed = false;
      let thanksError = profile.thanksError;
      try {
        const info = await ctx.executePrivileged(ThanksPrivileged.thanksAccountInfo, {});
        if (info.ok) {
          thanksStatus = "connected";
          accountName = info.account_name;
          plan = info.plan;
          testingMode = info.test_mode;
          creditBalance = info.credit_balance;
          ordersAllowed = info.orders_allowed;
          thanksError = "";
          await db
            .update(schema.profile)
            .set({
              thanksStatus: "connected",
              thanksAccountName: accountName,
              thanksPlan: plan,
              thanksTestingMode: testingMode ? 1 : 0,
              thanksError: "",
              updatedAt: new Date(),
            })
            .where(eq(schema.profile.id, 1));
        } else {
          thanksError = info.error;
        }
      } catch (e) {
        thanksError = e instanceof Error ? e.message : "thanks.io could not be read.";
      }

      const offers = await ladderOffers(db);
      const allProspectRows = await db.select().from(schema.prospects).orderBy(desc(schema.prospects.id));
      // Board ranking: audited leads first, by gap severity (worse fixable
      // problems = higher lead), then everyone else by fit score — the
      // no-website / not-yet-audited fit path. Within a stage column the
      // client renders in this order, so the hottest leads sit on top.
      const prospectRows = [...allProspectRows].sort((x, y) => {
        const xAud = x.seoStatus === "audited" ? 0 : 1;
        const yAud = y.seoStatus === "audited" ? 0 : 1;
        if (xAud !== yAud) return xAud - yAud;
        if (xAud === 0) {
          if (y.seoGapScore !== x.seoGapScore) return y.seoGapScore - x.seoGapScore;
          if (x.seoScore !== y.seoScore) return x.seoScore - y.seoScore;
          return y.id - x.id;
        }
        if (y.fitScore !== x.fitScore) return y.fitScore - x.fitScore;
        return y.id - x.id;
      });
      const runSourceById = new Map(
        (await db.select().from(schema.runs)).map((r) => [r.id, r.source] as const),
      );
      const autopilotRow = await getAutopilot(db);
      const setupRow = await getSetup(db);
      const customerRows = await db.select().from(schema.customers).orderBy(asc(schema.customers.id));
      const artworkRows = await db.select().from(schema.artworks).orderBy(desc(schema.artworks.id)).limit(40);
      const customerNameById = new Map(customerRows.map((c) => [c.id, c.name] as const));
      const importJobRows = await db.select().from(schema.importJobs).orderBy(desc(schema.importJobs.id)).limit(10);
      const batchRows = await db.select().from(schema.sendBatches).orderBy(desc(schema.sendBatches.id));
      const campaignRows = await db.select().from(schema.campaigns).orderBy(desc(schema.campaigns.id));
      const mailedIds = new Set(campaignRows.filter((c) => c.mailOrderId !== "").map((c) => c.id));
      const runRows = await db.select().from(schema.runs).orderBy(desc(schema.runs.id)).limit(20);
      const syncRows = await db.select().from(schema.syncJobs).orderBy(desc(schema.syncJobs.id)).limit(10);
      const historyRows = await db.select().from(schema.history).orderBy(desc(schema.history.id)).limit(30);
      const leadVideoRows = await db.select().from(schema.leadVideos).orderBy(desc(schema.leadVideos.id)).limit(60);
      const prospectNameById = new Map(allProspectRows.map((p) => [p.id, p.name] as const));

      const flAccess = await findLeadsAccess(db);
      return {
        thanks: {
          status: thanksStatus,
          api_key_masked: profile.thanksApiKeyMasked,
          account_name: accountName,
          plan,
          testing_mode: testingMode,
          credit_balance: creditBalance,
          orders_allowed: ordersAllowed,
          error: thanksError,
          signup_door_id: SIGNUP_DOOR_ID,
          signup_referral: await signupReferralOut(db, profile),
          api_access_url: THANKS_API_ACCESS_URL,
          mcp_url: THANKS_MCP_URL,
        },
        formats: MAIL_FORMATS.map((f) => ({ id: f.id as string, label: f.label as string, group: f.group as string, desc: f.desc as string, plan_note: f.plan_note as string, trial_count: f.trial_count as number })),
        offers,
        offers_synced_at: await getMeta(db, "last_synced_at"),
        prospects: prospectRows.map((p) => prospectOut(p, mailedIds, runSourceById.get(p.runId) ?? "manual")),
        campaigns: campaignRows.map((c) => ({
          id: c.id,
          kind: "prospect_mail" as string,
          name: c.name,
          offer_id: c.offerId,
          mail_format: c.mailFormat,
          mail_format_label: mailFormatLabel(c.mailFormat),
          card_message: c.cardMessage,
          recipient_count: c.recipientCount,
          status: c.status,
          preview_total: c.mailPreviewTotal,
          preview_detail: c.mailPreviewDetail,
          preview_at: c.mailPreviewAt,
          proof_urls: JSON.parse(c.mailProofUrls || "[]") as string[],
          order_id: c.mailOrderId,
          order_status: c.orderStatus,
          scans: c.scans,
          failure_reason: c.failureReason,
        })),
        counts: {
          prospects: prospectRows.length,
          drafts_waiting: prospectRows.filter((p) => p.stage === "ready").length,
          previewed: campaignRows.filter((c) => c.mailPreviewAt !== "").length + batchRows.filter((b) => b.previewAt !== "").length,
          sent: campaignRows.filter((c) => c.status === "sent").length + batchRows.filter((b) => b.status === "sent").length,
          scans: campaignRows.reduce((n, c) => n + c.scans, 0) + batchRows.reduce((n, b) => n + b.scans, 0),
          audited: prospectRows.filter((p) => p.seoStatus === "audited").length,
        },
        runs: runRows.map((r) => ({
          id: r.id, query: r.query, status: r.status, reason: r.reason,
          attempts: r.attempts, created_at: r.createdAt.toISOString(), source: r.source,
        })),
        autopilot: autopilotOut(autopilotRow),
        sync_jobs: syncRows.map((j) => ({ id: j.id, kind: j.kind, status: j.status, reason: j.reason ?? "" })),
        settings: { default_format: profile.defaultMailFormat, default_offer_id: profile.defaultOfferId },
        areas: AREAS.map((a) =>
          a.id === "find_leads"
            ? {
                ...a,
                state: flAccess.unlocked ? "open" : "unlock",
                state_label: flAccess.unlocked
                  ? "Open — dual gate read back present"
                  : a.state_label,
              }
            : { ...a },
        ),
        find_leads_access: flAccess,
        lead_videos: leadVideoRows.map((v) => leadVideoOut(v, prospectNameById.get(v.prospectId) ?? "A lead")),
        history: historyRows.map((h) => ({ id: h.id, kind: h.kind, text: h.text, created_at: h.createdAt.toISOString() })),
        send: {
          setup: setupOut(
            setupRow,
            thanksStatus === "connected",
            customerRows.length,
            customerRows.filter((c) => c.status === "ready" && c.note.trim() !== "").length,
          ),
          artworks: artworkRows.map((a) => artworkOut(a, a.customerId > 0 ? (customerNameById.get(a.customerId) ?? "") : "")),
          qr: { pick: profile.qrPick, link: profile.qrLink },
          brand: {
            business_name: profile.brandName,
            website: profile.brandWebsite,
            signoff_name: profile.brandSignoff,
            saved: profile.brandName !== "" && profile.brandWebsite !== "",
          },
          art_publish_opt_in: profile.artPublishOptIn === 1,
          trial_balance: creditBalance,
          // The member's P&R credit balance is not read anywhere in this
          // Space — on the no-P&R path it reads "—" by design (brief §4).
          credits_display: "—",
          customers: customerRows.map(customerOut),
          import_jobs: importJobRows.map((j) => ({
            id: j.id, kind: j.kind, source_label: j.sourceLabel, status: j.status, reason: j.reason ?? "",
          })),
          batches: batchRows.map(batchOut),
          counts: {
            customers: customerRows.length,
            ready: customerRows.filter((c) => c.status === "ready").length,
            missing_address: customerRows.filter((c) => c.status === "missing_address").length,
            drafted: customerRows.filter((c) => c.note.trim() !== "").length,
            sent_customers: customerRows.filter((c) => c.sentOrderId !== "").length,
            batches_sent: batchRows.filter((b) => b.status === "sent").length,
          },
        },
      };
    },
  }),

  recordFindLeadsEntitlement: defineAction({
    description: "Find Leads dual-gate read-back (kit v1.1.2 — Phase E finding N3): the member's Muse records the entitlement it read where the two legs live — the $19 one-time Find Leads purchase on the member's Whop record AND the member's P&R bridge record (the bridge's check_my_unlock / list_my_spaces read-backs). The Space never self-asserts either leg: no record, or a record with a leg missing, leaves Find Leads locked — startProspectRun refuses with a readable reason and dispatches nothing, and Autopilot sweeps wait. Re-recording overwrites the previous read-back (the latest honest read wins). An invite never opens Find Leads.",
    request: z.object({
      purchase_ok: z.boolean(),
      bridge_record_ok: z.boolean(),
      source: z.string().trim().max(200).default(""),
    }),
    response: z.object({
      unlocked: z.boolean(),
      purchase_ok: z.boolean(),
      bridge_record_ok: z.boolean(),
      checked_at: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date().toISOString();
      await setMeta(db, FIND_LEADS_PURCHASE_META_KEY, args.purchase_ok ? "1" : "");
      await setMeta(db, FIND_LEADS_BRIDGE_META_KEY, args.bridge_record_ok ? "1" : "");
      await setMeta(db, FIND_LEADS_CHECKED_AT_META_KEY, now);
      const access = await findLeadsAccess(db);
      await logHistory(
        db,
        "find_leads_gate",
        `Find Leads entitlement read-back recorded${args.source ? ` (${args.source})` : ""}: $19 purchase ${access.purchase_ok ? "present" : "missing"}, bridge record ${access.bridge_record_ok ? "present" : "missing"} — Find Leads is ${access.unlocked ? "unlocked" : "still locked"}.`,
      );
      ctx.invalidateQueries();
      return {
        unlocked: access.unlocked,
        purchase_ok: access.purchase_ok,
        bridge_record_ok: access.bridge_record_ok,
        checked_at: now,
      };
    },
  }),

  startProspectRun: defineAction({
    description: "THE one input's action: takes the single line (business type + town, or one business's website), creates the run row, and in the SAME call dispatches the member's Muse to find real prospects — UNLIMITED, no cap on the number a run can save (expectsAction saveProspects). Returns immediately with the run already dispatched — instant dispatch is primary, the executor cron is backstop only. DUAL GATE ENFORCED HERE (kit v1.1.2): before the run row is created, the recorded Find Leads entitlement read-back must show BOTH legs — the $19 purchase AND the P&R bridge record (recordFindLeadsEntitlement); otherwise the call refuses with the readable locked reason and nothing is created or dispatched.",
    request: z.object({ query: z.string().trim().min(3).max(300) }),
    response: z.object({ run_id: z.number(), dispatched: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireFindLeadsAccess(db);
      const inserted = await db
        .insert(schema.runs)
        .values({ query: args.query, status: "running", attempts: 1 })
        .returning({ id: schema.runs.id });
      const run = inserted[0];
      if (!run) throw new Error("startProspectRun: insert returned no rows");
      await logHistory(db, "run", `Run #${run.id} started: “${args.query}” — dispatched to your Muse in the same tap.`);
      const dispatched = await dispatchRun(ctx, run.id, args.query);
      ctx.invalidateQueries();
      return { run_id: run.id, dispatched };
    },
  }),

  saveProspects: defineAction({
    description: "Prospecting write-back: stores the agent's found businesses for a run. Dedupes on normalized business name + city against the WHOLE board in every stage (a duplicate re-save adds zero rows; a business already worked is never re-added). Stores ONLY facts read on a public page, each with source name + source URL copied verbatim; public contact details only when published on the source page, blank otherwise. Fit score is computed here in code from the stored facts, never taken from the model. Autopilot runs enforce the standing brief's per-sweep batch cap. An empty prospects array closes the run as done — for an Autopilot sweep that close also queues the capped seo-gaps audits and auto-drafts the non-audited prospects to Ready.",
    request: z.object({
      run_id: z.number().int().positive(),
      prospects: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(200),
            business_type: z.string().trim().max(120).default(""),
            city: z.string().trim().max(120).default(""),
            website: z.string().trim().max(500).default(""),
            email: z.string().trim().max(200).default(""),
            phone: z.string().trim().max(60).default(""),
            address: z.string().trim().max(400).default(""),
            source_name: z.string().trim().max(200).default(""),
            source_url: z.string().trim().max(1000).default(""),
            fit_notes: z.string().trim().max(600).default(""),
          }),
        ),
      // NO count cap (Dave, 2026-12-05): Find Leads is unlimited. A
      // write-back is never refused for the number of prospects it
      // carries; the agent saves in as many batches as it needs.
      // Per-item validation, whole-board dedupe, and the Autopilot
      // per-sweep pacing cap (enforced in the handler below) stand.
    }),
    response: z.object({ saved: z.number(), skipped_duplicates: z.number(), skipped_over_cap: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const runRows = await db.select().from(schema.runs).where(eq(schema.runs.id, args.run_id));
      const run = runRows[0];
      const isAutopilot = run?.source === "autopilot";
      // Dedupe against the WHOLE board — every prospect ever stored, in
      // every stage (Prospects, Ready, Approved, Sent, Replied, Not a
      // fit). A business already worked is never re-added, by any run.
      const existing = await db.select().from(schema.prospects);
      const seen = new Set(existing.map((p) => normalizeKey(p.name, p.city)));
      // Per-sweep batch cap from the standing brief (autopilot runs only).
      let remaining = Number.POSITIVE_INFINITY;
      if (isAutopilot) {
        const a = await getAutopilot(db);
        const already = existing.filter((p) => p.runId === args.run_id).length;
        remaining = Math.max(0, a.batchSize - already);
      }
      let saved = 0;
      let skipped = 0;
      let overCap = 0;
      for (const p of args.prospects) {
        const key = normalizeKey(p.name, p.city);
        if (seen.has(key)) {
          skipped++;
          continue;
        }
        if (saved >= remaining) {
          overCap++;
          continue;
        }
        seen.add(key);
        const fitScore = computeFitScore({
          address: p.address, website: p.website, email: p.email,
          phone: p.phone, fitNotes: p.fit_notes, sourceUrl: p.source_url,
        });
        await db.insert(schema.prospects).values({
          runId: args.run_id,
          name: p.name,
          businessType: p.business_type,
          city: p.city,
          website: p.website,
          email: p.email,
          phone: p.phone,
          address: p.address,
          sourceName: p.source_name,
          sourceUrl: p.source_url,
          fitNotes: p.fit_notes,
          fitScore,
          stage: "prospect",
        });
        saved++;
      }
      if (args.prospects.length === 0) {
        await db
          .update(schema.runs)
          .set({ status: "done", updatedAt: new Date() })
          .where(eq(schema.runs.id, args.run_id));
        if (isAutopilot) {
          // Sweep close-out: queue the capped SEO audits + auto-draft
          // the rest. Idempotent — a second close call is a no-op.
          await finalizeAutopilotRun(ctx, db, args.run_id);
        }
      }
      if (saved > 0) {
        await logHistory(db, "prospects", `Run #${args.run_id}: ${saved} prospect${saved === 1 ? "" : "s"} saved${skipped ? `, ${skipped} duplicate${skipped === 1 ? "" : "s"} skipped` : ""}${overCap ? `, ${overCap} over the sweep's batch cap left out` : ""}.`);
      }
      ctx.invalidateQueries();
      return { saved, skipped_duplicates: skipped, skipped_over_cap: overCap };
    },
  }),

  reportRunFailed: defineAction({
    description: "Prospecting write-back for an honest failure: the run rests as Failed with the agent's real reason, visible in the kept history, with a manual Retry tap (retryRun) that re-dispatches in the same call.",
    request: z.object({ run_id: z.number().int().positive(), reason: z.string().trim().min(1).max(500) }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const runRows = await db.select().from(schema.runs).where(eq(schema.runs.id, args.run_id));
      const run = runRows[0];
      await db
        .update(schema.runs)
        .set({ status: "failed", reason: args.reason, updatedAt: new Date() })
        .where(eq(schema.runs.id, args.run_id));
      await logHistory(db, "run_failed", `Run #${args.run_id} failed: ${args.reason}`);
      if (run?.source === "autopilot") {
        // A failed sweep rests with its reason; the next cadence tries
        // again. Bounded: after 3 consecutive failed sweeps Autopilot
        // pauses itself and says so in History — the member flips it
        // back on when they're ready.
        const a = await getAutopilot(db);
        const failures = a.consecutiveFailures + 1;
        const now = Date.now();
        if (failures >= 3) {
          await db
            .update(schema.autopilot)
            .set({ consecutiveFailures: failures, enabled: 0, updatedAt: now })
            .where(eq(schema.autopilot.id, 1));
          await logHistory(db, "sweep_failed", `Autopilot paused itself after 3 failed sweeps in a row (last: ${args.reason}). Fix the brief or the blocker, then flip Autopilot back on.`);
        } else {
          await db
            .update(schema.autopilot)
            .set({ consecutiveFailures: failures, nextSweepAt: now + cadenceMs(a.cadence), updatedAt: now })
            .where(eq(schema.autopilot.id, 1));
          await logHistory(db, "sweep_failed", `Sweep #${args.run_id} failed (${failures} of 3 before Autopilot pauses itself). The next ${a.cadence} sweep tries again.`);
        }
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  retryRun: defineAction({
    description: "Manual Retry tap for a failed or stuck run: re-dispatches the prospecting agent in the same call (bounded — the run's attempt count rises; the executor backstop stops after 3 attempts per failure class and the run rests Failed).",
    request: z.object({ run_id: z.number().int().positive() }),
    response: z.object({ dispatched: z.boolean(), attempts: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.runs).where(eq(schema.runs.id, args.run_id));
      const run = rows[0];
      if (!run) throw new Error("retryRun: run not found");
      const attempts = run.attempts + 1;
      await db
        .update(schema.runs)
        .set({ status: "running", attempts, reason: "", updatedAt: new Date() })
        .where(eq(schema.runs.id, args.run_id));
      await logHistory(db, "run", `Run #${run.id} re-dispatched (attempt ${attempts}): “${run.query}”.`);
      let mission = prospectMission(run.id, run.query);
      if (run.source === "autopilot") {
        const a = await getAutopilot(db);
        const existing = await db.select().from(schema.prospects);
        mission = prospectMission(run.id, run.query, {
          batchSize: a.batchSize,
          autopilot: true,
          excludeNames: existing.map((p) => `${p.name} (${p.city})`),
        });
      }
      const res = await ctx.agent.spawnTask(mission, {
        expectsAction: "saveProspects",
        dedupeKey: `tye-run-${run.id}-a${attempts}`,
      });
      ctx.invalidateQueries();
      return { dispatched: res.ok, attempts };
    },
  }),

  draftOutreach: defineAction({
    description: "The member's Muse OUTREACH lane — separate from the Find Leads unlock, which only finds leads and never contacts anyone (Dave, 2026-12-03). Drafts BOTH of one prospect's outreach channels: a DM opener (ANGLES.md — no link in the opener: the link moves only after a reply) AND an outreach email (COPY.md §4 shape — real subject, under 120 words, offer link resolved from the member's record at send time, never typed). Postal mail to a prospect stays retired — no card, ever. The angle is matched to the prospect's one real fact: Manners → Thank You Engine, Dead List → Dead Lead Revival, Reviews → Google Review Engine; if the prospect carries a real seo-gaps audit, the Gap angle leads instead → SEO Audit Stage, naming ONE finding with tier-correct phrasing (live_confirmed as fact, replay_stable only as a scan signal). Also drafts the sample card message the business could send its OWN customers (under 40 words). Both drafts are stored for the member's per-item, per-channel approval — nothing is ever sent from here.",
    request: z.object({
      prospect_id: z.number().int().positive(),
      offer_id: z.string().trim().min(1).max(64),
    }),
    response: z.object({ subject: z.string(), body: z.string(), card_message: z.string(), email_subject: z.string(), email_body: z.string(), dm_body: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.prospects).where(eq(schema.prospects.id, args.prospect_id));
      const p = rows[0];
      if (!p) throw new Error("draftOutreach: prospect not found");
      const out = await draftForProspect(ctx, db, p, args.offer_id);
      ctx.invalidateQueries();
      return out;
    },
  }),

  setProspectStage: defineAction({
    description: "Moves one prospect along the board with a tap: approve a ready draft (ready → approved), skip it (→ not_a_fit), or mark it replied (→ replied, which ends automation for that prospect — the member takes it from there). With `channel` set (dm | email), the move applies to THAT channel's draft only — approval is per prospect per channel; approving the email channel requires a published email on file for the prospect. Without `channel`, the legacy whole-prospect move applies.",
    request: z.object({
      prospect_id: z.number().int().positive(),
      stage: z.enum(["approved", "not_a_fit", "replied"]),
      channel: z.enum(["dm", "email"]).optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.prospects).where(eq(schema.prospects.id, args.prospect_id));
      const p = rows[0];
      if (!p) throw new Error("setProspectStage: prospect not found");
      if (args.channel) {
        if (args.channel === "email" && args.stage === "approved" && !p.email) {
          throw new Error("setProspectStage: this prospect has no published email on file — the email draft cannot be approved for sending. The DM channel is unaffected.");
        }
        const patch = args.channel === "dm" ? { dmStage: args.stage, updatedAt: new Date() } : { emailStage: args.stage, updatedAt: new Date() };
        await db.update(schema.prospects).set(patch).where(eq(schema.prospects.id, p.id));
        await logHistory(db, "prospect", `${p.name} (${args.channel}) → ${args.stage === "approved" ? "Approved" : args.stage === "replied" ? "Replied" : "Not a fit"}.`);
        ctx.invalidateQueries();
        return { ok: true as const };
      }
      await db
        .update(schema.prospects)
        .set({ stage: args.stage, updatedAt: new Date() })
        .where(eq(schema.prospects.id, p.id));
      await logHistory(db, "prospect", `${p.name} → ${args.stage === "approved" ? "Approved" : args.stage === "replied" ? "Replied" : "Not a fit"}.`);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  startLeadVideo: defineAction({
    description: "Starts the Super Muse personalized-video flow for ONE lead (Find Leads area): creates the video row with its ONE on-screen fact picked in code from the prospect's stored lead/audit data, then dispatches the member's Muse in the SAME call to script the video (expectsAction saveLeadVideo). The script's opening line speaks the business's name in the first three seconds. Nothing is rendered or sent here — the member approves the script first, and delivery is by DM only, by the member.",
    request: z.object({ prospect_id: z.number().int().positive() }),
    response: z.object({ video_id: z.number(), dispatched: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.prospects).where(eq(schema.prospects.id, args.prospect_id));
      const p = rows[0];
      if (!p) throw new Error("startLeadVideo: prospect not found");
      const existing = (await db.select().from(schema.leadVideos).where(eq(schema.leadVideos.prospectId, p.id)))
        .filter((v) => v.status === "scripting" || v.status === "ready" || v.status === "approved")
        .sort((a, b) => b.id - a.id)[0];
      if (existing) return { video_id: existing.id, dispatched: existing.status === "scripting" };
      const { fact, source } = leadVideoFact(p);
      if (!fact) {
        throw new Error("This lead has no fact on file yet — no fit notes and no audit — so there is nothing honest to put on screen. Draft from a lead with a fact, or run its audit first.");
      }
      const now = Date.now();
      const inserted = await db
        .insert(schema.leadVideos)
        .values({ prospectId: p.id, status: "scripting", factLine: fact, factSource: source, attempts: 1, createdAt: now, updatedAt: now })
        .returning({ id: schema.leadVideos.id });
      const video = inserted[0];
      if (!video) throw new Error("startLeadVideo: insert returned no rows");
      await logHistory(db, "lead_video", `Super Muse is scripting a personalized video for ${p.name} — its name spoken in the first three seconds, one ${source === "audit" ? "audit" : "lead"} fact on screen: “${fact}”`);
      const dispatched = await dispatchLeadVideo(ctx, video.id, p);
      ctx.invalidateQueries();
      return { video_id: video.id, dispatched };
    },
  }),

  saveLeadVideo: defineAction({
    description: "Personalized-video write-back: stores the scripted video for a lead. Refused unless the opening line contains the business's name (the name-in-the-first-three-seconds rule is checked in code, not trusted). The on-screen fact was picked in code at creation and is not taken from the agent. The video rests at Ready — the member approves it before anything moves, and delivery is by DM only.",
    request: z.object({
      video_id: z.number().int().positive(),
      opening_line: z.string().trim().min(1).max(300),
      script: z.string().trim().min(1).max(4000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.leadVideos).where(eq(schema.leadVideos.id, args.video_id));
      const v = rows[0];
      if (!v) throw new Error("saveLeadVideo: video not found");
      const p = (await db.select().from(schema.prospects).where(eq(schema.prospects.id, v.prospectId)))[0];
      if (!p) throw new Error("saveLeadVideo: prospect not found");
      if (!args.opening_line.toLowerCase().includes(p.name.toLowerCase())) {
        throw new Error(`saveLeadVideo: refused — the opening line must speak the business's name (“${p.name}”) in the first three seconds.`);
      }
      await db
        .update(schema.leadVideos)
        .set({ status: "ready", openingLine: args.opening_line, script: args.script, reason: "", updatedAt: Date.now() })
        .where(eq(schema.leadVideos.id, v.id));
      await logHistory(db, "lead_video", `Personalized video for ${p.name} is scripted and waiting for your approval — DM-only, nothing sent.`);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  reportLeadVideoFailed: defineAction({
    description: "Failure write-back for the personalized-video flow: the scripting agent reports it could not write an honest script for this lead. The video rests Failed with the reason, visible on the board — never auto-cleared; the member can start a fresh one from the lead's card.",
    request: z.object({ video_id: z.number().int().positive(), reason: z.string().trim().min(1).max(500) }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.leadVideos).where(eq(schema.leadVideos.id, args.video_id));
      const v = rows[0];
      if (!v) throw new Error("reportLeadVideoFailed: video not found");
      await db
        .update(schema.leadVideos)
        .set({ status: "failed", reason: args.reason, updatedAt: Date.now() })
        .where(eq(schema.leadVideos.id, v.id));
      await logHistory(db, "lead_video_failed", `Personalized video #${v.id} rested as Failed: ${args.reason}`);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  setLeadVideoStage: defineAction({
    description: "The member's taps on a personalized video: approve a ready script (ready → approved), then mark it sent once they have sent it by DM themselves (approved → sent). DM-only outbound: this Space never sends the DM — the member sends it from their own account and this tap records that it went.",
    request: z.object({
      video_id: z.number().int().positive(),
      stage: z.enum(["approved", "sent"]),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.leadVideos).where(eq(schema.leadVideos.id, args.video_id));
      const v = rows[0];
      if (!v) throw new Error("setLeadVideoStage: video not found");
      if (args.stage === "approved" && v.status !== "ready") {
        throw new Error("Only a scripted, ready video can be approved.");
      }
      if (args.stage === "sent" && v.status !== "approved") {
        throw new Error("Approve the video first — then send it by DM and mark it sent.");
      }
      const p = (await db.select().from(schema.prospects).where(eq(schema.prospects.id, v.prospectId)))[0];
      await db
        .update(schema.leadVideos)
        .set({ status: args.stage, updatedAt: Date.now() })
        .where(eq(schema.leadVideos.id, v.id));
      await logHistory(
        db,
        "lead_video",
        args.stage === "approved"
          ? `Personalized video for ${p?.name ?? "a lead"} approved — ready to send by DM.`
          : `Personalized video for ${p?.name ?? "a lead"} marked sent by DM.`,
      );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  queueOffersSync: defineAction({
    description: "Queues a list_my_offers pull job (Affiliate Manager pattern): the member's Muse drains it through the P&R MCP and writes offer IDENTITIES back via completeSyncJob — step, name and why only. Links stay in Affiliate Manager / the member's P&R record and are never copied into this Space.",
    request: z.object({}),
    response: z.object({ id: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.syncJobs)
        .values({ kind: "pull", status: "queued" })
        .returning({ id: schema.syncJobs.id });
      const job = inserted[0];
      if (!job) throw new Error("queueOffersSync: insert returned no rows");
      ctx.invalidateQueries();
      return { id: job.id };
    },
  }),

  runOffersSync: defineAction({
    description: "Asks the member's own Muse to drain queued offers-sync jobs: call the P&R MCP list_my_offers and write results back via completeSyncJob (or failSyncJob with the real reason).",
    request: z.object({}),
    response: z.object({ started: z.boolean(), queued: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const queued = await db
        .select()
        .from(schema.syncJobs)
        .where(eq(schema.syncJobs.status, "queued"));
      const pulls = queued.filter((j) => j.kind === "pull");
      if (pulls.length === 0) return { started: false, queued: 0 };
      const jobList = pulls.map((j) => `- Job ${j.id}: kind=pull`).join("\n");
      await ctx.agent.spawnTask(
        [
          "You are the offers-sync executor for the Thank You Engine Space (slug: thank-you-engine). Drain its queued sync jobs through the P&R MCP connector, using ONLY the member's own P&R key that the connector is registered with — never any other member's record.",
          "",
          "Connector: read ~/workspace/custom-connectors/custom.plunder-riffle-mcp/CONNECTOR.md first. Helper: ~/workspace/custom-connectors/custom.plunder-riffle-mcp/bin/mcp — `call-tool --name <tool> --arguments-file <json-file>`.",
          "",
          "Queued jobs:",
          jobList,
          "",
          "For each job: call list_my_offers with {}. Then call this Space's completeSyncJob action with { jobId, offers: [{ step, name, why }] } — identities ONLY: do NOT forward any link field; links stay in Affiliate Manager / the P&R record and are resolved later, at the moment of use, through the resolve lane. If the call errors, call failSyncJob with { jobId, reason } instead.",
          "",
          "Never invent a result. If the connector is unreachable, fail every job with the real error as the reason.",
        ].join("\n"),
      );
      return { started: true, queued: pulls.length };
    },
  }),

  completeSyncJob: defineAction({
    description: "Sync write-back: marks a job done; for a pull, replaces the member's synced offer IDENTITIES with the list_my_offers result (step, name, why — any link field sent is IGNORED and never stored) and stamps last-synced. Links live only in Affiliate Manager / the P&R record.",
    request: z.object({
      jobId: z.number().int().positive(),
      offers: z
        .array(
          z.object({
            step: z.string().min(1).max(64),
            name: z.string().min(1).max(120),
            why: z.string().max(600).default(""),
            // Accepted for backward compatibility with older executors
            // and deliberately discarded — never stored, never rendered.
            link: z.string().max(2000).optional(),
          }),
        )
        .max(100)
        .optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const jobRows = await db.select().from(schema.syncJobs).where(eq(schema.syncJobs.id, args.jobId));
      const job = jobRows[0];
      if (!job) throw new Error("completeSyncJob: job not found");
      if (args.offers && job.kind === "pull") {
        await db.delete(schema.offers);
        for (const o of args.offers) {
          // IDs only: the link column is written empty on purpose — the
          // member's link stays in Affiliate Manager / their P&R record.
          await db.insert(schema.offers).values({ step: o.step, name: o.name, why: o.why, link: "", updatedAt: now });
        }
        await setMeta(db, "last_synced_at", now.toISOString());
        await logHistory(db, "sync", `Offers synced from your P&R record: ${args.offers.length} offer${args.offers.length === 1 ? "" : "s"} on file.`);
      }
      await db
        .update(schema.syncJobs)
        .set({ status: "done", reason: null, updatedAt: now })
        .where(eq(schema.syncJobs.id, args.jobId));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  failSyncJob: defineAction({
    description: "Sync write-back: marks a sync job failed with the real reason from the P&R MCP call; the failure stays in the kept history.",
    request: z.object({
      jobId: z.number().int().positive(),
      reason: z.string().trim().min(1).max(500),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.syncJobs)
        .set({ status: "failed", reason: args.reason, updatedAt: new Date() })
        .where(eq(schema.syncJobs.id, args.jobId));
      await logHistory(db, "sync_failed", `Offers sync job #${args.jobId} failed: ${args.reason}`);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),


  queuePromotionResolve: defineAction({
    description: "Queues an Affiliate Manager promotion-resolve job for ONE offer_id (the resolve lane, same queue+write-back pattern as the offers sync): the member's Muse drains it via runPromotionResolve, picks the member's saved link for that offer from list_my_offers, and writes it back via completeResolveJob for a single preview/send/DM use. The Space itself holds no link to give out.",
    request: z.object({
      offer_id: z.string().trim().min(1).max(120),
      campaign_id: z.number().int().positive().optional(),
      prospect_id: z.number().int().positive().optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.syncJobs)
        .values({
          kind: "resolve",
          step: args.offer_id,
          payload: JSON.stringify({ offer_id: args.offer_id, campaign_id: args.campaign_id ?? 0, prospect_id: args.prospect_id ?? 0 }),
          status: "queued",
        })
        .returning({ id: schema.syncJobs.id });
      const job = inserted[0];
      if (!job) throw new Error("queuePromotionResolve: insert returned no rows");
      await logHistory(db, "resolve", `Promotion resolve queued for offer "${args.offer_id}" — your Muse will supply the link from Affiliate Manager for this one use.`);
      ctx.invalidateQueries();
      return { id: job.id };
    },
  }),

  runPromotionResolve: defineAction({
    description: "Asks the member's own Muse to drain queued promotion-resolve jobs: call the P&R MCP list_my_offers, match the requested offer_id (by its step/name identity), and write the link back via completeResolveJob (or failSyncJob with the real reason). The link is for a single use — it is never rendered on the board.",
    request: z.object({}),
    response: z.object({ started: z.boolean(), queued: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const queued = await db
        .select()
        .from(schema.syncJobs)
        .where(eq(schema.syncJobs.status, "queued"));
      const jobs = queued.filter((j) => j.kind === "resolve");
      if (jobs.length === 0) return { started: false, queued: 0 };
      const jobList = jobs.map((j) => `- Job ${j.id}: offer_id=${j.step ?? ""} payload=${j.payload ?? "{}"}`).join("\n");
      await ctx.agent.spawnTask(
        [
          "You are the promotion-resolve executor for the Thank You Engine Space (slug: thank-you-engine). Drain its queued resolve jobs through the P&R MCP connector (Affiliate Manager), using ONLY the member's own P&R record.",
          "",
          "Connector: read ~/workspace/custom-connectors/custom.plunder-riffle-mcp/CONNECTOR.md first. Helper: ~/workspace/custom-connectors/custom.plunder-riffle-mcp/bin/mcp — `call-tool --name <tool> --arguments-file <json-file>`.",
          "",
          "Queued jobs:",
          jobList,
          "",
          "For each job: call list_my_offers with {}. Find the offer whose step/name identity matches the job's offer_id (the fixed doors are thanks_signup = the member's thanks.io sign-up offer and seo_audit = the SEO Audit Stage door; synced offers carry offer_<step-name slug>). Then call this Space's completeResolveJob with { jobId, link: that offer's link exactly as returned }. If no offer on the record matches, or the record carries no link for it, call failSyncJob with { jobId, reason } — the honest reason — instead. Never invent, shorten, or reconstruct a link.",
        ].join("\n"),
      );
      return { started: true, queued: jobs.length };
    },
  }),

  completeResolveJob: defineAction({
    description: "Resolve write-back: stores the Affiliate-Manager-supplied link for ONE offer (and one campaign, when the job names one) in meta ONLY — transient, order-scoped, never copied into the offers/campaigns tables and never returned by getBoard. Preview/send reads it at the moment of use; without it, preview/send refuses honestly. WHY meta: thanks.io needs a qrcode_url at order time, so the link must exist server-side for that order — keeping it out of every table the board reads and every payload is what keeps the Space link-free on every surface.",
    request: z.object({
      jobId: z.number().int().positive(),
      link: z.string().trim().min(1).max(2000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const jobRows = await db.select().from(schema.syncJobs).where(eq(schema.syncJobs.id, args.jobId));
      const job = jobRows[0];
      if (!job || job.kind !== "resolve") throw new Error("completeResolveJob: resolve job not found");
      let payload: { offer_id?: string; campaign_id?: number } = {};
      try { payload = JSON.parse(job.payload || "{}") as { offer_id?: string; campaign_id?: number }; } catch { payload = {}; }
      const offerId = payload.offer_id || job.step || "";
      if (!offerId) throw new Error("completeResolveJob: job carries no offer_id");
      await setMeta(db, `resolved_offer:${offerId}`, args.link);
      if (payload.campaign_id) await setMeta(db, `resolved_campaign:${payload.campaign_id}`, args.link);
      await setMeta(db, `resolved_at:${offerId}`, new Date().toISOString());
      await db
        .update(schema.syncJobs)
        .set({ status: "done", reason: null, updatedAt: new Date() })
        .where(eq(schema.syncJobs.id, args.jobId));
      await logHistory(db, "resolve", `Affiliate Manager supplied the link for offer "${offerId}" — held for this one use only; it is not shown or stored on the board.`);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  recordReferrer: defineAction({
    description: "Referral-chain registration (Dave, 2026-12-03): the member's Muse registers WHO referred this member — the gift code or referrer ref from the member's arrival via a gift invite / bridge-code prompt, plus the inviter's name as it appeared there. SNAPSHOT, taken once: the first record wins and is never overwritten or re-derived (a later call returns the stored snapshot unchanged, flagged already_recorded). The thanks.io sign-up door then resolves against THIS inviter's record. Recording a referrer also clears any earlier sign-up resolution, gap, or fallback choice — those were derived before the inviter was known and must not stand.",
    request: z.object({
      referrer_ref: z.string().trim().min(1).max(300),
      referrer_name: z.string().trim().max(200).default(""),
      source: z.enum(["gift_invite", "bridge_code", "ref_link"]),
    }),
    response: z.object({
      referrer_ref: z.string(),
      referrer_name: z.string(),
      referrer_source: z.string(),
      recorded_at: z.string(),
      already_recorded: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getProfile(db);
      if (profile.referrerRef !== "") {
        // Snapshot rule: first arrival wins — never re-derived.
        return {
          referrer_ref: profile.referrerRef,
          referrer_name: profile.referrerName,
          referrer_source: profile.referrerSource,
          recorded_at: profile.referrerRecordedAt,
          already_recorded: true,
        };
      }
      const recordedAt = new Date().toISOString();
      await db
        .update(schema.profile)
        .set({
          referrerRef: args.referrer_ref,
          referrerName: args.referrer_name,
          referrerSource: args.source,
          referrerRecordedAt: recordedAt,
          updatedAt: new Date(),
        })
        .where(eq(schema.profile.id, 1));
      // Read-back proof: return what actually landed.
      const saved = await getProfile(db);
      if (saved.referrerRef !== args.referrer_ref) {
        throw new Error("The referrer didn't save cleanly — nothing was changed. Try recording it again.");
      }
      // Anything resolved before the inviter was known is stale: an
      // admin-default resolution, a gap, or a fallback choice must be
      // re-derived against the inviter now.
      await setMeta(db, "signup_resolved_link", "");
      await setMeta(db, "signup_resolved_kind", "");
      await setMeta(db, "signup_resolved_for", "");
      await setMeta(db, "signup_resolved_at", "");
      await setMeta(db, "signup_gap_reason", "");
      await setMeta(db, "signup_member_choice", "");
      await logHistory(
        db,
        "referrer",
        `Referrer recorded: ${saved.referrerName ? `${saved.referrerName} ` : ""}(${saved.referrerSource === "gift_invite" ? "gift invite" : saved.referrerSource === "bridge_code" ? "bridge-code prompt" : "referral link"}) — snapshotted once. This member's thanks.io sign-up will resolve under their referral.`,
      );
      ctx.invalidateQueries();
      return {
        referrer_ref: saved.referrerRef,
        referrer_name: saved.referrerName,
        referrer_source: saved.referrerSource,
        recorded_at: saved.referrerRecordedAt,
        already_recorded: false,
      };
    },
  }),

  queueSignupResolve: defineAction({
    description: "Queues a signup-resolve job for the thanks.io sign-up door (door:thanks-io-signup) — the REFERRAL-CHAIN lane, separate from the promotion lane: the job carries the member's referrer snapshot, and the member's Muse drains it via runSignupResolve to resolve the INVITER's saved thanks.io link (or the admin default when no referrer is recorded). Queueing a fresh resolve clears any earlier fallback choice — the member is asking for the chain to be tried again.",
    request: z.object({}),
    response: z.object({ id: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const profile = await getProfile(db);
      const hasReferrer = profile.referrerRef !== "";
      const inserted = await db
        .insert(schema.syncJobs)
        .values({
          kind: "signup_resolve",
          step: SIGNUP_DOOR_ID,
          payload: JSON.stringify({
            door_id: SIGNUP_DOOR_ID,
            has_referrer: hasReferrer,
            referrer_ref: profile.referrerRef,
            referrer_name: profile.referrerName,
            referrer_source: profile.referrerSource,
          }),
          status: "queued",
        })
        .returning({ id: schema.syncJobs.id });
      const job = inserted[0];
      if (!job) throw new Error("queueSignupResolve: insert returned no rows");
      await setMeta(db, "signup_member_choice", "");
      await logHistory(
        db,
        "resolve",
        hasReferrer
          ? `Sign-up resolve queued — your Muse will look up ${profile.referrerName || "your inviter"}'s saved thanks.io link, so your sign-up lands under their referral.`
          : "Sign-up resolve queued — no inviter is recorded for you, so your Muse will resolve the admin default thanks.io link.",
      );
      ctx.invalidateQueries();
      return { id: job.id };
    },
  }),

  runSignupResolve: defineAction({
    description: "Asks the member's own Muse to drain queued signup-resolve jobs — the referral-chain ladder, enforced in the mission: (a) a referrer is recorded → resolve the INVITER's saved thanks.io link from the inviter's Affiliate Manager record (identified by the job's gift code / referrer ref) and write it back via completeSignupResolveJob as resolved_kind=inviter; NEVER the member's own link and NEVER the admin default in that case; (b) no referrer recorded → resolve the admin default thanks.io link through the same Affiliate Manager lane, resolved_kind=admin_default; (c) the inviter is recorded but has no saved thanks.io link resolvable → reportSignupResolveGap with the honest reason — no substitute link, ever. The link is never rendered on the board.",
    request: z.object({}),
    response: z.object({ started: z.boolean(), queued: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const queued = await db
        .select()
        .from(schema.syncJobs)
        .where(eq(schema.syncJobs.status, "queued"));
      const jobs = queued.filter((j) => j.kind === "signup_resolve");
      if (jobs.length === 0) return { started: false, queued: 0 };
      const jobList = jobs.map((j) => `- Job ${j.id}: payload=${j.payload ?? "{}"}`).join("\n");
      await ctx.agent.spawnTask(
        [
          "You are the sign-up resolve executor for the Thank You Engine Space (slug: thank-you-engine). Drain its queued signup_resolve jobs through the P&R MCP connector (Affiliate Manager). This is the REFERRAL CHAIN: a new member signs up for thanks.io under the referral of whoever referred THEM — never under their own link (they have none yet) and never under a substituted link.",
          "",
          "Connector: read ~/workspace/custom-connectors/custom.plunder-riffle-mcp/CONNECTOR.md first. Helper: ~/workspace/custom-connectors/custom.plunder-riffle-mcp/bin/mcp — `call-tool --name <tool> --arguments-file <json-file>`.",
          "",
          "Queued jobs:",
          jobList,
          "",
          "For each job, read its payload first — it carries the member's referrer snapshot (has_referrer, referrer_ref = the gift code or referrer ref from their arrival, referrer_name). Then follow the ladder EXACTLY:",
          "",
          "(a) has_referrer is true: find the INVITER's Affiliate Manager record using referrer_ref, and read THEIR saved thanks.io sign-up link (their thanks.io offer on their record). If you find it, call this Space's completeSignupResolveJob with { jobId, link: that link exactly as returned, resolved_kind: \"inviter\", resolved_for_name: the inviter's name from the payload }. Use ONLY the inviter's link — never the member's own offers, never the admin default, never any other member's link.",
          "(b) has_referrer is false: resolve the ADMIN DEFAULT thanks.io sign-up link through Affiliate Manager (the admin's record, the same way any member's link is resolved). If you find it, call completeSignupResolveJob with { jobId, link: that link exactly as returned, resolved_kind: \"admin_default\", resolved_for_name: \"the admin default\" }.",
          "(c) The inviter IS recorded but their record carries no saved thanks.io link you can resolve (or the admin default cannot be resolved in case (b)): call this Space's reportSignupResolveGap with { jobId, reason } — the honest reason in one line. Do NOT substitute any other link, do NOT fall back to the member's own record, and do NOT invent, shorten, or reconstruct a link. A wrong-attribution sign-up is worse than an honest gap.",
          "",
          "If the connector itself is unreachable, call failSyncJob with { jobId, reason } — the real error — instead.",
        ].join("\n"),
      );
      return { started: true, queued: jobs.length };
    },
  }),

  completeSignupResolveJob: defineAction({
    description: "Signup-resolve write-back: stores the Affiliate-Manager-supplied sign-up link in meta ONLY (signup_resolved_link — transient, never copied into any table the board reads, never returned by getBoard; the member's Muse reads it server-side at sign-up time). The anti-substitution guard lives HERE in code: when the job's snapshot says a referrer IS recorded, resolved_kind must be \"inviter\" — an admin-default link is refused outright; when no referrer is recorded, only \"admin_default\" is accepted. A successful resolve clears any recorded gap and fallback choice.",
    request: z.object({
      jobId: z.number().int().positive(),
      link: z.string().trim().min(1).max(2000),
      resolved_kind: z.enum(["inviter", "admin_default"]),
      resolved_for_name: z.string().trim().max(200).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const jobRows = await db.select().from(schema.syncJobs).where(eq(schema.syncJobs.id, args.jobId));
      const job = jobRows[0];
      if (!job || job.kind !== "signup_resolve") throw new Error("completeSignupResolveJob: signup resolve job not found");
      let payload: { has_referrer?: boolean; referrer_name?: string } = {};
      try { payload = JSON.parse(job.payload || "{}") as { has_referrer?: boolean; referrer_name?: string }; } catch { payload = {}; }
      const hasReferrer = payload.has_referrer === true;
      if (hasReferrer && args.resolved_kind !== "inviter") {
        throw new Error("completeSignupResolveJob: refused — a referrer is recorded for this member, so the sign-up link must be the inviter's own. An admin-default (or any other) link is never substituted for the inviter's.");
      }
      if (!hasReferrer && args.resolved_kind !== "admin_default") {
        throw new Error("completeSignupResolveJob: refused — no referrer is recorded for this member, so the sign-up link can only be the admin default resolved through Affiliate Manager.");
      }
      const resolvedFor = args.resolved_for_name || (args.resolved_kind === "inviter" ? (payload.referrer_name ?? "") : "the admin default");
      await setMeta(db, "signup_resolved_link", args.link);
      await setMeta(db, "signup_resolved_kind", args.resolved_kind);
      await setMeta(db, "signup_resolved_for", resolvedFor);
      await setMeta(db, "signup_resolved_at", new Date().toISOString());
      await setMeta(db, "signup_gap_reason", "");
      await setMeta(db, "signup_member_choice", "");
      await db
        .update(schema.syncJobs)
        .set({ status: "done", reason: null, updatedAt: new Date() })
        .where(eq(schema.syncJobs.id, args.jobId));
      await logHistory(
        db,
        "resolve",
        args.resolved_kind === "inviter"
          ? `Sign-up link resolved under ${resolvedFor || "your inviter"}'s thanks.io referral — held for the sign-up only; it is not shown or stored on the board.`
          : "Sign-up link resolved as the admin default (no inviter recorded for this member) — held for the sign-up only; it is not shown or stored on the board.",
      );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  reportSignupResolveGap: defineAction({
    description: "Signup-resolve GAP write-back (referral chain, ladder rung c): the resolving agent reports that the recorded inviter has no saved thanks.io link resolvable (or, with no referrer, that the admin default could not be resolved). The job rests failed with the real reason and the gap is recorded in meta so the board shows the honest-gap state: the inviter hasn't saved their link yet, and the member chooses — sign up un-referred, or wait. No link is stored, substituted, or invented by this action.",
    request: z.object({
      jobId: z.number().int().positive(),
      reason: z.string().trim().min(1).max(500),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const jobRows = await db.select().from(schema.syncJobs).where(eq(schema.syncJobs.id, args.jobId));
      const job = jobRows[0];
      if (!job || job.kind !== "signup_resolve") throw new Error("reportSignupResolveGap: signup resolve job not found");
      let payload: { has_referrer?: boolean; referrer_name?: string } = {};
      try { payload = JSON.parse(job.payload || "{}") as { has_referrer?: boolean; referrer_name?: string }; } catch { payload = {}; }
      await setMeta(db, "signup_gap_reason", args.reason);
      await setMeta(db, "signup_resolved_link", "");
      await db
        .update(schema.syncJobs)
        .set({ status: "failed", reason: args.reason, updatedAt: new Date() })
        .where(eq(schema.syncJobs.id, args.jobId));
      await logHistory(
        db,
        "resolve_gap",
        payload.has_referrer
          ? `Sign-up referral gap: ${payload.referrer_name || "the inviter"} hasn't saved a thanks.io link Muse can resolve (${args.reason}). Nothing was substituted — the member chooses: sign up un-referred, or wait.`
          : `Sign-up referral gap: the admin default link could not be resolved (${args.reason}). Nothing was substituted or invented.`,
      );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  chooseSignupFallback: defineAction({
    description: "The member's own choice in the signup honest-gap state (a referrer is recorded but their thanks.io link can't be resolved): \"unreferred\" — sign up without any referral, their call, recorded as their choice; or \"wait\" — hold the sign-up until the inviter saves their link, then resolve again. Only available while a gap is recorded; a later successful resolve (completeSignupResolveJob) clears the choice. This action supplies no link and substitutes nothing.",
    request: z.object({ choice: z.enum(["wait", "unreferred"]) }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const gap = await getMeta(db, "signup_gap_reason");
      if (gap === "") {
        throw new Error("There's no referral gap to decide on right now — your sign-up referral either resolved or hasn't been tried yet.");
      }
      const profile = await getProfile(db);
      await setMeta(db, "signup_member_choice", args.choice);
      await logHistory(
        db,
        "resolve_gap",
        args.choice === "unreferred"
          ? `You chose to sign up for thanks.io without a referral — ${profile.referrerName || "your inviter"} hasn't saved their link yet, and no one else's link was substituted.`
          : `You're waiting for ${profile.referrerName || "your inviter"} to save their thanks.io link — your sign-up stays on hold until it resolves under their referral.`,
      );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  recordCustomerSource: defineAction({
    description: "Add Customers chat write-back (Dave, 2026-12-03): the member's Muse records where the member's customers live (the source Muse set up and pulled — e.g. 'Google Sheets — Jobs 2026'), whether the member opted into automatic closed-deal pulls from that source, and the pull time. The board shows exactly this state; before any write-back it honestly shows 'not set up yet'. Automation itself lives with the member's Muse — this Space creates no schedule for it, and nothing auto-sends regardless of the opt-in.",
    request: z.object({
      source: z.string().trim().min(1).max(300),
      automation_enabled: z.boolean(),
      automation_source: z.string().trim().max(300).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await getSetup(db);
      const nowIso = new Date().toISOString();
      await db
        .update(schema.setup)
        .set({
          customerSource: args.source,
          automationEnabled: args.automation_enabled ? 1 : 0,
          automationSource: args.automation_enabled ? (args.automation_source || args.source) : "",
          lastCustomerPullAt: nowIso,
          updatedAt: Date.now(),
        })
        .where(eq(schema.setup.id, 1));
      await logHistory(
        db,
        "customer_source",
        `Customers live in ${args.source} — set up and pulled by your Muse.${args.automation_enabled ? ` Closed deals will be pulled automatically from ${args.automation_source || args.source} as they close; every send still waits for your two taps.` : " No automatic closed-deal pull — the list updates when you ask."}`,
      );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  setCampaignMessage: defineAction({
    description: "Picks a different drafted card message for a campaign from one of its recipients' drafts (a pick, not a form — messages come from drafts). Changing the message after a preview makes the preview stale: the campaign returns to draft and must be previewed again before the send tap can spend anything.",
    request: z.object({
      campaign_id: z.number().int().positive(),
      prospect_id: z.number().int().positive(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const pRows = await db.select().from(schema.prospects).where(eq(schema.prospects.id, args.prospect_id));
      const p = pRows[0];
      if (!p || !p.cardMessage) throw new Error("setCampaignMessage: that prospect has no drafted card message yet.");
      const cRows = await db.select().from(schema.campaigns).where(eq(schema.campaigns.id, args.campaign_id));
      const c = cRows[0];
      if (!c) throw new Error("setCampaignMessage: campaign not found");
      if (c.status === "sent") throw new Error("That campaign already sent — its message is part of the order's record.");
      const stale = c.status === "previewed";
      await db
        .update(schema.campaigns)
        .set({
          cardMessage: p.cardMessage,
          ...(stale
            ? { status: "draft", mailPreviewTotal: "", mailPreviewDetail: "", mailPreviewAt: "", mailProofUrls: "[]" }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.campaigns.id, c.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  previewCampaign: defineAction({
    description: "LEGACY prospect-campaign preview — RETIRED for new work (postal mail-to-prospects is retired per Dave's corrections; prospect outreach is DM + email). Refuses any campaign that has not already sent; customer mail previews live on the Send side (previewSendBatch). Kept only so historical campaign rows keep their shape.",
    request: z.object({ campaign_id: z.number().int().positive() }),
    response: z.object({ total: z.string(), proof_urls: z.array(z.string()) }),
    privileged: [ThanksPrivileged.thanksPreviewOrder],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const cRows = await db.select().from(schema.campaigns).where(eq(schema.campaigns.id, args.campaign_id));
      const c = cRows[0];
      if (!c) throw new Error("previewCampaign: campaign not found");
      // Affiliate Manager resolves (2026-12-03): this campaign carries
      // an offer_id only. Without a link supplied for this single use
      // via completeResolveJob, preview/send refuses honestly — there
      // is NO hardcoded fallback link anywhere in this Space.
      const resolvedQrLink = await resolvedLinkFor(db, c.offerId, c.id);
      if (!resolvedQrLink) {
        throw new Error(`No resolved link for offer "${c.offerId}" yet — Affiliate Manager supplies the link at the moment of use (queue a promotion resolve and let your Muse write it back). Nothing was previewed, charged, or sent.`);
      }
      // Mail-to-prospects is RETIRED (Dave, 2026-12-02): campaigns hold
      // prospect recipients, and no new preview may start on one. Customer
      // sends live on the Send side (send batches).
      if (c.status !== "sent") {
        throw new Error("Mailing prospects is retired — postal cards to prospects are retired; prospect outreach is DM + email through the Outreach Agent. To mail your own customers, use the Send side: a send batch previews and sends from there.");
      }
      if (c.status === "sent") throw new Error("That campaign already sent — preview a new campaign instead.");
      const format = mailFormat(c.mailFormat);
      const ids = JSON.parse(c.recipientIds || "[]") as number[];
      const all = await db.select().from(schema.prospects);
      const recipients = all
        .filter((p) => ids.includes(p.id))
        .map((p) => parseAddress(p.address, p.name))
        .filter((r) => r.address !== "");
      if (recipients.length === 0) throw new Error("This campaign has no recipients with a street address — nothing to preview.");
      let preview: { ok: boolean; total: string; proof_urls: string[]; detail: string; error: string };
      try {
        preview = await ctx.executePrivileged(ThanksPrivileged.thanksPreviewOrder, {
          format_id: c.mailFormat,
          type: format.type,
          recipients,
          message: c.cardMessage,
          qrcode_url: resolvedQrLink,
          campaign_id: c.id,
          image_template_id: 0,
          front_image_url: "",
          front_html_override: "",
        });
      } catch (e) {
        throw new Error(`thanks.io didn't preview this order: ${e instanceof Error ? e.message : "no reason came back."} Nothing was charged or sent.`);
      }
      if (!preview.ok) {
        const planNote = format.plan_note ? ` Note for this format: ${format.plan_note}` : "";
        throw new Error(`thanks.io didn't preview this order: ${preview.error || "no reason came back."}${planNote} Nothing was charged or sent.`);
      }
      await db
        .update(schema.campaigns)
        .set({
          status: "previewed",
          mailPreviewTotal: preview.total,
          mailPreviewDetail: preview.detail || `Previewed ${recipients.length} × ${format.label} via thanks.io preview-order.`,
          mailPreviewAt: new Date().toISOString(),
          mailProofUrls: JSON.stringify(preview.proof_urls),
          mailProvider: "thanks.io",
          failureReason: "",
          updatedAt: new Date(),
        })
        .where(eq(schema.campaigns.id, c.id));
      for (const p of all.filter((x) => ids.includes(x.id))) {
        if (p.stage === "approved") {
          await db.update(schema.prospects).set({ stage: "previewed", updatedAt: new Date() }).where(eq(schema.prospects.id, p.id));
        }
      }
      await logHistory(db, "preview", `Campaign #${c.id} previewed: ${recipients.length} × ${format.label}, exact total ${preview.total || "(no total in reply)"}. Nothing charged, nothing sent.`);
      ctx.invalidateQueries();
      return { total: preview.total, proof_urls: preview.proof_urls };
    },
  }),

  sendCampaign: defineAction({
    description: "LEGACY prospect-campaign send — RETIRED (postal mail-to-prospects is retired per Dave's corrections). Refuses any campaign that has not already sent; customer mail sends live on the Send side (sendSendBatch, the separate spend tap there).",
    request: z.object({ campaign_id: z.number().int().positive() }),
    response: z.object({ order_id: z.string(), order_status: z.string(), test_mode: z.boolean() }),
    privileged: [ThanksPrivileged.thanksSendOrder, ThanksPrivileged.thanksAccountInfo],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const cRows = await db.select().from(schema.campaigns).where(eq(schema.campaigns.id, args.campaign_id));
      const c = cRows[0];
      if (!c) throw new Error("sendCampaign: campaign not found");
      // Affiliate Manager resolves (2026-12-03): this campaign carries
      // an offer_id only. Without a link supplied for this single use
      // via completeResolveJob, preview/send refuses honestly — there
      // is NO hardcoded fallback link anywhere in this Space.
      const resolvedQrLink = await resolvedLinkFor(db, c.offerId, c.id);
      if (!resolvedQrLink) {
        throw new Error(`No resolved link for offer "${c.offerId}" yet — Affiliate Manager supplies the link at the moment of use (queue a promotion resolve and let your Muse write it back). Nothing was previewed, charged, or sent.`);
      }
      // Mail-to-prospects is RETIRED (Dave, 2026-12-02) — see previewCampaign.
      if (c.status !== "sent") {
        throw new Error("Mailing prospects is retired — postal cards to prospects are retired; prospect outreach is DM + email through the Outreach Agent. To mail your own customers, use the Send side: a send batch previews and sends from there.");
      }
      if (c.status === "sent") throw new Error("That campaign already sent — check its order read-back instead of sending again.");
      if (c.status !== "previewed" || !c.mailPreviewAt) {
        throw new Error("Preview first: tap “Preview — free, no charge” to get the proof + exact total from thanks.io — then this Send tap places the order against that total. Review and spend stay separate, on purpose.");
      }
      const format = mailFormat(c.mailFormat);
      const ids = JSON.parse(c.recipientIds || "[]") as number[];
      const all = await db.select().from(schema.prospects);
      const recipients = all
        .filter((p) => ids.includes(p.id))
        .map((p) => parseAddress(p.address, p.name))
        .filter((r) => r.address !== "");
      if (recipients.length === 0) throw new Error("This campaign has no recipients with a street address — nothing to send.");
      if (recipients.length !== c.recipientCount) {
        throw new Error("Something changed since this preview. Preview again — the send tap only ever spends the total you just saw.");
      }
      let order: { ok: boolean; order_id: string; status: string; charged: string; detail: string; error: string };
      try {
        order = await ctx.executePrivileged(ThanksPrivileged.thanksSendOrder, {
          format_id: c.mailFormat,
          type: format.type,
          recipients,
          message: c.cardMessage,
          qrcode_url: resolvedQrLink,
          campaign_id: c.id,
          image_template_id: 0,
          front_image_url: "",
          front_html_override: "",
        });
      } catch (e) {
        throw new Error(`thanks.io didn't place this order: ${e instanceof Error ? e.message : "no reason came back."} Check the account, then preview again and retry — never re-send blind.`);
      }
      if (!order.ok) {
        await db
          .update(schema.campaigns)
          .set({ failureReason: order.error, updatedAt: new Date() })
          .where(eq(schema.campaigns.id, c.id));
        throw new Error(`thanks.io didn't place this order: ${order.error || "no reason came back."} Nothing was charged by this tap beyond what thanks.io itself reports — check the account, then preview again and retry.`);
      }
      let testMode = false;
      try {
        const info = await ctx.executePrivileged(ThanksPrivileged.thanksAccountInfo, {});
        if (info.ok) testMode = info.test_mode;
      } catch {
        testMode = false;
      }
      await db
        .update(schema.campaigns)
        .set({
          status: "sent",
          mailOrderId: order.order_id,
          orderStatus: order.status,
          mailProvider: "thanks.io",
          failureReason: "",
          updatedAt: new Date(),
        })
        .where(eq(schema.campaigns.id, c.id));
      for (const p of all.filter((x) => ids.includes(x.id))) {
        await db.update(schema.prospects).set({ stage: "sent", updatedAt: new Date() }).where(eq(schema.prospects.id, p.id));
      }
      await logHistory(
        db,
        "send",
        testMode
          ? `Campaign #${c.id}: Order ${order.order_id} accepted in test mode and auto-cancelled — $0.00 charged, nothing mailed. Read back from thanks.io just now.`
          : `Campaign #${c.id}: order ${order.order_id} placed on your thanks.io account at the previewed total ${c.mailPreviewTotal}. Status read back: ${order.status || "received"}.`,
      );
      ctx.invalidateQueries();
      return { order_id: order.order_id, order_status: order.status, test_mode: testMode };
    },
  }),

  refreshTracking: defineAction({
    description: "Polls thanks.io order reads (list-orders / get-order — no webhooks) for every sent campaign AND every sent customer batch: status and QR scans per order, straight from the read-back. A scan is reported as a scan — never dressed up as a sale or a lead. The funnel updates from reads only.",
    request: z.object({}),
    response: z.object({ updated: z.number() }),
    privileged: [ThanksPrivileged.thanksOrderReads],
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const sent = await db.select().from(schema.campaigns).where(eq(schema.campaigns.status, "sent"));
      const withOrders = sent.filter((c) => c.mailOrderId !== "");
      const sentBatches = await db.select().from(schema.sendBatches).where(eq(schema.sendBatches.status, "sent"));
      if (withOrders.length === 0 && sentBatches.length === 0) return { updated: 0 };
      let updated = 0;
      const reads = await ctx.executePrivileged(ThanksPrivileged.thanksOrderReads, { order_ids: [] });
      if (reads.ok) {
        const byId = new Map(reads.orders.map((o) => [o.id, o]));
        for (const c of withOrders) {
          const o = byId.get(Number(c.mailOrderId));
          if (!o) continue;
          await db
            .update(schema.campaigns)
            .set({ orderStatus: o.status || c.orderStatus, scans: o.scans, updatedAt: new Date() })
            .where(eq(schema.campaigns.id, c.id));
          updated++;
        }
        for (const b of sentBatches) {
          const orders = parseBatchOrders(b.orderIds);
          if (orders.length === 0) continue;
          let scans = 0;
          let status = "";
          let touched = false;
          const next = orders.map((o) => {
            const read = byId.get(Number(o.order_id));
            if (!read) return o;
            touched = true;
            scans += read.scans;
            status = read.status || status;
            return { ...o, status: read.status || o.status };
          });
          if (!touched) continue;
          await db
            .update(schema.sendBatches)
            .set({ orderIds: JSON.stringify(next), scans, orderStatus: status || b.orderStatus, updatedAt: new Date() })
            .where(eq(schema.sendBatches.id, b.id));
          updated++;
        }
      }
      ctx.invalidateQueries();
      return { updated };
    },
  }),

  checkThanksConnection: defineAction({
    description: "Send setup step 1's read-back check (the “I've connected it” tap): re-reads the member's thanks.io account through the registered connector and stores the connection state (status, account name, plan, test mode). The raw key is never stored in this Space or returned. No P&R record, offers, or refCode is involved at any point in the Send setup.",
    request: z.object({}),
    response: z.object({
      connected: z.boolean(),
      account_name: z.string(),
      plan: z.string(),
      testing_mode: z.boolean(),
      credit_balance: z.string(),
      error: z.string(),
    }),
    privileged: [ThanksPrivileged.thanksAccountInfo],
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await getProfile(db);
      try {
        const info = await ctx.executePrivileged(ThanksPrivileged.thanksAccountInfo, {});
        if (info.ok) {
          await db
            .update(schema.profile)
            .set({
              thanksStatus: "connected",
              thanksAccountName: info.account_name,
              thanksPlan: info.plan,
              thanksTestingMode: info.test_mode ? 1 : 0,
              thanksError: "",
              updatedAt: new Date(),
            })
            .where(eq(schema.profile.id, 1));
          await logHistory(db, "setup", `Send setup step 1 checked: thanks.io connected${info.account_name ? ` — ${info.account_name}` : ""}, plan ${info.plan || "—"}${info.test_mode ? ", test mode ON" : ""}.`);
          ctx.invalidateQueries();
          return {
            connected: true,
            account_name: info.account_name,
            plan: info.plan,
            testing_mode: info.test_mode,
            credit_balance: info.credit_balance,
            error: "",
          };
        }
        await db
          .update(schema.profile)
          .set({ thanksError: info.error, updatedAt: new Date() })
          .where(eq(schema.profile.id, 1));
        ctx.invalidateQueries();
        return { connected: false, account_name: "", plan: "", testing_mode: false, credit_balance: "", error: info.error };
      } catch (e) {
        const msg = e instanceof Error ? e.message : "thanks.io could not be read.";
        ctx.invalidateQueries();
        return { connected: false, account_name: "", plan: "", testing_mode: false, credit_balance: "", error: msg };
      }
    },
  }),

  saveCardPick: defineAction({
    description: "Send setup step 3's save — PICKS, not a form: the mail format (validated against the MAIL_FORMATS catalog, becomes the member's default format), the optional member-owned QR pick (none | website | review) and the member's own link for it. The QR target is NEVER an offer link and never comes from the P&R record — it is the member's own link for their own cards, or no QR at all (the default).",
    request: z.object({
      mail_format: z.enum(MAIL_FORMAT_IDS),
      qr_pick: z.enum(["none", "website", "review"]),
      qr_link: z.string().trim().max(2000).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await getProfile(db);
      if (args.qr_pick !== "none" && !/^https?:\/\/\S+$/i.test(args.qr_link)) {
        throw new Error("That QR pick needs your link — paste the full address (starting https://) for your website or your Google review page, or pick “No QR”.");
      }
      await db
        .update(schema.profile)
        .set({
          defaultMailFormat: args.mail_format,
          qrPick: args.qr_pick,
          qrLink: args.qr_pick === "none" ? "" : args.qr_link,
          updatedAt: new Date(),
        })
        .where(eq(schema.profile.id, 1));
      await getSetup(db);
      await db
        .update(schema.setup)
        .set({ formatPicked: 1, updatedAt: Date.now() })
        .where(eq(schema.setup.id, 1));
      await logHistory(
        db,
        "setup",
        `Send setup step 3 saved: ${mailFormatLabel(args.mail_format)} · QR: ${args.qr_pick === "none" ? "none" : args.qr_pick === "website" ? "their website" : "their Google review link"}.`,
      );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  saveBrand: defineAction({
    description: "Saves the member's brand ONCE as structured fields on their profile: business name, website (Studio pulls the logo and colours from it), and the sign-off name their thank-you notes sign with. The “Our brand” Studio chip and the note sign-offs then use the saved brand automatically — no re-pasting the website every time. The save is READ BACK from the profile row and the read-back values are what the response returns, so the board's “Verified saved” line shows what actually landed, never what was typed.",
    request: z.object({
      business_name: z.string().trim().min(1).max(120),
      website: z.string().trim().max(2000),
      signoff_name: z.string().trim().max(120).default(""),
    }),
    response: z.object({
      business_name: z.string(),
      website: z.string(),
      signoff_name: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await getProfile(db);
      if (!/^https?:\/\/\S+$/i.test(args.website)) {
        throw new Error("Your brand needs your website — paste its full address (starting https://) so Studio can pull your logo and colours from it.");
      }
      await db
        .update(schema.profile)
        .set({
          brandName: args.business_name,
          brandWebsite: args.website,
          brandSignoff: args.signoff_name,
          updatedAt: new Date(),
        })
        .where(eq(schema.profile.id, 1));
      // Read-back proof (the Nov 23 Content Engine lesson): re-read the
      // row and return what is actually stored — the board shows these
      // exact values under "Verified saved".
      const saved = await getProfile(db);
      if (saved.brandName !== args.business_name || saved.brandWebsite !== args.website || saved.brandSignoff !== args.signoff_name) {
        throw new Error("The brand didn't save cleanly — nothing was changed. Try saving again.");
      }
      await logHistory(
        db,
        "setup",
        `Brand saved: ${saved.brandName} · ${saved.brandWebsite}${saved.brandSignoff ? ` · signs as “${saved.brandSignoff}”` : ""}. The “Our brand” art pick and note sign-offs use it from here on.`,
      );
      ctx.invalidateQueries();
      return {
        business_name: saved.brandName,
        website: saved.brandWebsite,
        signoff_name: saved.brandSignoff,
      };
    },
  }),

  setArtPublishOptIn: defineAction({
    description: "The member's explicit opt-in (or opt-out) for public publishing of new-home card paintings: thanks.io can only fetch a card front from a public address, so a QA-passed painting is posted to a public here.now page (about 24 hours; anyone with the address can view it) and thanks.io downloads and keeps its own copy. OFF by default — with it off, paintings wait stored in the Space, unpublished, and the executor lane never publishes. Turning it on lets the executor carry waiting paintings through on its next cycle.",
    request: z.object({ enabled: z.boolean() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await getProfile(db);
      await db
        .update(schema.profile)
        .set({ artPublishOptIn: args.enabled ? 1 : 0, updatedAt: new Date() })
        .where(eq(schema.profile.id, 1));
      await logHistory(
        db,
        "setup",
        args.enabled
          ? "Public publishing for new-home paintings turned ON: a QA-passed painting may be posted to a public here.now page (about 24 hours) so thanks.io can fetch it as the card front; thanks.io keeps its own copy."
          : "Public publishing for new-home paintings turned OFF: paintings wait, stored in this Space, and nothing is published.",
      );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  startCustomerImport: defineAction({
    description: "Add Customers (Dave calls this step 3; it is Step 2 in this UI — 1 connect, 2 customers, 3 card, 4 notes) — connects the member's OWN customers. PRIMARY route is pull = a CHAT with the member's Muse: Muse asks where their customers are (Google Sheets, a CRM, invoicing/job system, a file), sets that source up himself, pulls the customers in, then asks whether closed deals should be pulled automatically from then on; both answers land via recordCustomerSource. upload (a CSV/TSV file's text + filename) and paste (a rough pasted list) stay as fallbacks. Creates the import job and in the SAME call dispatches the task (expectsAction saveCustomers). Instant dispatch is primary; the executor backstop re-dispatches stuck jobs. Customers are NEVER typed one by one anywhere in this Space. Nothing ever auto-sends — two-tap gates are unchanged.",
    request: z.object({
      kind: z.enum(["upload", "paste", "pull"]),
      content: z.string().max(60000).default(""),
      filename: z.string().trim().max(200).default(""),
    }),
    response: z.object({ job_id: z.number(), dispatched: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (args.kind !== "pull" && args.content.trim().length < 3) {
        throw new Error(args.kind === "upload" ? "That file came through empty — pick the CSV again." : "Paste the list first — names and addresses in any rough shape is fine.");
      }
      const sourceLabel =
        args.kind === "upload" ? args.filename || "Uploaded file" : args.kind === "paste" ? "Pasted list" : "Pulled by your Muse";
      const inserted = await db
        .insert(schema.importJobs)
        .values({
          kind: args.kind,
          sourceLabel,
          payload: args.kind === "pull" ? "" : args.content,
          status: "running",
          attempts: 1,
        })
        .returning({ id: schema.importJobs.id });
      const jobRow = inserted[0];
      if (!jobRow) throw new Error("startCustomerImport: insert returned no rows");
      const job = (await db.select().from(schema.importJobs).where(eq(schema.importJobs.id, jobRow.id)))[0]!;
      await logHistory(
        db,
        "import",
        `Customer import #${job.id} started (${args.kind === "pull" ? "your Muse is pulling your list" : args.kind === "upload" ? `file: ${sourceLabel}` : "pasted list"}) — dispatched to your Muse in the same tap to clean and save it.`,
      );
      const dispatched = await dispatchImport(ctx, job);
      ctx.invalidateQueries();
      return { job_id: job.id, dispatched };
    },
  }),

  saveCustomers: defineAction({
    description: "Customer-import write-back: stores the member's OWN customers from one import job. Dedupes on normalized name + city against the WHOLE customers table (a duplicate adds zero rows — a customer already on the list is never re-added). A customer with a street address lands ready; without one they land missing_address — listed, and left out of sends, never looked up for pay. Extra source details ride along as the customer's facts string (what the notes draft from). An optional home_photo_url carries a REAL photo of the customer's home (on file / uploaded / pulled with the list, e.g. the listing photo) — the new-home art route renders from it; on a duplicate row a newly supplied photo is attached to the existing customer rather than dropped. Closes the import job as done.",
    request: z.object({
      job_id: z.number().int().positive(),
      customers: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(200),
            address: z.string().trim().max(300).default(""),
            city: z.string().trim().max(120).default(""),
            state: z.string().trim().max(60).default(""),
            zip: z.string().trim().max(20).default(""),
            facts: z.string().trim().max(600).default(""),
            home_photo_url: z.string().trim().max(2000).default(""),
          }),
        )
        .max(500),
    }),
    response: z.object({ saved: z.number(), skipped_duplicates: z.number(), missing_address: z.number(), photos_attached: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const jobRows = await db.select().from(schema.importJobs).where(eq(schema.importJobs.id, args.job_id));
      const job = jobRows[0];
      const existing = await db.select().from(schema.customers);
      const seen = new Set(existing.map((c) => normalizeKey(c.name, c.city)));
      const byKey = new Map(existing.map((c) => [normalizeKey(c.name, c.city), c] as const));
      let saved = 0;
      let skipped = 0;
      let missing = 0;
      let photosAttached = 0;
      for (const c of args.customers) {
        const key = normalizeKey(c.name, c.city);
        if (seen.has(key)) {
          skipped++;
          // A duplicate carrying a home photo the stored row lacks:
          // attach the photo (the row itself is never re-added).
          const prior = byKey.get(key);
          if (prior && c.home_photo_url && !prior.homePhotoUrl) {
            await db
              .update(schema.customers)
              .set({ homePhotoUrl: c.home_photo_url, updatedAt: new Date() })
              .where(eq(schema.customers.id, prior.id));
            photosAttached++;
          }
          continue;
        }
        seen.add(key);
        const status = c.address.trim() ? "ready" : "missing_address";
        if (status === "missing_address") missing++;
        await db.insert(schema.customers).values({
          name: c.name,
          address: c.address,
          city: c.city,
          state: c.state,
          zip: c.zip,
          sourceLabel: job?.sourceLabel ?? "",
          facts: c.facts,
          homePhotoUrl: c.home_photo_url,
          status,
        });
        saved++;
      }
      if (job) {
        await db
          .update(schema.importJobs)
          .set({ status: "done", reason: null, updatedAt: new Date() })
          .where(eq(schema.importJobs.id, job.id));
      }
      await logHistory(
        db,
        "import",
        `Import #${args.job_id} landed: ${saved} customer${saved === 1 ? "" : "s"} saved${skipped ? `, ${skipped} duplicate${skipped === 1 ? "" : "s"} skipped` : ""}${missing ? `, ${missing} missing a street address (left out of sends)` : ""}${photosAttached ? `, ${photosAttached} home photo${photosAttached === 1 ? "" : "s"} attached to existing customers` : ""}.`,
      );
      ctx.invalidateQueries();
      return { saved, skipped_duplicates: skipped, missing_address: missing, photos_attached: photosAttached };
    },
  }),

  reportImportFailed: defineAction({
    description: "Customer-import write-back for an honest failure: the job rests as Failed with the real reason, visible on the Send setup and in the kept history. Nothing is invented to fill the list.",
    request: z.object({
      job_id: z.number().int().positive(),
      reason: z.string().trim().min(1).max(500),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.importJobs)
        .set({ status: "failed", reason: args.reason, updatedAt: new Date() })
        .where(eq(schema.importJobs.id, args.job_id));
      await logHistory(db, "import_failed", `Customer import #${args.job_id} failed: ${args.reason}`);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  draftCustomerNotes: defineAction({
    description: "Send setup step 4 — “Write my thank-yous”: drafts a personal note (under 40 words, handwritten voice) for every ready, not-skipped customer who doesn't have one yet, from that customer's stored facts ONLY (structured inference). A customer with no facts gets the warm generic line, written in code — never a fake detail. When the member has saved a brand (saveBrand), its sign-off name signs every note, applied in code after drafting. Drafts land on the customers for review; the member skips anyone with one tap. Nothing is previewed or sent by this action.",
    request: z.object({}),
    response: z.object({ drafted: z.number(), generic: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      void args;
      const profile = await getProfile(db);
      // The saved brand's sign-off name signs every note (saveBrand) —
      // applied IN CODE after drafting, so it lands whether or not the
      // drafting pass remembered it. No saved sign-off = the plain
      // sign-off behaviour from before, unchanged.
      const signoff = profile.brandSignoff.trim();
      const withSignoff = (note: string): string =>
        signoff === "" || note.includes(signoff) ? note : `${note}\n— ${signoff}`;
      const all = await db.select().from(schema.customers).orderBy(asc(schema.customers.id));
      const targets = all.filter(
        (c) => c.status === "ready" && c.skipped === 0 && c.note.trim() === "",
      );
      if (targets.length === 0) return { drafted: 0, generic: 0 };
      const withFacts = targets.filter((c) => c.facts.trim() !== "");
      const noFacts = targets.filter((c) => c.facts.trim() === "");
      const notesById = new Map<number, string>();
      for (const c of noFacts) notesById.set(c.id, withSignoff(GENERIC_NOTE));
      if (withFacts.length > 0) {
        const noteSchema = z.object({
          notes: z.array(z.object({ name: z.string(), note: z.string() })),
        });
        const list = withFacts
          .map((c) => `- ${c.name}: facts on file — ${c.facts}`)
          .join("\n");
        const result = await ctx.inference.complete(
          [
            "Write a personal thank-you note for each of the member's own customers below. The member is the sender — a local business thanking people who already bought from them. Handwritten voice, warm and plain, under 40 words each.",
            "",
            signoff
              ? `HARD RULES: use ONLY the facts given for that customer — never invent a job, a purchase, a date, or a detail. Address the customer by their first name where natural. No promises, no offers, no links, no marketing language. Sign off with "— ${signoff}" — that is the member's saved sign-off name, use it exactly.`
              : "HARD RULES: use ONLY the facts given for that customer — never invent a job, a purchase, a date, or a detail. Address the customer by their first name where natural. No promises, no offers, no links, no marketing language. Sign off plainly, e.g. '— thank you again' with no invented name.",
            "",
            "CUSTOMERS:",
            list,
          ].join("\n"),
          { schema: noteSchema },
        );
        for (const c of withFacts) {
          const found = result.notes.find((n) => n.name.trim().toLowerCase() === c.name.trim().toLowerCase());
          const first = c.name.split(/\s+/)[0] ?? "there";
          notesById.set(
            c.id,
            withSignoff(
              (found?.note ?? `Hi ${first} — ${GENERIC_NOTE.charAt(0).toLowerCase()}${GENERIC_NOTE.slice(1)}`)
                .replace(/^["']|["']$/g, "")
                .trim()
                .slice(0, 400),
            ),
          );
        }
      }
      for (const c of targets) {
        const note = notesById.get(c.id);
        if (!note) continue;
        await db
          .update(schema.customers)
          .set({ note, updatedAt: new Date() })
          .where(eq(schema.customers.id, c.id));
      }
      await logHistory(
        db,
        "notes",
        `Thank-you notes drafted for ${targets.length} customer${targets.length === 1 ? "" : "s"}${noFacts.length ? ` (${noFacts.length} with no facts on file got the warm generic line)` : ""}. Waiting for review — nothing previewed or sent.`,
      );
      ctx.invalidateQueries();
      return { drafted: targets.length, generic: noFacts.length };
    },
  }),

  setCustomerSkipped: defineAction({
    description: "The one-tap skip on a customer (and the tap back to include them): skipped customers stay on the list with their note, but are left out of send batches. Works before and after notes are drafted.",
    request: z.object({
      customer_id: z.number().int().positive(),
      skipped: z.boolean(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.customers).where(eq(schema.customers.id, args.customer_id));
      const c = rows[0];
      if (!c) throw new Error("setCustomerSkipped: customer not found");
      await db
        .update(schema.customers)
        .set({ skipped: args.skipped ? 1 : 0, updatedAt: new Date() })
        .where(eq(schema.customers.id, c.id));
      await logHistory(db, "customer", `${c.name} ${args.skipped ? "skipped — left out of the next batch" : "back in — included in the next batch"}.`);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  createSendBatch: defineAction({
    description: "Starts a Send-side batch from the member's own customers. With no explicit picks, the batch is every ready customer who has a drafted note, is not skipped, and has never been sent a thank-you (a customer is never auto-sent twice — a re-send is a fresh batch the member starts). The batch snapshots the member's card pick: format + their optional member-owned QR target (none / their website / their review link) + their art pick (the saved Studio template when the art route is Studio; per-customer new-home / street-view artworks override it per card at preview/send). Missing-address, skipped, note-less, and already-sent customers are left out and named in the result.",
    request: z.object({
      customer_ids: z.array(z.number().int().positive()).max(100).optional(),
      mail_format: z.enum(MAIL_FORMAT_IDS).optional(),
    }),
    response: z.object({
      batch_id: z.number(),
      recipient_count: z.number(),
      left_out: z.array(z.string()),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getProfile(db);
      const format = args.mail_format ?? (profile.defaultMailFormat as MailFormatId);
      const all = await db.select().from(schema.customers).orderBy(asc(schema.customers.id));
      const pool = args.customer_ids && args.customer_ids.length > 0
        ? all.filter((c) => args.customer_ids!.includes(c.id))
        : all;
      const eligible = pool.filter(
        (c) => c.status === "ready" && c.skipped === 0 && c.note.trim() !== "" && c.sentOrderId === "",
      );
      const leftOut = pool
        .filter((c) => !eligible.includes(c))
        .map((c) =>
          c.status !== "ready"
            ? `${c.name} (no street address)`
            : c.sentOrderId !== ""
              ? `${c.name} (already sent — a re-send is a fresh batch you start)`
              : c.skipped === 1
                ? `${c.name} (skipped)`
                : `${c.name} (no note drafted yet)`,
        );
      if (eligible.length === 0) {
        throw new Error("No one is ready for a batch yet — a customer needs a street address, a drafted note, and no skip. Write the thank-yous first (step 4), then start the batch.");
      }
      const qrUrl = profile.qrPick === "none" ? "" : profile.qrLink;
      // Art snapshot: the member's current pick. Studio art rides as the
      // batch's image_template_id; per-customer home/street-view art is
      // resolved per card at preview/send (and fingerprinted there).
      const setupRow = await getSetup(db);
      let artRoute = "simple";
      let imageTemplateId = 0;
      if (setupRow.artRoute === "studio" && setupRow.artworkId > 0) {
        const artRows = await db.select().from(schema.artworks).where(eq(schema.artworks.id, setupRow.artworkId));
        const art = artRows[0];
        if (art && art.status === "ready" && art.imageTemplateId > 0) {
          artRoute = "studio";
          imageTemplateId = art.imageTemplateId;
        }
      }
      const name = `${mailFormatLabel(format)} thank-yous to ${eligible.length} customer${eligible.length === 1 ? "" : "s"}`;
      const inserted = await db
        .insert(schema.sendBatches)
        .values({
          name,
          mailFormat: format,
          qrPick: profile.qrPick,
          qrUrl,
          artRoute,
          imageTemplateId,
          customerIds: JSON.stringify(eligible.map((c) => c.id)),
          recipientCount: eligible.length,
          status: "draft",
        })
        .returning({ id: schema.sendBatches.id });
      const batch = inserted[0];
      if (!batch) throw new Error("createSendBatch: insert returned no rows");
      await logHistory(db, "batch", `Send batch #${batch.id} started: ${name}${leftOut.length ? `. Left out: ${leftOut.join("; ")}` : ""}. Nothing previewed or sent yet.`);
      ctx.invalidateQueries();
      return { batch_id: batch.id, recipient_count: eligible.length, left_out: leftOut };
    },
  }),

  previewSendBatch: defineAction({
    description: "Send-side TAP 1 — the REVIEW tap. Previews the batch on the member's own thanks.io account: one preview-order per customer (each card carries that customer's own note, the batch's member-owned QR target or no QR, and that customer's front: their ready new-home render template, else their street-view front, else the batch's Studio template, else the simple front), proof images collected, and the batch's EXACT total = the sum of the preview-order totals — the only total ever quoted for a batch. No charge, nothing sent. Stores the preview + a fingerprint of everything the send will spend against (recipients, notes, format, QR, ART); any change after this makes the preview stale.",
    request: z.object({ batch_id: z.number().int().positive() }),
    response: z.object({ total: z.string(), proof_urls: z.array(z.string()) }),
    privileged: [ThanksPrivileged.thanksPreviewOrder],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const bRows = await db.select().from(schema.sendBatches).where(eq(schema.sendBatches.id, args.batch_id));
      const b = bRows[0];
      if (!b) throw new Error("previewSendBatch: batch not found");
      if (b.status === "sent") throw new Error("That batch already sent — start a fresh batch to send more.");
      const format = mailFormat(b.mailFormat);
      const ids = JSON.parse(b.customerIds || "[]") as number[];
      const all = await db.select().from(schema.customers);
      const rows = all.filter((c) => ids.includes(c.id));
      if (rows.length === 0) throw new Error("This batch has no customers left in it — start a fresh batch.");
      const readyArt = (await db.select().from(schema.artworks)).filter((a) => a.status === "ready");
      let totalCents = 0;
      const proofs: string[] = [];
      for (const c of rows) {
        const front = resolveFront(c.id, readyArt, b.imageTemplateId);
        let preview: { ok: boolean; total: string; proof_urls: string[]; detail: string; error: string };
        try {
          preview = await ctx.executePrivileged(ThanksPrivileged.thanksPreviewOrder, {
            format_id: b.mailFormat,
            type: format.type,
            recipients: [{
              name: c.name,
              address: c.address,
              city: c.city,
              province: c.state,
              postal_code: c.zip,
              country: "US",
              absentee_address: "",
              absentee_city: "",
              absentee_province: "",
              absentee_postal_code: "",
            }],
            message: c.note,
            qrcode_url: b.qrUrl,
            campaign_id: b.id,
            ...front,
          });
        } catch (e) {
          throw new Error(`thanks.io didn't preview ${c.name}'s card: ${e instanceof Error ? e.message : "no reason came back."} Nothing was charged or sent.`);
        }
        if (!preview.ok) {
          const planNote = format.plan_note ? ` Note for this format: ${format.plan_note}` : "";
          throw new Error(`thanks.io didn't preview ${c.name}'s card: ${preview.error || "no reason came back."}${planNote} Nothing was charged or sent.`);
        }
        const cents = moneyToCents(preview.total);
        if (cents === null) {
          throw new Error(`thanks.io's preview for ${c.name} came back without a total — no total, no quote. Nothing was charged or sent.`);
        }
        totalCents += cents;
        for (const u of preview.proof_urls) {
          if (proofs.length < 12 && !proofs.includes(u)) proofs.push(u);
        }
      }
      const total = centsToMoney(totalCents);
      const fingerprint = batchFingerprint(b.mailFormat, b.qrUrl, rows, artSignature(rows, readyArt, b.imageTemplateId));
      await db
        .update(schema.sendBatches)
        .set({
          status: "previewed",
          previewTotal: total,
          previewDetail: `Previewed ${rows.length} × ${format.label} via thanks.io preview-order (one preview per customer — each card carries its own note).`,
          previewAt: new Date().toISOString(),
          proofUrls: JSON.stringify(proofs),
          previewFingerprint: fingerprint,
          failureReason: "",
          updatedAt: new Date(),
        })
        .where(eq(schema.sendBatches.id, b.id));
      await logHistory(db, "preview", `Send batch #${b.id} previewed: ${rows.length} × ${format.label}, exact total ${total}. Nothing charged, nothing sent.`);
      ctx.invalidateQueries();
      return { total, proof_urls: proofs };
    },
  }),

  sendSendBatch: defineAction({
    description: "Send-side TAP 2 — the SPEND tap, a separate tap from preview, never the same tap. Requires a fresh preview: the batch's fingerprint (recipients, their notes, format, QR target, and the resolved ART per card) must still match the preview, or the send refuses with the stale-preview line — an art change after preview forces a re-preview. Places one order per customer on the member's own thanks.io account (their own note and their own front on each card, metadata carrying the batch ID), reads every order back, and marks each customer Sent with their order ID — a customer is never auto-sent twice. In test mode every order auto-cancels and the read-back says so plainly.",
    request: z.object({ batch_id: z.number().int().positive() }),
    response: z.object({
      orders: z.array(z.object({ customer_id: z.number(), order_id: z.string(), status: z.string() })),
      test_mode: z.boolean(),
    }),
    privileged: [ThanksPrivileged.thanksSendOrder, ThanksPrivileged.thanksAccountInfo],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const bRows = await db.select().from(schema.sendBatches).where(eq(schema.sendBatches.id, args.batch_id));
      const b = bRows[0];
      if (!b) throw new Error("sendSendBatch: batch not found");
      if (b.status === "sent") throw new Error("That batch already sent — check its order read-backs instead of sending again.");
      if (b.status !== "previewed" || !b.previewAt) {
        throw new Error("Preview first: tap “Preview — free, no charge” to get the proofs + exact total from thanks.io — then this Send tap places the orders against that total. Review and spend stay separate, on purpose.");
      }
      const format = mailFormat(b.mailFormat);
      const ids = JSON.parse(b.customerIds || "[]") as number[];
      const all = await db.select().from(schema.customers);
      const rows = all.filter((c) => ids.includes(c.id));
      const readyArt = (await db.select().from(schema.artworks)).filter((a) => a.status === "ready");
      if (rows.length !== b.recipientCount || batchFingerprint(b.mailFormat, b.qrUrl, rows, artSignature(rows, readyArt, b.imageTemplateId)) !== b.previewFingerprint) {
        throw new Error("Something changed since this preview. Preview again — the send tap only ever spends the total you just saw.");
      }
      const orders: BatchOrder[] = [];
      for (const c of rows) {
        const front = resolveFront(c.id, readyArt, b.imageTemplateId);
        let order: { ok: boolean; order_id: string; status: string; charged: string; detail: string; error: string };
        try {
          order = await ctx.executePrivileged(ThanksPrivileged.thanksSendOrder, {
            format_id: b.mailFormat,
            type: format.type,
            recipients: [{
              name: c.name,
              address: c.address,
              city: c.city,
              province: c.state,
              postal_code: c.zip,
              country: "US",
              absentee_address: "",
              absentee_city: "",
              absentee_province: "",
              absentee_postal_code: "",
            }],
            message: c.note,
            qrcode_url: b.qrUrl,
            campaign_id: b.id,
            ...front,
          });
        } catch (e) {
          order = { ok: false, order_id: "", status: "", charged: "", detail: "", error: e instanceof Error ? e.message : "no reason came back." };
        }
        if (!order.ok) {
          await db
            .update(schema.sendBatches)
            .set({
              failureReason: `${c.name}'s order didn't go through: ${order.error || "no reason came back."} ${orders.length} order${orders.length === 1 ? "" : "s"} already placed in this batch stand as sent — preview again to retry the rest.`,
              orderIds: JSON.stringify(orders),
              updatedAt: new Date(),
            })
            .where(eq(schema.sendBatches.id, b.id));
          throw new Error(`thanks.io didn't place ${c.name}'s order: ${order.error || "no reason came back."} Orders already placed in this batch stand as sent; preview again and retry the rest — never re-send blind.`);
        }
        orders.push({ customer_id: c.id, order_id: order.order_id, status: order.status, charged: order.charged });
        await db
          .update(schema.customers)
          .set({ sentOrderId: order.order_id, sentAt: new Date().toISOString(), updatedAt: new Date() })
          .where(eq(schema.customers.id, c.id));
      }
      let testMode = false;
      try {
        const info = await ctx.executePrivileged(ThanksPrivileged.thanksAccountInfo, {});
        if (info.ok) testMode = info.test_mode;
      } catch {
        testMode = false;
      }
      const statuses = [...new Set(orders.map((o) => o.status).filter(Boolean))];
      await db
        .update(schema.sendBatches)
        .set({
          status: "sent",
          orderIds: JSON.stringify(orders),
          orderStatus: statuses.join(", "),
          failureReason: "",
          updatedAt: new Date(),
        })
        .where(eq(schema.sendBatches.id, b.id));
      await getSetup(db);
      await db
        .update(schema.setup)
        .set({ firstSendDone: 1, updatedAt: Date.now() })
        .where(eq(schema.setup.id, 1));
      for (const o of orders) {
        const c = rows.find((r) => r.id === o.customer_id);
        await logHistory(
          db,
          "send",
          testMode
            ? `Send batch #${b.id} — ${c?.name ?? "customer"}: Order ${o.order_id} accepted in test mode and auto-cancelled — $0.00 charged, nothing mailed. Read back from thanks.io just now.`
            : `Send batch #${b.id} — ${c?.name ?? "customer"}: order ${o.order_id} placed on your thanks.io account. Status read back: ${o.status || "received"}.`,
        );
      }
      ctx.invalidateQueries();
      return {
        orders: orders.map((o) => ({ customer_id: o.customer_id, order_id: o.order_id, status: o.status })),
        test_mode: testMode,
      };
    },
  }),

  startStudioDesign: defineAction({
    description: "Art route 1 — ThanksAI Studio. Starts ONE Studio design from the member's one describe line and/or a starter style chip (Warm & friendly / Clean & modern / Holiday / Our brand — the brand chip passes their website_url + use_account_branding; the website comes from the tap when given, otherwise from the member's SAVED brand automatically). Designing is FREE and never sends anything. The create call returns in seconds with the design id; the drawing itself takes 1–3 minutes in the background — the artwork rests as Drawing and is polled by refreshStudioDesign (the in-Space status read) and by the executor backstop. Never blocks a tap.",
    request: z.object({
      prompt: z.string().trim().max(500).default(""),
      chip: z.enum(["", "warm", "clean", "holiday", "brand"]).default(""),
      website_url: z.string().trim().max(2000).default(""),
    }),
    response: z.object({ artwork_id: z.number(), design_id: z.number(), status: z.string() }),
    privileged: [ThanksPrivileged.thanksStudioCreate],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const chip = STUDIO_CHIPS.find((c) => c.id === args.chip);
      if (!chip && !args.prompt) {
        throw new Error("Describe your card in one line — or pick a starter style. One line is enough.");
      }
      const profile = await getProfile(db);
      // The "Our brand" chip uses the SAVED brand website automatically
      // (saveBrand) — a website passed with this tap still wins, but the
      // member never has to re-paste it.
      const brandWebsite = args.website_url || profile.brandWebsite;
      if (args.chip === "brand" && !/^https?:\/\/\S+$/i.test(brandWebsite)) {
        throw new Error("The “Our brand” pick needs your website — save your brand above (business name + website), or paste its full address (starting https://) here, so Studio can pull your logo and colours from it.");
      }
      const mailerType = STUDIO_MAILER_TYPE[profile.defaultMailFormat] ?? "";
      // thanks.io saves a LETTER design as a message only — it never
      // produces an image template, so a letter Studio design could never
      // front a card. Refuse up front instead of drawing a dead end.
      if (mailerType === "letter" || mailerType === "windowlessletter") {
        throw new Error("Studio fronts are drawn for postcards, notecards and gift cards — thanks.io saves a letter design as a written message only, never as a card front, so there's nothing to put on a card. Pick a postcard, notecard or gift card format in step 3 and the Studio opens up.");
      }
      const prompt = [chip?.prompt, args.prompt].filter(Boolean).join(" ");
      let created: { ok: boolean; design_id: number; status: string; error: string };
      try {
        created = await ctx.executePrivileged(ThanksPrivileged.thanksStudioCreate, {
          prompt,
          name: `Thank-you front — ${chip ? chip.label : "custom"}`,
          mailer_type: mailerType,
          website_url: args.chip === "brand" ? brandWebsite : "",
          use_account_branding: args.chip === "brand",
        });
      } catch (e) {
        throw new Error(`thanks.io's Studio didn't start the design: ${e instanceof Error ? e.message : "no reason came back."} Designing is free and nothing was sent — try again.`);
      }
      if (!created.ok) {
        throw new Error(`thanks.io's Studio didn't start the design: ${created.error || "no reason came back."} Designing is free and nothing was sent — try again.`);
      }
      const now = Date.now();
      const inserted = await db
        .insert(schema.artworks)
        .values({
          customerId: 0,
          route: "studio",
          status: "drawing",
          prompt,
          style: args.chip,
          designId: created.design_id,
          designStatus: created.status || "drawing",
          mailerType,
          attempts: 1,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: schema.artworks.id });
      const art = inserted[0];
      if (!art) throw new Error("startStudioDesign: insert returned no rows");
      await logHistory(db, "art", `Studio design #${created.design_id} started (“${prompt.slice(0, 120)}”) — drawing in the background, free, nothing sent.`);
      ctx.invalidateQueries();
      return { artwork_id: art.id, design_id: created.design_id, status: "drawing" };
    },
  }),

  refreshStudioDesign: defineAction({
    description: "The in-Space Studio status read: polls get-studio-design once for a Drawing artwork and stores what thanks.io reports (status, the drawn front's preview URL when it lands, or the failure reason). The UI calls it while a design draws — it never blocks and never sends anything. Also used by the executor backstop for stuck designs.",
    request: z.object({ artwork_id: z.number().int().positive() }),
    response: z.object({ status: z.string(), design_status: z.string(), preview_url: z.string() }),
    privileged: [ThanksPrivileged.thanksStudioGet],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.artworks).where(eq(schema.artworks.id, args.artwork_id));
      const a = rows[0];
      if (!a) throw new Error("refreshStudioDesign: artwork not found");
      if (a.route !== "studio" || a.designId <= 0) throw new Error("That artwork isn't a Studio design.");
      if (a.status === "ready" || a.status === "failed") {
        return { status: a.status, design_status: a.designStatus, preview_url: a.previewUrl };
      }
      let got: { ok: boolean; status: string; preview_url: string; failure_reason: string; error: string };
      try {
        got = await ctx.executePrivileged(ThanksPrivileged.thanksStudioGet, { design_id: a.designId });
      } catch (e) {
        throw new Error(`thanks.io didn't answer the design check: ${e instanceof Error ? e.message : "no reason came back."}`);
      }
      if (!got.ok) throw new Error(`thanks.io didn't answer the design check: ${got.error || "no reason came back."}`);
      const raw = (got.status || "").toLowerCase();
      const done = raw.includes("complete") || raw.includes("ready") || raw.includes("done") || raw.includes("finished");
      const failed = raw.includes("fail") || raw.includes("error");
      const now = Date.now();
      if (failed) {
        await db
          .update(schema.artworks)
          .set({ status: "failed", designStatus: got.status, failureReason: got.failure_reason || "thanks.io's Studio reported the design failed.", updatedAt: now })
          .where(eq(schema.artworks.id, a.id));
        await logHistory(db, "art_failed", `Studio design #${a.designId} failed: ${got.failure_reason || "thanks.io reported a failure."} Designing is free — nothing was charged or sent.`);
      } else {
        await db
          .update(schema.artworks)
          .set({
            status: done ? "drawn" : "drawing",
            designStatus: got.status || a.designStatus,
            previewUrl: got.preview_url || a.previewUrl,
            updatedAt: now,
          })
          .where(eq(schema.artworks.id, a.id));
        if (done && a.status !== "drawn") {
          await logHistory(db, "art", `Studio design #${a.designId} is drawn — it's on the art pick, ready to refine or use.`);
        }
      }
      ctx.invalidateQueries();
      const fresh = (await db.select().from(schema.artworks).where(eq(schema.artworks.id, a.id)))[0]!;
      return { status: fresh.status, design_status: fresh.designStatus, preview_url: fresh.previewUrl };
    },
  }),

  refineStudioDesign: defineAction({
    description: "Refines a drawn (or drawing) Studio design in plain words — one line, one tap (“make the headline bigger”, “night-time photo”). Calls refine-studio-design and puts the artwork back to Drawing; the redraw is polled the same way as the first draw. Free; never sends anything.",
    request: z.object({
      artwork_id: z.number().int().positive(),
      message: z.string().trim().min(1).max(500),
    }),
    response: z.object({ status: z.string() }),
    privileged: [ThanksPrivileged.thanksStudioRefine],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.artworks).where(eq(schema.artworks.id, args.artwork_id));
      const a = rows[0];
      if (!a) throw new Error("refineStudioDesign: artwork not found");
      if (a.route !== "studio" || a.designId <= 0) throw new Error("That artwork isn't a Studio design.");
      if (a.status === "failed") throw new Error("That design failed — start a fresh one from the describe line.");
      let refined: { ok: boolean; status: string; error: string };
      try {
        refined = await ctx.executePrivileged(ThanksPrivileged.thanksStudioRefine, { design_id: a.designId, message: args.message });
      } catch (e) {
        throw new Error(`thanks.io's Studio didn't take the change: ${e instanceof Error ? e.message : "no reason came back."}`);
      }
      if (!refined.ok) throw new Error(`thanks.io's Studio didn't take the change: ${refined.error || "no reason came back."}`);
      await db
        .update(schema.artworks)
        .set({ status: "drawing", designStatus: refined.status || "drawing", updatedAt: Date.now() })
        .where(eq(schema.artworks.id, a.id));
      await logHistory(db, "art", `Studio design #${a.designId} refining: “${args.message}” — redrawing in the background.`);
      ctx.invalidateQueries();
      return { status: "drawing" };
    },
  }),

  useStudioArt: defineAction({
    description: "“Use this art” — saves a completed Studio design into the member's thanks.io library via save-studio-design-templates and stores the returned image_template_id on the artwork; the setup's art pick becomes Studio with this artwork, so new batches preview + send with it in place of the simple front. Saving mails nothing and costs nothing.",
    request: z.object({ artwork_id: z.number().int().positive() }),
    response: z.object({ image_template_id: z.number() }),
    privileged: [ThanksPrivileged.thanksStudioSave],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.artworks).where(eq(schema.artworks.id, args.artwork_id));
      const a = rows[0];
      if (!a) throw new Error("useStudioArt: artwork not found");
      if (a.route !== "studio" || a.designId <= 0) throw new Error("That artwork isn't a Studio design.");
      const mt = artworkMailerType(a);
      if (mt === "letter" || mt === "windowlessletter") {
        throw new Error("This design was drawn for a letter — thanks.io saves a letter design as a written message only, never as a card front, so it can't front a card. Draw a design while a postcard, notecard or gift card format is picked and that one can be your front.");
      }
      if (a.imageTemplateId > 0) {
        await getSetup(db);
        await db.update(schema.setup).set({ artRoute: "studio", artworkId: a.id, updatedAt: Date.now() }).where(eq(schema.setup.id, 1));
        ctx.invalidateQueries();
        return { image_template_id: a.imageTemplateId };
      }
      if (a.status !== "drawn" && a.status !== "ready") {
        throw new Error("The design is still drawing — wait for the drawn front to appear, then tap “Use this art”.");
      }
      let saved: { ok: boolean; image_template_id: number; message_template_id: number; creative_id: number; qr_note: string; error: string };
      try {
        saved = await ctx.executePrivileged(ThanksPrivileged.thanksStudioSave, { design_id: a.designId });
      } catch (e) {
        throw new Error(`thanks.io didn't save the design: ${e instanceof Error ? e.message : "no reason came back."} Nothing was sent.`);
      }
      if (!saved.ok || saved.image_template_id <= 0) {
        throw new Error(`thanks.io didn't save the design as a card front: ${saved.error || "no image template came back."} Nothing was sent.`);
      }
      await db
        .update(schema.artworks)
        .set({ status: "ready", imageTemplateId: saved.image_template_id, qrNote: saved.qr_note, updatedAt: Date.now() })
        .where(eq(schema.artworks.id, a.id));
      await getSetup(db);
      await db
        .update(schema.setup)
        .set({ artRoute: "studio", artworkId: a.id, updatedAt: Date.now() })
        .where(eq(schema.setup.id, 1));
      await logHistory(db, "art", `Studio design #${a.designId} saved as your card front (image template ${saved.image_template_id}) — new batches preview and send with it. Nothing mailed by saving.`);
      ctx.invalidateQueries();
      return { image_template_id: saved.image_template_id };
    },
  }),

  setArtRoute: defineAction({
    description: "Picks the batch art route back to the simple front (the existing front_html design, plainly the fallback) — or to Studio when a saved Studio artwork exists. Per-customer new-home / street-view art is picked per customer and always overrides the batch pick for that customer's card.",
    request: z.object({ route: z.enum(["simple", "studio"]) }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await getSetup(db);
      if (args.route === "studio") {
        const ready = (await db.select().from(schema.artworks))
          .filter((a) => a.route === "studio" && a.status === "ready" && a.imageTemplateId > 0)
          .sort((x, y) => y.id - x.id)[0];
        if (!ready) throw new Error("No saved Studio art yet — draw a design and tap “Use this art” first, or keep the simple front.");
        await db.update(schema.setup).set({ artRoute: "studio", artworkId: ready.id, updatedAt: Date.now() }).where(eq(schema.setup.id, 1));
      } else {
        await db.update(schema.setup).set({ artRoute: "simple", artworkId: 0, updatedAt: Date.now() }).where(eq(schema.setup.id, 1));
      }
      await logHistory(db, "art", args.route === "studio" ? "Art pick: the saved Studio design fronts new batches." : "Art pick: the simple front fronts new batches.");
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  startHomeRender: defineAction({
    description: "Art route 2 — their new home, through the Closing Frame artist. Starts a paint job for ONE customer from the REAL photo of their home on file (customers.home_photo_url): the photo goes through the house paint chain (PAINT_RECIPE swap point — vision inspection/cleanup, two-image repaint with the picked style's approved reference + the locked brief verbatim, three-gate QA) dispatched to the member's Muse in the SAME call. REFUSES PLAINLY when the customer has no real photo: with a street address on file it points at the street-view pick instead; with neither, the route is unavailable for that customer — no home is ever invented, no generated lookalike. The finished painting is stored on our own infra and saved via create-image-template as that customer's front (completeHomeRender).",
    request: z.object({
      customer_id: z.number().int().positive(),
      style: z.enum(["ink-wash", "watercolor-realism", "fine-art-watercolor", "oil-painting"]).default("ink-wash"),
    }),
    response: z.object({ artwork_id: z.number(), dispatched: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.customers).where(eq(schema.customers.id, args.customer_id));
      const c = rows[0];
      if (!c) throw new Error("startHomeRender: customer not found");
      if (!c.homePhotoUrl.trim()) {
        // Plain refusal — the route needs a real source (ART-BRIEF §1).
        if (c.address.trim()) {
          throw new Error(`No photo of ${c.name}'s home is on file, so there's nothing real to paint from — we never invent a house. You can still put thanks.io's own street-view photo of their address on their card (the pick below), or add their home's photo to their record and paint from that.`);
        }
        throw new Error(`No photo of ${c.name}'s home is on file and no street address either — this route is unavailable for ${c.name}. We never invent a house: add a real photo of their home (or their new address for thanks.io's street view) and the route opens.`);
      }
      const now = Date.now();
      const inserted = await db
        .insert(schema.artworks)
        .values({
          customerId: c.id,
          route: "home",
          status: "rendering",
          style: args.style,
          sourcePhotoUrl: c.homePhotoUrl,
          attempts: 1,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: schema.artworks.id });
      const artRow = inserted[0];
      if (!artRow) throw new Error("startHomeRender: insert returned no rows");
      const fresh = (await db.select().from(schema.artworks).where(eq(schema.artworks.id, artRow.id)))[0]!;
      await logHistory(db, "art", `New-home painting started for ${c.name} (${RENDER_STYLES.find((s) => s.id === args.style)?.label ?? args.style}) — through the Closing Frame artist: inspection, two-image repaint, three-gate QA. From the real photo on file; nothing invented.`);
      const dispatched = await dispatchRender(ctx, fresh, c.name);
      ctx.invalidateQueries();
      return { artwork_id: fresh.id, dispatched };
    },
  }),

  completeHomeRender: defineAction({
    description: "Paint write-back (Closing Frame pattern): the executor passes only the finished painting's FILE PATH plus its inspection record, cleanup sentence, and the three gate verdicts (structure / style match / painted-not-filtered — all must read PASS). The Space reads the file itself through the privileged lane (bytes integrity-checked: format sniffed, truncated JPEGs refused), stores it as an owned blob, and queues it as Publishing: the executor lane (this write-back, then executorBackstop) publishes the painting to a here.now page, verifies the direct image URL by read-back, and saves it to the member's thanks.io library via create-image-template as that customer's front, storing the image_template_id — but ONLY when the member's public-publishing opt-in is on (setArtPublishOptIn); with it off the painting waits, stored and unpublished, and this write-back reports exactly that. A completion whose gates are not all PASS is refused.",
    request: z.object({
      artwork_id: z.number().int().positive(),
      file_path: z.string().trim().min(1).max(1000),
      inspection: z.string().trim().max(2000).default(""),
      cleanup: z.string().trim().max(1000).default(""),
      gates: z.object({
        structure: z.string().trim().min(1).max(600),
        style_match: z.string().trim().min(1).max(600),
        painted_not_filtered: z.string().trim().min(1).max(600),
      }),
    }),
    response: z.object({ image_template_id: z.number(), render_url: z.string() }),
    privileged: [ThanksPrivileged.readImageFile, ThanksPrivileged.publishPaintingToHereNow, ThanksPrivileged.thanksCreateImageTemplate],
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.artworks).where(eq(schema.artworks.id, args.artwork_id));
      const a = rows[0];
      if (!a) throw new Error("completeHomeRender: artwork not found");
      if (a.route !== "home") throw new Error("That artwork isn't a new-home painting.");
      const gateText = [args.gates.structure, args.gates.style_match, args.gates.painted_not_filtered];
      if (!gateText.every((g) => /^pass\b/i.test(g))) {
        throw new Error("completeHomeRender refused: all three QA gates must read PASS (structure / style match / painted-not-filtered). A failed painting rests via reportHomeRenderFailed with the gate's reason — it is never stored as passed.");
      }
      const qaDetail = `Structure: ${args.gates.structure} · Style match: ${args.gates.style_match} · Painted-not-filtered: ${args.gates.painted_not_filtered}${args.cleanup ? ` · Cleanup applied: ${args.cleanup}` : ""}`;
      let file: { ok: boolean; data_base64: string; mime: string; error: string };
      try {
        file = await ctx.executePrivileged(ThanksPrivileged.readImageFile, { path: args.file_path });
      } catch (e) {
        throw new Error(`The painting file could not be read: ${e instanceof Error ? e.message : "unknown error"} — nothing was stored; re-encode the painting and call again.`);
      }
      if (!file.ok) {
        throw new Error(`The painting file was refused: ${file.error} Nothing was stored — fix the file and call again.`);
      }
      const bytes = Buffer.from(file.data_base64, "base64");
      const ext = file.mime === "image/png" ? "png" : file.mime === "image/webp" ? "webp" : "jpg";
      const blobKey = `art/home-render-${a.id}.${ext}`;
      await ctx.blobs.put(blobKey, bytes, { contentType: file.mime });
      const renderUrl = await ctx.blobs.getUrl(blobKey);
      const custRows = await db.select().from(schema.customers).where(eq(schema.customers.id, a.customerId));
      const cust = custRows[0];
      // QA passed and the painting is stored. The save to thanks.io runs
      // through the executor lane (publishAndSavePainting — here.now
      // publish, read-back verify, create-image-template), never inline
      // in this write-back: the artwork rests as Publishing and the
      // executor carries it through, retrying on its backstop cycle.
      await db
        .update(schema.artworks)
        .set({
          status: "publishing",
          renderBlobKey: blobKey,
          renderUrl,
          qaVerdict: "pass",
          qaDetail,
          inspection: args.inspection,
          failureReason: "",
          updatedAt: Date.now(),
        })
        .where(eq(schema.artworks.id, a.id));
      await logHistory(db, "art", `New-home painting for ${cust?.name ?? "a customer"} passed all three QA gates and is stored here — saving it as their card front is the executor lane's next step.`);
      const fresh = (await db.select().from(schema.artworks).where(eq(schema.artworks.id, a.id)))[0]!;
      const saved = await publishAndSavePainting(ctx, db, fresh, cust?.name ?? "a customer");
      ctx.invalidateQueries();
      if (saved.held) {
        await logHistory(db, "art", `New-home painting for ${cust?.name ?? "a customer"} is stored but NOT published: public publishing (a here.now page) is off — the painting waits here until the member turns it on in the card-art section. Nothing was published or sent.`);
        throw new Error("The painting passed QA and is stored in the Space, but it was NOT published and NOT saved as a card front: the member has not turned on the public-publishing opt-in (a painting of a customer's home goes to a public here.now page only with that opt-in on). The painting waits safely as Publishing — once the member opts in, the executor lane carries it through. Nothing was published or sent.");
      }
      if (!saved.ok) {
        throw new Error(`The painting passed QA and is stored in the Space, but it couldn't be saved as a card front yet: ${saved.error} The executor keeps retrying the publish on its backstop cycle. Nothing was sent.`);
      }
      return { image_template_id: saved.image_template_id, render_url: renderUrl };
    },
  }),

  reportHomeRenderFailed: defineAction({
    description: "Paint write-back for an honest failure: a missing paint-recipe reference, an unreadable source photo, or a QA gate that still failed after the one repaint. The artwork rests as Failed with the real reason, visible on the art pick and in the kept history. Nothing is invented to fill the front.",
    request: z.object({
      artwork_id: z.number().int().positive(),
      reason: z.string().trim().min(1).max(800),
      inspection: z.string().trim().max(2000).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.artworks).where(eq(schema.artworks.id, args.artwork_id));
      const a = rows[0];
      await db
        .update(schema.artworks)
        .set({
          status: "failed",
          failureReason: args.reason,
          qaVerdict: "fail",
          qaDetail: args.reason,
          ...(args.inspection ? { inspection: args.inspection } : {}),
          updatedAt: Date.now(),
        })
        .where(eq(schema.artworks.id, args.artwork_id));
      const custRows = a ? await db.select().from(schema.customers).where(eq(schema.customers.id, a.customerId)) : [];
      await logHistory(db, "art_failed", `New-home painting for ${custRows[0]?.name ?? "a customer"} rested as failed: ${args.reason}`);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  useStreetViewArt: defineAction({
    description: "Art route 2 fallback — thanks.io's OWN street-view photo of the customer's address, printed per recipient by thanks.io at preview/send (the {{STREET_VIEW}} front with the customer's address as the property). No rendering by us and no invented home: requires the customer's street address on file and refuses plainly without one. Labelled honestly everywhere as thanks.io's photo. One ready street-view artwork per customer; re-tapping returns the existing one.",
    request: z.object({ customer_id: z.number().int().positive() }),
    response: z.object({ artwork_id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.customers).where(eq(schema.customers.id, args.customer_id));
      const c = rows[0];
      if (!c) throw new Error("useStreetViewArt: customer not found");
      if (!c.address.trim()) {
        throw new Error(`No street address on file for ${c.name} — thanks.io has nothing to photograph, and we never invent a house. Add their address (or a real photo of their home) and this pick opens.`);
      }
      const existing = (await db.select().from(schema.artworks))
        .find((a) => a.customerId === c.id && a.route === "street_view" && a.status === "ready");
      if (existing) {
        ctx.invalidateQueries();
        return { artwork_id: existing.id };
      }
      const now = Date.now();
      const inserted = await db
        .insert(schema.artworks)
        .values({
          customerId: c.id,
          route: "street_view",
          status: "ready",
          sourcePhotoUrl: "",
          attempts: 1,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: schema.artworks.id });
      const art = inserted[0];
      if (!art) throw new Error("useStreetViewArt: insert returned no rows");
      await logHistory(db, "art", `Street-view pick for ${c.name}: their card front will be thanks.io's own street-view photo of ${c.address}, ${c.city} — a photo by thanks.io, not our rendering.`);
      ctx.invalidateQueries();
      return { artwork_id: art.id };
    },
  }),

  trackArtworkQr: defineAction({
    description: "Answers the member's call on a thanks.io QR note: when uploaded art carries its own QR code that thanks.io won't track, thanks.io's next-step is surfaced as a QUESTION on the artwork — this action is the member's explicit “yes, swap it”: it calls track-image-template-qr with the destination the member picked (their batch QR target) so scans of that front are tracked. Never called silently, never on by default.",
    request: z.object({
      artwork_id: z.number().int().positive(),
      qr_redirect_url: z.string().trim().min(1).max(2000),
    }),
    response: okResponse,
    privileged: [ThanksPrivileged.thanksTrackImageTemplateQr],
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.artworks).where(eq(schema.artworks.id, args.artwork_id));
      const a = rows[0];
      if (!a) throw new Error("trackArtworkQr: artwork not found");
      if (a.imageTemplateId <= 0) throw new Error("That artwork has no saved thanks.io template yet — there's no front to track.");
      let tracked: { ok: boolean; error: string };
      try {
        tracked = await ctx.executePrivileged(ThanksPrivileged.thanksTrackImageTemplateQr, {
          image_template_id: a.imageTemplateId,
          qr_redirect_url: args.qr_redirect_url,
          remove: false,
        });
      } catch (e) {
        throw new Error(`thanks.io didn't swap the QR: ${e instanceof Error ? e.message : "no reason came back."}`);
      }
      if (!tracked.ok) throw new Error(`thanks.io didn't swap the QR: ${tracked.error || "no reason came back."}`);
      await db
        .update(schema.artworks)
        .set({ qrNote: "", updatedAt: Date.now() })
        .where(eq(schema.artworks.id, a.id));
      await logHistory(db, "art", `Artwork #${a.id}: the front's own QR was swapped for a tracked thanks.io code pointing at ${args.qr_redirect_url} — the member's tap, never silent.`);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  queuePayItForward: defineAction({
    description: "The pay-it-forward door — appears on the Send side only AFTER the member's first batch lands, as a gift, never a gate. One tap queues the P&R unlock for the member's Muse (a sync job their Muse drains: save their thanks.io link, save their Whop affiliate code, unlock their Affiliate Manager with this campaign ready). Ignoring it changes nothing; the Send side never waits on it.",
    request: z.object({}),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      void args;
      const s = await getSetup(db);
      if (s.firstSendDone !== 1) {
        throw new Error("The pay-it-forward door opens after your first batch lands — send your first thank-yous first.");
      }
      if (s.payForwardQueued === 1) return { ok: true as const };
      await db.insert(schema.syncJobs).values({ kind: "pay_forward", status: "queued" });
      await db
        .update(schema.setup)
        .set({ payForwardQueued: 1, updatedAt: Date.now() })
        .where(eq(schema.setup.id, 1));
      await logHistory(db, "pay_forward", "Pay-it-forward queued for your Muse: save your thanks.io link + your Whop affiliate code, unlock your Affiliate Manager — this same setup, ready for your Muse to offer your customers.");
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  updateSettings: defineAction({
    description: "Saves the member's default picks (never forms): default mail format, validated against the MAIL_FORMATS catalog, and default offer id from the ladder. New campaigns start from these picks; each campaign can still pick its own.",
    request: z.object({
      default_format: z.enum(MAIL_FORMAT_IDS),
      default_offer_id: z.string().trim().min(1).max(64),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await getProfile(db);
      await db
        .update(schema.profile)
        .set({ defaultMailFormat: args.default_format, defaultOfferId: args.default_offer_id, updatedAt: new Date() })
        .where(eq(schema.profile.id, 1));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  saveAutopilotBrief: defineAction({
    description: "Saves the member's standing prospecting brief — set ONCE: business types and towns (sweeps rotate through every type×town combo), the per-sweep batch cap, the cadence (daily or weekly), auto-draft on/off, and the full-audits-per-sweep cap (each audit is 1 credit on the member's existing BYOK key, so the cap bounds a sweep's credit cost). Saving a brief never turns Autopilot on — the toggle is its own tap.",
    request: z.object({
      business_types: z.array(z.string().trim().min(1).max(80)).min(1).max(12),
      towns: z.array(z.string().trim().min(1).max(80)).min(1).max(12),
      batch_size: z.number().int().min(1).max(50),
      cadence: z.enum(["daily", "weekly"]),
      auto_draft: z.boolean(),
      audit_cap: z.number().int().min(0).max(10),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await getAutopilot(db);
      await db
        .update(schema.autopilot)
        .set({
          businessTypes: JSON.stringify(args.business_types),
          towns: JSON.stringify(args.towns),
          batchSize: args.batch_size,
          cadence: args.cadence,
          autoDraft: args.auto_draft ? 1 : 0,
          auditCap: args.audit_cap,
          updatedAt: Date.now(),
        })
        .where(eq(schema.autopilot.id, 1));
      await logHistory(
        db,
        "autopilot",
        `Standing brief saved: ${args.business_types.join(", ")} — rotating through ${args.towns.join(", ")} · up to ${args.batch_size} per sweep · ${args.cadence} · auto-draft ${args.auto_draft ? "on" : "off"} · up to ${args.audit_cap} SEO audits per sweep.`,
      );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  setAutopilotEnabled: defineAction({
    description: "The Autopilot toggle — the member's own standing approval, its own tap (same pattern as the house Slideshow autonomous mode). Ships OFF. Turning it ON requires a saved brief and makes the first sweep due immediately (the executor picks it up within 15 minutes; Sweep now fires it at once). Turning it OFF is the Pause tap: sweeps stop, the brief and rotation are kept. Autopilot only finds prospects, queues capped SEO audits, and drafts — it NEVER previews, sends, or spends on mail.",
    request: z.object({ enabled: z.boolean() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const a = await getAutopilot(db);
      const now = Date.now();
      if (args.enabled) {
        const combos = rotationCombos(parseList(a.businessTypes), parseList(a.towns));
        if (combos.length === 0) {
          throw new Error("Set your standing brief first — business types and towns — then flip Autopilot on.");
        }
        await db
          .update(schema.autopilot)
          .set({
            enabled: 1,
            consecutiveFailures: 0,
            nextSweepAt: a.nextSweepAt > now ? a.nextSweepAt : now,
            updatedAt: now,
          })
          .where(eq(schema.autopilot.id, 1));
        await logHistory(db, "autopilot", "Autopilot ON — sweeps run on the standing brief. It finds and drafts only; Preview and Send stay your two taps, per campaign.");
      } else {
        await db
          .update(schema.autopilot)
          .set({ enabled: 0, updatedAt: now })
          .where(eq(schema.autopilot.id, 1));
        await logHistory(db, "autopilot", "Autopilot paused — no sweeps until you flip it back on. The brief is kept.");
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  runAutopilotSweep: defineAction({
    description: "Fires ONE Autopilot sweep right now, regardless of the cadence clock (the Sweep now tap, and the direct-fire verification path). Requires Autopilot ON and a saved brief. Creates the sweep run for the next type×town in rotation and dispatches the prospecting agent in the same call. Never previews, sends, or spends.",
    request: z.object({}),
    response: z.object({ dispatched: z.boolean(), run_id: z.number(), query: z.string(), error: z.string() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const out = await startSweep(ctx, db);
      ctx.invalidateQueries();
      if ("error" in out) return { dispatched: false, run_id: 0, query: "", error: out.error };
      return { dispatched: true, run_id: out.run_id, query: out.query, error: "" };
    },
  }),

  saveSeoAudit: defineAction({
    description: "SEO audit write-back (Autopilot sweeps only): stores one prospect's REAL seo-gaps scanner result — the same house engine SEO Audit Stage runs. Score and grade come from the scanner; each finding's honesty tier is stamped HERE in code from its code (retest_contract.py tier map: live_confirmed vs replay_stable) — the agent never labels tiers. Gap score + top gap are computed in code and re-rank the board. Records the audit's 1-credit charge on the member's existing BYOK key (settled by the executor on claim; no key lives in this Space). If auto-draft is on, the prospect's draft is then written leading with this audit (door 2) and waits at Ready.",
    request: z.object({
      prospect_id: z.number().int().positive(),
      score: z.number().int().min(0).max(100),
      grade: z.string().trim().max(8).default(""),
      limited: z.boolean().default(false),
      findings: z
        .array(
          z.object({
            code: z.string().trim().min(1).max(80),
            severity: z.string().trim().max(20).default(""),
            title: z.string().trim().min(1).max(300),
            fix: z.string().trim().max(600).default(""),
            evidence: z.string().trim().max(600).default(""),
          }),
        )
        .max(8),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.prospects).where(eq(schema.prospects.id, args.prospect_id));
      const p = rows[0];
      if (!p) throw new Error("saveSeoAudit: prospect not found");
      const findings: SeoFinding[] = args.findings.map((f) => ({
        code: f.code,
        severity: f.severity,
        title: f.title,
        tier: tierForCode(f.code),
        fix: f.fix,
        evidence: f.evidence,
      }));
      const gapScore = computeGapScore(args.score, findings);
      const top = openerFindings(findings)[0];
      await db
        .update(schema.prospects)
        .set({
          seoStatus: "audited",
          seoScore: args.score,
          seoGrade: args.grade,
          seoFindings: JSON.stringify(findings),
          seoTopGap: top ? top.title : "",
          seoGapScore: gapScore,
          seoAuditedAt: new Date().toISOString(),
          seoCreditStatus: "charged",
          seoError: "",
          updatedAt: new Date(),
        })
        .where(eq(schema.prospects.id, p.id));
      await logHistory(
        db,
        "seo_audit",
        `SEO audit landed for ${p.name}: ${args.score}/100${args.grade ? ` (${args.grade})` : ""} — top gap: ${top ? top.title : "none found"} · 1 credit · your BYOK key${args.limited ? " · limited scan (the site blocked part of the fetch)" : ""}.`,
      );
      // Auto-draft now leads with this audit (door 2). A draft failure
      // never loses the audit — the prospect waits for a manual draft.
      const a = await getAutopilot(db);
      if (a.autoDraft === 1 && p.stage === "prospect") {
        try {
          const fresh = (await db.select().from(schema.prospects).where(eq(schema.prospects.id, p.id)))[0];
          if (fresh) {
            const profile = await getProfile(db);
            await draftForProspect(ctx, db, fresh, profile.defaultOfferId);
          }
        } catch (e) {
          await logHistory(db, "draft_failed", `Auto-draft for ${p.name} after its audit failed: ${e instanceof Error ? e.message : "unknown reason"} — the audit is on its tile; draft it manually.`);
        }
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  reportSeoAuditFailed: defineAction({
    description: "SEO audit write-back for an honest failure (scan failed, site blocked the fetch, or the member's existing BYOK key unavailable): the prospect's audit rests as Failed with the real reason and its 1 credit flips to refunded automatically (SEO Audit Stage pattern). The prospect stays a card prospect — if auto-draft is on, it is drafted on the plain fit path so a failed audit never strands a lead.",
    request: z.object({
      prospect_id: z.number().int().positive(),
      reason: z.string().trim().min(1).max(500),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.prospects).where(eq(schema.prospects.id, args.prospect_id));
      const p = rows[0];
      if (!p) throw new Error("reportSeoAuditFailed: prospect not found");
      await db
        .update(schema.prospects)
        .set({
          seoStatus: "failed",
          seoError: args.reason,
          seoCreditStatus: "refunded",
          updatedAt: new Date(),
        })
        .where(eq(schema.prospects.id, p.id));
      await logHistory(db, "seo_audit_failed", `SEO audit for ${p.name} failed: ${args.reason} — the 1 credit was refunded. It stays on the board as a card prospect.`);
      const a = await getAutopilot(db);
      if (a.autoDraft === 1 && p.stage === "prospect") {
        try {
          const fresh = (await db.select().from(schema.prospects).where(eq(schema.prospects.id, p.id)))[0];
          if (fresh) {
            const profile = await getProfile(db);
            await draftForProspect(ctx, db, fresh, profile.defaultOfferId);
          }
        } catch {
          // The failure is already logged above; a manual draft remains.
        }
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  executorBackstop: defineAction({
    description: "Backstop executor (cron thank-you-engine-executor, every 15 min — instant dispatch stays primary): (1) when Autopilot is ON and a sweep is due, starts the sweep on the standing brief (rotation, batch cap, audit cap); (2) finalizes Autopilot runs whose agent saved prospects but never sent the closing call; (3) re-dispatches prospect runs stuck past 30 minutes (bounded, logged, max 3 attempts per run, then the run rests Failed with its reason and a manual Retry tap); (4) re-dispatches stuck queued SEO audits (bounded per run); (5) re-dispatches stuck Send-side customer import jobs — upload / paste / pull — stuck past 30 minutes (bounded, max 3 attempts per job, then the job rests Failed with its reason); (6) polls thanks.io order reads for sent campaigns AND sent customer batches; (7) polls Studio designs still Drawing past 2 minutes via get-studio-design (designing is free; bounded at 40 polls per design, then the artwork rests Failed with its reason, logged); (8) re-dispatches new-home paintings stuck in Rendering past 30 minutes (bounded, max 3 attempts, then the artwork rests Failed with its reason); (9) carries QA-passed paintings through their thanks.io save — ONLY when the member's public-publishing opt-in is on (with it off the section rests: no attempts counted, no painting failed for waiting): publishes the painting to a here.now page, verifies the direct image URL by read-back, then create-image-template stores it as the customer's front (bounded at 3 publish attempts per artwork, failures rest Failed with the real reason); (10) re-dispatches personalized-video scripts (Super Muse / Find Leads lane) stuck in Scripting past 30 minutes (max 3 attempts per video, then the video rests Failed with its reason). It NEVER previews, never sends, never spends on mail — those gates are the member's taps, full stop. SEO audits are the one credited step it can queue: capped per sweep, 1 credit each on the member's existing BYOK key, refunded on failure.",
    request: z.object({}),
    response: z.object({
      redispatched: z.number(),
      rested_failed: z.number(),
      tracking_updated: z.number(),
      sweep_dispatched: z.number(),
      audits_redispatched: z.number(),
      finalized: z.number(),
      imports_redispatched: z.number(),
      imports_rested_failed: z.number(),
      designs_polled: z.number(),
      renders_redispatched: z.number(),
      paintings_published: z.number(),
      videos_redispatched: z.number(),
    }),
    privileged: [ThanksPrivileged.thanksOrderReads, ThanksPrivileged.thanksStudioGet, ThanksPrivileged.publishPaintingToHereNow, ThanksPrivileged.thanksCreateImageTemplate],
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      // (1) Autopilot sweep due?
      let sweepDispatched = 0;
      const a = await getAutopilot(db);
      if (a.enabled === 1 && a.nextSweepAt > 0 && Date.now() >= a.nextSweepAt) {
        const out = await startSweep(ctx, db);
        if (!("error" in out)) sweepDispatched = 1;
      }
      // (2) Finalize autopilot runs that saved but never closed.
      let finalized = 0;
      const staleCutoff = Date.now() - 10 * 60 * 1000;
      const runningNow = await db.select().from(schema.runs).where(eq(schema.runs.status, "running"));
      for (const run of runningNow) {
        if (run.source !== "autopilot") continue;
        if (run.updatedAt.getTime() > staleCutoff) continue;
        const saved = await db.select().from(schema.prospects).where(eq(schema.prospects.runId, run.id));
        if (saved.length === 0) continue;
        await db
          .update(schema.runs)
          .set({ status: "done", updatedAt: new Date() })
          .where(eq(schema.runs.id, run.id));
        await finalizeAutopilotRun(ctx, db, run.id);
        finalized++;
      }
      const cutoff = Date.now() - 30 * 60 * 1000;
      const running = await db.select().from(schema.runs).where(eq(schema.runs.status, "running"));
      let redispatched = 0;
      let restedFailed = 0;
      for (const run of running) {
        if (run.updatedAt.getTime() > cutoff) continue;
        if (run.attempts >= 3) {
          await db
            .update(schema.runs)
            .set({ status: "failed", reason: "The prospecting agent did not write back after 3 attempts. Retry is on the board.", updatedAt: new Date() })
            .where(eq(schema.runs.id, run.id));
          await logHistory(db, "run_failed", `Run #${run.id} rested as Failed after 3 attempts with no write-back. Manual Retry is on the board.`);
          if (run.source === "autopilot") {
            // Route through the same bounded sweep-failure accounting.
            const cur = await getAutopilot(db);
            const failures = cur.consecutiveFailures + 1;
            const now = Date.now();
            if (failures >= 3) {
              await db.update(schema.autopilot).set({ consecutiveFailures: failures, enabled: 0, updatedAt: now }).where(eq(schema.autopilot.id, 1));
              await logHistory(db, "sweep_failed", "Autopilot paused itself after 3 failed sweeps in a row. Flip it back on when you're ready.");
            } else {
              await db.update(schema.autopilot).set({ consecutiveFailures: failures, nextSweepAt: now + cadenceMs(cur.cadence), updatedAt: now }).where(eq(schema.autopilot.id, 1));
            }
          }
          restedFailed++;
          continue;
        }
        const attempts = run.attempts + 1;
        await db
          .update(schema.runs)
          .set({ attempts, updatedAt: new Date() })
          .where(eq(schema.runs.id, run.id));
        let mission = prospectMission(run.id, run.query);
        if (run.source === "autopilot") {
          const cur = await getAutopilot(db);
          const existing = await db.select().from(schema.prospects);
          mission = prospectMission(run.id, run.query, {
            batchSize: cur.batchSize,
            autopilot: true,
            excludeNames: existing.map((p) => `${p.name} (${p.city})`),
          });
        }
        await ctx.agent.spawnTask(mission, {
          expectsAction: "saveProspects",
          dedupeKey: `tye-run-${run.id}-a${attempts}`,
        });
        await logHistory(db, "run", `Executor backstop re-dispatched run #${run.id} (attempt ${attempts}).`);
        redispatched++;
      }
      // (4) Stuck queued SEO audits: re-dispatch per run, max 2 times.
      let auditsRedispatched = 0;
      const queuedAudits = (await db.select().from(schema.prospects)).filter(
        (p) => p.seoStatus === "queued" && p.updatedAt.getTime() <= cutoff,
      );
      const byRun = new Map<number, typeof queuedAudits>();
      for (const p of queuedAudits) {
        const list = byRun.get(p.runId) ?? [];
        list.push(p);
        byRun.set(p.runId, list);
      }
      for (const [runId, list] of byRun) {
        const key = `seo_audit_redispatch_${runId}`;
        const count = Number((await getMeta(db, key)) || "0") || 0;
        if (count >= 2) continue;
        await setMeta(db, key, String(count + 1));
        await dispatchSeoAudits(
          ctx,
          runId,
          list.map((p) => ({ id: p.id, name: p.name, city: p.city, website: p.website })),
        );
        await logHistory(db, "seo_audit", `Executor re-dispatched ${list.length} stuck SEO audit${list.length === 1 ? "" : "s"} for sweep #${runId} (attempt ${count + 2} of 3).`);
        auditsRedispatched += list.length;
      }
      // (5) Stuck Send-side import jobs: re-dispatch, bounded at 3
      // attempts per job, then the job rests Failed with its reason.
      let importsRedispatched = 0;
      let importsRestedFailed = 0;
      const stuckImports = await db
        .select()
        .from(schema.importJobs)
        .where(eq(schema.importJobs.status, "running"));
      for (const job of stuckImports) {
        if (job.updatedAt.getTime() > cutoff) continue;
        if (job.attempts >= 3) {
          await db
            .update(schema.importJobs)
            .set({ status: "failed", reason: "Your Muse didn't write the cleaned list back after 3 attempts. Start the import again from step 2.", updatedAt: new Date() })
            .where(eq(schema.importJobs.id, job.id));
          await logHistory(db, "import_failed", `Customer import #${job.id} rested as Failed after 3 attempts with no write-back.`);
          importsRestedFailed++;
          continue;
        }
        const attempts = job.attempts + 1;
        await db
          .update(schema.importJobs)
          .set({ attempts, updatedAt: new Date() })
          .where(eq(schema.importJobs.id, job.id));
        const fresh = (await db.select().from(schema.importJobs).where(eq(schema.importJobs.id, job.id)))[0];
        if (fresh) await dispatchImport(ctx, fresh);
        await logHistory(db, "import", `Executor backstop re-dispatched customer import #${job.id} (attempt ${attempts}).`);
        importsRedispatched++;
      }
      // (6) Tracking poll for sent campaigns + sent customer batches
      // (reads only).
      let trackingUpdated = 0;
      const sent = await db.select().from(schema.campaigns).where(eq(schema.campaigns.status, "sent"));
      const withOrders = sent.filter((c) => c.mailOrderId !== "");
      const sentBatches = await db.select().from(schema.sendBatches).where(eq(schema.sendBatches.status, "sent"));
      if (withOrders.length > 0 || sentBatches.length > 0) {
        try {
          const reads = await ctx.executePrivileged(ThanksPrivileged.thanksOrderReads, { order_ids: [] });
          if (reads.ok) {
            const byId = new Map(reads.orders.map((o) => [o.id, o]));
            for (const c of withOrders) {
              const o = byId.get(Number(c.mailOrderId));
              if (!o) continue;
              await db
                .update(schema.campaigns)
                .set({ orderStatus: o.status || c.orderStatus, scans: o.scans, updatedAt: new Date() })
                .where(eq(schema.campaigns.id, c.id));
              trackingUpdated++;
            }
            for (const b of sentBatches) {
              const orders = parseBatchOrders(b.orderIds);
              if (orders.length === 0) continue;
              let scans = 0;
              let status = "";
              let touched = false;
              const next = orders.map((o) => {
                const read = byId.get(Number(o.order_id));
                if (!read) return o;
                touched = true;
                scans += read.scans;
                status = read.status || status;
                return { ...o, status: read.status || o.status };
              });
              if (!touched) continue;
              await db
                .update(schema.sendBatches)
                .set({ orderIds: JSON.stringify(next), scans, orderStatus: status || b.orderStatus, updatedAt: new Date() })
                .where(eq(schema.sendBatches.id, b.id));
              trackingUpdated++;
            }
          }
        } catch {
          trackingUpdated = 0;
        }
      }
      // (7) Studio designs still Drawing: poll get-studio-design,
      // bounded at 40 polls per design (attempts), then rest Failed.
      let designsPolled = 0;
      const drawingCutoff = Date.now() - 2 * 60 * 1000;
      const drawingArts = (await db.select().from(schema.artworks)).filter(
        (a) => a.route === "studio" && a.status === "drawing" && a.designId > 0 && a.updatedAt <= drawingCutoff,
      );
      for (const a of drawingArts) {
        if (a.attempts >= 40) {
          await db
            .update(schema.artworks)
            .set({ status: "failed", failureReason: "thanks.io's Studio never finished this design after 40 checks. Designing is free — start a fresh design from the art pick.", updatedAt: Date.now() })
            .where(eq(schema.artworks.id, a.id));
          await logHistory(db, "art_failed", `Studio design #${a.designId} rested as Failed after 40 checks with no finished drawing. Nothing was charged or sent.`);
          designsPolled++;
          continue;
        }
        try {
          const got = await ctx.executePrivileged(ThanksPrivileged.thanksStudioGet, { design_id: a.designId });
          if (got.ok) {
            const raw = (got.status || "").toLowerCase();
            const done = raw.includes("complete") || raw.includes("ready") || raw.includes("done") || raw.includes("finished");
            const failed = raw.includes("fail") || raw.includes("error");
            if (failed) {
              await db
                .update(schema.artworks)
                .set({ status: "failed", designStatus: got.status, failureReason: got.failure_reason || "thanks.io's Studio reported the design failed.", attempts: a.attempts + 1, updatedAt: Date.now() })
                .where(eq(schema.artworks.id, a.id));
              await logHistory(db, "art_failed", `Studio design #${a.designId} failed: ${got.failure_reason || "thanks.io reported a failure."}`);
            } else {
              await db
                .update(schema.artworks)
                .set({
                  status: done ? "drawn" : "drawing",
                  designStatus: got.status || a.designStatus,
                  previewUrl: got.preview_url || a.previewUrl,
                  attempts: a.attempts + 1,
                  updatedAt: Date.now(),
                })
                .where(eq(schema.artworks.id, a.id));
              if (done) await logHistory(db, "art", `Studio design #${a.designId} is drawn (executor poll) — ready to refine or use on the art pick.`);
            }
            designsPolled++;
          }
        } catch {
          // A failed poll is not a failed design — the next cycle retries.
        }
      }
      // (8) New-home paintings stuck in Rendering: re-dispatch the
      // paint assignment (built from the same PAINT_RECIPE block),
      // bounded at 3 attempts, then rest Failed with the reason.
      let rendersRedispatched = 0;
      const stuckRenders = (await db.select().from(schema.artworks)).filter(
        (a) => a.route === "home" && a.status === "rendering" && a.updatedAt <= cutoff,
      );
      for (const a of stuckRenders) {
        if (a.attempts >= 3) {
          await db
            .update(schema.artworks)
            .set({ status: "failed", failureReason: "The painter didn't write back after 3 attempts. Start the painting again from the art pick.", updatedAt: Date.now() })
            .where(eq(schema.artworks.id, a.id));
          await logHistory(db, "art_failed", `New-home painting #${a.id} rested as Failed after 3 attempts with no write-back.`);
          rendersRedispatched++;
          continue;
        }
        const attempts = a.attempts + 1;
        await db
          .update(schema.artworks)
          .set({ attempts, updatedAt: Date.now() })
          .where(eq(schema.artworks.id, a.id));
        const fresh = (await db.select().from(schema.artworks).where(eq(schema.artworks.id, a.id)))[0];
        const cust = (await db.select().from(schema.customers).where(eq(schema.customers.id, a.customerId)))[0];
        if (fresh) await dispatchRender(ctx, fresh, cust?.name ?? "your customer");
        await logHistory(db, "art", `Executor backstop re-dispatched new-home painting #${a.id} (attempt ${attempts}).`);
        rendersRedispatched++;
      }
      // (9) QA-passed paintings waiting on their thanks.io save:
      // status Publishing (queued by completeHomeRender) or Failed
      // from a publish-lane attempt — including paintings stored
      // before the here.now lane existed, whose save was blocked
      // because thanks.io had no public address to fetch. Each gets
      // the publish → read-back verify → create-image-template run,
      // bounded at 3 publish attempts per artwork (the counter lives
      // in publishAndSavePainting); after that the artwork rests
      // Failed with the last real reason. This lane never mails.
      let paintingsPublished = 0;
      // Consent gate: without the member's public-publishing opt-in
      // this whole section rests — no publish attempts are counted and
      // no painting is failed for waiting (publishAndSavePainting
      // enforces the same gate at its own door).
      const artProfile = await getProfile(db);
      const pendingPaintings = artProfile.artPublishOptIn === 1
        ? (await db.select().from(schema.artworks)).filter(
            (a) =>
              a.route === "home" &&
              a.qaVerdict === "pass" &&
              a.renderBlobKey !== "" &&
              a.imageTemplateId === 0 &&
              (a.status === "publishing" || a.status === "failed"),
          )
        : [];
      for (const a of pendingPaintings) {
        const used = Number((await getMeta(db, `art_publish_attempts_${a.id}`)) || "0") || 0;
        if (used >= 3) continue;
        const cust = (await db.select().from(schema.customers).where(eq(schema.customers.id, a.customerId)))[0];
        const saved = await publishAndSavePainting(ctx, db, a, cust?.name ?? "a customer");
        if (saved.ok) paintingsPublished++;
      }
      // (10) Stuck personalized-video scripts (Find Leads / Super Muse
      // lane): re-dispatch past 30 minutes, max 3 attempts per video,
      // then the video rests Failed with its reason, logged.
      let videosRedispatched = 0;
      const stuckVideos = (await db.select().from(schema.leadVideos)).filter(
        (v) => v.status === "scripting" && v.updatedAt <= cutoff,
      );
      for (const v of stuckVideos) {
        if (v.attempts >= 3) {
          await db
            .update(schema.leadVideos)
            .set({ status: "failed", reason: "The scripting agent did not write back after 3 attempts. Start a fresh video from the lead's card.", updatedAt: Date.now() })
            .where(eq(schema.leadVideos.id, v.id));
          await logHistory(db, "lead_video_failed", `Personalized video #${v.id} rested as Failed after 3 attempts with no write-back.`);
          continue;
        }
        const p = (await db.select().from(schema.prospects).where(eq(schema.prospects.id, v.prospectId)))[0];
        if (!p) continue;
        const attempts = v.attempts + 1;
        await db
          .update(schema.leadVideos)
          .set({ attempts, updatedAt: Date.now() })
          .where(eq(schema.leadVideos.id, v.id));
        await ctx.agent.spawnTask(leadVideoMission(v.id, p, v.factLine, v.factSource), {
          expectsAction: "saveLeadVideo",
          dedupeKey: `tye-video-${v.id}-a${attempts}`,
        });
        await logHistory(db, "lead_video", `Executor backstop re-dispatched personalized video #${v.id} for ${p.name} (attempt ${attempts}).`);
        videosRedispatched++;
      }
      if (redispatched || restedFailed || trackingUpdated || sweepDispatched || auditsRedispatched || finalized || importsRedispatched || importsRestedFailed || designsPolled || rendersRedispatched || paintingsPublished || videosRedispatched) ctx.invalidateQueries();
      return {
        redispatched,
        rested_failed: restedFailed,
        tracking_updated: trackingUpdated,
        sweep_dispatched: sweepDispatched,
        audits_redispatched: auditsRedispatched,
        finalized,
        imports_redispatched: importsRedispatched,
        imports_rested_failed: importsRestedFailed,
        designs_polled: designsPolled,
        renders_redispatched: rendersRedispatched,
        paintings_published: paintingsPublished,
        videos_redispatched: videosRedispatched,
      };
    },
  }),

  /* ---------------- Gateway bridge (bot-callable, authenticated) ----------------
     Contract for the bot-side gateway executor: all gateway* actions
     take { bridgeToken?, gatewayIdentity? } where gatewayIdentity is
     the gateway's P&R-key-authenticated assertion ({ museId }) — the
     CALLING member's gateway memberId. requireBridgeAuth authenticates
     the caller (owner session or bridge token); the asserted museId
     then selects that member's board partition — an id on the stored
     owner list resolves to the owner partition (this Space's real
     board), any other id to that member's own gateway_* rows. */

  gatewayBridgeInfo: defineAction({
    description: "Gateway bridge handshake/discovery for the P&R MCP Spaces gateway: returns bridge version, the caller identity it resolved (with the board partition that identity serves), auth mode, whether a bridge token and owner member ids are configured, how many member board partitions exist, and the bridge's capabilities/endpoints. Authenticated bridge callers only.",
    request: z.object({ ...bridgeAuthArgs }),
    response: z.object({
      bridgeVersion: z.string(),
      spaceSlug: z.string(),
      identity: bridgeIdentityShape,
      authMode: z.enum(["viewer+token", "viewer-only-bootstrap"]),
      tokenConfigured: z.boolean(),
      ownerMemberIdsConfigured: z.boolean(),
      memberBoards: z.number(),
      capabilities: z.array(z.string()),
      endpoints: z.object({
        boardRead: z.string(),
        requestThankYou: z.string(),
      }),
    }),
    async handler(ctx, args) {
      const caller = await requireBridgeAuth(ctx, args, { write: false, action: "gatewayBridgeInfo" });
      const { identity } = await resolveGatewayPartition(ctx, args, caller, "gatewayBridgeInfo");
      const db = ctx.db<typeof schema>();
      const tokenConfigured = (await getMeta(db, BRIDGE_TOKEN_META_KEY)) !== "";
      const ownerIds = await storedOwnerMemberIds(db);
      const boardRows = await db.select({ memberId: schema.gatewayMemberBoards.memberId }).from(schema.gatewayMemberBoards);
      await logBridgeCall(ctx, identity, "gatewayBridgeInfo", null, `partition=${identity.partition}${identity.memberId ? ` memberId=${identity.memberId}` : ""}`);
      return {
        bridgeVersion: BRIDGE_VERSION,
        spaceSlug: "thank-you-engine",
        identity: toIdentityShape(identity),
        authMode: tokenConfigured ? ("viewer+token" as const) : ("viewer-only-bootstrap" as const),
        tokenConfigured,
        ownerMemberIdsConfigured: ownerIds.length > 0,
        memberBoards: boardRows.length,
        capabilities: ["board-read", "request-thank-you"],
        endpoints: {
          boardRead: "gatewayGetBoard",
          requestThankYou: "gatewayRequestThankYou",
        },
      };
    },
  }),

  gatewayGetBoard: defineAction({
    description: "Gateway bridge BOARD READ: the calling member's own Thank You Engine board — card-account connection state and trial balance, the 4-step Send setup state derived exactly as the Space derives it, customer counts and rows (ready / missing-address / drafted / sent), and recent send batches. The partition is selected by the gateway's authenticated museId assertion: the owner's ids serve the owner's real board; any other member gets their own partition, which honestly starts empty and not connected. Authenticated bridge callers only.",
    request: z.object({ ...bridgeAuthArgs }),
    response: gatewayBoardShape.extend({ bridgeIdentity: bridgeIdentityShape }),
    privileged: [ThanksPrivileged.thanksAccountInfo],
    async handler(ctx, args): Promise<GatewayBoard & { bridgeIdentity: z.infer<typeof bridgeIdentityShape> }> {
      const caller = await requireBridgeAuth(ctx, args, { write: false, action: "gatewayGetBoard" });
      const { identity, partition } = await resolveGatewayPartition(ctx, args, caller, "gatewayGetBoard");
      const board = await buildGatewayBoard(ctx, partition);
      await logBridgeCall(ctx, identity, "gatewayGetBoard", null, `partition=${identity.partition} customers=${board.send.counts.customers} setupComplete=${board.send.setup.complete}`);
      return { ...board, bridgeIdentity: toIdentityShape(identity) };
    },
  }),

  gatewayRequestThankYou: defineAction({
    description: "Gateway bridge REQUEST: starts a thank-you for ONE named customer on the CALLING member's own board — the v1 executor recipe, run in that member's partition. If the member's setup isn't finished it says which step is next; if no customer is saved under that name, or the match isn't ready (no street address / already sent / skipped / no drafted note), it says exactly that; more than one ready match is refused so the member picks in the Space. Exactly one ready match creates a DRAFT batch for that customer alone. This action NEVER previews or sends — the member reviews, previews and sends in the Space, where the review and spend taps stay separate. Authenticated bridge callers only.",
    request: z.object({
      ...bridgeAuthArgs,
      recipientName: z.string().trim().min(1).max(200),
    }),
    response: z.object({
      started: z.boolean(),
      batchId: z.number().nullable(),
      recipientCount: z.number().nullable(),
      reason: z.string().nullable(),
      nextStep: z.string().nullable(),
      note: z.string().nullable(),
      bridgeIdentity: bridgeIdentityShape,
    }),
    privileged: [ThanksPrivileged.thanksAccountInfo],
    async handler(ctx, args) {
      const caller = await requireBridgeAuth(ctx, args, { write: true, action: "gatewayRequestThankYou" });
      const { identity, partition } = await resolveGatewayPartition(ctx, args, caller, "gatewayRequestThankYou");
      const db = ctx.db<typeof schema>();
      const board = await buildGatewayBoard(ctx, partition);
      const bridgeIdentity = toIdentityShape(identity);
      const refuse = async (
        reason: string,
        nextStep: string | null,
      ): Promise<{ started: false; batchId: null; recipientCount: null; reason: string; nextStep: string | null; note: null; bridgeIdentity: z.infer<typeof bridgeIdentityShape> }> => {
        await logBridgeCall(ctx, identity, "gatewayRequestThankYou", null, `started=false reason=${reason}`);
        return { started: false, batchId: null, recipientCount: null, reason, nextStep, note: null, bridgeIdentity };
      };

      if (!board.send.setup.complete) {
        const stepNames: Record<number, string> = {
          1: "connect your card account",
          2: "add your customers",
          3: "pick your card",
          4: "write the notes",
        };
        return refuse("setup isn't finished yet", stepNames[board.send.setup.current_step] ?? "connect your card account");
      }

      // The partition's customers, in the same shape for both partitions.
      type PartitionCustomer = { id: number; name: string; status: string; skipped: number; note: string; sentOrderId: string };
      let partitionCustomers: PartitionCustomer[];
      if (partition.kind === "owner") {
        const rows = await db.select().from(schema.customers).orderBy(asc(schema.customers.id));
        partitionCustomers = rows.map((c) => ({ id: c.id, name: c.name, status: c.status, skipped: c.skipped, note: c.note, sentOrderId: c.sentOrderId }));
      } else {
        const rows = await db
          .select()
          .from(schema.gatewayCustomers)
          .where(eq(schema.gatewayCustomers.memberId, partition.memberId))
          .orderBy(asc(schema.gatewayCustomers.id));
        partitionCustomers = rows.map((c) => ({ id: c.id, name: c.name, status: c.status, skipped: c.skipped, note: c.note, sentOrderId: c.sentOrderId }));
      }
      const wanted = args.recipientName.trim().toLowerCase();
      const matches = partitionCustomers.filter((c) => c.name.trim().toLowerCase() === wanted);
      if (matches.length === 0) {
        return refuse("no customer saved under that name", "add them in the Thank You Engine Space first");
      }
      const isReady = (c: PartitionCustomer) =>
        c.status === "ready" && c.skipped === 0 && c.note.trim() !== "" && c.sentOrderId === "";
      const readyMatches = matches.filter(isReady);
      if (readyMatches.length === 0) {
        const first = matches[0]!;
        const blocker =
          first.status !== "ready"
            ? "no street address"
            : first.sentOrderId !== ""
              ? "already sent a card"
              : first.skipped === 1
                ? "skipped"
                : "no drafted note yet";
        return refuse(blocker, null);
      }
      if (readyMatches.length > 1) {
        return refuse("more than one customer saved under that name", "start this one from the Space, where you can pick the right person");
      }
      const customer = readyMatches[0]!;

      let batchId: number;
      if (partition.kind === "owner") {
        // The SAME single-customer snapshot createSendBatch takes:
        // format + member-owned QR pick from profile, art snapshot from
        // the setup row.
        const profile = await getProfile(db);
        const format = profile.defaultMailFormat as MailFormatId;
        const qrUrl = profile.qrPick === "none" ? "" : profile.qrLink;
        const setupRow = await getSetup(db);
        let artRoute = "simple";
        let imageTemplateId = 0;
        if (setupRow.artRoute === "studio" && setupRow.artworkId > 0) {
          const artRows = await db.select().from(schema.artworks).where(eq(schema.artworks.id, setupRow.artworkId));
          const art = artRows[0];
          if (art && art.status === "ready" && art.imageTemplateId > 0) {
            artRoute = "studio";
            imageTemplateId = art.imageTemplateId;
          }
        }
        const name = `${mailFormatLabel(format)} thank-yous to 1 customer`;
        const inserted = await db
          .insert(schema.sendBatches)
          .values({
            name,
            mailFormat: format,
            qrPick: profile.qrPick,
            qrUrl,
            artRoute,
            imageTemplateId,
            customerIds: JSON.stringify([customer.id]),
            recipientCount: 1,
            status: "draft",
          })
          .returning({ id: schema.sendBatches.id });
        const batch = inserted[0];
        if (!batch) throw new Error("gatewayRequestThankYou: insert returned no rows");
        batchId = batch.id;
        await logHistory(db, "batch", `Send batch #${batch.id} started: ${name}. Nothing previewed or sent yet.`);
      } else {
        const name = `${mailFormatLabel("postcard_6x9")} thank-yous to 1 customer`;
        const inserted = await db
          .insert(schema.gatewaySendBatches)
          .values({
            memberId: partition.memberId,
            name,
            mailFormat: "postcard_6x9",
            customerIds: JSON.stringify([customer.id]),
            recipientCount: 1,
            status: "draft",
          })
          .returning({ id: schema.gatewaySendBatches.id });
        const batch = inserted[0];
        if (!batch) throw new Error("gatewayRequestThankYou: insert returned no rows");
        batchId = batch.id;
      }
      await logBridgeCall(ctx, identity, "gatewayRequestThankYou", batchId, `started=true partition=${identity.partition} customer=${customer.id}`);
      ctx.invalidateQueries();
      return {
        started: true,
        batchId,
        recipientCount: 1,
        reason: null,
        nextStep: null,
        note: "Draft batch started in the Thank You Engine — nothing previewed or sent. Review, preview and send it in the Space; the review and spend taps stay separate there.",
        bridgeIdentity,
      };
    },
  }),

  gatewaySetBridgeToken: defineAction({
    description: "Sets or clears the gateway bridge token (the gateway bot's service credential for gateway* calls). Authorized callers: the Space owner in a local owner session (peer and share-token viewers can never set it); or, on the daemon-gated channel with no viewer present, the FIRST set before any token exists (bootstrap) and later rotations/clears only when the current token is presented as currentToken — the same channel trust every other action in this Space already runs on. The token is stored server-side in this Space's meta table and is never returned by any action; only whether one is configured is ever shown.",
    request: z.object({
      token:
        z.string().min(16).max(500).optional(),
      clear: z.boolean().default(false),
      currentToken: z.string().max(500).optional(),
    }),
    response: z.object({ ok: z.literal(true), tokenConfigured: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; tokenConfigured: boolean }> {
      const db = ctx.db<typeof schema>();
      const parts = viewerParts(ctx);
      const existing = (await getMeta(db, BRIDGE_TOKEN_META_KEY)) || null;
      if (parts) {
        if (parts.source !== "local" || !parts.isOwner) {
          throw new Error("Only the Space owner, in a local owner session, can set the bridge token.");
        }
      } else if (existing) {
        // No viewer (daemon-gated channel): rotating or clearing an existing
        // token requires proving possession of the current one.
        if (!args.currentToken || !timingSafeEqualStr(args.currentToken, existing)) {
          throw new Error(
            "A bridge token is already configured. Rotating or clearing it without an owner session requires currentToken to match the existing token.",
          );
        }
      }
      // No viewer + no existing token = first bootstrap set on the
      // daemon-gated channel (the owner's own page session / agent tooling —
      // the channel every action in this Space already trusts).
      const logSource = parts?.source ?? "none";
      const logId = parts?.id ?? "no-viewer";
      if (args.clear) {
        await db.delete(schema.meta).where(eq(schema.meta.key, BRIDGE_TOKEN_META_KEY));
        await db.insert(schema.bridgeCalls).values({
          action: "gatewaySetBridgeToken",
          viewerSource: logSource,
          viewerId: logId,
          jobId: null,
          ok: true,
          detail: "token cleared — bridge back to viewer-only bootstrap mode",
          createdAt: new Date(),
        });
        ctx.invalidateQueries();
        return { ok: true as const, tokenConfigured: false };
      }
      if (!args.token) throw new Error("Provide a token of at least 16 characters, or pass clear to remove the current one.");
      await setMeta(db, BRIDGE_TOKEN_META_KEY, args.token);
      await db.insert(schema.bridgeCalls).values({
        action: "gatewaySetBridgeToken",
        viewerSource: logSource,
        viewerId: logId,
        jobId: null,
        ok: true,
        detail: existing ? "token rotated (value never logged)" : "token set — bootstrap (value never logged)",
        createdAt: new Date(),
      });
      ctx.invalidateQueries();
      return { ok: true as const, tokenConfigured: true };
    },
  }),

  gatewaySetOwnerMemberIds: defineAction({
    description: "Sets the gateway owner member ids: the gateway memberIds that resolve to the OWNER partition (this Space's real single-tenant board) instead of a per-member partition. Authorized callers mirror gatewaySetBridgeToken: the Space owner in a local owner session; or, on the daemon-gated channel with no viewer present, a first bootstrap set before any owner ids are stored, or later changes presenting the configured bridge token as currentToken. The ids are stored comma-joined in this Space's meta table and returned to the authorized caller (member ids are not secrets).",
    request: z.object({
      memberIds: z.array(z.string().trim().min(1).max(200)).max(20),
      bridgeToken: z.string().min(1).max(500).optional(),
      currentToken: z.string().max(500).optional(),
    }),
    response: z.object({ ok: z.literal(true), ownerMemberIds: z.array(z.string()) }),
    async handler(ctx, args): Promise<{ ok: true; ownerMemberIds: string[] }> {
      const db = ctx.db<typeof schema>();
      const parts = viewerParts(ctx);
      const existingIds = await storedOwnerMemberIds(db);
      if (parts) {
        if (parts.source !== "local" || !parts.isOwner) {
          throw new Error("Only the Space owner, in a local owner session, can set the gateway owner member ids.");
        }
      } else if (existingIds.length > 0) {
        // No viewer (daemon-gated channel): changing a stored list requires
        // proving possession of the configured bridge token.
        const configuredToken = (await getMeta(db, BRIDGE_TOKEN_META_KEY)) || null;
        if (!configuredToken || !args.currentToken || !timingSafeEqualStr(args.currentToken, configuredToken)) {
          throw new Error(
            "Gateway owner member ids are already configured. Changing them without an owner session requires currentToken to match the configured bridge token.",
          );
        }
      }
      // No viewer + nothing stored yet = first bootstrap set on the
      // daemon-gated channel.
      const cleaned: string[] = [];
      for (const id of args.memberIds) {
        const t = id.trim();
        if (t !== "" && !cleaned.includes(t)) cleaned.push(t);
      }
      await setMeta(db, OWNER_MEMBER_IDS_META_KEY, cleaned.join(","));
      await db.insert(schema.bridgeCalls).values({
        action: "gatewaySetOwnerMemberIds",
        viewerSource: parts?.source ?? "none",
        viewerId: parts?.id ?? "no-viewer",
        jobId: null,
        ok: true,
        detail: `owner member ids set: ${cleaned.length} id${cleaned.length === 1 ? "" : "s"} (ids are not secrets; no token logged)`,
        createdAt: new Date(),
      });
      ctx.invalidateQueries();
      return { ok: true as const, ownerMemberIds: cleaned };
    },
  }),
} satisfies ActionsModule;
