---
name: seo-gaps
description: "SEO Gaps — find a local business's search and AI-visibility gaps with a deterministic scanner and measured evidence only. Use when a business website needs its SEO / AI-search gaps found: as a free gap scan (lead magnet), as the technical-evidence half of an AI Visibility assessment, or to QA one of our own pages."
---

# SEO Gaps — find a local business's search + AI-visibility gaps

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


Port of Dave's SEO Audit Factory (github.com/davenamovich/theseoauditfactory — live at theseoauditfactory.vercel.app), whose methodology is adapted from the MIT-licensed claude-seo project (AgriciDaniel/claude-seo). Dave's order, 2026-11-18: port the factory's gap checks as a Muse skill first, so any agent session can run them without the factory app. **Scanner v2 (2026-11-18) bakes in the factory's full audit engine** — check taxonomy, thresholds, scoring, savings scenarios, action plan — verified line-by-line against the factory source (`./seo-factory-src`). The factory code is the source of truth; this skill states scanner coverage honestly where the two differ.

Use when: a business website needs its SEO / AI-search gaps found — as a free gap scan (lead magnet), as the technical-evidence half of an AI Visibility assessment (AI Assessments app, Execution module), or to QA one of our own pages.

## Hard rules
- **Measured evidence only.** Every finding cites a signal the scanner actually measured (a value, a count, a header, a robots rule). Never invent traffic, rankings, backlink counts, or keyword volumes — this scan cannot see them; say so if asked.
- **Limited mode is honest.** If the scanner reports `limited: true` / `mode: "limited"` (site blocked the fetch, error status, or near-empty raw HTML), report what was measurable and label the rest unmeasured — never fill gaps with guesses. A JS-shell site returning ~0 words of raw HTML is itself a finding (AI crawlers see the same empty page), stated as such.
- **Raw HTML is the crawler's view.** The scanner does not execute JavaScript, on purpose: GPTBot/ClaudeBot-class crawlers largely read what the server sent. Findings are about that view.
- **`fetch.truncated: true` means partial evidence.** Some proxies cut large responses mid-stream; the scanner retries and accepts a substantial partial body, flagged. Word/link counts from a truncated fetch are floors, not exact counts — say so when it matters.
- This skill FINDS gaps and writes fixes. It never edits the client's site, and publishing/sending any report follows Dave's approval gates as usual.
- **Finding tiers (ADOPTED 2026-11-27, AgntX-Hunter T2 trial PASS — Dave's tap):** every finding in a report carries one tier. `live_confirmed` = a direct presence/absence measurement on an independent fetch (no schema, no canonical, no llms.txt, incomplete OG tags, no openingHours, 0 H2s) — state it as a measured fact. `replay_stable` = a sample-, threshold- or timing-derived signal (thin pages/home, title length, script bloat, TTFB, duplicate titles, few question headings, no lazy loading, few H2 counts above zero) — state it as a reproduced scan signal only, and run the scan twice before using the label (the tier means the second run reproduced it); never pitch a `replay_stable` finding as proven lost traffic, rankings, or revenue harm. Trial evidence: Angus Barn, 2 independent runs, identical 71/C and 15/15 finding codes, split 7 live_confirmed / 8 replay_stable — `./agntx-hunter-trial/trials-2026-11-27/t2-seo-labels/labeled-findings.json`.

## The taxonomy (factory reality, verified from code)
- **50 full-mode checks**: Technical 14 · Content 11 · AI Readiness 9 · Local 8 · Performance 8.
- **Limited mode** (page unreadable/blocked): 11 checks — https, reachability, redirects, robots-txt, robots-sitemap, bot-access, llms-txt, ai-crawler-access, structured-data (na), question-content (na), answer-format (na); all other categories unmeasured. Every unmeasured check is emitted with status `na` and a reason (see `not_measured`).
- The README's "52 checks" = the 50 full-mode checks + `reachability` + `bot-access`, which exist only as limited-mode ids (`redirects` is `redirect-chain` under a limited-mode name). There is no hidden 51st/52nd full-mode check.

## Step 1 — run the scanner (mechanical, ~10–20s)
```
python3 skills/seo-gaps/scripts/seo_gap_scan.py <business-url> [--location "City"] [--name "Business Name"] [--industry "trade"]
```
Stdlib-only Python; no keys, no installs. It fetches the homepage (status, redirect chain up to 6 hops, TTFB, headers, compression probe with `Accept-Encoding: gzip, br`), robots.txt (per-bot policy for **12 AI crawlers**: GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-Web, anthropic-ai, PerplexityBot, Perplexity-User, Google-Extended, CCBot, Applebot-Extended, Bytespider), sitemap (robots-declared or /sitemap.xml / /sitemap_index.xml; URL count from `<loc>`s, indexes not descended), llms.txt, parses the raw HTML, samples up to **5 scored homepage links** (contact/about/services/pricing/etc. weighted — the factory's sampling, NOT sitemap order), and HEAD-checks up to 10 links for breakage.

**The scanner now emits the audit itself** — additive fields on top of the v1 raw-signal shape (all v1 fields unchanged):
- `checks[]` — every factory check with id, category, status (pass/warn/fail/na), measured detail.
- `findings[]` — factory format (code, category, severity, title, evidence, explanation, fix, effort), severity-sorted.
- `scores{}` + `grade` — factory scoring (pass 1 / warn 0.5 / fail 0, na excluded; category weights 0.24/0.24/0.20/0.14/0.18).
- `savings[]` — the factory's 5 savings scenarios (tool-stack, speed-waste, convert-first, automate-repetitive, content-engine). **Illustrative scenarios with stated assumptions, never quotes or measurements** — the output's `notes[]` says so; keep that framing in any report.
- `action_plan{}` (today/week/month) + `content_ideas[]` — deterministic, built from findings.
- `not_measured[]` — every na check with its reason.

Scanner caveats the agent must handle:
- **Two robots reads exist — don't conflate them.** `robots.ai_crawlers` is the factory read: a bot is judged by *its own* robots group only (own group with `Disallow: /` = blocked; own group with any rules = allowed/partial; no own group = `not-mentioned` — a wildcard group does NOT propagate). `robots.ai_bot_policy` is the legacy v1 field (8 bots, wildcard semantics: "allowed-via-wildcard"). Judge AI access from `ai_crawlers`.
- **One deliberate deviation from factory code:** a wildcard `User-agent: *` + `Disallow: /` (default-deny) fails the scanner's ai-crawler-access check; the factory's full-mode check ignores it. Default-deny blocks AI crawlers in reality, so the scanner is stricter on purpose.
- `schema.has_local_business` (legacy) triggers on a plain `Organization` too; `schema.has_local_schema_factory` mirrors the factory's narrower regex (which itself misses true subtypes like `Plumber`). Read `schema.types` + `valuable_types` yourself: bare Organization + WebSite is the weak default, report it that way.
- Sampled pages are scored homepage links — better than v1's sitemap-order sample, but a sample can still include an odd page (e.g. /dashboard). If a sample is a utility/app page, say the thin-page/title checks are shaky rather than passing judgment from it.
- `page.address_on_page` uses the factory's broader address regex — a miss means "no address pattern found in homepage text", not proof the business hides its address everywhere.
- Factory thresholds now in force (they differ from the old skill text): TTFB ≤400ms pass / ≤900 warn / >900 fail · title 15–65 chars · meta description 50–165 chars (missing = warn, not fail) · homepage words ≥400 pass / 150–399 warn / <150 fail · external scripts ≤10 / ≤20 · cache check = cache-control header *presence* only (a `no-store` homepage still passes the factory check — flag freshness/caching concerns as judgment, not as this check).

## Step 1b — content fetch for report context: crawl-first (adopted 2026-11-24, Dave's order)
The scanner above scores the **raw-HTML crawler view** and keeps its own fetch — do NOT substitute Crawl4AI/Exa content into scoring. But when a report or follow-on needs the site's actual readable content (homepage + menu/services/about pages, in the business's own words), fetch those known URLs with the shared helper instead of calling Exa fetch directly:
```
# SEO Lite bundled copy: if your Muse has a crawl/fetch helper, use it here;
# if not, skip this optional context lane — the Step 1 scanner is the deliverable.
```
Lane 1 is Crawl4AI HTTP mode (free, ~1.3s/page; success = HTTP <400, ≥400 chars, no bot-wall marker); Lane 2 falls back per-URL to Exa `web_fetch_exa` (~$0.001/URL) only on failure. `manifest.json` names the source lane and cost per URL — cite it when reporting what a fetch cost. A URL that fails both lanes is `failed`, never filled with guesses. Full rules: `tools/crawl-first/README.md`; trial evidence: `./crawl4ai-trial/TRIAL-REPORT.md`.

## Step 1c — GMB enrichment: Google Business Profile, agent-pulled (Dave's order, 2026-11-25)

The scanner cannot see Google Business Profile state — GBP data is not on the website and is not fetchable by a keyless crawler. It is still part of every audit from 2026-11-25 on, pulled by the agent as a **separate, labeled section** (never folded into the factory score — the score stays factory-pure):

1. **Places/search first (only if your Muse has a Places or web-search tool; otherwise mark the whole GMB section `not_measured` and move on — it never blocks the scan report):** search the exact business name + area for its Google listing / place details. Record the rating / review count and any review quotes the result carries, naming the source per figure.
2. **Live Google read when the payload is thin:** the Places payload can return `rating: null` and zero quotes even for heavily reviewed businesses (observed 2026-11-25 on all 5 CEO Wave-1 targets — e.g. a 1,180-review business came back null). Fall back to a live Google Search knowledge-panel / Maps read and capture rating, review count, and visible review text **exactly as Google displays them**. Name the source per figure ("Places payload" vs "live Google read"); figures from aggregators (Birdeye, Yelp, Wanderlog, the business's own site) are NEVER Google figures — label them web context or drop them.
3. **GMB check set** (each measured or `not_measured` with the reason — same honesty rules as the scanner):
   - `gmb-listing-exists` — a Google listing found for the business (fail = none found after name+area and address searches)
   - `gmb-rating` — exact star rating as displayed
   - `gmb-review-count` — exact count as displayed
   - `gmb-review-recency` — recency of the most recent visible review (a listing whose newest review is years old is a finding)
   - `gmb-duplicate-listings` — a second listing under the same/near name splitting reviews (observed 2026-11-25: "Social Hackettes LLC" 4.2/11 vs a second "Social Hackettes" with no reviews)
   - `gmb-positive-reviews` — up to 4 positive (4–5★) reviews quoted **verbatim** with reviewer name + recency, for results pages/sliders; never paraphrased, never rounded
4. **Still unmeasurable, say so:** owner-side GBP state — claimed/verified status, insights, pending edits, review responses from the owner account. The public surface above is what this step measures; nothing more.

## Step 2 — verify, then apply the labeled judgment overlays
The scanner's `checks[]`/`findings[]` are the audit. Your job:
1. **Spot-verify** a few evidence values against the raw signals in the same JSON (counts, header values, quoted text). If evidence and signals disagree, trust the signals and say so.
2. **Apply these semantic overlays — agent judgment, NOT factory checks** (the factory measures length/presence only; label them as judgment in the report):
   - *Title says what + where*: a bare brand name ("JP Notary Service") passes the factory length check but fails a buyer scanning for "mobile notary Raleigh".
   - *Meta describes the actual service*: a description about a different offer than the business's core service (e.g. wealth/estate copy on a notary homepage) is a headline gap — quote it as evidence.
   - *LocalBusiness strength*: read the actual schema types (see caveat above).
3. **Respect `not_measured[]`.** Never convert an na into a pass or a fail.

**Honestly unmeasurable — beyond BOTH the factory and this scanner:** rendered-DOM/JS-executed content, Google field data (CrUX/PSI), rankings, traffic, backlinks, owner-side Google Business Profile state (claimed/verified, insights, owner responses), and the "does AI name you" half (query runs against AI engines). GBP's *public* surface (rating, review count, recency, duplicates, review text) IS measured — by the agent, in Step 1c, never by the scanner. The factory's limited mode + this scanner mark raw-fetch gaps as na; the items above aren't checks at all — close every report by naming them as unseen.

## Step 3 — write the report from the scanner's findings
`findings[]` is already in the factory format:
```
[SEVERITY] CATEGORY — Title
Evidence: <the measured values, quoted>
Why it matters: <one plain sentence, buyer terms>
Fix: <the concrete action> (effort: quick | medium | project)
```
Open with the scoreboard (`scores` + `grade`, checks passed/warned/failed per category) and the 3 headline gaps in owner language. Add overlay judgments after the measured findings, labeled as judgment. Add the Step 1c GMB section after the scanner findings, labeled with its source per figure. Close with what the scan cannot see (rankings, traffic, backlinks, owner-side GBP state) — never imply otherwise.

## Step 4 — close every report with a retest contract (ADOPTED 2026-11-28, BeatCMO take-ideas pattern — Dave's tap after proof PASS)

A scan is a bet with a check-back date, not a one-off report. Every report (free gap scan, assessment, factory hand-off) ends by writing a retest contract beside the report:

```
python3 skills/seo-gaps/scripts/retest_contract.py <scan.json> --name "Business Name" --location "City" --out <report-dir>/retest-contract.json
```

The contract is mechanical (built from the scan JSON, never hand-written): baseline date/score/grade, one item per finding code with its evidence, tier and pass criterion, retest dates at **+14 days and +30 days**, and the global pass criteria (score up OR all critical/high resolved · zero regressed checks · new findings reported as NEW, never merged into the baseline list). Keep the baseline scan JSON with the contract — the retest needs both.

**Executing a retest** (whoever runs seo-gaps on/after a retest date): re-scan the same URL, then diff:

```
python3 skills/seo-gaps/scripts/retest_diff.py <baseline-scan.json> <retest-scan.json>
```

Report resolved / persistent / new exactly as the differ returns them, with the score delta. Never claim a fix worked from the client's say-so or from a page view — the retest scan is the only evidence.

**Tier caveat (from the finding-tier rule above):** `live_confirmed` items resolve on one clean retest. `replay_stable` items (TTFB, thin/sample, title-length and other timing- or sample-derived signals) resolve only after **two consecutive clean retests** — a single fast TTFB run is flap, not a fix. The contract builder stamps each item's tier and resolution rule; unclassified codes default to the stricter `replay_stable` rule.

Proof: Angus Barn baseline reproduced identically across two same-day runs and the 2026-11-27 trial (71/C, 15 codes); differ caught 15/15 persistent on a real retest and exactly 3 resolved / 1 new / +5 delta on a labelled synthetic fixed retest — `./beatcmo-trial/retest-proof/PROOF-VERDICT.md`.

## Where the output goes
- **Free gap scan** → the 3 headline gaps are the outreach hook (Pitch the Fix pattern); the full report is the deliverable.
- **AI Visibility assessment** → these findings are the technical-evidence rows beside the query-run rows in the app's Execution workspace: the factory answers "can AI read you", the query runs answer "does AI name you". Both halves or the assessment is half an assessment.
- **The factory itself** (theseoauditfactory.vercel.app) remains the full product: queued audits, hosted report pages, audit→P&R funnel. This skill is the portable engine port, not a replacement — for a full client-facing audit, run the factory.
