# CATALOGS — Thank You Engine (code constants, verbatim)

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


Extracted verbatim from `source/server/src/actions.ts` at the 2026-12-03 freeze point. These are code constants in the build — not seed data. Regenerate at every bump; never hand-edit.

## MAIL_FORMATS — the mail catalog (with per-format trial counts)

`trial_count` is Dave's 4–8 range by format weight (postcards at the high end, letters/notecards at the low end) — an ESTIMATE shown beside the pick; the preview total is the truth (source comment).

```ts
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
```

| `postcard_4x6` | Postcard 4×6 | Postcards | `postcard` | 8 | — |
| `postcard_6x9` | Postcard 6×9 | Postcards | `postcard` | 8 | — |
| `postcard_6x11` | Postcard 6×11 | Postcards | `postcard` | 7 | — |
| `letter_windowless` | Handwritten-style letter — windowless envelope | Letters | `windowlessletter` | 5 | — |
| `letter_windowed` | Handwritten-style letter — windowed envelope | Letters | `letter` | 5 | — |
| `notecard_folded` | Folded notecard | Notecards | `notecard` | 5 | — |
| `magnacard` | Magnacard | Magnacards | `magnacard` | 7 | — |
| `giftcard` | Gift card | Gift cards | `giftcard` | 4 | Gift cards need a Business or Professional thanks.io plan — that's thanks.io's rule. On a lower plan the preview will refuse this format. |

## FIXED_OFFERS — the two fixed ladder doors

The board's offer ladder = these two fixed doors + the member's own offer identities synced from their P&R record (IDs only — no link field exists in any board payload).

```ts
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
```

## decidePromotion — the full decision matrix

Deterministic code, not a model. Signals in → exactly ONE Space/offer out, or `null` (no promotion). Evaluated top to bottom; first match wins:

| # | Signal (from the business's real facts) | Decision |
|---|---|---|
| 1 | SEO findings include a `live_confirmed` tier | `seo-audit-stage` (ladder offer `seo_audit`) |
| 2 | Gratitude signals (flag, or fit notes/type matching personal touch / thanking customers / gratitude / referral / repeat customer / word of mouth) | `thank-you-engine` (ladder offer `thanks_signup`) |
| 3 | Dead-list signals (flag, or notes matching slow/quiet week or phone, old leads/quotes/estimates, dead list, past-customer list, no follow-up) | `dead-lead-revival` |
| 4 | Thin-review signals (flag, or notes matching thin/few/stale reviews, 'only N reviews', not being asked) | `google-review-engine` |
| 5 | SEO findings are `replay_stable` only | `seo-audit-stage` (lowest SEO rung — signal-phrased only, never stated as proven harm) |
| 6 | No signal matches | `null` — nothing is promoted |

Priority rule (source comment): a live_confirmed SEO gap outranks a soft gratitude signal; gratitude outranks a replay_stable signal. Verbatim source:

```ts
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

export function ladderIdForSpace(spaceId: string): string {
  if (spaceId === "seo-audit-stage") return "seo_audit";
  if (spaceId === "thank-you-engine") return "thanks_signup";
  return spaceId;
}
```
