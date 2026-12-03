#!/usr/bin/env python3
"""SEO gap scanner v2 — the SEO Audit Factory's audit engine, ported whole.

Deterministic, stdlib only, no keys, no LLM. Fetches a homepage the way
crawlers receive it (raw HTML, no JS execution), plus robots.txt,
sitemap.xml and llms.txt, samples internal pages the way the factory does
(scored homepage links, not sitemap order), spot-checks sampled links,
and emits:

  * every measured signal (the v1 fields, unchanged names — see below),
  * the factory's 50 full-mode checks with pass/warn/fail/na statuses,
  * findings in the factory format (code, category, severity, title,
    evidence, explanation, action, impact, effort),
  * category scores + overall + grade (factory weighting),
  * the factory's 5 savings opportunities (illustrative scenarios with
    stated assumptions, exactly as the factory labels them),
  * an action plan and content ideas assembled from the findings,
  * honest limited mode: when the site blocks the crawl, only the
    factory's limited check set runs on real data and the unmeasurable
    categories are named in `unmeasured` / `not_measured` — never faked.

Check taxonomy, thresholds, severities and fix copy are ported from
Dave's SEO Audit Factory (github.com/davenamovich/theseoauditfactory,
src/lib/seo — analyzers.ts / pipeline.ts / savings.ts), whose methodology
is adapted from the MIT-licensed claude-seo project. The factory is the
source of truth; where this port deliberately differs, the skill's
SKILL.md and the scan's `notes` say so.

Usage: python3 seo_gap_scan.py <url> [--location "City, ST"] [--name X]
                                  [--industry Y]
"""
import http.client
import json
import re
import sys
import time
import urllib.request
import urllib.error
from html.parser import HTMLParser
from urllib.parse import urlparse, urljoin

# Factory AI_CRAWLERS (analyzers.ts) — 12 bots, factory order.
AI_CRAWLERS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot",
               "Claude-Web", "anthropic-ai", "PerplexityBot",
               "Perplexity-User", "Google-Extended", "CCBot",
               "Applebot-Extended", "Bytespider"]
# v1 policy list (legacy robots.ai_bot_policy field, kept for consumers).
AI_BOTS_V1 = ["GPTBot", "ClaudeBot", "PerplexityBot", "OAI-SearchBot",
              "ChatGPT-User", "Google-Extended", "CCBot", "anthropic-ai"]
UA = "Mozilla/5.0 (compatible; SeoGapScan/2.0; +plunderandriffle.com)"
TIMEOUT = 20

VALUABLE_SCHEMA = ["Organization", "LocalBusiness", "WebSite", "FAQPage",
                   "Article", "BlogPosting", "BreadcrumbList", "Product",
                   "Service", "ProfessionalService", "Restaurant",
                   "HomeAndConstructionBusiness"]
LOCAL_SCHEMA_RE = re.compile(
    r"LocalBusiness|Organization|ProfessionalService|Restaurant|"
    r"HomeAndConstructionBusiness|Store|HealthAndBeautyBusiness|"
    r"AutomotiveBusiness", re.I)
QUESTION_START = re.compile(
    r"^(what|why|how|when|where|which|who|is|are|can|do|does|did|should|"
    r"will|was|were)\b|\?", re.I)
PHONE_RE = re.compile(r"(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}")
ADDRESS_RE = re.compile(
    r"\d{1,5}\s+[\w.\-]+(\s+[\w.\-]+)*\s+(st|street|ave|avenue|rd|road|"
    r"blvd|boulevard|ln|lane|dr|drive|ct|court|way|pkwy|parkway|hwy|"
    r"highway|suite|ste|unit)\b\.?", re.I)
CTA_TEXT = re.compile(
    r"(contact|book|quote|schedule|call now|call us|get a|free estimate|"
    r"free quote|buy now|order|shop|sign up|get started|learn more|request|"
    r"appointment|consultation|demo|try|subscribe|donate|reserve|"
    r"order online|view menu|directions)", re.I)
ASSET_EXT = re.compile(
    r"\.(jpg|jpeg|png|gif|webp|svg|pdf|css|js|ico|zip|mp4|mp3)(\?|$)", re.I)

# Factory MARKETING_SIGNATURES (parse.ts), tested against script srcs.
MARKETING_SIGNATURES = [
    ("Google Tag Manager", r"googletagmanager\.com|gtm\.js"),
    ("Google Analytics (gtag)", r"google-analytics\.com|gtag/js|googletagmanager\.com/gtag"),
    ("Microsoft Clarity", r"clarity\.ms"),
    ("Hotjar", r"hotjar\.com"),
    ("Meta (Facebook) Pixel", r"connect\.facebook\.net|fbq\("),
    ("HubSpot", r"hs-scripts\.com|hubspot"),
    ("Intercom", r"intercom"),
    ("Crisp Chat", r"crisp\.chat"),
    ("Tawk.to", r"tawk\.to"),
    ("Drift", r"drift\.com"),
    ("Mailchimp", r"chimpstatic|mailchimp"),
    ("Klaviyo", r"klaviyo"),
    ("Segment", r"segment\.com|segment\.io"),
    ("Mixpanel", r"mixpanel"),
    ("Sentry", r"sentry\.io|sentry-cdn"),
    ("Crazy Egg", r"crazyegg"),
    ("Lucky Orange", r"luckyorange"),
    ("TikTok Pixel", r"tiktok\.com/i18n/pixel|ttq\."),
    ("LinkedIn Insight", r"snap\.licdn\.com"),
    ("X (Twitter) Pixel", r"static\.ads-twitter\.com"),
    ("Pinterest Tag", r"pintrk|ct\.pirelli|connect\.facebook\.net.*pintrk"),
    ("Google Ads Remarketing", r"googleadservices|doubleclick\.net"),
    ("Bing / UET Tag", r"bat\.bing\.com|uetq"),
    ("Pinterest (pintrk)", r"pintrk\("),
    ("jQuery (legacy)", r"jquery"),
    ("LiveChat", r"livechat|lc\.chat"),
    ("Zendesk", r"zendesk|zdassets"),
    ("Yelp conversion pixel", r"yelp"),
    ("Nextdoor Ads", r"nextdoor"),
]
MARKETING_SIGNATURES = [(n, re.compile(p, re.I)) for n, p in MARKETING_SIGNATURES]

CHALLENGE_MARKERS = ["challenges.cloudflare.com", "__cf_chl_opt", "cf-chl-b",
                     "just a moment", "attention required",
                     "cf-browser-verification", "_incapsula_resource",
                     "captcha-delivery", "sucuri cloudproxy", "px-captcha",
                     "perimeterx", "radware", "access denied"]


# --------------------------------------------------------------------------
# Fetching
# --------------------------------------------------------------------------
class _CountingRedirects(urllib.request.HTTPRedirectHandler):
    """Records the redirect chain (factory: manual hops, max 6)."""
    def __init__(self):
        super().__init__()
        self.chain = []

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if len(self.chain) >= 6:
            return None  # too many redirects — factory caps at 6 hops
        self.chain.append(req.full_url)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _read_body(resp, cap=3_000_000):
    """Read a response body incrementally, tolerating mid-stream cuts
    (some proxies drop large chunked responses): returns (bytes, truncated)."""
    chunks, total, truncated = [], 0, False
    while total < cap:
        try:
            chunk = resp.read(65536)
        except http.client.IncompleteRead as e:
            if e.partial:
                chunks.append(e.partial)
                total += len(e.partial)
            truncated = True
            break
        except Exception:
            truncated = True
            break
        if not chunk:
            break
        chunks.append(chunk)
        total += len(chunk)
    return b"".join(chunks), truncated


def fetch(url, ua=UA, timeout=TIMEOUT, method="GET", accept_encoding="identity",
          retries=2):
    """Return dict(status, final_url, headers, body, ttfb_ms,
    ttfb_headers_ms, error, redirect_chain, truncated). Header names
    lowercased. ttfb_ms keeps the v1 meaning: start until body fully read.
    GETs retry on transport failure (up to `retries` extra attempts,
    keeping the longest body); a partial body >= 1KB is accepted and
    flagged truncated instead of failing the whole scan."""
    best = None
    for attempt in range(1 + (retries if method == "GET" else 0)):
        handler = _CountingRedirects()
        opener = urllib.request.build_opener(handler)
        req = urllib.request.Request(url, headers={"User-Agent": ua,
                                                    "Accept-Encoding": accept_encoding},
                                     method=method)
        t0 = time.time()
        try:
            with opener.open(req, timeout=timeout) as r:
                t_headers = time.time()
                if method == "GET":
                    body, truncated = _read_body(r)
                else:
                    body, truncated = b"", False
                out = {"status": r.status, "final_url": r.geturl(),
                       "headers": {k.lower(): v for k, v in r.headers.items()},
                       "body": body,
                       "ttfb_ms": int((time.time() - t0) * 1000),
                       "ttfb_headers_ms": int((t_headers - t0) * 1000),
                       "error": None, "redirect_chain": handler.chain,
                       "truncated": truncated}
        except urllib.error.HTTPError as e:
            try:
                body, truncated = _read_body(e) if method == "GET" else (b"", False)
            except Exception:
                body, truncated = b"", False
            return {"status": e.code, "final_url": url,
                    "headers": {k.lower(): v for k, v in (e.headers.items() if e.headers else [])},
                    "body": body, "ttfb_ms": int((time.time() - t0) * 1000),
                    "ttfb_headers_ms": int((time.time() - t0) * 1000),
                    "error": f"HTTP {e.code}", "redirect_chain": handler.chain,
                    "truncated": truncated}
        except Exception as e:  # DNS, TLS, timeout, too many redirects
            out = {"status": None, "final_url": url, "headers": {}, "body": b"",
                   "ttfb_ms": int((time.time() - t0) * 1000),
                   "ttfb_headers_ms": int((time.time() - t0) * 1000),
                   "error": str(e)[:200], "redirect_chain": handler.chain,
                   "truncated": False}
        if best is None or len(out["body"]) > len(best["body"]):
            best = out
        if out["error"] is None and (not out["truncated"] or len(out["body"]) >= 1024):
            return out
    return best


def detect_bot_block(home):
    """Port of factory detectBotBlock (fetch.ts)."""
    status = home["status"]
    if status is None:
        return {"blocked": False, "kind": None, "detail": ""}
    server = (home["headers"].get("server") or "").lower()
    mitigated = (home["headers"].get("cf-mitigated") or "").lower()
    body = home["body"][:6000].decode("utf-8", "replace").lower()
    if status == 429:
        return {"blocked": True, "kind": "rate-limited",
                "detail": "HTTP 429: the site rate-limited our crawler"}
    if status == 401:
        return {"blocked": True, "kind": "forbidden",
                "detail": "HTTP 401: the site requires authentication"}
    if status in (403, 503):
        challenged = ("challenge" in mitigated
                      or any(m in body or m in server for m in CHALLENGE_MARKERS))
        if challenged:
            return {"blocked": True, "kind": "challenge",
                    "detail": f"HTTP {status}: the site serves a bot challenge"
                              + (f" ({server.strip()})" if server else "")}
        return {"blocked": True, "kind": "forbidden",
                "detail": f"HTTP {status}: the site refused our crawler"}
    return {"blocked": False, "kind": None, "detail": ""}


# --------------------------------------------------------------------------
# Page parsing (factory parse.ts, on stdlib HTMLParser)
# --------------------------------------------------------------------------
class PageParser(HTMLParser):
    def __init__(self, base_url=""):
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self.title = ""
        self._in_title = False
        self.meta = {}          # name/property -> content
        self.canonical = None
        self.lang = None
        self.h1 = []
        self.h2 = []
        self.h3 = []
        self._htag = None
        self._hbuf = []
        self.imgs = []          # dict(src, alt, loading, has_dims)
        self.links = []         # dict(href_raw, href_abs, text)
        self._link = None       # [href, [text parts]]
        self.tel_links = 0
        self.mailto_links = 0
        self.scripts_ext = 0
        self.script_srcs = []
        self.inline_scripts = 0
        self._script_buf = None
        self.jsonld = []        # raw strings
        self._in_jsonld = False
        self._ldbuf = []
        self.text_parts = []
        self._skip = 0          # inside script/style/noscript
        self.favicon = False
        self.time_tags = 0
        self.time_with_datetime = 0
        self.forms = 0
        self.stylesheets = 0
        self.has_lists = False
        self.has_tables = False
        self.paragraphs = 0
        self.geo_meta = False
        self.map_embeds = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html":
            self.lang = a.get("lang")
        elif tag == "title":
            self._in_title = True
        elif tag == "meta":
            key = (a.get("name") or a.get("property") or "").lower()
            if key:
                self.meta[key] = a.get("content", "")
            if key in ("geo.position", "geo.region", "icbm",
                       "place:location:latitude"):
                self.geo_meta = True
        elif tag == "link":
            rel = (a.get("rel") or "").lower()
            if "canonical" in rel:
                self.canonical = a.get("href")
            if "icon" in rel:
                self.favicon = True
            if "stylesheet" in rel:
                self.stylesheets += 1
        elif tag in ("h1", "h2", "h3"):
            self._htag = tag
            self._hbuf = []
        elif tag == "img":
            src = a.get("src") or a.get("data-src") or ""
            if src and not src.startswith("data:"):
                self.imgs.append({"src": src, "alt": a.get("alt"),
                                  "loading": a.get("loading"),
                                  "has_dims": bool(a.get("width") and a.get("height"))})
        elif tag == "a":
            href = a.get("href") or ""
            self._link = [href, []]
            low = href.lower()
            if low.startswith("tel:"):
                self.tel_links += 1
            elif low.startswith("mailto:"):
                self.mailto_links += 1
        elif tag == "script":
            if a.get("src"):
                self.scripts_ext += 1
                self.script_srcs.append(a.get("src"))
            else:
                self._script_buf = []
            if (a.get("type") or "").lower() == "application/ld+json":
                self._in_jsonld = True
                self._ldbuf = []
            self._skip += 1
        elif tag == "style":
            self._skip += 1
        elif tag == "noscript":
            self._skip += 1
        elif tag == "time":
            self.time_tags += 1
            if a.get("datetime"):
                self.time_with_datetime += 1
        elif tag == "form":
            self.forms += 1
        elif tag in ("ul", "ol"):
            self.has_lists = True
        elif tag == "table":
            self.has_tables = True
        elif tag == "p":
            self.paragraphs += 1
        elif tag == "iframe":
            src = (a.get("src") or "")
            title = (a.get("title") or "")
            if ("google.com/maps" in src or "maps.google" in src
                    or "map" in title.lower()):
                self.map_embeds += 1

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        elif tag in ("h1", "h2", "h3") and self._htag == tag:
            text = " ".join("".join(self._hbuf).split())
            if text:
                getattr(self, tag).append(text)
            self._htag = None
        elif tag == "a" and self._link is not None:
            href, parts = self._link
            text = " ".join("".join(parts).split())[:90]
            if href and not href.startswith("#") \
                    and not href.lower().startswith("javascript:"):
                self.links.append({
                    "href": href,
                    "abs": urljoin(self.base_url, href) if self.base_url else href,
                    "text": text})
            self._link = None
        elif tag == "script":
            if self._in_jsonld:
                self.jsonld.append("".join(self._ldbuf))
                self._in_jsonld = False
            if self._script_buf is not None:
                if "".join(self._script_buf).strip():
                    self.inline_scripts += 1
                self._script_buf = None
            self._skip = max(0, self._skip - 1)
        elif tag in ("style", "noscript"):
            self._skip = max(0, self._skip - 1)

    def handle_data(self, data):
        if self._in_title:
            self.title += data
            return  # factory counts body text only; title is not body text
        if self._htag:
            self._hbuf.append(data)
        if self._link is not None:
            self._link[1].append(data)
        if self._in_jsonld:
            self._ldbuf.append(data)
        elif self._script_buf is not None:
            self._script_buf.append(data)
        elif self._skip == 0:
            self.text_parts.append(data)


def safe_host(url):
    try:
        return urlparse(url).netloc.lower().removeprefix("www.")
    except Exception:
        return ""


def schema_types(blocks):
    """All @type values + parse-error count. Factory tolerates trailing
    commas via a repair pass; keep the error count (more info, v1 field)."""
    types, errors = [], 0
    for raw in blocks:
        data = None
        try:
            data = json.loads(raw)
        except Exception:
            try:
                data = json.loads(re.sub(r",\s*([}\]])", r"\1", raw))
            except Exception:
                errors += 1
        if data is None:
            continue
        stack = [data]
        while stack:
            node = stack.pop()
            if isinstance(node, dict):
                t = node.get("@type")
                if isinstance(t, str):
                    types.append(t)
                elif isinstance(t, list):
                    types.extend(x for x in t if isinstance(x, str))
                stack.extend(node.values())
            elif isinstance(node, list):
                stack.extend(node)
    return sorted(set(types)), errors


# --------------------------------------------------------------------------
# robots.txt (factory parseRobots: RFC 9309 groups)
# --------------------------------------------------------------------------
def parse_robots_groups(text):
    """Return (sitemaps, groups) where groups = [{agents, disallow, allow}]
    with consecutive user-agent lines sharing one group (RFC 9309)."""
    sitemaps = re.findall(r"(?im)^\s*sitemap:\s*(\S+)", text)
    groups, current = [], None
    for raw in text.splitlines():
        line = raw.split("#")[0].strip()
        if not line:
            continue
        m = re.match(r"(?i)user-agent:\s*(.*)$", line)
        if m:
            agent = m.group(1).strip().lower()
            if current is not None and not current["disallow"] and not current["allow"]:
                current["agents"].append(agent)
            else:
                current = {"agents": [agent], "disallow": [], "allow": []}
                groups.append(current)
            continue
        m = re.match(r"(?i)(disallow|allow):\s*(.*)$", line)
        if m and current is not None:
            current[m.group(1).lower()].append(m.group(2).strip())
    return sitemaps, groups


def factory_crawler_policies(groups):
    """Factory semantics: only a bot's own group counts; a group with
    Disallow: / = blocked; a group with any rules = allowed (partial);
    no group (or an empty one) = not-mentioned."""
    out = []
    for name in AI_CRAWLERS:
        g = next((g for g in groups if name.lower() in g["agents"]), None)
        if g is None:
            out.append({"name": name, "policy": "not-mentioned"})
        elif "/" in g["disallow"]:
            out.append({"name": name, "policy": "blocked",
                        "detail": "Disallow: / in robots.txt"})
        elif g["disallow"] or g["allow"]:
            out.append({"name": name, "policy": "allowed",
                        "detail": "Has specific rules (partial access)"})
        else:
            out.append({"name": name, "policy": "not-mentioned"})
    return out


def legacy_bot_policy(groups):
    """v1 robots.ai_bot_policy values, recomputed on corrected RFC groups
    (v1's parser lost all but the last agent of a multi-agent group)."""
    by_agent = {}
    for g in groups:
        for a in g["agents"]:
            by_agent.setdefault(a, g)
    policies = {}
    for bot in AI_BOTS_V1:
        g = by_agent.get(bot.lower()) or by_agent.get("*")
        if bot.lower() not in by_agent and "*" not in by_agent:
            policies[bot] = "not-mentioned"
        elif g and "/" in g["disallow"] and "/" not in g["allow"]:
            policies[bot] = "blocked"
        elif bot.lower() in by_agent:
            policies[bot] = "allowed"
        else:
            policies[bot] = "allowed-via-wildcard"
    return policies


def wildcard_default_deny(groups):
    g = next((g for g in groups if "*" in g["agents"]), None)
    return bool(g and "/" in g["disallow"])


# --------------------------------------------------------------------------
# Checks + findings (factory analyzers.ts, ported check by check)
# --------------------------------------------------------------------------
def _check(cid, category, label, status, detail):
    return {"id": cid, "category": category, "label": label,
            "status": status, "detail": detail}


def _finding(code, category, severity, title, evidence, explanation,
             action, impact, effort):
    return {"code": code, "category": category, "severity": severity,
            "title": title, "evidence": [e for e in evidence if e],
            "explanation": explanation, "action": action,
            "impact": impact, "effort": effort}


def analyze(ctx):
    """Run the factory's five analyzers. ctx carries measured signals.
    Returns (checks, findings) in factory order."""
    checks, findings = [], []
    p = ctx["page"]
    hdrs = ctx["headers"]

    # ---- 1. Technical -----------------------------------------------------
    https = ctx["final_url"].startswith("https://")
    checks.append(_check("https", "technical", "HTTPS secure connection",
                         "pass" if https else "fail",
                         "Site served over HTTPS" if https else "Site served over plain HTTP"))
    if not https:
        findings.append(_finding(
            "no-https", "technical", "critical", "Website is not served over HTTPS",
            [f"Final URL after redirects: {ctx['final_url']}"],
            'Browsers label HTTP sites "Not secure," and Google uses HTTPS as a ranking signal. Many customers will not fill in a form on an unsecured page.',
            "Install a TLS certificate (free with Let's Encrypt on most hosts) and redirect all HTTP traffic to HTTPS.",
            "Trust, conversions, and rankings", "quick"))

    hops = len(ctx["redirect_chain"])
    checks.append(_check("redirect-chain", "technical", "Redirect chain",
                         "pass" if hops <= 2 else "warn" if hops <= 3 else "fail",
                         "Loads directly, no redirects" if hops == 0 else f"{hops} redirect hop(s) before the final page"))
    if hops >= 3:
        findings.append(_finding(
            "redirect-chain", "technical", "medium", f"Long redirect chain ({hops} hops)",
            ctx["redirect_chain"] + [ctx["final_url"]],
            "Every extra redirect adds delay for visitors and wastes crawl budget for search engines.",
            "Point links and redirects at the final URL directly so a single hop gets there.",
            "Speed and crawl efficiency", "quick"))

    xrt = (hdrs.get("x-robots-tag") or "").lower()
    ai_block_headers = []
    if "noai" in xrt:
        ai_block_headers.append("X-Robots-Tag: noai")
    if "noimageai" in xrt:
        ai_block_headers.append("X-Robots-Tag: noimageai")
    if hdrs.get("x-ai-agent-directive"):
        ai_block_headers.append("X-AI-Agent-Directive")
    if hdrs.get("x-scraping-policy"):
        ai_block_headers.append("X-Scraping-Policy")
    checks.append(_check("ai-block-headers", "technical", "No header-level AI blocks",
                         "pass" if not ai_block_headers else "warn",
                         "No X-Robots-Tag noai/noimageai or scraping-policy headers detected"
                         if not ai_block_headers else f"Header blocks found: {'; '.join(ai_block_headers)}"))
    if ai_block_headers:
        findings.append(_finding(
            "ai-block-headers", "ai", "medium", "HTTP headers block AI reuse of your content",
            ai_block_headers,
            "These headers tell AI systems not to read or reuse your content - they apply site-wide and are invisible in robots.txt audits. If they were set deliberately (e.g. by a privacy tool or host default), fine; if not, assistants may refuse to quote your pages even when robots.txt allows them.",
            "Remove the noai/noimageai directives from your X-Robots-Tag header (or scope them to the pages you actually want protected), then re-run this audit.",
            "AI search visibility", "quick"))

    checks.append(_check("robots-txt", "technical", "robots.txt present",
                         "pass" if ctx["robots_found"] else "warn",
                         "Found at /robots.txt" if ctx["robots_found"] else "No robots.txt found (servers usually default to allow-all)"))
    if not ctx["robots_found"]:
        findings.append(_finding(
            "no-robots", "technical", "low", "No robots.txt file",
            ["Request to /robots.txt returned no valid file"],
            "robots.txt tells search engines (and AI crawlers) what to crawl. Its absence is usually safe but removes your control.",
            "Add a simple robots.txt that references your sitemap.",
            "Crawl control", "quick"))

    checks.append(_check("robots-sitemap", "technical", "Sitemap declared in robots.txt",
                         "pass" if ctx["robots_sitemaps"] else "warn",
                         ", ".join(ctx["robots_sitemaps"][:2]) if ctx["robots_sitemaps"] else "No Sitemap: line in robots.txt"))

    smap = ctx["sitemap"]
    checks.append(_check("xml-sitemap", "technical", "XML sitemap exists",
                         "pass" if smap["found"] else "fail",
                         (f"{smap['url_count']} URLs listed" if smap["found"] and smap["url_count"]
                          else "Sitemap index found (references child sitemaps)" if smap["found"] and smap["is_index"]
                          else "Sitemap found" if smap["found"]
                          else "No sitemap found at common locations or in robots.txt")))
    if not smap["found"] or not smap["url_count"]:
        findings.append(_finding(
            "no-sitemap", "technical", "high", "XML sitemap missing or empty",
            ["No valid sitemap.xml found at /sitemap.xml or declared in robots.txt"],
            "A sitemap is how you hand Google a complete list of your pages. Without one, new and important pages can be discovered late or never.",
            "Generate a sitemap (most CMSs and plugins do this with one toggle) and reference it in robots.txt and Search Console.",
            "Faster, more complete indexing", "quick"))

    noindex = bool(re.search(r"noindex", p["meta_robots"], re.I))
    checks.append(_check("indexable", "technical", "Homepage indexable",
                         "fail" if noindex else "pass",
                         "meta robots contains noindex" if noindex else "No noindex directive found"))
    if noindex:
        findings.append(_finding(
            "noindex", "technical", "critical", "Homepage is marked noindex",
            [f'<meta name="robots" content="{p["meta_robots"]}">'],
            "A noindex tag asks Google to keep this page out of search results entirely. On a homepage this is usually a staging setting that leaked to production.",
            "Remove noindex from the homepage meta robots tag and request indexing in Google Search Console.",
            "Entire search visibility", "quick"))

    checks.append(_check("canonical", "technical", "Canonical tag",
                         "pass" if p["canonical"] else "warn",
                         p["canonical"] or "No rel=canonical on homepage"))
    if not p["canonical"]:
        findings.append(_finding(
            "no-canonical", "technical", "low", "No canonical tag on the homepage",
            ["No <link rel=\"canonical\"> found"],
            "Canonical tags prevent duplicate-URL confusion (e.g., http/https, with/without trailing slash). Most templates include one; yours does not.",
            "Add a self-referencing canonical link tag to the homepage template.",
            "Duplicate-content hygiene", "quick"))

    checks.append(_check("viewport", "technical", "Mobile viewport tag",
                         "pass" if p["viewport"] else "fail",
                         "viewport meta present" if p["viewport"] else "No <meta name=\"viewport\"> found"))
    if not p["viewport"]:
        findings.append(_finding(
            "no-viewport", "technical", "high", "Page is not mobile-ready (no viewport tag)",
            ["Missing <meta name=\"viewport\"> tag"],
            "Without a viewport tag, mobile browsers render the desktop layout zoomed out. Google indexes mobile-first, so this hurts every ranking.",
            "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> to the page template.",
            "All mobile rankings", "quick"))

    sec = ctx["security_headers"]
    sec_found = [h for h in ("strict-transport-security", "x-content-type-options",
                             "x-frame-options", "content-security-policy") if sec.get(h)]
    checks.append(_check("security-headers", "technical", "Security headers",
                         "pass" if len(sec_found) >= 3 else "warn",
                         f"Found: {', '.join(sec_found)}" if sec_found
                         else "No HSTS, X-Content-Type-Options, X-Frame-Options or CSP headers found"))

    bl = ctx["broken_links"]
    checks.append(_check("broken-links", "technical",
                         f"Broken links (sample of {bl['tested']})",
                         "na" if bl["tested"] < 4 else
                         "pass" if bl["broken_internal"] == 0 else
                         "warn" if bl["broken_internal"] <= 2 else "fail",
                         "Not enough links found to test" if bl["tested"] < 4 else
                         f"{bl['broken_internal']} internal and {bl['broken_external']} external broken of {bl['tested']} tested"))
    if bl["tested"] >= 4 and bl["broken_internal"] > 0:
        findings.append(_finding(
            "broken-links", "technical", "high" if bl["broken_internal"] > 2 else "medium",
            f"{bl['broken_internal']} broken internal link(s) found",
            [f"{l['url']} returned {l['status'] if l['status'] is not None else 'an error'}"
             for l in ctx["link_checks"] if l["internal"] and not l["ok"]][:5],
            "Dead links frustrate customers and waste crawl budget. They also signal neglect to search engines.",
            "Fix or remove the broken links listed in the evidence.",
            "User trust and crawl efficiency", "quick"))

    enc = ctx["compression"]
    checks.append(_check("compression", "technical", "Text compression (gzip/brotli)",
                         "pass" if enc else "warn",
                         f"Served with {enc}" if enc else "No Content-Encoding header on HTML response"))
    if not enc:
        findings.append(_finding(
            "no-compression", "technical", "medium", "HTML served without compression",
            ["No Content-Encoding header on the homepage response"],
            "Uncompressed HTML can be 3-5x larger than it needs to be, slowing every visit.",
            "Enable gzip or brotli compression in your server or CDN config.",
            "Load time on every page", "quick"))

    checks.append(_check("favicon", "technical", "Favicon",
                         "pass" if p["favicon"] else "warn",
                         "Icon link found" if p["favicon"] else "No favicon link found"))
    checks.append(_check("lang", "technical", "Language declared",
                         "pass" if p["lang"] else "warn",
                         f'html lang="{p["lang"]}"' if p["lang"] else "No lang attribute on <html>"))

    # ---- 2. Content -------------------------------------------------------
    title, tlen = p["title"], len(p["title"])
    checks.append(_check("title", "content", "Title tag",
                         "fail" if tlen == 0 else "pass" if 15 <= tlen <= 65 else "warn",
                         "Missing <title>" if tlen == 0 else f'{tlen} characters: "{title}"'))
    if tlen == 0:
        findings.append(_finding(
            "no-title", "content", "critical", "Homepage has no title tag",
            ["<title> element is empty or missing"],
            "The title tag is still the single strongest on-page signal and is what users click in search results.",
            "Write a 50-60 character title: what you do + where you do it + brand.",
            "Rankings and click-through rate", "quick"))
    elif tlen < 15 or tlen > 65:
        findings.append(_finding(
            "title-length", "content", "medium",
            "Title tag is too short" if tlen < 15 else "Title tag is too long",
            [f'Current title ({tlen} chars): "{title}"'],
            "Short titles waste the most valuable on-page space you have." if tlen < 15
            else "Long titles get cut off in search results, hiding your differentiators.",
            "Expand it to describe your main service and location." if tlen < 15
            else "Tighten it to under about 60 characters with the important words first.",
            "Click-through rate and keyword relevance", "quick"))

    dlen = len(p["meta_description"])
    checks.append(_check("meta-description", "content", "Meta description",
                         "pass" if 50 <= dlen <= 165 else "warn",
                         "Missing meta description" if dlen == 0 else f"{dlen} characters"))
    if dlen == 0:
        findings.append(_finding(
            "no-meta-description", "content", "medium", "Homepage has no meta description",
            ['<meta name="description"> is missing'],
            "Without a description, Google invents its own snippet from page text, which rarely sells your business as well as you could.",
            "Write a 140-160 character description with your main service, area, and a reason to click.",
            "Click-through rate", "quick"))

    h1s = p["h1"]
    checks.append(_check("h1", "content", "H1 heading",
                         "pass" if len(h1s) == 1 else "fail" if not h1s else "warn",
                         "No H1 found" if not h1s else f"{len(h1s)} H1(s): {' | '.join(h1s[:2])}"))
    if not h1s:
        findings.append(_finding(
            "no-h1", "content", "high", "Homepage has no H1 heading",
            ["Zero <h1> elements found"],
            "The H1 tells both visitors and search engines what the page is about in one line.",
            "Add one clear H1 near the top stating your primary offer.",
            "Relevance clarity", "quick"))

    checks.append(_check("heading-structure", "content", "Subheading structure (H2s)",
                         "pass" if len(p["h2"]) >= 2 else "warn",
                         f"{len(p['h2'])} H2, {len(p['h3'])} H3"))
    if len(p["h2"]) < 2:
        findings.append(_finding(
            "few-h2", "content", "low", "Very few subheadings on the homepage",
            [f"{len(p['h2'])} H2 heading(s) found"],
            "Subheadings organize the page for readers and give search engines context about your services.",
            "Break the homepage into scannable sections with descriptive H2s (services, areas served, why us, proof).",
            "Scannability and topical relevance", "medium"))

    n_img = len(p["images"])
    with_alt = sum(1 for i in p["images"] if (i["alt"] or "").strip())
    alt_pct = round(with_alt / n_img * 100) if n_img else 100
    checks.append(_check("alt-coverage", "content", "Image alt text coverage",
                         "na" if n_img == 0 else "pass" if alt_pct >= 90 else
                         "warn" if alt_pct >= 50 else "fail",
                         "No images found" if n_img == 0 else f"{with_alt}/{n_img} images have alt text ({alt_pct}%)"))
    if n_img > 0 and alt_pct < 90:
        findings.append(_finding(
            "alt-text", "content", "medium" if alt_pct < 50 else "low",
            f"{n_img - with_alt} images missing alt text",
            [f"{with_alt} of {n_img} images have alt text ({alt_pct}%)"]
            + [i["src"].split("/")[-1][:60] for i in p["images"] if not (i["alt"] or "").strip()][:3],
            "Alt text makes images accessible to screen readers and tells search engines what pictures show. It is also required for image search visibility.",
            "Describe each meaningful image in a short alt attribute (what it shows, in context).",
            "Accessibility and image search", "quick"))

    checks.append(_check("internal-links", "content", "Internal linking",
                         "pass" if p["internal_links"] >= 5 else
                         "warn" if p["internal_links"] >= 1 else "fail",
                         f"{p['internal_links']} internal links on homepage"))
    if p["internal_links"] < 5:
        findings.append(_finding(
            "internal-links", "content", "medium", "Very few internal links",
            [f"{p['internal_links']} internal links found on the homepage"],
            "Internal links spread authority to your service and location pages and guide visitors to the next step.",
            "Link prominently to your main service pages, location pages, and contact page from the homepage.",
            "Page authority distribution", "medium"))

    wc = p["word_count"]
    checks.append(_check("home-word-count", "content", "Homepage content depth",
                         "pass" if wc >= 400 else "warn" if wc >= 150 else "fail",
                         f"{wc} words of visible text"))
    if wc < 400:
        findings.append(_finding(
            "thin-home", "content", "high" if wc < 150 else "medium",
            "Homepage has very little text",
            [f"{wc} words of visible text found"],
            "Pages with almost no text give search engines nothing to rank and customers nothing to be convinced by.",
            "Add the content customers actually search for: services, areas served, proof, FAQs.",
            "Relevance and conversion", "medium"))

    pages = ctx["sampled_pages"]
    thin = [pg for pg in pages if pg["ok"] and pg["words"] < 300]
    thin_ratio = len(thin) / len(pages) if pages else 0
    checks.append(_check("thin-pages", "content", "Thin pages (sampled)",
                         "na" if not pages else "warn" if thin_ratio > 0 else "pass",
                         "No internal pages sampled" if not pages else
                         f"{len(thin)} of {len(pages)} sampled pages under 300 words"))
    if thin and thin_ratio > 0.34:
        findings.append(_finding(
            "thin-pages", "content", "medium",
            f"{len(thin)} of {len(pages)} sampled pages are thin",
            [f"{pg['url']} ({pg['words']} words)" for pg in thin[:4]],
            "Thin pages dilute your site quality. Google judges the whole site, not just the homepage.",
            "Either expand these pages with genuinely useful content or consolidate/redirect them.",
            "Site-wide quality signals", "medium"))

    sampled_titles = [t for t in [title] + [pg["title"] for pg in pages] if t]
    uniq = {t.lower() for t in sampled_titles}
    checks.append(_check("title-uniqueness", "content", "Unique titles (sampled pages)",
                         "na" if len(sampled_titles) <= 1 else
                         "pass" if len(uniq) == len(sampled_titles) else "warn",
                         f"{len(uniq)} unique titles across {len(sampled_titles)} pages checked"))
    if len(sampled_titles) > 1 and len(uniq) != len(sampled_titles):
        dupes = [t for i, t in enumerate(sampled_titles)
                 if t.lower() in [x.lower() for x in sampled_titles[:i]]][:3]
        findings.append(_finding(
            "duplicate-titles", "content", "medium", "Duplicate or missing page titles",
            [f'"{t}" appears more than once' for t in dupes],
            "When every page has the same title, search engines struggle to know which page to show for which query.",
            "Give every page its own descriptive title.",
            "Query-level relevance", "quick"))

    og = p["og"]
    og_complete = og.get("og:title") and og.get("og:image")
    checks.append(_check("og-tags", "content", "Open Graph tags (social previews)",
                         "pass" if og_complete else "warn",
                         "og:title and og:image present" if og_complete else "og:title/og:image incomplete"))
    if not og_complete:
        findings.append(_finding(
            "og-tags", "content", "low", "Social preview cards incomplete",
            [f"og:title: {bool(og.get('og:title'))}, og:image: {bool(og.get('og:image'))}"],
            "When your pages are shared on social or messaging apps, missing Open Graph tags produce a bare, unclickable-looking card.",
            "Add og:title, og:description and og:image to your template.",
            "Social click-through", "quick"))

    import datetime
    now_year = datetime.date.today().year
    recent = p["recent_year"]
    fresh = p["time_with_datetime"] > 0 or (recent is not None and now_year - recent <= 2)
    checks.append(_check("freshness-signals", "content", "Freshness signals",
                         "pass" if fresh else "warn" if recent else "na",
                         f"{p['time_with_datetime']} <time datetime> elements found" if p["time_with_datetime"] > 0
                         else f"Most recent year found in text: {recent}" if recent
                         else "No dates or <time> elements found on homepage"))

    # ---- 3. AI search -----------------------------------------------------
    llms = ctx["llms"]
    checks.append(_check("llms-txt", "ai", "llms.txt file",
                         "pass" if llms["present"] else "warn",
                         f"Found ({llms['bytes']} bytes)" if llms["present"]
                         else "No /llms.txt found (optional per the llmstxt.org proposal)"))
    if not llms["present"]:
        findings.append(_finding(
            "no-llms-txt", "ai", "low", "No llms.txt file",
            ["Request to /llms.txt returned no content"],
            "llms.txt is a young proposal for giving AI assistants a curated map of your site. It is optional today, cheap to add, and impossible to use if it does not exist.",
            "Create a simple /llms.txt listing your key pages with one-line descriptions.",
            "AI assistant discoverability", "quick"))

    blocked = [c for c in ctx["ai_crawlers"] if c["policy"] == "blocked"]
    allowed_named = [c for c in ctx["ai_crawlers"] if c["policy"] == "allowed"]
    # Deliberate port deviation (flagged): the factory's full-mode check
    # ignores a wildcard Disallow: / when no bot has its own group; a
    # default-deny robots.txt blocks every AI crawler in fact, so the
    # scanner fails the check on that measured evidence.
    default_deny = ctx["default_deny"]
    checks.append(_check("ai-crawler-access", "ai", "AI crawler access (robots.txt)",
                         "warn" if not ctx["robots_found"] else
                         "fail" if blocked or default_deny else "pass",
                         "No robots.txt: AI crawlers default to allowed" if not ctx["robots_found"]
                         else f"Blocked: {', '.join(b['name'] for b in blocked)}" if blocked
                         else "Blocked: all crawlers (User-agent: * Disallow: /)" if default_deny
                         else f"Specific rules for: {', '.join(b['name'] for b in allowed_named)} (not fully blocked)" if allowed_named
                         else "No AI crawler blocks found (default: allowed)"))
    if blocked:
        findings.append(_finding(
            "ai-crawlers-blocked", "ai", "high", "AI crawlers are blocked in robots.txt",
            [f"{b['name']}: {b.get('detail', 'Disallow: /')}" for b in blocked],
            "You are actively telling AI search systems not to read your site. If that was intentional (e.g., staging), fine; if not, you are invisible to AI answers.",
            "Remove or narrow the Disallow rules for the AI crawlers you want reading your site.",
            "AI search visibility", "quick"))
    if default_deny and not blocked:
        findings.append(_finding(
            "default-deny-robots", "ai", "high", "robots.txt blocks ALL crawlers",
            ["User-agent: * with Disallow: /"],
            "A wildcard Disallow: / tells every compliant crawler to go home - including Google and every AI crawler. If this is not a deliberate staging setup, your site is opting out of search entirely.",
            "Remove the wildcard Disallow: / (or scope it to the staging host) and keep specific rules per crawler instead.",
            "Search visibility", "quick"))

    valuable = [t for t in dict.fromkeys(p["schema_types"]) if t in VALUABLE_SCHEMA]
    checks.append(_check("structured-data", "ai", "Structured data (JSON-LD)",
                         "pass" if len(valuable) >= 3 else "warn" if valuable else "fail",
                         f"Found: {', '.join(valuable)}" if valuable else "No JSON-LD structured data found on homepage"))
    if len(valuable) < 3:
        findings.append(_finding(
            "little-schema", "ai", "high" if not valuable else "medium",
            "No structured data found" if not valuable else "Minimal structured data",
            [f"JSON-LD types present: {', '.join(valuable)}"] if valuable else ["Zero application/ld+json blocks on the homepage"],
            "Structured data is machine-readable labeling that helps search engines and AI systems understand who you are, what you offer, and where you operate.",
            "Add Organization + WebSite schema sitewide, LocalBusiness schema if you serve a local area, and FAQPage where FAQs exist.",
            "Rich results and machine comprehension", "medium"))

    qh = p["question_headings"]
    checks.append(_check("question-content", "ai", "Question-based headings",
                         "pass" if qh >= 3 else "warn",
                         f"{qh} question-shaped H2/H3 headings on homepage"))
    if qh < 3:
        findings.append(_finding(
            "few-question-headings", "ai", "medium", "Few question-shaped headings",
            [f"{qh} question-form H2/H3 found on homepage"],
            'AI assistants gravitate to content that mirrors how people ask: "How much does X cost?", "Do you offer Y?". Question headings with a direct answer underneath are the most quotable format.',
            "Add an FAQ or Q&A section: real customer questions as headings, 2-4 sentence answers underneath.",
            "AI citation likelihood", "medium"))

    signals = []
    if p["has_lists"]:
        signals.append("bullet/numbered lists")
    if p["has_tables"]:
        signals.append("tables")
    if 0 < p["avg_paragraph_words"] <= 90:
        signals.append("short paragraphs")
    checks.append(_check("answer-format", "ai", "Answer-friendly formatting",
                         "pass" if len(signals) >= 2 else "warn",
                         f"Signals: {', '.join(signals)}" if signals else "No lists, tables, or scannable formatting detected"))

    machine_contact = p["tel_links"] > 0 or p["mailto_links"] > 0
    checks.append(_check("machine-contact", "ai", "Machine-readable contact info",
                         "pass" if machine_contact else "warn",
                         f"{p['tel_links']} tel: link(s), {p['mailto_links']} mailto: link(s)"))
    if not machine_contact:
        findings.append(_finding(
            "machine-contact", "ai", "low", "No click-to-call or email links",
            ["No tel: or mailto: links found on the homepage"],
            "Plain-text contact details are easy for humans and fragile for machines. Clickable links make your contact info unambiguous to assistants and crawlers.",
            "Use tel: and mailto: links for phone and email.",
            "Contact clarity for humans and AI", "quick"))

    checks.append(_check("og-ai-meta", "ai", "Descriptive meta tags for AI summaries",
                         "pass" if (og.get("og:title") and og.get("og:description")) else "warn",
                         "AI systems often reuse title/description/og text when describing your business"))

    proof = p["proof_signals"]
    proof_status = ("pass" if proof["count"] >= 3 else "warn" if proof["count"] >= 1
                    else "fail" if wc >= 300 else "na")
    checks.append(_check("first-hand-proof", "ai", "First-hand proof signals",
                         proof_status,
                         f"Found: {', '.join(proof['signals'])}" if proof["signals"]
                         else f"No test language, customer outcomes, benchmark numbers or author attribution on {wc} words of content" if wc >= 300
                         else "Not enough homepage text to evaluate"))
    if proof_status == "fail":
        findings.append(_finding(
            "no-first-hand-proof", "ai", "medium", "No first-hand proof on the homepage",
            [f"{wc} words of content with zero proof signals"],
            "Pages that hold rankings and get cited by AI assistants open with concrete receipts: exact test counts, latency deltas, dollar figures, real customer outcomes. FAQ schema, fresh dates and author bios are copied by every competitor in seconds; first-hand proof is not. Pages with zero proof signals read as commodity copy to buyers and retrieval models alike.",
            "Add one concrete, verifiable claim in the first two sentences (a test result, a customer number, a price delta with a real figure) and stack 3-4 proof types across the page: benchmarks, customer outcomes, aggregate numbers, author attribution.",
            "Trust, conversion and AI citation likelihood", "medium"))

    if wc >= 120:
        slop = p["slop_signals"]
        strong = slop["strong_signals"]
        slop_status = "pass" if strong == 0 else "fail" if strong >= 2 else "warn"
        checks.append(_check("ai-slop-language", "ai", "AI-slop language tells",
                             slop_status,
                             "Copy reads human: no em-dash clusters, contrast frames, slop vocabulary or chatbot artifacts"
                             if strong == 0 else
                             f"Em/en dashes: {slop['em_dashes']}, contrast frames: {slop['contrast_frames']}, slop vocabulary: {', '.join(slop['vocab_hits'][:4]) if slop['vocab_hits'] else '0'}, chatbot artifacts: {slop['chatbot_artifacts']}"))
        if slop_status == "fail":
            findings.append(_finding(
                "ai-slop-language", "content", "medium", "Homepage copy shows AI-generated language tells",
                [f"Em/en dashes: {slop['em_dashes']}",
                 f"Contrast frames (\"not just X, but Y\"): {slop['contrast_frames']}" if slop["contrast_frames"] else None,
                 f"AI vocabulary: {', '.join(slop['vocab_hits'])}" if slop["vocab_hits"] else None,
                 f"Chatbot artifacts: {slop['chatbot_artifacts']}" if slop["chatbot_artifacts"] else None],
                'Buyers and editors recognize AI filler instantly and leave; answer engines also under-quote generic prose. Em-dash clusters, "not just X, but Y" frames, puffery vocabulary ("seamless", "cutting-edge", "game-changing") and chatbot artifacts ("In this article, we\'ll explore") are the most frequent LLM punctuation and wording tells.',
                "Rewrite the flagged lines: state the fact plainly, replace puffery with numbers or mechanisms, break contrast frames, and prefer periods over em dashes. One editing pass is usually enough.",
                "Reader trust and AI quotation quality", "medium"))
    else:
        checks.append(_check("ai-slop-language", "ai", "AI-slop language tells",
                             "na", f"Not evaluated: homepage has {wc} words (factory evaluates at 120+)"))

    # ---- 4. Local ---------------------------------------------------------
    local_types = [t for t in dict.fromkeys(p["schema_types"]) if LOCAL_SCHEMA_RE.search(t)]
    checks.append(_check("localbusiness-schema", "local", "LocalBusiness / Organization schema",
                         "pass" if local_types else "warn",
                         f"Found: {', '.join(local_types)}" if local_types else "No LocalBusiness or Organization schema on homepage"))
    if not local_types:
        findings.append(_finding(
            "no-local-schema", "local", "medium", "No LocalBusiness schema markup",
            ["No LocalBusiness/Organization JSON-LD found"],
            "LocalBusiness schema spells out your name, address, phone, hours and services in a format search engines parse reliably.",
            "Add LocalBusiness JSON-LD with NAP, hours and geo coordinates.",
            "Local and AI visibility", "medium"))

    checks.append(_check("tel-link", "local", "Click-to-call link",
                         "pass" if p["tel_links"] > 0 else "warn",
                         f"{p['tel_links']} tel: link(s)" if p["tel_links"] else "No tel: links found"))
    if p["tel_links"] == 0:
        findings.append(_finding(
            "no-tel-link", "local", "medium", "Phone number is not click-to-call",
            ["No tel: links on the homepage"],
            "More than half of local-intent searches happen on a phone. If the number is not tappable, you lose the hottest leads.",
            "Wrap the phone number in <a href=\"tel:...\">.",
            "Mobile lead conversion", "quick"))

    checks.append(_check("address-visible", "local", "Address visible on site",
                         "pass" if (p["address_on_page"] or p["geo_meta"]) else "warn",
                         "Street-address pattern found in page text" if p["address_on_page"]
                         else "Geo meta tags found" if p["geo_meta"]
                         else "No street address or geo meta detected on homepage"))
    if not p["address_on_page"] and not p["geo_meta"]:
        findings.append(_finding(
            "no-address", "local", "low", "No address found on the homepage",
            ["No street-address pattern or geo meta tags detected"],
            "Consistent NAP (name, address, phone) on your site underpins local rankings. If you are a service-area business that hides its address, make sure your service areas are stated clearly instead.",
            "Display your address (or service areas) clearly on the homepage and contact page.",
            "Local relevance signals", "quick"))

    contact_page = next((pg for pg in pages if re.search(r"contact|about|location", pg["url"], re.I)), None)
    if contact_page is not None:
        checks.append(_check("nap-consistency", "local", "Contact info on contact/about page",
                             "pass" if (contact_page["tel_links"] > 0 or contact_page["phone_in_text"]) else "warn",
                             "Homepage has tel link; contact page checked" if p["tel_links"] > 0 else "Contact page checked for phone presence"))
    else:
        checks.append(_check("nap-consistency", "local", "Contact page check",
                             "na", "No contact/about page found in navigation sample"))

    loc = ctx.get("location")
    loc_in_title = bool(loc) and loc.split(",")[0].strip().lower() in title.lower()
    checks.append(_check("location-in-title", "local", "Location in title tag",
                         "na" if not loc else "pass" if loc_in_title else "warn",
                         "No location provided for this audit (pass --location to measure)" if not loc
                         else f'"{loc}" appears in the title' if loc_in_title
                         else f'Title does not mention "{loc}"'))
    if loc and not loc_in_title:
        findings.append(_finding(
            "location-title", "local", "medium", "Target location missing from homepage title",
            [f'Title: "{title}"', f"Provided location: {loc}"],
            "For local searches, city/area names in titles remain one of the strongest relevance signals.",
            "Work your city or service area into the homepage title naturally.",
            "Local pack eligibility", "quick"))

    checks.append(_check("map-embed", "local", "Map embed / geo signals",
                         "pass" if (p["map_embeds"] > 0 or p["geo_meta"]) else "warn",
                         f"{p['map_embeds']} map embed(s), geo meta: {p['geo_meta']}"))

    checks.append(_check("review-signals", "local", "Review markup",
                         "pass" if p["has_review_markup"] else "na",
                         "AggregateRating/Review schema found" if p["has_review_markup"]
                         else "No review markup on homepage (only add markup for real, on-page reviews)"))

    checks.append(_check("hours", "local", "Business hours",
                         "pass" if p["has_opening_hours"] else "warn",
                         "Hours found in structured data" if p["has_opening_hours"] else "No opening hours detected in structured data"))
    if not p["has_opening_hours"]:
        findings.append(_finding(
            "no-hours", "local", "low", "Business hours not machine-readable",
            ["No openingHours specification found"],
            'Hours in structured data (and on your Google Business Profile) feed "open now" searches, which convert extremely well.',
            "Add opening hours to your LocalBusiness schema and keep your Google Business Profile hours current.",
            '"Open now" visibility', "quick"))

    # ---- 5. Performance ---------------------------------------------------
    ttfb = ctx["ttfb_ms"]
    checks.append(_check("ttfb", "performance", "Server response time (TTFB)",
                         "pass" if ttfb <= 400 else "warn" if ttfb <= 900 else "fail",
                         f"{ttfb}ms to first byte from our crawler"))
    if ttfb > 900:
        findings.append(_finding(
            "slow-ttfb", "performance", "high", f"Slow server response ({ttfb}ms)",
            [f"Time to first byte: {ttfb}ms"],
            "Everything else on the page waits for the server. A slow first byte drags down every metric Google measures, including Core Web Vitals.",
            "Add page caching, check your hosting plan, or move to a host/CDN with edge caching.",
            "Every Core Web Vital", "medium"))

    kb = round(ctx["html_bytes"] / 1024)
    checks.append(_check("html-size", "performance", "HTML document size",
                         "pass" if kb <= 120 else "warn" if kb <= 300 else "fail",
                         f"{kb} KB of HTML"))
    if kb > 300:
        findings.append(_finding(
            "html-bloat", "performance", "medium", f"Large HTML document ({kb} KB)",
            [f"Homepage HTML: {kb} KB"],
            "Oversized HTML usually means builder bloat, inline everything, or rendering the whole site into one page. Mobile users on slow connections pay for every KB.",
            "Trim unused markup, move styles to compressed external files, and audit page-builder output.",
            "Load time, especially mobile", "medium"))

    n_scripts = len(p["script_srcs"])
    checks.append(_check("script-count", "performance", "External scripts",
                         "pass" if n_scripts <= 10 else "warn" if n_scripts <= 20 else "fail",
                         f"{n_scripts} external scripts, {p['inline_scripts']} inline blocks"))
    if n_scripts > 15:
        findings.append(_finding(
            "script-bloat", "performance", "high" if n_scripts > 25 else "medium",
            f"{n_scripts} external scripts loading",
            p["marketing_scripts"][:8] + [f"{n_scripts} total external script files"],
            "Every script is a network request that can block rendering. Marketing tags stack up over the years and nobody ever removes them.",
            "Audit your tag stack: remove tools you no longer use, consolidate overlapping ones, and load the rest deferred.",
            "Load time and mobile performance", "medium"))

    checks.append(_check("render-blocking", "performance", "Render-blocking resources (approx.)",
                         "pass" if (n_scripts <= 8 and p["stylesheets"] <= 4) else
                         "warn" if n_scripts <= 16 else "fail",
                         f"{n_scripts} scripts + {p['stylesheets']} stylesheets"))

    no_lazy = n_img - p["images_lazy"]
    checks.append(_check("lazy-images", "performance", "Image lazy loading",
                         "na" if n_img == 0 else "pass" if no_lazy <= 3 else
                         "warn" if no_lazy <= 8 else "fail",
                         "No images" if n_img == 0 else f"{no_lazy} of {n_img} images not lazy-loaded"))
    if no_lazy > 8:
        findings.append(_finding(
            "no-lazy-loading", "performance", "medium", f"{no_lazy} images load eagerly",
            [f"{no_lazy} of {n_img} images lack loading=\"lazy\""],
            "Browsers download non-lazy images immediately, even ones far below the fold. On image-heavy sites this is often the single biggest fix.",
            "Add loading=\"lazy\" to images below the fold (most CMSs can do this site-wide).",
            "Initial load time", "quick"))

    no_dims = n_img - p["images_with_dims"]
    checks.append(_check("image-dimensions", "performance", "Image dimensions set",
                         "na" if n_img == 0 else "pass" if no_dims / n_img < 0.3 else "warn",
                         f"{no_dims} of {n_img} images missing width/height"))

    checks.append(_check("perf-compression", "performance", "Compression enabled",
                         "pass" if enc else "warn",
                         enc if enc else "No Content-Encoding on HTML"))
    checks.append(_check("cache-headers", "performance", "Cache headers",
                         "pass" if ctx["cache_control"] else "warn",
                         ctx["cache_control"] or "No Cache-Control header on HTML response"))

    return checks, findings


# --------------------------------------------------------------------------
# Language signals (factory analyzeAi: first-hand proof + AI slop)
# --------------------------------------------------------------------------
def proof_signals(text_sample, schema_types_list):
    t = text_sample
    signals = []
    if re.search(r"we (tested|measured|benchmarked|analyzed|audited|ran|compared)|our (tests?|benchmarks?|measurements?|data|research|study|experiments?|results?)|in (our|the) lab|hands-on", t, re.I):
        signals.append("first-person test language")
    if re.search(r"case stud(y|ies)|customer (results|story|stories|success)|migrated|switched to|saved \$|\$[\d,]+ (saved|cut|reduced)|reduced .{0,30}by \d+%", t, re.I):
        signals.append("customer outcomes / case studies")
    if re.search(r"\b\d[\d,.]*\s*(k\+|m\+|\+)?\s*(customers|users|clients|deploys|installs|projects|sites|websites|businesses|reviews|requests|events|pages)\b", t, re.I):
        signals.append("aggregate usage numbers")
    if re.search(r"\b\d+(\.\d+)?\s?(ms|seconds?|fps|x faster|p9[59])\b", t, re.I):
        signals.append("concrete benchmark numbers")
    if any(x in schema_types_list for x in ("Person", "Article", "BlogPosting")):
        signals.append("author/attribution schema")
    return {"signals": signals, "count": len(signals)}


SLOP_WORDS = ["delve", "pivotal", "tapestry", "testament", "underscore",
              "seamless", "game-changing", "revolutionary", "cutting-edge",
              "groundbreaking", "next-generation", "world-class",
              "blazing-fast", "utilize", "leverage the",
              "in today's fast-paced"]


def slop_signals(text_sample):
    t = text_sample
    em_dashes = len(re.findall(r"[–—]", t))
    contrast = len(re.findall(r"not just .{2,40}, (?:it'?s|but) |it'?s not .{2,40}, it'?s ", t, re.I))
    vocab = [w for w in SLOP_WORDS
             if re.search(r"\b" + re.escape(w).replace(r"\ ", r"\s+") + r"\b", t, re.I)]
    artifacts = len(re.findall(r"in this (article|post|guide), we|let'?s dive in|i hope this helps|as we have seen", t, re.I))
    strong = ((1 if em_dashes >= 5 else 0) + (1 if contrast >= 1 else 0)
              + (1 if len(vocab) >= 4 else 0) + (1 if artifacts >= 1 else 0))
    return {"em_dashes": em_dashes, "contrast_frames": contrast,
            "vocab_hits": vocab, "chatbot_artifacts": artifacts,
            "strong_signals": strong}


# --------------------------------------------------------------------------
# Scoring (factory computeCategoryScores / computeOverall / gradeFor)
# --------------------------------------------------------------------------
CATEGORIES = ["technical", "content", "ai", "local", "performance"]


def compute_scores(checks):
    scores = {}
    for cat in CATEGORIES:
        counted = [c for c in checks if c["category"] == cat and c["status"] != "na"]
        if not counted:
            scores[cat] = 0
            continue
        points = sum(1 if c["status"] == "pass" else 0.5 if c["status"] == "warn" else 0
                     for c in counted)
        scores[cat] = round(points / len(counted) * 100)
    local_na = sum(1 for c in checks if c["category"] == "local" and c["status"] == "na")
    if local_na >= 3:
        weights = {"technical": 0.28, "content": 0.28, "ai": 0.23, "performance": 0.21}
    else:
        weights = {"technical": 0.24, "content": 0.24, "ai": 0.20,
                   "performance": 0.18, "local": 0.14}
    total = wsum = 0.0
    for k, w in weights.items():
        total += scores[k] * w
        wsum += w
    scores["overall"] = round(total / wsum) if wsum else 0
    return scores


def grade_for(score):
    return "A" if score >= 90 else "B" if score >= 80 else "C" if score >= 70 \
        else "D" if score >= 55 else "F"


# --------------------------------------------------------------------------
# Savings + action plan + content ideas (factory savings.ts)
# --------------------------------------------------------------------------
SAVINGS_BASIS = ("Illustrative scenario, not a quote. We cannot see your "
                 "invoices or contracts; edit the assumptions in the "
                 "calculator below.")


def build_savings(ctx, findings):
    p = ctx["page"]
    codes = {f["code"] for f in findings}
    out = []

    tools = p["marketing_scripts"]
    redundancy = [t for t in tools if re.search(
        r"Clarity|Hotjar|Crazy Egg|Lucky Orange|Google Analytics|Google Tag Manager|Meta \(Facebook\) Pixel|TikTok Pixel|LinkedIn Insight|X \(Twitter\) Pixel|Pinterest", t)]
    out.append({
        "id": "tool-stack",
        "title": "1. Stop paying for marketing tools you do not need",
        "problem": "Marketing tags stack up over the years. We detected "
                   + ("no obvious marketing tools in your page code (either none, or they load elsewhere)."
                      if not tools else
                      f"{len(tools)} third-party marketing/analytics tool(s) running on your homepage"
                      + (f", including {', '.join(redundancy[:3])}" if redundancy else "") + ".")
                   + " Multiple analytics or heatmap tools often measure the same thing, and multiple ad pixels often duplicate tracking.",
        "evidence": (["No recognized analytics/chat/ad scripts found in homepage HTML",
                      "Verify your stack in your CMS or tag manager"] if not tools else
                     [f"Detected: {t}" for t in tools[:8]] + [f"{len(tools)} tools total on the homepage alone"]),
        "cost": "Analytics, heatmap, chat and automation subscriptions typically run $15-$120 per month each. Duplicate tools are pure waste; even necessary ones often sit on tiers you have outgrown or never needed.",
        "fix": "Inventory your stack this week: keep one analytics tool (Google Analytics is free), one chat tool at most, and the ad pixels you actually advertise with. Cancel the rest. Check renewal dates before canceling to avoid paying twice.",
        "savingsMin": 240 if len(tools) >= 4 else 0,
        "savingsMax": 1440 if len(tools) >= 4 else 480 if len(tools) >= 2 else 240,
        "basis": SAVINGS_BASIS,
        "assumptions": ["Assumes $20-$60/month for each redundant subscription",
                        "Assumes 1-3 tools are removable without losing data you use"],
        "confidence": "Medium" if len(redundancy) >= 3 else "Low",
        "nextStep": "List every marketing subscription you pay for and mark which reports you actually read."})

    ttfb = ctx["ttfb_ms"]
    slow_ev, slow_score = [], 0
    if ttfb > 900:
        slow_ev.append(f"Server response {ttfb}ms (target: under 800ms)")
        slow_score += 2
    elif ttfb > 500:
        slow_ev.append(f"Server response {ttfb}ms (could be faster)")
        slow_score += 1
    no_lazy = len(p["images"]) - p["images_lazy"]
    if no_lazy > 8:
        slow_ev.append(f"{no_lazy} images load eagerly (no lazy loading)")
        slow_score += 2
    if len(p["script_srcs"]) > 15:
        slow_ev.append(f"{len(p['script_srcs'])} external scripts loading")
        slow_score += 1
    html_kb = round(ctx["html_bytes"] / 1024)
    if html_kb > 300:
        slow_ev.append(f"HTML document is {html_kb} KB")
        slow_score += 1
    if "no-compression" in codes:
        slow_ev.append("No text compression enabled")
        slow_score += 1
    out.append({
        "id": "speed-waste",
        "title": "2. Stop wasting money on a slow website",
        "problem": ("Your site has measurable speed problems: " + "; ".join(slow_ev[:3])
                    + ". Every slow visit raises hosting/CDN bills and quietly lowers the conversion rate of the traffic you already paid for."
                    if slow_score >= 2 else
                    "Your site is not badly slow, but there are easy wins: "
                    + ("; ".join(slow_ev) or "minor optimization opportunities in images and scripts") + "."),
        "evidence": slow_ev or [f"Server response {ttfb}ms",
                                f"{len(p['images'])} images, {len(p['script_srcs'])} scripts"],
        "cost": "Slow sites cost money twice: bigger hosting/CDN bills to serve bloated pages, and lost conversions from visitors who give up. Speed fixes are also cheaper than buying more traffic.",
        "fix": "Compress and resize images, add lazy loading, remove unused scripts, enable caching/compression, and review whether your hosting plan matches your traffic.",
        "savingsMin": 240 if slow_score >= 3 else 120,
        "savingsMax": 960 if slow_score >= 3 else 480,
        "basis": SAVINGS_BASIS,
        "assumptions": ["Assumes a hosting/CDN upgrade-or-downgrade decision worth $10-$80/month",
                        "Excludes conversion upside, which is tracked separately in the calculator"],
        "confidence": "High" if slow_score >= 3 else "Medium" if slow_score >= 1 else "Low",
        "nextStep": "Run your URL through PageSpeed Insights (free) and fix the image issues first; they are usually the biggest."})

    cta_count = len(p["cta_links"])
    weak_cta = cta_count < 3
    no_forms = p["forms"] == 0
    no_tel = p["tel_links"] == 0
    conv_ev = [f"Only {cta_count} clear call-to-action link(s) found on the homepage" if weak_cta
               else f"{cta_count} call-to-action style links found"]
    if no_forms:
        conv_ev.append("No contact/quote forms detected on the homepage")
    if no_tel:
        conv_ev.append("Phone number is not click-to-call")
    if "thin-home" in codes:
        conv_ev.append(f"Homepage has only {p['word_count']} words of persuasive text")
    out.append({
        "id": "convert-first",
        "title": "3. Get more out of the traffic you already have",
        "problem": "Before spending another dollar on ads or SEO, make sure your website converts the visitors it already gets. "
                   + ("Right now the path from visitor to lead looks weak: " + "; ".join(conv_ev[:2]) + "."
                      if (weak_cta or no_forms) else
                      "Your conversion path looks reasonable; small wording and placement tests can still lift it."),
        "evidence": conv_ev,
        "cost": "Every visitor you fail to convert is marketing money already spent. If you buy traffic, a weak conversion path multiplies that waste on every click.",
        "fix": "Put one primary call to action above the fold, add a short contact/quote form on every key page, make the phone number tappable, and state your offer in the first screen.",
        "savingsMin": 300 if (weak_cta or no_forms) else 120,
        "savingsMax": 2400 if (weak_cta or no_forms) else 960,
        "basis": SAVINGS_BASIS,
        "assumptions": ["Scenario assumes a $100-$400/month ad or marketing budget and a 20-50% relative improvement in conversion rate",
                        "Illustrative only: real gains depend on your offer, pricing and traffic quality"],
        "confidence": "Medium" if (weak_cta or no_forms) else "Low",
        "nextStep": "Open your homepage on a phone and ask: within 5 seconds, could a stranger tell what you do and how to contact you?"})

    import datetime
    stale_ev = []
    if p["recent_year"] is not None and datetime.date.today().year - p["recent_year"] > 2:
        stale_ev.append(f"Most recent year mentioned on homepage: {p['recent_year']}")
    if "thin-pages" in codes:
        stale_ev.append("Multiple sampled pages are thin on content")
    if "no-llms-txt" in codes:
        stale_ev.append("No llms.txt (nobody has tended to AI search setup)")
    if "little-schema" in codes:
        stale_ev.append("Structured data has not been set up")
    out.append({
        "id": "automate-repetitive",
        "title": "4. Replace repetitive agency and content chores with automation",
        "problem": "Routine marketing work — monthly reports, social posts, content updates, SEO housekeeping — is where small businesses quietly burn hours or retainers. "
                   + ("Signals from your site suggest this maintenance is drifting: " + "; ".join(stale_ev[:2]) + "."
                      if stale_ev else "Your site is well kept; the opportunity is keeping it that way for less effort."),
        "evidence": stale_ev or ["Site structure is maintainable; recurring work (reports, posts, monitoring) can be templated"],
        "cost": "If outsourced, content updates, posting and reporting commonly run $200-$1,000/month on retainer. If done in-house, it is hours you could bill elsewhere.",
        "fix": "Template the repeatables: a one-page monthly report, a batch of social posts per service, an SEO checklist run quarterly. Automate drafting with AI and keep human review.",
        "savingsMin": 600, "savingsMax": 3600,
        "basis": SAVINGS_BASIS,
        "assumptions": ["Assumes 2-8 hours/month of repetitive work at a $25-$75/hour effective rate",
                        "Assumes automation covers half to three quarters of that work"],
        "confidence": "Medium" if len(stale_ev) >= 2 else "Low",
        "nextStep": "Write down what you (or your agency) do every month. Circle anything a template or a scheduled audit could do."})

    topics = [h for h in p["h2"] if len(h) > 8][:4]
    ideas = build_content_ideas(ctx)
    out.append({
        "id": "content-engine",
        "title": "5. Create more marketing content without hiring a production team",
        "problem": "You already have the raw material: services, photos, reviews, FAQs"
                   + (f', and sections like "{topics[0]}"' if topics else "")
                   + ". Turning that into memes, graphics and short videos is the part most businesses never get to.",
        "evidence": ideas[:3],
        "cost": "Agencies commonly charge $300-$1,500/month for social content packages. The Plunder & Riffle engine integrated into this app generates meme creatives, social copy, slideshows and stick-figure videos from your own site, with preview-before-publish.",
        "fix": "Use the free content studio in this app: it reads your audit, drafts the briefs, and calls the live Plunder & Riffle MCP to generate real creatives you can preview and download.",
        "savingsMin": 600, "savingsMax": 4800,
        "basis": SAVINGS_BASIS,
        "assumptions": ["Assumes replacing part of a $50-$150/month social content package, or 4-10 hours/month of DIY design work",
                        "P&R list pricing is per-generation (see the content studio); first tier of calls each month is free under P&R BYOK pricing"],
        "confidence": "Medium",
        "nextStep": "Scroll to the content studio below and generate your first free sample."})
    return out


def build_content_ideas(ctx):
    p = ctx["page"]
    name = ctx.get("business_name") or ctx["host"]
    industry = ctx.get("industry") or "business"
    topics = [h for h in p["h2"] if 6 < len(h) < 80][:6]
    ideas = [f'Meme: the "before you called {name} vs after" transformation, built from your homepage story',
             f'Promo graphic: "{p["h1"][0] if p["h1"] else industry + " done right"}" with your phone number and a strong hook']
    if topics:
        ideas.append(f'Short video: answer "{topics[0]}" in 30 seconds, captions on screen')
    if len(topics) > 1:
        ideas.append(f'Carousel slideshow: 5 slides walking through "{topics[1]}"')
    ideas.append(f"Stick-figure skit: a customer's day ruined by a slow website, fixed by {name}")
    ideas.append("Caption pack: 10 ready-to-post lines about your services and service area")
    if len(topics) > 2:
        ideas.append(f'Meme series: common myths about "{topics[2]}"')
    ideas.append("Best-of reel: your best photos/screens assembled into a countdown video")
    return ideas


def build_action_plan(findings, savings):
    order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    srt = sorted(findings, key=lambda f: order[f["severity"]])
    today = [f["action"] for f in srt if f["effort"] == "quick" and f["severity"] in ("critical", "high")][:5]
    today += [f["action"] for f in srt if f["effort"] == "quick" and f["severity"] == "medium"][:2]
    week = [f["action"] for f in srt
            if f["effort"] == "medium" or (f["effort"] == "quick" and f["severity"] not in ("high", "critical"))][:4]
    if len(savings) > 2:
        week.append(savings[2]["nextStep"])
    month = []
    for i in (0, 3, 4):
        if len(savings) > i:
            month.append(savings[i]["nextStep"])
    month += ["Set up Google Search Console if you have not yet, submit your sitemap, and re-run this audit in 30 days to compare.",
              "Claim and complete your Google Business Profile; keep hours, services and photos current."]
    dedupe = lambda xs: list(dict.fromkeys(x for x in xs if x))
    return {"today": dedupe(today)[:6], "week": dedupe(week)[:5], "month": dedupe(month)[:5]}


# --------------------------------------------------------------------------
# Limited mode (factory pipeline.runLimitedAudit)
# --------------------------------------------------------------------------
LIMITED_UNMEASURED = ["content", "local", "performance"]


def limited_checks(ctx):
    """The factory's limited check set — every value a real measurement —
    plus na placeholders for the full-mode checks that cannot run."""
    checks, findings = [], []
    block = ctx["bot_block"]
    https = ctx["final_url"].startswith("https://")
    hops = len(ctx["redirect_chain"])
    blocked = [c for c in ctx["ai_crawlers"] if c["policy"] == "blocked"]

    checks.append(_check("https", "technical", "HTTPS secure connection",
                         "pass" if https else "fail",
                         "Site served over HTTPS" if https else "Site served over plain HTTP"))
    checks.append(_check("reachability", "technical", "Server responds",
                         "pass" if ctx["status"] is not None else "fail",
                         f"Server responded HTTP {ctx['status']} to our crawler"
                         + (" (with bot protection)" if block["blocked"] else "")
                         if ctx["status"] is not None else (ctx["error"] or "No response")))
    checks.append(_check("redirects", "technical", "Redirect chain is short",
                         "pass" if hops <= 2 else "warn" if hops <= 4 else "fail",
                         "No redirects before the response" if hops == 0 else f"{hops} redirect(s) before the response"))
    checks.append(_check("robots-txt", "technical", "robots.txt present",
                         "pass" if ctx["robots_found"] else "fail",
                         "robots.txt was reachable and was parsed" if ctx["robots_found"]
                         else "robots.txt not reachable (blocked or missing)"))
    smap = ctx["sitemap"]
    checks.append(_check("robots-sitemap", "technical", "Sitemap reachable",
                         "pass" if smap["found"] else "warn" if ctx["robots_sitemaps"] else "fail",
                         f"Sitemap answered with {smap['url_count']} URLs" if smap["found"]
                         else f"robots.txt declares {len(ctx['robots_sitemaps'])} sitemap URL(s) but they did not answer our request" if ctx["robots_sitemaps"]
                         else "No sitemap declared or reachable"))
    checks.append(_check("bot-access", "technical", "Automated crawler access",
                         "fail" if block["blocked"] else "warn",
                         block["detail"] or "Page content could not be read"))

    llms = ctx["llms"]
    checks.append(_check("llms-txt", "ai", "llms.txt file",
                         "pass" if llms["present"] else "warn",
                         f"Found ({llms['bytes']} bytes)" if llms["present"] else "No /llms.txt reachable (blocked or missing)"))
    checks.append(_check("ai-crawler-access", "ai", "AI crawler access (robots.txt)",
                         "warn" if not ctx["robots_found"] else
                         "fail" if blocked or ctx["default_deny"] else "pass",
                         "No robots.txt reachable: policies unknown" if not ctx["robots_found"]
                         else f"Blocked in robots.txt: {', '.join(b['name'] for b in blocked)}" if blocked
                         else "Blocked: all crawlers (User-agent: * Disallow: /)" if ctx["default_deny"]
                         else "No AI crawler blocks in robots.txt (default: allowed)"))
    for cid, label in (("structured-data", "Structured data (JSON-LD)"),
                       ("question-content", "Question-based headings"),
                       ("answer-format", "Answer-friendly formatting")):
        checks.append(_check(cid, "ai", label, "na",
                             "Could not verify: page content was not readable"))

    robots_story = ("robots.txt also blocks: " + ", ".join(b["name"] for b in blocked) if ctx["robots_found"] and blocked
                    else "robots.txt does not block AI crawlers - but the firewall blocks them in practice" if ctx["robots_found"]
                    else "robots.txt was not reachable either")
    findings.append(_finding(
        "bot-challenge", "ai", "critical",
        "Bot protection challenges automated crawlers" if block["kind"] == "challenge" else "Automated crawler access refused",
        [block["detail"] or "Page content could not be read",
         f"Response status: {ctx['status'] if ctx['status'] is not None else 'no response'}",
         f"Server: {ctx['server']}" if ctx["server"] else "Server header hidden",
         robots_story],
        "Verified search-engine bots (like Googlebot) usually pass CDN bot checks, but most AI crawlers (GPTBot, ClaudeBot, PerplexityBot and friends) have no verified-bot status in many firewall setups - they hit the same wall we did. A wide bot wall can leave you invisible in AI answers and wrong in third-party SEO tools, without you ever seeing it in analytics.",
        "Ask whoever manages your hosting/CDN to allowlist known-good crawlers (search-engine verification and the major AI crawler user-agents) and review any \"Bot Fight Mode\" or challenge rules that apply to the whole site. Then re-run this audit - a full report unlocks once our crawler can read the page.",
        "AI search visibility and audit accuracy", "medium"))
    if not https:
        findings.append(_finding(
            "no-https", "technical", "critical", "No HTTPS on the audited URL",
            [f"Final URL scheme: {'https' if https else 'http'}"],
            'HTTPS is table stakes: browsers flag plain-HTTP pages as "Not secure" and search engines treat it as a ranking signal.',
            "Install a TLS certificate and redirect all HTTP traffic to HTTPS (many CDNs do this in one toggle).",
            "Trust, browser warnings, rankings", "quick"))
    if ctx["default_deny"]:
        findings.append(_finding(
            "default-deny-robots", "technical", "critical", "robots.txt blocks ALL crawlers",
            ["User-agent: * with Disallow: /"],
            "A wildcard Disallow: / tells every compliant crawler to go home - including Google. If this is not a deliberate staging setup, your site is opting out of search entirely.",
            "Remove the wildcard Disallow: / (or scope it to the staging host) and keep specific rules per crawler instead.",
            "Search visibility", "quick"))
    if blocked:
        findings.append(_finding(
            "ai-crawlers-blocked", "ai", "high", "AI crawlers are blocked in robots.txt",
            [f"{b['name']}: {b.get('detail', 'Disallow: /')}" for b in blocked],
            "You are actively telling AI search systems not to read your site. If that was intentional (e.g., staging), fine; if not, you are invisible to AI answers.",
            "Remove or narrow the Disallow rules for the AI crawlers you want reading your site.",
            "AI search visibility", "quick"))
    if not ctx["robots_found"]:
        findings.append(_finding(
            "no-robots", "technical", "medium", "No reachable robots.txt",
            [f"Request to {ctx['origin']}/robots.txt returned no parseable content"],
            "robots.txt tells search engines (and AI crawlers) what to crawl. Its absence is usually safe but removes your control.",
            "Publish a robots.txt that references your sitemap and, if you like, explicit AI-crawler rules.",
            "Crawl control", "quick"))
    if not smap["found"] and not ctx["robots_sitemaps"]:
        findings.append(_finding(
            "no-sitemap", "technical", "medium", "No sitemap found",
            ["No sitemap declared in robots.txt; /sitemap.xml and /sitemap_index.xml did not answer"],
            "A sitemap is how you hand search engines your full list of important URLs. Without one, discovery relies on links alone.",
            "Publish an XML sitemap (most CMS platforms generate one) and declare it in robots.txt.",
            "Crawl coverage", "quick"))
    elif not smap["found"]:
        findings.append(_finding(
            "no-sitemap", "technical", "medium", "Declared sitemap not reachable",
            [f"robots.txt declares {len(ctx['robots_sitemaps'])} sitemap URL(s), but the request was blocked"],
            "You declare a sitemap that crawlers cannot fetch - the declaration only helps when the file actually answers.",
            "Make sure the declared sitemap URLs are served without bot-protection challenges, then re-run this audit.",
            "Crawl coverage", "quick"))
    if not llms["present"]:
        findings.append(_finding(
            "no-llms-txt", "ai", "low", "No llms.txt file",
            ["Request to /llms.txt returned no content"],
            "llms.txt is a young proposal for giving AI assistants a curated map of your site. It is optional today, cheap to add, and impossible to use if it does not exist.",
            "Create a simple /llms.txt listing your key pages with one-line descriptions.",
            "AI assistant discoverability", "quick"))
    if hops >= 4:
        findings.append(_finding(
            "redirect-chain", "technical", "low", "Long redirect chain",
            [f"{hops} redirects before the response"] + ctx["redirect_chain"][:5],
            "Every hop adds latency and dilutes signals; crawlers follow a few redirects but users pay the wait.",
            "Point the original URL directly at the final destination and update internal links to skip the hops.",
            "Speed and crawl efficiency", "medium"))
    return checks, findings


# Full-mode check ids, for na placeholders in limited mode.
FULL_CHECK_IDS = [
    ("https", "technical"), ("redirect-chain", "technical"),
    ("ai-block-headers", "technical"), ("robots-txt", "technical"),
    ("robots-sitemap", "technical"), ("xml-sitemap", "technical"),
    ("indexable", "technical"), ("canonical", "technical"),
    ("viewport", "technical"), ("security-headers", "technical"),
    ("broken-links", "technical"), ("compression", "technical"),
    ("favicon", "technical"), ("lang", "technical"),
    ("title", "content"), ("meta-description", "content"), ("h1", "content"),
    ("heading-structure", "content"), ("alt-coverage", "content"),
    ("internal-links", "content"), ("home-word-count", "content"),
    ("thin-pages", "content"), ("title-uniqueness", "content"),
    ("og-tags", "content"), ("freshness-signals", "content"),
    ("llms-txt", "ai"), ("ai-crawler-access", "ai"),
    ("structured-data", "ai"), ("question-content", "ai"),
    ("answer-format", "ai"), ("machine-contact", "ai"),
    ("og-ai-meta", "ai"), ("first-hand-proof", "ai"),
    ("ai-slop-language", "ai"),
    ("localbusiness-schema", "local"), ("tel-link", "local"),
    ("address-visible", "local"), ("nap-consistency", "local"),
    ("location-in-title", "local"), ("map-embed", "local"),
    ("review-signals", "local"), ("hours", "local"),
    ("ttfb", "performance"), ("html-size", "performance"),
    ("script-count", "performance"), ("render-blocking", "performance"),
    ("lazy-images", "performance"), ("image-dimensions", "performance"),
    ("perf-compression", "performance"), ("cache-headers", "performance"),
]


# --------------------------------------------------------------------------
# Sampling + link checks (factory pipeline pickSampleUrls / checkLinks)
# --------------------------------------------------------------------------
def pick_sample_urls(parser, final_url, max_pages=5):
    host = safe_host(final_url)
    scored, seen = [], set()
    for link in parser.links:
        absu = link["abs"]
        if safe_host(absu) != host or ASSET_EXT.search(absu):
            continue
        if absu in seen:
            continue
        if re.search(r"/(contact|about|services?|service-areas?|pricing|menu|products?|locations?)(/|$|-)", absu, re.I):
            score = 10
        elif CTA_TEXT.search(link["text"]) or CTA_TEXT.search(absu):
            score = 6
        elif absu.rstrip("/") == final_url.rstrip("/"):
            continue  # the homepage itself (factory scores it -1: skip)
        else:
            score = 2
        seen.add(absu)
        scored.append((absu, score))
    scored.sort(key=lambda x: -x[1])
    return [u for u, _ in scored[:max_pages]]


def check_links(parser, final_url, max_links=10):
    host = safe_host(final_url)
    internal, external = [], []
    for link in parser.links:
        absu = link["abs"]
        if ASSET_EXT.search(absu):
            continue
        (internal if safe_host(absu) == host else external).append(absu)
    picks, seen = [], set()
    for arr in (internal, external):
        for u in arr:
            if len(picks) >= max_links:
                break
            if u not in seen:
                seen.add(u)
                picks.append(u)
        if len(picks) >= max_links:
            break
    results = []
    for u in picks:
        r = fetch(u, timeout=8, method="HEAD")
        status = r["status"]
        if status in (405, 501, 403):
            status = fetch(u, timeout=8, method="GET")["status"]
        results.append({"url": u, "status": status,
                        "ok": status is not None and 200 <= status < 400,
                        "internal": safe_host(u) == host})
    return results


def page_signals(p, html, text):
    """Assemble the page-signal dict the analyzers read (factory ParsedPage
    equivalents + the v1 field names consumers already use)."""
    words = len(text.split()) if text else 0
    types, ld_errors = schema_types(p.jsonld)
    srcs_text = " ".join(p.script_srcs)
    marketing = [name for name, rx in MARKETING_SIGNATURES if rx.search(srcs_text)]
    cta = []
    for link in p.links:
        if CTA_TEXT.search(link["text"]) or CTA_TEXT.search(link["abs"]):
            cta.append(link["text"] or link["abs"])
    if p.tel_links:
        cta.append("click-to-call (tel:) link")
    if p.mailto_links:
        cta.append("email (mailto:) link")
    cta = list(dict.fromkeys(cta))[:12]
    years = [int(y) for y in re.findall(r"\b(20[0-2]\d)\b", text)
             if 2015 <= int(y) <= 2035]
    q_h2 = [h for h in p.h2 if re.match(
        r"(?i)^(how|what|why|can|do|does|is|are|where|when|which|who)\b", h)
        or h.rstrip().endswith("?")]
    internal = [l for l in p.links
                if safe_host(l["abs"]) == safe_host(p.base_url)]
    return {
        "title": " ".join(p.title.split()),
        "meta_description": p.meta.get("description", ""),
        "meta_robots": p.meta.get("robots", ""),
        "canonical": p.canonical,
        "viewport": "viewport" in p.meta,
        "lang": p.lang,
        "favicon": p.favicon,
        "h1": p.h1, "h2": p.h2, "h3": p.h3,
        "h2_count": len(p.h2), "h3_count": len(p.h3),
        "question_h2_count": len(q_h2),
        "question_headings": sum(1 for h in p.h2 + p.h3 if QUESTION_START.search(h)),
        "word_count": words,
        "images": p.imgs,
        "images_lazy": sum(1 for i in p.imgs if i["loading"] == "lazy"),
        "images_with_dims": sum(1 for i in p.imgs if i["has_dims"]),
        "internal_links": len(internal),
        "total_links": len(p.links),
        "tel_links": p.tel_links, "mailto_links": p.mailto_links,
        "forms": p.forms,
        "script_srcs": p.script_srcs, "inline_scripts": p.inline_scripts,
        "stylesheets": p.stylesheets,
        "marketing_scripts": marketing, "cta_links": cta,
        "og": {k: bool(p.meta.get(k)) for k in
               ["og:title", "og:description", "og:image", "og:type"]},
        "address_on_page": bool(ADDRESS_RE.search(text)),
        "geo_meta": p.geo_meta,
        "map_embeds": p.map_embeds,
        "map_embed": p.map_embeds > 0 or p.geo_meta,
        "phone_in_text": bool(PHONE_RE.search(text)),
        "has_lists": p.has_lists, "has_tables": p.has_tables,
        "paragraph_count": p.paragraphs,
        "avg_paragraph_words": round(words / p.paragraphs) if p.paragraphs else 0,
        "time_tags": p.time_tags, "time_with_datetime": p.time_with_datetime,
        "recent_year": max(years) if years else None,
        "copyright_years": sorted(set(re.findall(
            r"(?:©|&copy;|Copyright)\s*(20\d{2})", html))),
        "schema_types": types, "schema_blocks": len(p.jsonld),
        "schema_parse_errors": ld_errors,
        "valuable_types": [t for t in types if t in VALUABLE_SCHEMA],
        "has_local_business": any(
            "LocalBusiness" in t or t in
            ("Organization", "ProfessionalService", "LegalService",
             "MedicalBusiness", "Dentist", "Attorney") for t in types),
        "has_local_schema_factory": any(LOCAL_SCHEMA_RE.search(t) for t in types),
        "has_review_markup": any(t in ("Review", "AggregateRating") for t in types),
        "has_opening_hours": bool(re.search(r'"openingHours"', html)),
        "proof_signals": proof_signals(text[:20000], types),
        "slop_signals": slop_signals(text[:20000]),
    }


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def parse_args(argv):
    args = {"url": None, "location": None, "name": None, "industry": None}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--location" and i + 1 < len(argv):
            args["location"] = argv[i + 1]
            i += 2
        elif a == "--name" and i + 1 < len(argv):
            args["name"] = argv[i + 1]
            i += 2
        elif a == "--industry" and i + 1 < len(argv):
            args["industry"] = argv[i + 1]
            i += 2
        elif args["url"] is None:
            args["url"] = a
            i += 1
        else:
            i += 1
    return args


def main():
    args = parse_args(sys.argv[1:])
    if not args["url"]:
        print(json.dumps({"error": "usage: seo_gap_scan.py <url> [--location X] [--name Y] [--industry Z]"}))
        return 1
    url = args["url"]
    if not re.match(r"(?i)^https?://", url):
        url = "https://" + url

    home = fetch(url)
    # Factory retry: one alternate www/non-www attempt when the first
    # fetch failed outright and no bot block was detected.
    block = detect_bot_block(home)
    if (not home["body"] or home["error"]) and not block["blocked"] and home["status"] is None:
        parts0 = urlparse(url)
        alt = None
        if parts0.netloc.startswith("www."):
            alt = url.replace("//www.", "//", 1)
        elif parts0.netloc:
            alt = url.replace("//", "//www.", 1)
        if alt:
            alt_res = fetch(alt)
            if alt_res["body"] and not alt_res["error"]:
                home = alt_res
                block = detect_bot_block(home)

    final = home["final_url"] or url
    parts = urlparse(final)
    origin = f"{parts.scheme}://{parts.netloc}"
    host = parts.netloc
    html = home["body"].decode("utf-8", "replace")
    headers = home["headers"]

    p = PageParser(base_url=final)
    if html:
        try:
            p.feed(html)
        except Exception:
            pass
    text = " ".join(" ".join(p.text_parts).split())
    words = len(text.split()) if text else 0

    # --- auxiliary files (factory fetchRobots / fetchSitemap / fetchLlms)
    robots_res = fetch(origin + "/robots.txt")
    robots_body = robots_res["body"].decode("utf-8", "replace") if robots_res["status"] == 200 else ""
    robots_found = bool(robots_body.strip()) and not robots_body.lstrip().startswith("<")
    robots_text = robots_body if robots_found else ""
    smaps, groups = parse_robots_groups(robots_text) if robots_text else ([], [])
    ai_crawlers = factory_crawler_policies(groups)
    default_deny = wildcard_default_deny(groups)

    sitemap = {"url": None, "present": False, "url_count": 0, "is_index": False}
    candidates = [s for s in smaps if s.startswith("http")] \
        + [origin + "/sitemap.xml", origin + "/sitemap_index.xml"]
    for cand in dict.fromkeys(candidates):
        r = fetch(cand)
        if r["status"] != 200:
            continue
        body = r["body"].decode("utf-8", "replace")
        if not re.search(r"<(urlset|sitemapindex)", body, re.I):
            continue
        sitemap = {"url": cand, "present": True,
                   "url_count": len(re.findall(r"<loc>", body)),
                   "is_index": bool(re.search(r"<sitemapindex", body, re.I))}
        break

    llms_res = fetch(origin + "/llms.txt")
    llms_body = llms_res["body"] if llms_res["status"] == 200 else b""
    llms = {"present": bool(llms_body.strip())
            and not llms_body.decode("utf-8", "replace").lstrip().startswith("<"),
            "bytes": len(llms_body) if llms_res["status"] == 200 else 0}

    # --- mode: factory limited vs full; v1 `limited` house gate kept
    house_limited = bool(home["error"] or home["status"] in (401, 403, 429)
                         or words < 25 or block["blocked"])
    factory_limited = bool(block["blocked"] or home["status"] is None
                           or (home["status"] is not None and home["status"] >= 400))
    mode = "limited" if factory_limited else "full"
    limited_reason = None
    if mode == "limited":
        limited_reason = (block["detail"] if block["blocked"]
                          else home["error"] or f"Homepage returned HTTP {home['status']}")

    page = page_signals(p, html, text)

    base_ctx = {
        "final_url": final, "origin": origin, "host": host,
        "status": home["status"], "error": home["error"],
        "headers": headers, "redirect_chain": home["redirect_chain"],
        "robots_found": robots_found, "robots_sitemaps": smaps,
        "ai_crawlers": ai_crawlers, "default_deny": default_deny,
        "sitemap": {"found": sitemap["present"], "url_count": sitemap["url_count"],
                    "is_index": sitemap["is_index"]},
        "llms": llms, "server": headers.get("server"),
        "bot_block": block,
    }

    sampled_pages, link_checks = [], []
    if mode == "full":
        # Compression probe: does the server offer gzip/br when asked?
        probe = fetch(final, accept_encoding="gzip, br")
        compression = probe["headers"].get("content-encoding") \
            or headers.get("content-encoding")

        sample_urls = pick_sample_urls(p, final)
        if not sample_urls:  # v1 fallback: sitemap order (documented deviation)
            smap_urls = []
            if sitemap["present"]:
                r = fetch(sitemap["url"])
                smap_urls = re.findall(r"<loc>\s*([^<]+?)\s*</loc>",
                                       r["body"].decode("utf-8", "replace"))
            sample_urls = [u for u in smap_urls
                           if u.rstrip("/") != final.rstrip("/")][:3]
        for u in sample_urls:
            r = fetch(u)
            pp = PageParser(base_url=r["final_url"] or u)
            if r["body"]:
                try:
                    pp.feed(r["body"].decode("utf-8", "replace"))
                except Exception:
                    pass
            ptext = " ".join(" ".join(pp.text_parts).split())
            sampled_pages.append({
                "url": u, "status": r["status"],
                "ok": bool(r["status"] and 200 <= r["status"] < 400 and r["body"]),
                "title": " ".join(pp.title.split()),
                "words": len(ptext.split()) if ptext else 0,
                "tel_links": pp.tel_links,
                "phone_in_text": bool(PHONE_RE.search(ptext))})
        link_checks = check_links(p, final)

        broken_internal = sum(1 for l in link_checks if l["internal"] and not l["ok"])
        broken_external = sum(1 for l in link_checks if not l["internal"] and not l["ok"])
        ctx = dict(base_ctx)
        ctx.update({
            "page": page, "headers": headers,
            "security_headers": {h: (h in headers) for h in
                                 ["strict-transport-security", "x-content-type-options",
                                  "x-frame-options", "referrer-policy",
                                  "content-security-policy"]},
            "compression": compression,
            "cache_control": headers.get("cache-control"),
            "sampled_pages": sampled_pages,
            "link_checks": link_checks,
            "broken_links": {"tested": len(link_checks),
                             "broken_internal": broken_internal,
                             "broken_external": broken_external},
            "ttfb_ms": home["ttfb_ms"], "html_bytes": len(home["body"]),
            "location": args["location"], "business_name": args["name"],
            "industry": args["industry"],
        })
        checks, findings = analyze(ctx)
        savings = build_savings(ctx, findings)
        action_plan = build_action_plan(findings, savings)
        content_ideas = build_content_ideas(ctx)
        unmeasured = []
    else:
        checks, findings = limited_checks(base_ctx)
        seen_ids = {c["id"] for c in checks}
        for cid, cat in FULL_CHECK_IDS:
            if cid not in seen_ids:
                checks.append(_check(cid, cat, cid, "na",
                                     "Not measured in limited mode: page content was not readable"))
        savings, action_plan, content_ideas = [], {"today": [], "week": [], "month": []}, []
        unmeasured = list(LIMITED_UNMEASURED)

    order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    findings = sorted(findings, key=lambda f: order[f["severity"]])
    scores = compute_scores(checks)
    if mode == "limited":
        for cat in unmeasured:
            scores[cat] = 0
    not_measured = [{"id": c["id"], "category": c["category"],
                     "reason": c["detail"]} for c in checks if c["status"] == "na"]

    out = {
        "input_url": url,
        "final_url": final,
        "limited": house_limited,
        "mode": mode,
        "limited_reason": limited_reason,
        "unmeasured": unmeasured,
        "engine": "seo_gap_scan 2.0 (SEO Audit Factory engine 1.3 port)",
        "fetch": {"status": home["status"], "error": home["error"],
                  "ttfb_ms": home["ttfb_ms"],
                  "ttfb_headers_ms": home["ttfb_headers_ms"],
                  "truncated": home["truncated"],
                  "html_bytes": len(home["body"]),
                  "https": parts.scheme == "https",
                  "hsts": "strict-transport-security" in headers,
                  "x_robots_tag": headers.get("x-robots-tag"),
                  "content_encoding": headers.get("content-encoding"),
                  "cache_control": headers.get("cache-control"),
                  "security_headers": {h: (h in headers) for h in
                                       ["x-content-type-options", "x-frame-options",
                                        "referrer-policy", "content-security-policy"]},
                  "redirect_chain": home["redirect_chain"],
                  "redirect_hops": len(home["redirect_chain"]),
                  "compression": compression if mode == "full" else None,
                  "bot_block": block,
                  "server": headers.get("server")},
        "robots": {"present": robots_found, "sitemaps_declared": smaps,
                   "ai_bot_policy": legacy_bot_policy(groups) if robots_text else {},
                   "ai_crawlers": ai_crawlers,
                   "default_deny": default_deny},
        "sitemap": {"url": sitemap["url"], "present": sitemap["present"],
                    "url_count": sitemap["url_count"],
                    "is_index": sitemap["is_index"]},
        "llms_txt": {"present": llms["present"], "bytes": llms["bytes"]},
        "page": {
            "title": page["title"], "title_len": len(page["title"]),
            "meta_description": page["meta_description"],
            "meta_description_len": len(page["meta_description"]),
            "meta_robots": page["meta_robots"],
            "canonical": page["canonical"], "viewport": page["viewport"],
            "lang": page["lang"], "favicon": page["favicon"],
            "h1": page["h1"], "h2_count": page["h2_count"],
            "h3_count": page["h3_count"],
            "question_h2_count": page["question_h2_count"],
            "question_headings": page["question_headings"],
            "word_count": page["word_count"],
            "images": len(page["images"]),
            "images_with_alt": sum(1 for i in page["images"] if (i["alt"] or "").strip()),
            "images_lazy": page["images_lazy"],
            "images_with_dims": page["images_with_dims"],
            "internal_links": page["internal_links"],
            "total_links": page["total_links"],
            "tel_links": page["tel_links"], "mailto_links": page["mailto_links"],
            "forms": page["forms"],
            "external_scripts": len(page["script_srcs"]),
            "inline_scripts": page["inline_scripts"],
            "stylesheets": page["stylesheets"],
            "marketing_scripts": page["marketing_scripts"],
            "cta_links": page["cta_links"],
            "og": page["og"],
            "address_on_page": page["address_on_page"],
            "geo_meta": page["geo_meta"],
            "map_embed": page["map_embed"], "map_embeds": page["map_embeds"],
            "phone_in_text": page["phone_in_text"],
            "has_lists": page["has_lists"], "has_tables": page["has_tables"],
            "paragraph_count": page["paragraph_count"],
            "avg_paragraph_words": page["avg_paragraph_words"],
            "proof_signals": page["proof_signals"],
            "slop_signals": page["slop_signals"],
            "recent_year": page["recent_year"],
            "freshness": {"time_tags": page["time_tags"],
                          "time_with_datetime": page["time_with_datetime"],
                          "copyright_years": page["copyright_years"]},
        },
        "schema": {"blocks": page["schema_blocks"],
                   "parse_errors": page["schema_parse_errors"],
                   "types": page["schema_types"],
                   "valuable_types": page["valuable_types"],
                   "has_local_business": page["has_local_business"],
                   "has_local_schema_factory": page["has_local_schema_factory"],
                   "has_review_markup": page["has_review_markup"],
                   "has_opening_hours": page["has_opening_hours"]},
        "sampled_pages": sampled_pages,
        "link_checks": link_checks,
        "broken_links": {"tested": len(link_checks),
                         "broken_internal": sum(1 for l in link_checks if l["internal"] and not l["ok"]),
                         "broken_external": sum(1 for l in link_checks if not l["internal"] and not l["ok"])},
        "checks": checks,
        "findings": findings,
        "scores": scores,
        "grade": grade_for(scores["overall"]),
        "savings": savings,
        "action_plan": action_plan,
        "content_ideas": content_ideas,
        "not_measured": not_measured,
        "notes": [
            "Performance numbers are a single lab-style fetch from this scanner, not Google field data (CrUX).",
            "We test a sample of links and pages, not the whole site.",
            "Savings figures are the factory's illustrative scenarios with stated assumptions, not quotes or measurements.",
        ],
    }
    print(json.dumps(out, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
