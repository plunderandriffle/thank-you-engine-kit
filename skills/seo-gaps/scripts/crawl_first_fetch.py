#!/usr/bin/env python3
"""crawl-first fetch — Crawl4AI first, Exa web_fetch_exa only on failure.

Adopted 2026-11-24 (Dave's order, after the Crawl4AI trial in
./crawl4ai-trial/TRIAL-REPORT.md). For KNOWN URLs only: this is a
fetch tool, not search. Use it for business-site content in SEO / Website
Sniper / Grand Openings work instead of paying Exa per fetch.

Lane 1 (free): Crawl4AI 0.9.6 HTTP mode via the trial venv
  ./crawl4ai-trial/.venv/bin/python crawl_inner.py <urls...>
  A result counts as success only if: crawl succeeded, HTTP < 400,
  markdown >= MIN_CHARS, and no bot-wall marker in a short page.
Lane 2 (paid fallback, ~$0.001/URL observed 2026-11-24): Exa
  web_fetch_exa via ./custom-connectors/custom.exa/bin/exa,
  one URL per call for clean attribution; cost read from the response's
  usage metadata and recorded in the manifest.

Usage:
  python3 crawl_first_fetch.py <url> [url ...] [--out DIR] [--no-exa]
                               [--min-chars 400]
Outputs (in --out, default ./crawl-first-out):
  <slug>.md per successful URL, manifest.json with per-URL
  {url, source: crawl4ai|exa|failed, chars, seconds, cost_dollars,
   status_code, error}.
Exit code 0 if at least one URL succeeded, 1 if all failed.
"""
import argparse, json, re, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).parent
VENV_PY = Path.home() / "workspace/crawl4ai-trial/.venv/bin/python"
INNER = HERE / "crawl_inner.py"
EXA = Path.home() / "workspace/custom-connectors/custom.exa/bin/exa"

def slug(url):
    s = re.sub(r"^https?://(www\.)?", "", url).strip("/")
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "site"

def crawl_lane(urls):
    if not VENV_PY.exists():
        return {u: {"success": False, "error": f"crawl4ai venv missing at {VENV_PY}"} for u in urls}
    p = subprocess.run([str(VENV_PY), str(INNER), *urls],
                       capture_output=True, text=True, timeout=300)
    if p.returncode != 0:
        return {u: {"success": False, "error": f"crawl_inner exit {p.returncode}: {p.stderr[-200:]}"} for u in urls}
    try:
        rows = json.loads(p.stdout.strip().splitlines()[-1])
    except Exception as e:
        return {u: {"success": False, "error": f"crawl_inner bad output: {e}"} for u in urls}
    return {r["url"]: r for r in rows}

def exa_lane(url, max_chars=20000):
    args = Path("/tmp/crawl_first_exa_args.json")
    args.write_text(json.dumps({"urls": [url], "maxCharacters": max_chars}))
    t0 = time.time()
    p = subprocess.run([str(EXA), "call-tool", "--name", "web_fetch_exa",
                        "--arguments-file", str(args)],
                       capture_output=True, text=True, timeout=180)
    dt = round(time.time() - t0, 2)
    if p.returncode != 0:
        return {"success": False, "seconds": dt, "cost_dollars": 0.0,
                "error": f"exa exit {p.returncode}: {p.stderr[-200:] or p.stdout[-200:]}"}
    try:
        data = json.loads(p.stdout)
        cost = float(data.get("_meta", {}).get("ai.exa/usage", {}).get("costDollars", 0.0))
        text = "\n".join(c.get("text", "") for c in data.get("content", []) if c.get("type") == "text")
    except Exception as e:
        return {"success": False, "seconds": dt, "cost_dollars": 0.0, "error": f"exa bad output: {e}"}
    if not text.strip():
        return {"success": False, "seconds": dt, "cost_dollars": cost, "error": "exa returned empty"}
    return {"success": True, "seconds": dt, "cost_dollars": cost, "markdown": text}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("urls", nargs="+")
    ap.add_argument("--out", default="crawl-first-out")
    ap.add_argument("--no-exa", action="store_true", help="crawl only; failures stay failed")
    ap.add_argument("--min-chars", type=int, default=400)
    a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)

    crawled = crawl_lane(a.urls)
    manifest = []
    for url in a.urls:
        r = crawled.get(url, {"success": False, "error": "no crawl result"})
        md, source, cost, secs, status = "", None, 0.0, r.get("seconds"), r.get("status_code")
        err = r.get("error", "")
        if r.get("success") and r.get("chars", 0) >= a.min_chars:
            md, source = r["markdown"], "crawl4ai"
        elif r.get("success"):
            err = f"crawl markdown too thin ({r.get('chars', 0)} < {a.min_chars} chars)"
        if not source and not a.no_exa:
            e = exa_lane(url)
            secs = (secs or 0) + e["seconds"]; cost = e["cost_dollars"]
            if e["success"]:
                md, source = e["markdown"], "exa"
            else:
                err = f"{err} | exa: {e['error']}"
        if source:
            (out / f"{slug(url)}.md").write_text(md, encoding="utf-8")
        manifest.append({"url": url, "source": source or "failed",
                         "chars": len(md), "seconds": secs,
                         "cost_dollars": cost, "status_code": status,
                         "error": "" if source else err})
        m = manifest[-1]
        print(f"{m['source']:9s} chars={m['chars']:6d} cost=${cost:.4f} {url}" +
              ("" if source else f"  ERROR: {err[:140]}"))
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2))
    total = sum(m["cost_dollars"] for m in manifest)
    print(f"\nmanifest: {out}/manifest.json · total Exa cost ${total:.4f} · "
          f"{sum(1 for m in manifest if m['source']=='crawl4ai')} crawl4ai / "
          f"{sum(1 for m in manifest if m['source']=='exa')} exa / "
          f"{sum(1 for m in manifest if m['source']=='failed')} failed")
    return 0 if any(m["source"] != "failed" for m in manifest) else 1

if __name__ == "__main__":
    sys.exit(main())
