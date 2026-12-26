"""Check the deployable site, guide data, links and privacy boundaries offline."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
import json
import os
import re
import shutil
import subprocess
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, unquote, urljoin, urlsplit
from urllib.request import urlopen
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent
BASE = "https://soldierking04d.github.io/dev-creator-tools/"
SLUGS = """
claude-md-anti-slop-rules cursor-rules-minimal-diff-discipline
stateless-multi-agent-wal-memory agents-md-codex-claude-shared-config
stop-llm-context-rot-3kb-budget mcp-server-token-cost-circuit-breaker
ai-agent-pre-completion-test-gate vibe-coding-production-refactor-checklist
claude-code-subagent-context-isolation codex-cli-noninteractive-ci-recipes
cursor-large-monorepo-indexing-fix prevent-ai-test-mock-cheating
mcp-tool-schema-token-compression git-pre-commit-ai-diff-size-gate
tiktok-200-view-jail-technical-diagnosis ffmpeg-strip-ai-video-metadata-fingerprint
ffmpeg-loudnorm-14-lufs-shorts-tiktok youtube-shorts-0-3s-hook-retention-formula
short-video-cfr-gop-color-space-bt709-export desktop-vpn-zero-views-tiktok-sandbox-fix
ai-drama-commerce-pacing-cut-density-audit automated-ffprobe-preflight-qa-pipeline
instagram-reels-vfr-audio-desync-ffmpeg tiktok-shop-caption-safe-zone-overlay
ffmpeg-detect-black-frames-silence-gaps youtube-shorts-loop-seam-waveform-match
batch-burn-word-level-srt-subtitles-ffmpeg faceless-map-animation-ken-burns-ffmpeg
stripe-webhook-idempotency-postgresql double-entry-ledger-schema-postgresql
prevent-ai-credit-wallet-race-conditions-sql reconcile-stripe-payout-csv-with-orders-sql
handle-out-of-order-stripe-webhooks usage-based-ai-token-billing-database-design
audit-silent-revenue-leakage-saas-queries chargeback-refund-reversal-immutable-ledger
postgresql-advisory-locks-vs-select-for-update stripe-subscription-upgrade-proration-ledger
idempotency-key-expiration-cleanup-sql detect-zombie-subscriptions-webhook-drift
multi-currency-cents-rounding-ledger-sql ai-api-prepaid-wallet-auto-topup-race-fix
""".split()
PER_TOPIC = 14
TABS = ["agent-auditor", "video-preflight", "ledger-reconciler"]
SKUS = ["wahvap", "ayazln", "mskxvc"]
TOOLS = {
    "mcp-config-security-linter": "cmhntu", "ai-token-margin-calculator": "mskxvc",
    "postgres-lock-risk-explainer": "mskxvc", "stripe-webhook-state-simulator": "mskxvc",
    "gumroad-utm-funnel-calculator": "xrsiz", "ffmpeg-command-builder": "ayazln",
    "srt-reading-speed-auditor": "xrsiz", "cron-systemd-launchd-generator": "wahvap",
    "amazon-fba-stock-checker": "kfsdzt",
}
BATCH23 = {f"postgres-double-entry-ledger-p23-{part}": "pg23_" + campaign
           for part, campaign in zip("abc", ("job", "lock", "payout"))}
STORE = "soldierking8.gumroad.com"
ERRORS = []


def check(ok, message):
    if not ok:
        ERRORS.append(message)


def read(name):
    file = ROOT / name
    if not file.is_file() or not file.stat().st_size:
        ERRORS.append(f"Missing or empty file: {name}")
        return ""
    return file.read_text(encoding="utf-8")


class Page(HTMLParser):
    def __init__(self, name):
        super().__init__()
        self.name = name
        self.links, self.blocks, self.ids, self.meta = [], [], set(), {}
        self.anchors, self.scripts = [], []
        self.capture = None
        self.canonical = ""
        self.raw = read(name)
        self.feed(self.raw)
        self.close()
        check(self.capture is None, f"{name}: unclosed JSON-LD")

    def handle_starttag(self, tag, attrs):
        attr = dict(attrs)
        if "id" in attr:
            check(attr["id"] not in self.ids, f"{self.name}: duplicate id")
            self.ids.add(attr["id"])
        for key in ("href", "src", "action", "poster"):
            if attr.get(key):
                self.links.append(attr[key])
        if tag == "a" and "href" in attr:
            check(bool(attr["href"]), f"{self.name}: empty anchor")
            self.anchors.append(attr["href"] or "")
        if tag == "script" and attr.get("src"):
            check("defer" in attr, f"{self.name}: script must run after parsing")
            self.scripts.append(attr["src"])
        if tag == "meta":
            self.meta[attr.get("property") or attr.get("name")] = attr.get("content")
        if tag == "link" and attr.get("rel") == "canonical":
            self.canonical = attr.get("href")
        if tag == "script" and attr.get("type") == "application/ld+json":
            self.capture = []

    def handle_data(self, data):
        if self.capture is not None:
            self.capture.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self.capture is not None:
            try:
                self.blocks.append(json.loads("".join(self.capture)))
            except ValueError:
                ERRORS.append(f"{self.name}: invalid JSON-LD")
            self.capture = None


def check_link(name, link, pages):
    if link.startswith("data:image/"):
        return
    if link.startswith("/") or urlsplit(link).hostname == urlsplit(BASE).hostname:
        link = urljoin(BASE, link)
        if not link.startswith(BASE):
            ERRORS.append(f"{name}: link outside project path {link}")
            return
    if link.startswith(BASE):
        link = "/" + link[len(BASE):]
    parsed = urlsplit(link)
    if parsed.scheme or parsed.netloc:
        check(parsed.scheme == "https" and parsed.hostname and not parsed.username, f"{name}: unexpected URL {link}")
        if parsed.hostname == STORE:
            check(parsed.path in {"/l/" + sku for sku in (*SKUS, "xrsiz", "rsnbrb", "cmhntu", "kfsdzt")}, f"{name}: unknown SKU")
        if parsed.hostname in {"soldierking8.gumroad.com", "payhip.com"} or (
            parsed.hostname == "github.com" and parsed.path.startswith("/soldierking04d/")):
            q = parse_qs(parsed.query, keep_blank_values=True)
            check(all(len(q.get(key, [])) == 1 and q[key][0].strip()
                      for key in ("utm_source", "utm_medium", "utm_campaign")),
                  f"{name}: CTA missing attribution")
        return
    path = unquote(parsed.path)
    target = (ROOT / name).parent / path if path else ROOT / name
    if path.startswith("/"):
        target = ROOT / path.lstrip("/")
    if target.is_dir():
        target /= "index.html"
    target = target.resolve()
    if not target.is_relative_to(ROOT) or not target.is_file():
        ERRORS.append(f"{name}: unresolved link {link}")
        return
    dest = target.relative_to(ROOT).as_posix()
    if parsed.fragment and dest in pages:
        fragment = unquote(parsed.fragment)
        dynamic = dest == "index.html" and fragment in TABS and "#" + fragment in pages[dest].links
        check(dynamic or fragment in pages[dest].ids, f"{name}: unresolved fragment {link}")


def privacy():
    rules = {
        "home path": "/" + "Users" + "/",
        "email": r"[\w.%+-]+@[\w.-]+\.[a-zA-Z]{2,}\b",
        "phone": r"(?<![\w.])(?:\+\d{1,3}[- .]?)?(?:1[3-9]\d{9}|\(?\d{3}\)?[- .]\d{3}[- .]\d{4}|\+\d{10,15})(?!\d)",
        "credential": r"(?:\b(?:sk[-_]|rk_live_|gh[pousr]_|github_pat_|xox[baprs]-|AKIA|AIza|whsec_)[a-zA-Z0-9_-]{14,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[a-zA-Z0-9_.-]{16,})",
    }
    for file in ROOT.rglob("*"):
        rel = file.relative_to(ROOT)
        if any(part in {".git", "__pycache__", "node_modules"} for part in rel.parts) or not file.is_file():
            continue
        if file.suffix.lower() not in {".html", ".css", ".js", ".py", ".md", ".json", ".txt", ".xml", ".svg"}:
            continue
        body = unescape(unquote(file.read_text(encoding="utf-8")))
        if file.suffix == ".json":
            # Decode string escapes before testing token boundaries in JSON.
            body = re.sub(r"\\[nrt]", " ", body)
        for kind, pattern in rules.items():
            match = re.search(pattern, body)
            if match:
                line = body.count("\n", 0, match.start()) + 1
                ERRORS.append(f"{rel}:{line}: possible {kind}")


def verify_served(base, pages):
    """Detect stale deploys, soft 404s and project path mistakes without following store CTAs."""
    files = {page.canonical[len(BASE):]: ROOT / name for name, page in pages.items()}
    for pattern in ("*.js", "*.css", "*.svg", "tools/**/*.js", "tools/**/*.css",
                    "guides/*.md", "sitemap.xml", "robots.txt", "llms*.txt"):
        for path in ROOT.glob(pattern):
            if not path.name.startswith("test_"):
                files[path.relative_to(ROOT).as_posix()] = path

    def compare(item):
        route, path = item
        expected = path.read_bytes()
        try:
            with urlopen(urljoin(base, route), timeout=12) as response:
                if response.status != 200 or response.read(len(expected) + 1) != expected:
                    return f"{route or '/'}: served file differs from local release"
        except (OSError, HTTPException) as exc:
            return f"{route or '/'}: {exc}"
        return None

    with ThreadPoolExecutor(max_workers=4) as pool:
        ERRORS.extend(filter(None, pool.map(compare, files.items())))
    if not ERRORS:
        print(f"PASS · {len(files)} served routes and assets match local files at {base}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--served", nargs="?", const=BASE, metavar="BASE_URL",
                        help="also compare static files over HTTP (default: production Pages)")
    args = parser.parse_args()
    articles = {p.stem for p in ROOT.glob("guides/*.html")} - {"index"}
    check(len(articles) >= 153 and set(SLUGS) | set(BATCH23) <= articles, "Missing guides or Batch 23")
    tools = {f"tools/{slug}/index.html" for slug in TOOLS}
    check({p.relative_to(ROOT).as_posix() for p in ROOT.glob("tools/**/*.html")} == tools, "Tool inventory mismatch")
    names = {"index.html", "guides/index.html"} | tools | {f"guides/{slug}.html" for slug in articles}
    pages = {name: Page(name) for name in sorted(names)}
    for name, page in pages.items():
        for link in page.links:
            check_link(name, link, pages)
        path = name.removesuffix("index.html") if name in tools or name == "index.html" else name
        check(page.canonical == BASE + path, f"{name}: incorrect canonical")
        check([urljoin(BASE + name, l) for l in page.scripts].count(BASE + "attribution.js") == 1,
              f"{name}: missing or repeated attribution script")
        check(re.search(r"<title>[^<]+</title>", page.raw), f"{name}: missing title")
        for key in ("description", "og:title", "og:type", "og:description", "og:url"):
            check(page.meta.get(key), f"{name}: missing {key}")
        check(page.meta.get("og:url") == page.canonical, f"{name}: invalid OpenGraph URL")
    for name in ["README.md", "llms.txt", "llms-full.txt", "guides/index.md"] + [f"guides/{s}.md" for s in SLUGS]:
        for link in re.findall(r"\[[^\]\n]+\]\(([^)\n]+)\)", read(name)):
            check_link(name, link, pages)
    for css in [Path("styles.css"), *(p.relative_to(ROOT) for p in ROOT.glob("tools/**/*.css"))]:
        for link in re.findall(r"""url\(["']?([^'")]+)""", read(css)):
            if not link.startswith("data:"):
                check_link(css, link, pages)
    short, full, catalog = read("llms.txt"), read("llms-full.txt"), read("guides/index.md")
    check(short.startswith("# StackCheck\n") and full.startswith(short), "Invalid discovery header")
    check(len(set(SLUGS)) == len(SLUGS) == 42, "Expected 42 distinct guide slugs")
    directory = pages["guides/index.html"]
    parts = [item.get("url", "") for block in directory.blocks
             if isinstance(block, dict) and block.get("@type") == "CollectionPage"
             for item in block.get("hasPart", []) if isinstance(item, dict)]
    check(sorted(parts) == sorted(BASE + f"guides/{s}.html" for s in articles), "CollectionPage coverage")
    for slug in sorted(articles):
        page = pages[f"guides/{slug}.html"]
        check(directory.anchors.count(slug + ".html") == 1, f"{slug}: missing or duplicate directory entry")
        check(short.count(page.canonical) == catalog.count(page.canonical) == 1, f"{slug}: discovery coverage")
        types = {b.get("@type"): b for block in page.blocks for b in block.get("@graph", [block])}
        check("TechArticle" in types and len(types.get("FAQPage", {}).get("mainEntity", [])) == 3,
              f"{slug}: expected TechArticle and three FAQs")
        hub = [urlsplit(l) for l in page.anchors if urlsplit(l).path == "../index.html"]
        stores = [urlsplit(l) for l in page.anchors if urlsplit(l).hostname == STORE]
        check(hub and stores, f"{slug}: missing hub or store CTA")
        campaigns = {parse_qs(l.query).get("utm_campaign", [""])[0] for l in hub + stores}
        check(len(campaigns) == 1 and "" not in campaigns, f"{slug}: inconsistent campaign")
        if slug in BATCH23:
            check(campaigns == {BATCH23[slug]} and all(parse_qs(l.query).get("utm_content") == [slug]
                  for l in hub + stores) and any(l.fragment == "ledger-reconciler" for l in hub),
                  f"{slug}: wrong ledger attribution")
    for slug, sku in TOOLS.items():
        route = f"tools/{slug}/"
        page = pages[route + "index.html"]
        check(pages["index.html"].anchors.count(route) == 1 and short.count(page.canonical) == 1,
              f"{slug}: missing or duplicate tool entry")
        check("../../index.html#tools" in page.anchors and "tool.js" in page.scripts, f"{slug}: navigation or JS")
        check(any(urlsplit(l).hostname == STORE and urlsplit(l).path == "/l/" + sku
                  and parse_qs(urlsplit(l).query).get("utm_campaign") == [slug] for l in page.anchors),
              f"{slug}: wrong product or default campaign")
    mirrors = {f"{s}.md" for s in SLUGS}
    check({p.name for p in ROOT.glob("guides/*.md")} == mirrors | {"index.md"}, "Markdown coverage")
    for i, slug in enumerate(SLUGS):
        name = f"guides/{slug}.html"
        page, group = pages[name], i // PER_TOPIC
        check(any(urlsplit(l).path == "../index.html" and urlsplit(l).fragment == TABS[group]
                  for l in page.anchors), f"{slug}: missing matching tool")
        cta = f"https://soldierking8.gumroad.com/l/{SKUS[group]}?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign={slug}"
        check(page.links.count(cta) == 1, f"{slug}: wrong guide CTA")
        check('data-copy="example"' in page.raw and "example" in page.ids, f"{slug}: missing copy action")
        md = read(f"guides/{slug}.md").strip()
        url = BASE + f"guides/{slug}.md"
        check(short.count(url) == catalog.count(url) == full.count(md) == 1,
              f"{slug}: discovery text missing or duplicated")
        check(md.count(cta) == 1, f"{slug}: wrong Markdown CTA")
        related = {link[:-5] for link in page.links if link.endswith(".html") and link[:-5] in SLUGS}
        check(slug not in related and len(related) >= 2 and all(
            slug + ".html" in pages[f"guides/{s}.html"].links and BASE + f"guides/{s}.md" in md
            for s in related), f"{slug}: missing reciprocal or Markdown links")
        prose = re.sub(r"```.*?```", "", md.split("## Technical references")[0], flags=re.S)
        check(800 <= len(prose.split()) <= 1400, f"{slug}: outside article length range")
    try:
        urls = [el.text for el in ET.fromstring(read("sitemap.xml")).findall(".//{*}loc")]
        check(len(urls) == len(pages) and set(urls) == {p.canonical for p in pages.values()}, "Sitemap coverage")
    except ET.ParseError:
        ERRORS.append("Malformed sitemap")
    check("Sitemap: " + BASE + "sitemap.xml" in read("robots.txt"), "robots.txt sitemap directive")
    for path in ["app.js", "layers.svg", "mark.svg", "build_pseo_guides.py", "content/agents.json",
                 "content/video.json", "content/ledger.json"]:
        read(path)
    privacy()
    versioned = Path.home() / ".nvm/versions/node/v24.20.0/bin/node"
    node = os.environ.get("NODE") or (str(versioned) if versioned.is_file() else shutil.which("node"))
    if not node:
        ERRORS.append("Node.js is required for syntax checks")
    else:
        for script in ["app.js", "attribution.js", *(f"tools/{s}/tool.js" for s in TOOLS)]:
            check(subprocess.run([node, "--check", script], cwd=ROOT).returncode == 0, f"Invalid JS: {script}")
        anchors = {BASE + name: page.anchors for name, page in pages.items()}
        check(subprocess.run([node, "test_tools.js", "--pages"], cwd=ROOT, input=json.dumps(anchors),
                             text=True).returncode == 0, "Node regression or UTM tests failed")
    if args.served and not ERRORS:
        base = args.served.rstrip("/") + "/"
        if urlsplit(base).scheme not in ("http", "https") or not urlsplit(base).netloc:
            parser.error("--served requires an HTTP(S) base URL")
        verify_served(base, pages)
    if ERRORS:
        raise SystemExit("\n".join(ERRORS))
    print(f"PASS · {len(pages)} HTML pages, {sum(len(p.blocks) for p in pages.values())} JSON-LD blocks, "
          f"{len(articles)} guides, {len(tools)} standalone tools, 0 broken internal links, CTA attribution, sitemap, privacy scan and Node syntax.")


if __name__ == "__main__":
    main()
