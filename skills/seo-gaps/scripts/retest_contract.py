#!/usr/bin/env python3
"""Build a retest contract from a seo-gaps scan JSON (Step 4 of the seo-gaps skill).

Adopted 2026-11-28 from the BeatCMO take-ideas trial (pattern: a diagnosis is a
bet with a check-back date). Proof: ./beatcmo-trial/retest-proof/PROOF-VERDICT.md

Usage:
  python3 retest_contract.py <scan.json> [--name "Business"] [--location "City"]
                             [--baseline-date YYYY-MM-DD] [--out retest-contract.json]

Stdlib only. The contract is self-contained: a later session needs only this
file, a fresh scan, and retest_diff.py to close the loop.
"""
import argparse, datetime, json, sys

# Tier map per the seo-gaps finding-tier rule (adopted 2026-11-27).
# live_confirmed = direct presence/absence measurement on an independent fetch.
# replay_stable  = sample-, threshold- or timing-derived signal.
LIVE_CONFIRMED = {
    "little-schema", "no-local-schema", "no-canonical", "no-llms-txt",
    "og-tags", "no-hours",
}
REPLAY_STABLE = {
    "slow-ttfb", "thin-home", "thin-pages", "title-length", "duplicate-titles",
    "few-question-headings", "script-bloat", "no-lazy-loading", "few-h2",
}

def tier_for(code):
    if code in LIVE_CONFIRMED:
        return "live_confirmed"
    if code in REPLAY_STABLE:
        return "replay_stable"
    return "replay_stable"  # conservative default: unclassified codes take the stricter rule

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("scan")
    ap.add_argument("--name", default="")
    ap.add_argument("--location", default="")
    ap.add_argument("--baseline-date", default=str(datetime.date.today()))
    ap.add_argument("--out", default="retest-contract.json")
    args = ap.parse_args()

    scan = json.load(open(args.scan))
    base_date = datetime.date.fromisoformat(args.baseline_date)

    items = []
    for f in scan.get("findings", []):
        tier = tier_for(f["code"])
        items.append({
            "code": f["code"],
            "severity": f.get("severity", ""),
            "title": f.get("title", ""),
            "tier": tier,
            "pass_criterion": (
                f"finding code '{f['code']}' absent from retest findings[] and its underlying "
                "check no longer fail/warn for the same reason"
            ),
            "resolution_rule": (
                "one clean retest" if tier == "live_confirmed"
                else "two consecutive clean retests (timing/sample-derived signals can flap)"
            ),
            "evidence_at_baseline": f.get("evidence", []),
        })

    contract = {
        "contract_version": "retest-contract/1.0",
        "subject": {
            "name": args.name,
            "url": scan.get("final_url") or scan.get("input_url", ""),
            "location": args.location,
        },
        "baseline": {
            "date": str(base_date),
            "score": scan.get("scores", {}).get("overall"),
            "grade": scan.get("grade"),
            "limited": scan.get("limited", False),
            "source": "seo-gaps scanner output (this contract was built from it mechanically)",
        },
        "bet": "Fixing the baseline findings will raise the overall score and clear the "
               "finding codes below; no baseline pass check will regress.",
        "retest_dates": {
            "first": str(base_date + datetime.timedelta(days=14)),
            "second": str(base_date + datetime.timedelta(days=30)),
        },
        "items": items,
        "global_pass_criteria": [
            "overall score increases versus baseline, OR every critical/high finding is resolved",
            "zero regressed checks (a baseline pass that becomes warn/fail in checks[])",
            "new findings are reported as NEW, never silently merged into the baseline list",
            "replay_stable items count as resolved only after two consecutive clean retests",
        ],
        "owner_of_retest": "the agent/session that runs seo-gaps on a retest date; "
                           "run retest_diff.py <baseline-scan.json> <retest-scan.json>",
    }
    json.dump(contract, open(args.out, "w"), indent=2)
    print(f"contract written: {args.out} ({len(items)} items, retests "
          f"{contract['retest_dates']['first']} / {contract['retest_dates']['second']})")

if __name__ == "__main__":
    sys.exit(main())
