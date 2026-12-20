"""Build StackCheck's static articles and discovery files with the standard library."""
import json
import re
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlencode
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent
BASE = "https://soldierking04d.github.io/dev-creator-tools/"
PER_TOPIC = 14
AUTHOR = "soldierking04d"
PROFILE = "https://github.com/" + AUTHOR
STORE = "https://soldierking8.gumroad.com/l/"
TOPICS = {
    "agents": ("AI coding & agent architecture", "agent-auditor", "Config", "wahvap",
               "AI Agent Rules & WAL Memory", "$0+ Free Starter / $19 Complete Kit"),
    "video": ("Short video & FFmpeg", "video-preflight", "Video", "ayazln",
              "ShortForge AI Video Preflight & Hook Deconstructor", "$29 Complete CLI"),
    "ledger": ("Payments & AI-credit billing", "ledger-reconciler", "CSV", "mskxvc",
               "Payment Ledger, Webhook Idempotency & AI-Credit Billing", "$99 Production Kit"),
}
ATTRIBUTION = '<script defer src="../attribution.js"></script>'
TOOLS = [
    ("Agent Auditor", "agent-auditor", "Audit CLAUDE.md, AGENTS.md and Cursor rules. Download the starter and WAL checkpoint."),
    ("Video Preflight", "video-preflight", "Review your spoken hook, export settings and loudness. Copy an FFmpeg command."),
    ("Ledger Reconciler", "ledger-reconciler", "Compare normalized USD charge and order CSVs for duplicate credits, orphans and balance drift."),
]
SERIES = {
    "ai-coding-context": ("Coding agent context", "agent-auditor"),
    "mcp-security-cost": ("MCP security and cost", "agent-auditor"),
    "postgres-double-entry-ledger": ("PostgreSQL double-entry ledgers", "ledger-reconciler"),
    "stripe-webhook-reliability": ("Stripe webhook reliability", "ledger-reconciler"),
    "ai-saas-credit-billing": ("AI credit billing", "ledger-reconciler"),
    "ffmpeg-vertical-mastering": ("Vertical video with FFmpeg", "video-preflight"),
    "shorts-reels-retention": ("Short video retention", "video-preflight"),
    "short-drama-continuity": ("Short drama continuity", "video-preflight"),
    "github-actions-ci-finops": ("GitHub Actions costs", ""),
    "nextjs-supabase-rls-security": ("Next.js and Supabase security", ""),
    "playwright-deterministic-qa": ("Playwright testing", ""),
    "sqlite-wal-production": ("SQLite in production", ""),
}


def write(path, content):
    (ROOT / path).write_text(content.rstrip() + "\n", encoding="utf-8")


def tracked(url, campaign, medium="interactive_tool"):
    return url + "?" + urlencode(dict(utm_source="gh_pages", utm_medium=medium, utm_campaign=campaign))


def inline(text):
    return re.sub(r"`([^`]+)`", r"<code>\1</code>", escape(text))


def structured(data):
    payload = json.dumps(data, ensure_ascii=False, indent=2).replace("<", r"\u003c")
    return f'<script type="application/ld+json">{payload}</script>'


def shell(title, description, slug, content, schema, count):
    url = BASE + "guides/" + slug + ".html"
    kind = "website" if slug == "index" else "article"
    home = "../index.html" if slug == "index" else escape(tracked("../index.html", slug, "pseo_batch2"))
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>{escape(title)} | StackCheck</title>
<meta name="description" content="{escape(description)}">
<link rel="canonical" href="{url}">
<link rel="alternate" type="text/markdown" href="{slug}.md">
<meta property="og:title" content="{escape(title)}">
<meta property="og:description" content="{escape(description)}">
<meta property="og:type" content="{kind}">
<meta property="og:site_name" content="StackCheck">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE}layers.svg">
<link rel="icon" href="../mark.svg">
<link rel="stylesheet" href="../styles.css">
{ATTRIBUTION}
<script defer src="../app.js"></script>
{schema}
</head>
<body>
<header><nav class="wrap"><a class="brand" href="{home}"><img src="../mark.svg" width="32" height="32" alt="">StackCheck</a>
<a href="index.html"><i data-icon="book"></i>Guides <small>{count}</small></a>
<a href="{PROFILE}"><i data-icon="github"></i>GitHub</a></nav></header>
<main>{content}</main>
<footer class="wrap"><a href="{home}">Free browser tools</a><a href="index.html">All engineering guides</a>
<a href="https://x.com/{AUTHOR}">@{AUTHOR} on X</a></footer>
</body>
</html>"""


def article(a, topic, related, count):
    category, tab, item, product, kit, price = TOPICS[topic]
    title, desc, slug = a["title"], a["description"], a["slug"]
    url = BASE + "guides/" + slug + ".html"
    offer = tracked(STORE + product, slug, "pseo_batch2")
    hub = tracked("index.html", slug, "pseo_batch2") + "#" + tab
    banner = f"Test Your Own {item} Instantly in Browser — Free, Zero Login"
    tech = {
        "@context": "https://schema.org", "@type": "TechArticle", "headline": title,
        "description": desc, "url": url, "mainEntityOfPage": url, "inLanguage": "en",
        "author": {"@type": "Person", "name": AUTHOR, "url": PROFILE},
        "articleSection": category, "citation": [link for _, link in a["sources"]],
    }
    faq = {
        "@context": "https://schema.org", "@type": "FAQPage",
        "mainEntity": [{"@type": "Question", "name": q,
                        "acceptedAnswer": {"@type": "Answer", "text": answer}}
                       for q, answer in a["faq"]],
    }
    html = [f'<article><a href="index.html#{topic}">{escape(category)}</a>',
            f'<h1>{escape(title)}</h1><p class="lead">{inline(desc)}</p>',
            f'<a class="banner" href="../{escape(hub)}">{banner}</a>']
    md = [f"# {title}", f"> {desc}", f"[{banner}]({BASE}{hub})"]
    for index, (heading, body) in enumerate(a["sections"]):
        html.append(f"<h2>{inline(heading)}</h2>")
        html.extend(f"<p>{inline(p)}</p>" for p in body.split("\n\n"))
        md.extend(["## " + heading, body])
        if index == 1:
            language = a["language"]
            html.append(f"""<div class="snippet"><div class="row"><strong>{escape(language)}</strong>
<button data-copy="example"><i data-icon="copy"></i>Copy</button></div>
<pre tabindex="0"><code id="example">{escape(a['code'])}</code></pre></div>""")
            md.append(f"```{language}\n{a['code']}\n```")
    html.append("<h2>Verification checklist</h2><ul>")
    html.extend(f"<li>{inline(c)}</li>" for c in a["checks"])
    html.append("</ul>")
    md.extend(["## Verification checklist", "\n".join("- " + c for c in a["checks"])])
    html.append(f"""<aside class="offer"><div><h3>{escape(kit)}</h3><p>{price}</p></div>
<a class="primary" href="{escape(offer)}">View on Gumroad <i data-icon="external"></i></a></aside>""")
    md.append(f"[{kit} · {price}]({offer})")
    html.append("<h2>Frequently asked questions</h2>")
    md.append("## Frequently asked questions")
    for q, answer in a["faq"]:
        html.append(f"<h3>{inline(q)}</h3><p>{inline(answer)}</p>")
        md.extend(["### " + q, answer])
    html.append("<h2>Technical references</h2><ul>")
    md.append("## Technical references")
    for label, link in a["sources"]:
        html.append(f'<li><a href="{escape(link)}">{escape(label)}</a></li>')
        md.append(f"- [{label}]({link})")
    html.append("</ul><h2>Related guides</h2><ul>")
    md.append("## Related guides")
    md.append("\n".join(f"- [{other['title']}]({BASE}guides/{other['slug']}.md)" for other in related))
    for other in related:
        html.append(f'<li><a href="{other["slug"]}.html">{escape(other["title"])}</a></li>')
    html.append("</ul></article>")
    write(f"guides/{slug}.html", shell(title, desc, slug, "\n".join(html),
                                      structured(tech) + "\n" + structured(faq), count))
    markdown = "\n\n".join(md)
    write(f"guides/{slug}.md", markdown)
    return markdown


class Head(HTMLParser):
    """Read the title and description shared by the standalone guides and tools."""

    def __init__(self, source, path):
        super().__init__()
        self.title = ""
        self.in_title = False
        self.meta = {}
        self.feed(source.partition("</head>")[0])
        self.close()
        if not self.title or not self.meta.get("description"):
            raise ValueError(f"Missing title or description in {path}")
        self.description = self.meta["description"]

    def handle_starttag(self, tag, attrs):
        if tag == "title":
            self.in_title = True
        if tag == "meta":
            attrs = dict(attrs)
            self.meta[attrs.get("property") or attrs.get("name")] = attrs.get("content")

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data


def standalone_guide(path, tab):
    """Keep the hand-authored page and its campaign, publishing it on the local project path."""
    raw = path.read_text(encoding="utf-8")
    head = Head(raw, path)
    fields = {"og:title": head.title, "og:description": head.description,
              "og:type": "article", "og:url": BASE + "guides/" + path.name}
    tags = [f'<meta property="{key}" content="{escape(value)}">'
            for key, value in fields.items() if key not in head.meta]
    if 'src="../attribution.js"' not in raw:
        tags.append(ATTRIBUTION)
    page = raw.replace('href="data:,"', 'href="../mark.svg"')
    if tags:
        page = page.replace("</head>", "\n" + "\n".join(tags) + "\n</head>", 1)
    # Match only hub anchors. Canonical metadata and schema URLs must stay absolute.
    page = re.sub(r'href="' + re.escape(BASE) + r'\?([^"#]+)(#[^"]*)?"',
                  lambda m: 'href="../index.html?' + m[1] + (m[2] or ("#" + tab if tab else "")) + '"',
                  page)
    if page != raw:
        path.write_text(page, encoding="utf-8")
    return {"slug": path.stem, "title": head.title, "description": head.description}


def build():
    guides = ROOT / "guides"
    guides.mkdir(exist_ok=True)
    groups = {key: json.loads((ROOT / "content" / (key + ".json")).read_text(encoding="utf-8"))
              for key in TOPICS}
    generated = {a["slug"] for group in groups.values() for a in group}
    if len(generated) != PER_TOPIC * len(TOPICS):
        raise ValueError("Incomplete or duplicate guide slugs in content/")
    for path in sorted(guides.glob("*.html")):
        if path.stem == "index" or path.stem in generated:
            continue
        if not re.fullmatch("[a-z0-9-]+", path.stem):
            raise ValueError(path)
        series = re.sub(r"-p\d+-[a-z]+$", "", path.stem)
        section = series if series in SERIES else "more"
        tab = SERIES[series][1] if series in SERIES else ""
        groups.setdefault(section, []).append(standalone_guide(path, tab))
    count = sum(len(group) for group in groups.values())
    full = []
    for topic in TOPICS:
        group = groups[topic]
        if len(group) != PER_TOPIC:
            raise ValueError(f"Expected {PER_TOPIC} articles for {topic}")
        by_slug = {a["slug"]: a for a in group}
        neighbors = {slug: [] for slug in by_slug}
        for a in group:
            for target in a.get("related", []):
                neighbors[a["slug"]].append(target)
                neighbors[target].append(a["slug"])
        for i, a in enumerate(group):
            slug = a["slug"]
            if not re.fullmatch("[a-z0-9-]+", slug) or len(a["faq"]) != 3:
                raise ValueError(slug)
            related = neighbors[slug] + [group[i - 1]["slug"], group[(i + 1) % len(group)]["slug"]]
            full.append(article(a, topic, [by_slug[key] for key in dict.fromkeys(related)], count))

    tools = [f"- [{name}]({BASE}index.html#{tab}): {summary}" for name, tab, summary in TOOLS]
    tool_urls = []
    for path in sorted((ROOT / "tools").glob("*/index.html")):
        head = Head(path.read_text(encoding="utf-8"), path)
        url = BASE + "tools/" + path.parent.name + "/"
        tools.append(f"- [{head.title}]({url}): {head.description}")
        tool_urls.append(url)

    pages = [BASE, BASE + "guides/index.html"]
    sections = {key: info[0] for key, info in {**TOPICS, **SERIES, "more": ("More guides",)}.items()
                if key in groups}
    index = ['<div class="wrap catalog"><a href="../index.html">Browser tools</a>',
             f'<h1>Engineering guides</h1><p>{count} guides with practical examples and verification steps. Jump to a topic below.</p>',
             '<div class="actions">']
    index.extend(f'<a class="button" href="#{topic}">{escape(name)} ({len(groups[topic])})</a>'
                 for topic, name in sections.items())
    index.append("</div>")
    catalog = []
    for topic, category in sections.items():
        index.append(f'<h2 id="{topic}">{escape(category)}</h2><div class="directory">')
        entries = []
        for a in groups[topic]:
            slug = a["slug"]
            url = BASE + "guides/" + slug + ".html"
            pages.append(url)
            index.append(f"""<a class="guide-link" href="{slug}.html"><strong>{escape(a['title'])}</strong>
<p>{inline(a['description'])}</p></a>""")
            mirror = f" · [Markdown]({BASE}guides/{slug}.md)" if slug in generated else ""
            entries.append(f"- [{a['title']}]({url}){mirror}: {a['description']}")
        catalog.extend(["## " + category, "\n".join(entries)])
        index.append("</div>")
    index.append("</div>")
    collection = {"@context": "https://schema.org", "@type": "CollectionPage",
                  "name": "Engineering guides", "url": pages[1],
                  "hasPart": [{"@type": "TechArticle", "url": u} for u in pages[2:]]}
    write("guides/index.html", shell("Engineering guides", "Practical guides to coding agents, FFmpeg video preflight, Stripe webhooks and PostgreSQL ledgers.",
                                     "index", "\n".join(index), structured(collection), count))
    write("guides/index.md", "\n\n".join(["# StackCheck engineering guides"] + catalog))
    links = ["# StackCheck", f"> {len(tools)} free browser tools for developers and video creators. Inputs stay in the browser.",
             "Base URL: " + BASE, "## Interactive tools", "\n".join(tools), "## Engineering guides",
             f"- [All {count} guides]({pages[1]}) · [Markdown index]({BASE}guides/index.md)\n"
             f"- [Full text and code for {len(full)} core guides]({BASE}llms-full.txt)"]
    links.extend(catalog)
    repos = [("ShortForge Lite", "shortforge-video-preflight", "shortforge_cli"),
             ("12 read-only SQL audits", "postgres-ledger-audit", "postgres_ledger")]
    links.extend(["## Open-source tools", "\n".join(
        f"- [{label}]({tracked(PROFILE + '/' + repo, campaign)})" for label, repo, campaign in repos)])
    products = [f"- [{name} · {price}]({tracked(STORE + sku, campaign)})"
                for (_, _, _, sku, name, price), campaign in zip(TOPICS.values(), ["anti_slop_wal", "shortforge_cli", "postgres_ledger"])]
    products.append(f"- [1934–1936 16× 4K Historical GIS Atlas · $9.90]({tracked(STORE + 'rsnbrb', 'gis_atlas', 'footer_catalog')})")
    links.extend(["## Optional", "\n".join(products)])
    write("llms.txt", "\n\n".join(links))
    write("llms-full.txt", "\n\n".join(links) + "\n\n---\n\n" + "\n\n---\n\n".join(full))
    urls = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for url in pages[:2] + sorted(pages[2:]) + tool_urls:
        ET.SubElement(ET.SubElement(urls, "url"), "loc").text = url
    ET.indent(urls)
    for item in urls:
        item.text = item[0].tail = None
    ET.ElementTree(urls).write(ROOT / "sitemap.xml", encoding="UTF-8", xml_declaration=True)
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {BASE}sitemap.xml")
    print(f"Indexed {count} guides, {len(full)} Markdown mirrors and {len(tools)} tools.")


if __name__ == "__main__":
    build()
