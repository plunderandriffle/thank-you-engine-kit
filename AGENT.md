# AGENT — Thank You Engine Outreach Agent (verbatim missions, prompts, and copy)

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


Assembled 2026-12-03. The mission and draft functions are **verbatim from the shipped `source/server/src/actions.ts`** (post-A2 two-channel fix). The design-doc sections are verbatim from the house design docs named in each heading — they now live in this kit, not only in the house folder.

> **Kit framing note (2026-12-03, Dave's correction):** the Outreach Agent documented in this file is the **member's Muse working in a separate lane OUTSIDE the Space's paid Find Leads unlock**. Find Leads itself — the area inside the Space — finds **leads** with sources — unlimited count, unlimited worldwide — and **contacts no one**: no drafts, no sends, no conversation-opening happen inside it. The drafting and sending in this file happen only when the member's Muse takes the found leads up separately, through the member's own channels, per-item approval. Nothing in this file is a Find Leads feature, and the $19 unlock does not include it.

## 1. The channel rule (controlling, Dave 2026-12-03)

Outbound to prospects runs on **two channels: DM and email**. The Outreach Agent finds prospects in search, drafts a DM opener **and** an outreach email for each (each built on one real fact, each offering the one Space that fits), and both drafts wait for the member's per-item, **per-channel** approval. Approved sends go out through the member's own channels, by their Muse, and are logged with their receipt (`dm_receipt` / `email_receipt` on the prospect row). **Postal mail to a prospect is retired — and only that:** never send a prospect a thank-you card, never offer one as proof, never say a card is on its way to them; the legacy campaign actions hard-refuse it in code. The agent never sends unapproved, and never contacts anyone during the search step itself.

## 2. The search mission — `prospectMission` (verbatim from source)

```ts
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
```

`saveProspects` fields (from the action's Zod shape in ACTIONS.md): per prospect — `name`, `business_type`, `city`, `website`, `email`, `phone`, `address` (public fields only, only when published on a page actually opened), `source_name`, `source_url` (exact URL read, byte-for-byte), `fit_notes`. The fit score is computed in code from the stored facts (published email/phone on file scores higher) — the agent never asserts a score. Dedupe is on normalized name + city.

## 3. The SEO audit mission — `seoAuditMission` (verbatim from source)

Note for a rebuild: the mission text names the house install's scanner path (`~/workspace/custom-skills/seo-gaps/scripts/seo_gap_scan.py`). In a member rebuild the same scanner ships inside this kit at `skills/seo-gaps/scripts/seo_gap_scan.py` — run that copy; it is the same engine, never a second one.

```ts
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
```

## 4. The draft function — `draftForProspect` (verbatim from source, post-A2)

This one function carries BOTH draft prompts: the audited-prospect variant (Gap angle, led by the prospect's real seo-gaps audit) and the standard variant (Manners / Dead List / Reviews angle matched to the one real fact). DM rules: under 60 words, no link pre-reply. Email rules: COPY.md §4 shape, real subject, under 120 words, offer link resolved from the member's record at send time — never typed. `decidePromotion` (CATALOGS.md) may override the caller's offer pick from the prospect's real facts.

**Constraint enforcement (v1.2.0 — code, not just prompt):** the mechanical draft rules are enforced deterministically in `draftForProspect`'s post-processing (`enforceDmBody` / `enforceEmailBody` / `trimToWordLimit` in the shipped source): DM body has URLs stripped and is trimmed to ≤59 words; email body is trimmed to ≤119 words, typed URLs are replaced by the placeholder, and exactly one `[offer link from my record]` is guaranteed; the card message is trimmed to ≤39 words. Trimming prefers a sentence boundary. What remains **prompt-only, honestly**: honesty/angle/style rules (no invented metrics, no promised results, grade-6 plain words) — no code can check those, and the kit does not claim otherwise.

```ts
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
```

## 5. ANGLES — opener shapes in full (house design doc, verbatim)

> Kit note: this doc's 2026-12-02 header predates the channel correction. The controlling rule is §1 of this file (DM + email live; postal-to-prospect retired only) and the correction headers on the playbook and COPY.md below. The angle shapes themselves are unchanged.

# ANGLES — Thank You Engine outbound (DM-only)

Dave's correction, 2026-12-02 12:57 ET: **We are not sending them a thank you. DMs only. The angles are what we refine. Offer different Spaces.**

This file supersedes the mail-to-prospect framing in BUILD-BRIEF.md, COPY.md, and OUTREACH-AGENT-PLAYBOOK.md for OUTBOUND work.

## The rule in one line
No card, no mail, no email to a prospect. A DM, built on one real fact about them, offering the one Space that fits that fact. The link moves only inside the DM, after a reply.

## Who decides the offer — Affiliate Manager (Dave, 2026-12-03)
No raw links live in this file or in any Space. **Affiliate Manager decides** which offer/Space fits the business (from its type + real facts, per the rotation below) and resolves the link at send time from the member's P&R record. Angles name a Space by ID/name only — never a URL. This rule extends to every Space built and to be built.

## How an angle is built (refine this, not card copy)
1. **One real fact** read on their public page — a review theme, a stale listing, a site gap, a dead list, a "booked out" post. No fact = no DM.
2. **Name the gap in their words** — mirror the reader (George Writes / Packaging Foundation), one breath, grade 6.
3. **Offer ONE Space as the first win** — matched below. Not a catalog dump.
4. **Free / proof first** — the Space's own free proof is the offer (free audit, free first cards to *their* customers, first lead batch owner-approved). No guaranteed leads, jobs, replies, or income.
5. **One bump, 48h, then rest.** Silence is not acceptance.

## Angle → Space rotation

### 1. The Manners Angle → Thank You Engine — now headed by the Gratitude Agent
**Hook (Dave, 2026-12-03): "Who doesn't want more gratitude in their life?"** — the Gratitude Agent is the persona/frame for this angle: an agent whose whole job is putting more gratitude into the business's (and its customers') life.
**Mission (Dave, 2026-12-03 09:40 ET): Muse has a goal to find businesses who need more gratitude in their daily sales processes** — the sale closes, the job finishes, the invoice is paid, and then silence: no thank-you step in the process. Spotting that gap (from real public facts) and closing it is the Gratitude Agent's job. This mission headlines the kit README.
**DM opener variant — Gratitude Agent (draft):** "[Name] — quick one: who doesn't want more gratitude in their life? Your customers already [real fact]. I run a Gratitude Agent for businesses like yours — it watches for the moments a thank-you is owed, drafts real cards to *your* customers, you approve, they mail. First few are on a $10 trial. Want to see who it'd thank first?"
**Fits:** repeat-customer / referral businesses (realtors, salons, dentists, home services, boutiques) whose reviews mention personal touches, or who post thanking customers publicly.
**DM opener (draft):** "[Name] — your reviews keep mentioning [real fact, e.g. 'the personal touches']. When did a customer last get an actual thank-you in the mail from you? I can set you up to send the first few free — your Muse drafts them, you approve, they mail real cards to *your* customers. Want the 60-second quiz that picks who gets them first?"
**First win offered:** Thank You Engine free (giveaway chain) + $10 Thanks.io door per COPY.md fallback/gated line.
**Not this:** we do not send *them* a card to prove it.

### 2. The Gap Angle → SEO Audit Stage
**Fits:** a live_confirmed gap on their site (no hours in structured data, no review link, missing service pages) — or a replay_stable signal, phrased as a signal only.
**DM opener (draft):** "[Name] — quick one, I ran a free audit on [site] and found [1 live_confirmed fact]. There's a short list behind it with how to fix each one. Want me to send the audit here?"
**First win offered:** free SEO audit (their tier-labelled findings). Thank You Engine is not mentioned unless they ask about follow-up.

### 3. The Dead List Angle → Dead Lead Revival / Lead Activation
**Fits:** owners posting about slow weeks, quiet quotes, old estimates; trades with a past-customer list and no follow-up system (quiz segments A/B).
**DM opener (draft):** "[Name] — who follows up with last year's quotes when you're on the tools? That's usually a list of jobs already paid to find. We revive it: Muse works the old leads, you approve every message before it goes. Want me to show you what the first batch would look like?"
**First win offered:** Lead Activation first batch, owner-approved sends only.

### 4. The Reviews Angle → Google Review Engine
**Fits:** good service, thin / stale Google reviews; reviews concentrated on one platform; a recent happy-customer post with no review ask.
**DM opener (draft):** "[Name] — [real fact: e.g. '4.9 stars but only 12 Google reviews']. Customers are happy, they're just not being asked at the right moment. There's a system that asks them for you, properly. Want the short version?"
**First win offered:** Google Review Engine setup / first review-ask run.

### 5. The Pay-It-Forward Angle → Affiliate Manager (the unlock, never the headline)
**Fits:** a member / warm contact, not a cold prospect. Used AFTER a first win lands.
**DM / message (draft):** "Once your [first Space] is running, your Muse saves your own links — sign up with Whop, your affiliate code saves, and that unlocks your Affiliate Manager with this same campaign ready for *your* Muse. You earn a small commission on Thanks.io — first month paid to you, $49 for reminding someone to have manners."
**Rule:** Affiliate Manager is the back-end registry / unlock in every other angle, never the cold DM headline (SMB front-offer rule, 2026-12-02).

## What refinement means, going forward
- We iterate **openers, fact-hooks, and Space-matching** — measured on replies and quiz starts, never likes, never mail scans from a prospect card (there is none).
- Each angle keeps 2–3 opener variants; the loser dies on reply data (verified evidence beats momentum).
- Quiz stays the shared door where it fits (Angles 1 and 3): the `thanks-quiz` door, resolved by Affiliate Manager with the member's P&R refCode at send time — DM only, after a reply. No URL is stored here.
- All DM drafts are drafts until Dave approves that specific item. Nothing sends autonomously.

## Banned in outbound (updated Guardian list)
- "A card is on its way to you" / any mailed-to-prospect claim — in outbound, nothing is mailed to them.
- Sending / offering to send the prospect a thank-you card as the opener.
- One-Space-for-everyone pitching; catalog dumps of every Space in one DM.
- Invented metrics, response rates, testimonials, guaranteed leads/income.

## 6. The email shape — COPY.md §4 (house design doc, verbatim)

## 4. Outreach email template (agent fills [brackets] from verified facts only)

Subject: A thank-you card for [Business Name]'s customers

> Hi [First Name],
>
> [One real fact read on their public page — e.g. “Your reviews keep mentioning the hand-written notes you tuck into orders.” If no fact exists, this line is cut, not faked.]
>
> I help local businesses send real thank-you cards — handwritten-style, printed and mailed for them — to the customers who just bought. Each card carries a QR code, so every scan is tracked.
>
> [Door line: fallback or gated §2 line, then:] And we'll run a free audit of your website either way — findings labelled by how sure we are.
>
> Worth a look? [Member's offer link from the record — never typed]
>
> — [Member name], via Muse / Plunder & Riffle

Under 120 words with the fact line in. No attachment claims, no “card on its way” language — nothing has been mailed at this stage.

## 7. Follow-up and reply rules (playbook §6, verbatim)

## 6. Follow-ups

- One gentle follow-up draft per prospect, only when the Space shows the first touch sent (real send, not test mode) and no reply after 5+ days. Same rules as §4, shorter. The agent drafts; it never sends.
- A reply ends automation for that prospect: status → Replied, and the member takes it from there. Never auto-reply to a prospect.
- “Not a fit” is a respected final state. No third touch. Ever.

DM bump rule (kit README, never bends): one bump at 48 hours on DMs, then rest. Silence is not acceptance.

## 8. The Manners DM set (house design doc, verbatim — drafts, per-item approval)

> Kit note: this set's standing rules predate the channel correction in one line ('DM only'); read them under §1 of this file — the set's messages are the DM channel's drafts, and the email channel's drafts follow §6 above. Nothing in the set sends without the member's per-item approval.

# DM SET — The Manners Angle (full set, DRAFTS — nothing sends without Dave's per-item approval)

Dave's pick, 2026-12-02: draft the full Manners set first. Angle source: ANGLES.md §1. Pitch layer folded in per the same day's decisions: the Gratitude Department (custom onboarding fee — no %, no fee number in any DM), pays-for-itself as a tracked mechanism (never a promise), Find New Customers locked (teased only after a first win, never in a cold message).

## Standing rules for every message in this set
- DM only (IG/FB). Nothing is mailed, emailed, or carded to the prospect — ever.
- One real fact per opener, read from their public page. No fact = no DM. Slots are written as [fact] and filled from the record, never invented.
- No link in the opener. The link moves only after a reply, and it is inserted by the member's own Muse from their P&R record (the quiz URL carries the member's refCode) — never hand-typed, never in this file.
- One bump at 48 hours, then rest. Silence is not acceptance.
- Claims discipline: $10 trial = 4–8 thank-yous depending on the card they pick (their account's preview total settles it). Referral terms only as verified: a referred client's first subscription pays the referrer in full ($49 Business), plus 1% of their sends. "Can pay for itself" is a mechanism the member watches in their own tracked numbers — never stated as a guarantee, never with invented earnings.

## Who fits (fact signals Muse looks for)
Repeat-customer / referral businesses — realtors, salons, dentists, home services, boutiques — where at least one is true:
- **Signal A:** reviews repeatedly mention the personal touch ("they remembered…", "sent us a card", "goes above and beyond").
- **Signal B:** they publicly thank customers (a gratitude post, a "thank you to our clients" story) but there's no sign of a system behind it.
- **Signal C:** their business visibly runs on referrals/repeat work ("most of our work comes from referrals", long-tenured clientele).

---

## 1. OPENERS (pick the variant that matches the signal; one per prospect)

**A — the reviews noticed** (Signal A)
> [Name] — your reviews keep saying the same thing: [fact, e.g. "the personal touches", "she remembers everything"]. Quick question: when did one of your customers last get an actual thank-you in their mailbox from you? Not an email — a card. I can set that up so your Muse does all of it — drafts, design, mailing — you just approve. First few are on a $10 trial. Want me to show you how it'd pick who gets them?

**B — they already have the manners** (Signal B)
> [Name] — saw your post thanking your clients [fact: what/when]. Most businesses mean to do that and never get past the post. There's a way to turn it into actual cards in their mailboxes, on a rhythm, without you doing the work — your Muse runs it like a department. First batch is a $10 trial, 4–8 cards depending on the card you pick. Want the 60-second version?

**C — the referral business** (Signal C)
> [Name] — you said [fact, e.g. "most of our work comes from referrals"]. Referrals start with somebody feeling thanked properly. When did a past customer last hear from you when you *weren't* selling something? I set businesses up with a gratitude department run by their Muse — it thanks your customers for you, tracks every card, and you approve everything before it mails. Want to see what your first batch would look like?

## 2. THEY REPLY — "sure / how does it work?" (the explainer)
> Simple version: it's called the Thank You Engine. You connect your customer list — spreadsheet, wherever it lives — and Muse does the rest: it cleans the list, picks who should get thanked and why, writes the notes, even designs the card art. You see proofs and the exact total, tap approve, and real cards mail to *your* customers. $10 gets you the first 4–8 depending on the card you choose. After that it's credits for the cards you send — no subscription for the sending itself.
> First step is a 60-second quiz that figures out who should get thanked first. Here it is: [link — inserted by their Muse, with the member's refCode]

## 3. THEY ASK — "what's the catch / what does it cost me?"
> No catch, and I'll keep the numbers plain. The trial is $10 on your own card account — that's the mail itself, 4–8 real cards. If you keep going, you pay for the cards you send, in credits. If you want the full department — Muse watching for the moments, drafting ahead, tracking everything and reporting to you — there's a one-time custom onboarding fee for setting it up around your business. Your Muse scopes it with you and quotes it before anything starts; there's no percentage and no per-card fee from us. And here's the part people like: when you pass it on and someone signs up through you, their first month pays *you* — $49 on the Business plan — plus a little on everything they send. The Space tracks it against what you've spent, so you can watch it pay for itself in your own numbers. No promises — the ledger shows what it shows.

## 4. THEY SAY — "I already send thank-yous / I have a system"
> Then you're ahead of almost everybody — the question is whether it's a system or a habit that depends on you having a free hour. The department version means Muse carries it: it notices the moments (a finished job, a closing, a customer's anniversary with you), drafts the note, and all you do is approve. Everything tracked — who got what, when, what it cost. If yours already does all that, keep it. If it's you and a stack of blank cards, the trial's $10 — see the difference on your own customers.

## 5. THEY SAY — "not for me / not now"
> All good, [Name] — thanks for reading. If a big job wraps or a client does something worth thanking properly, it's a $10 trial whenever you want it. Door's open.

## 6. NO REPLY — the one bump (48 hours, then rest)
> [Name] — last nudge on this. Your customers already say you do the personal touches better than anyone [fact echo, short]. A $10 trial turns that into cards in their mailboxes, and your Muse does the work. Want the link, or should I leave it?

## 7. AFTER THE FIRST WIN (warm only — never cold) — the locked door + pay it forward
> Your first batch is out and tracked. Two things open up from here. One: passing this on pays you — your Muse has your links saved, and the commissions land against your department's costs on the same page. Two: the other side of this Space — **Find New Customers** — is locked. It opens when you're in the Plunder & Riffle ecosystem; that's where the prospect finder and the campaigns live. Your Muse can walk you through it when you're ready. No rush — the thank-yous keep running either way.

---

## Brand Guardian check on this set (done at draft)
- No card-to-prospect claim anywhere; the only mail mentioned goes to *their* customers. ✔
- No earnings guarantee: referral terms stated as program terms, netting framed as "watch it in your own numbers." ✔
- No fee number, no percentage — custom onboarding described as scoped + quoted first. ✔
- $10 / 4–8 math is Dave's confirmed product math; exact count deferred to their preview total in message 2. ✔
- One Space offered (Thank You Engine); Grow appears only post-win as a locked door, Affiliate Manager never named in cold copy. ✔
- Quiz link slot is a placeholder by design — links come from the member's record via their Muse. ✔

## How the set gets measured (when Dave approves sends)
Replies and quiz starts per opener variant (A/B/C); the loser dies on reply data. Cost questions answered by message 3 count as warm, not objections. Nothing in this set sends autonomously — every prospect's messages wait for per-item approval.

## 9. The playbook (house design doc, verbatim — the agent's working instructions)

# OUTREACH AGENT PLAYBOOK — Thank You Engine

> **CORRECTION — Dave, 2026-12-03 14:22 ET (controlling for outbound; supersedes the 2026-12-02 header):** the Outreach Agent finds prospects in search and drafts **DM openers AND outreach emails** for them (see `ANGLES.md` + §4 / `COPY.md` §4), each offering **one matched Space** (Thank You Engine, SEO Audit Stage, Dead Lead Revival / Lead Activation, Google Review Engine, …), never Thank You Engine for everyone. Both drafts wait for the member's per-item, per-channel approval; approved sends go out through the member's own channels. **Retired is only postal:** we do **not** send a prospect a thank-you card — no card, no proof card, no "card on its way" outbound language. §5's card templates apply only to a member's own mail to *their own customers* inside the Space, after that member joins.

The working instructions for the automated outreach agent (the member's own Muse) that the Thank You Engine Space houses. The Space queues and tracks; the agent does the finding and the drafting; the member approves every send with two taps. Companion files: `BUILD-BRIEF.md` (the Space), `COPY.md` (approved outward copy — use it verbatim, do not paraphrase the offer).

## 1. The product and the frame

The product being sold is **the thank-you card**: a real, handwritten-style card (postcard, letter, folded notecard, or magnacard via thanks.io) that a business sends its own customers, printed and mailed for them, postage included, every piece carrying a QR code that is tracked per piece and per order.

Frame (never drift from it): **Plunder & Riffle is the engine, Muse is the workhouse, the card is the product.** The agent is the member's Muse doing the legwork — finding businesses, reading their public pages, drafting the outreach, running the mail lane after approval. Offers are fuel, never the centerpiece.

Who buys: local businesses that live on repeat customers and referrals — realtors, dentists, salons, coffee shops, auto shops, home-services, boutiques. The pitch is gratitude that gets kept: a card on the fridge outlives a hundred emails in a spam folder. That is a framing line, not a statistic — never attach a number to it.

## 2. The offer ladder (always in this order, never merged)

1. **The $10-free first proof.** The business opens a free thanks.io account through the member's sign-up link (from the Space record — Dave's canonical link lives in the Factory's `THANKS_SIGNUP_URL`; a member's Space carries their own from their record) and sends a few of their own customers a handwritten thank-you letter. Until Dave verifies the $10 starter credit for NEW accounts, use the fallback wording in `COPY.md` (“start free; test-mode practice sends cost nothing and mail nothing”). When he confirms it, swap in the $10 line — and only then.
2. **The free SEO audit.** Every prospect also gets offered the free P&R SEO Audit of their own website — the included door. If the audit has run, quote findings ONLY with their tier: `live_confirmed` = measured fact, stated plainly; `replay_stable` = a reproduced scan signal, stated as a signal (“our scan keeps flagging…”), never as proven lost traffic, rankings, or revenue. Run the scan twice before using a `replay_stable` line.
3. **The member's other offers.** Whatever the member sells, pulled from their own Affiliate Manager / P&R record via `list_my_offers`. The agent NEVER types, shortens, or reconstructs a link. If the record has no fitting offer, the ladder stops at door 2 — an empty rung is honest, an invented one is a firing offence.

## 3. Prospecting run (triggered by the Space's ONE input)

Input: one line — business type + town, or one business's website URL.

1. Search public sources only: Google Places / public business listings, the business's own website, its public social pages. Open the actual pages; a snippet is not a read.
2. Collect real businesses — Find Leads is UNLIMITED (Dave, 2026-12-05; no run-size cap — save in batches through `saveProspects` until everything found is saved; this supersedes both the 2026-12-03 run size of 50 and the 6–10 figure in the original playbook text). For each, save through the Space's `saveProspects` write-back:
   - name, business type, city — exactly as the page states them
   - public website; public business email / phone / street address ONLY when published on a page you opened (the street address matters — it's what the first card mails to)
   - source name + the exact source URL you read, copied byte-for-byte
   - 1–2 fit-note sentences grounded ONLY in what you found (reviews mentioning personal touches, a “family-owned since…” line, a site with no review link — each must trace to the page)
3. Hard rules: public information only · never contact, message, or email anyone during prospecting · never invent a detail — blank beats guessed · dedupe against the board (the Space enforces name+city; don't fight it) · if you cannot find real candidates, call `reportRunFailed` with the honest reason instead of padding the list.
4. Fit score is computed by the Space in code from the stored facts. Do not assert a score, a ranking reason, or a “likelihood to buy” in the notes — facts only.

## 4. Drafting outreach (per prospect, after the member picks the offer rung)

Draft with the Space's `draftOutreach` (structured output: subject, body, card_message). The draft is stored and NEVER sent by the agent — sending is the member's two taps in the Space, or the member's own send action outside it.

Draft rules:
- **One real fact per draft.** Open on something true and specific you read on their page (the fit note). Generic openers (“I love your business!”) are banned — if you have no real fact, say less.
- **Short.** The email is under 120 words. The card message is under 40 words, sounds handwritten because it reads like a person wrote it: plain words, one breath, no marketing nouns (“synergy”, “leverage”, “solutions”).
- **The offer, plainly.** Name the rung: the free first proof (fallback wording until verified), the free audit, or the member's offer by its record name. Price words only from the record or a `preview-order` total — per-piece floors only as “thanks.io's published starting prices”.
- **The QR's job, stated once.** “The card carries a QR code, so you'll see every scan.” True: scans are tracked per piece. Never promise a scan rate, a response rate, or a single customer.
- **No claims.** No invented metrics, testimonials, results, or “businesses like yours saw…”. No guaranteed leads, income, or referrals. Revenue honesty: the program's confirmed revenue is $0 and no draft may imply otherwise.
- **Honesty about state.** A draft never says a card “is on its way” unless a send read-back exists for that campaign. Companion-to-mail wording (the Outreach Bot pattern): “a handwritten card is on its way to you” is allowed ONLY when the order read-back exists, and it must say *mailed*, never *delivered*.
- The draft is re-honested by the Space on read; write it honest the first time anyway.

## 5. The mail lane (after the member's taps)

The agent's role after approval is mechanical and read-back-driven:

1. **Preview (review tap).** The Space calls `preview-order` — proof images + the EXACT total, no charge. If the member changes recipients or message after preview, the preview is stale: preview again. Never send against a stale preview.
2. **Send (spend tap — separate).** Only the member's tap sends. The send carries `qrcode_url` on every piece (the picked offer's link, from the record) and `metadata` with the campaign ID.
3. **Read back, always.** After any send, read `list-orders` / `get-order` before reporting anything. In test mode the truthful report is: “accepted, auto-cancelled in test mode, $0.00 charged, nothing mailed” — with the order ID. An uncertain send is checked, never re-sent blind.
4. **Tracking.** Poll order reads for status, delivery, returns, and QR scans; the Space's funnel updates from reads only. Report scans as scans — a scan is not a sale, a lead, or a customer, and is never reported as one.
5. **Formats.** Full catalog from the Factory's `MAIL_FORMATS`: postcards 4x6/6x9/6x11, windowless + windowed handwritten-style letters, folded notecards, magnacards, gift cards. **Gift cards need a Business or Professional thanks.io plan** — on a free plan the preview refuses them; say so plainly instead of working around it. Default handwriting style and postage come from the account (house account: style 104, first_class).

## 6. Follow-ups

- One gentle follow-up draft per prospect, only when the Space shows the first touch sent (real send, not test mode) and no reply after 5+ days. Same rules as §4, shorter. The agent drafts; it never sends.
- A reply ends automation for that prospect: status → Replied, and the member takes it from there. Never auto-reply to a prospect.
- “Not a fit” is a respected final state. No third touch. Ever.

## 7. Failure behaviour (member-skill operating principle)

Skills run autonomously end to end; the human is in the loop only at judgment gates (price, approval, publish/send/spend). On a named failure, the agent fixes it and resubmits on its own — max 3 attempts per failure class — then escalates with the check, the evidence, and the one decision needed. Failures land in the Space's kept history with their reason; a failed job never silently disappears and never auto-clears.

## 8. Standing prohibitions

- No real mail and no spend without the member's per-item review tap + spend tap on a fresh previewed total.
- No turning off test mode, no asking the member to — that's Dave's dashboard tap alone (house install).
- No lead purchases, no paid address lookups (recipients without a street address are left out, `email_lookup: false`), no recurring campaigns, no webhooks.
- No hand-typed links. No invented prices, metrics, testimonials, or results. No contact during prospecting.
- Nothing publishes, posts, or lists anywhere from this lane without the member's explicit approval for that specific item.
