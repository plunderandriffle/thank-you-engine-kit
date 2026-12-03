#!/usr/bin/env python3
"""Retest-contract differ for seo-gaps proof (house code, not BeatCMO code).

Compares a baseline scan JSON and a retest scan JSON against a contract:
- resolved:   baseline finding code absent in retest
- persistent: baseline finding code still present in retest
- new:        retest finding code not in baseline
- regressed_checks / improved_checks: check status changes in checks[]
Usage: retest_diff.py baseline.json retest.json
"""
import json, sys

base = json.load(open(sys.argv[1]))
retest = json.load(open(sys.argv[2]))

b_codes = {f["code"]: f for f in base.get("findings", [])}
r_codes = {f["code"]: f for f in retest.get("findings", [])}

resolved = sorted(set(b_codes) - set(r_codes))
persistent = sorted(set(b_codes) & set(r_codes))
new = sorted(set(r_codes) - set(b_codes))

b_checks = {c["id"]: c["status"] for c in base.get("checks", [])}
r_checks = {c["id"]: c["status"] for c in retest.get("checks", [])}
order = {"fail": 0, "warn": 1, "pass": 2}
improved, regressed = [], []
for cid in sorted(set(b_checks) & set(r_checks)):
    if b_checks[cid] in order and r_checks[cid] in order:
        if order[r_checks[cid]] > order[b_checks[cid]]:
            improved.append({"check": cid, "from": b_checks[cid], "to": r_checks[cid]})
        elif order[r_checks[cid]] < order[b_checks[cid]]:
            regressed.append({"check": cid, "from": b_checks[cid], "to": r_checks[cid]})

out = {
    "baseline_score": base.get("scores", {}).get("overall"),
    "retest_score": retest.get("scores", {}).get("overall"),
    "score_delta": (retest.get("scores", {}).get("overall") or 0) - (base.get("scores", {}).get("overall") or 0),
    "baseline_grade": base.get("grade"),
    "retest_grade": retest.get("grade"),
    "resolved": resolved,
    "persistent": persistent,
    "new": new,
    "improved_checks": improved,
    "regressed_checks": regressed,
    "contract_status": "PASS" if not regressed else "ATTENTION",
}
print(json.dumps(out, indent=2))
