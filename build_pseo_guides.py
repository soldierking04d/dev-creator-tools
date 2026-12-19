"""Build StackCheck's static articles and discovery files with the standard library."""
import json
import re
from html import escape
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
GUIDE_COUNT = PER_TOPIC * len(TOPICS)
TOOLS = [
    ("Agent Auditor", "agent-auditor", "Audit CLAUDE.md, AGENTS.md and Cursor rules. Download the starter and WAL checkpoint."),
    ("Video Preflight", "video-preflight", "Review your spoken hook, export settings and loudness. Copy an FFmpeg command."),
    ("Ledger Reconciler", "ledger-reconciler", "Compare normalized USD charge and order CSVs for duplicate credits, orphans and balance drift."),
]


def write(path, content):
    (ROOT / path).write_text(content.rstrip() + "\n", encoding="utf-8")


def tracked(url, campaign, medium="interactive_tool"):
    return url + "?" + urlencode(dict(utm_source="gh_pages", utm_medium=medium, utm_campaign=campaign))


def inline(text):
    return re.sub(r"`([^`]+)`", r"<code>\1</code>", escape(text))


def structured(data):
    payload = json.dumps(data, ensure_ascii=False, indent=2).replace("<", r"\u003c")
    return f'<script type="application/ld+json">{payload}</script>'


def shell(title, description, slug, content, schema):
    url = BASE + "guides/" + slug + ".html"
    kind = "website" if slug == "index" else "article"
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
<script defer src="../app.js"></script>
{schema}
</head>
<body>
<header><nav class="wrap"><a class="brand" href="../index.html"><img src="../mark.svg" width="32" height="32" alt="">StackCheck</a>
<a href="index.html"><i data-icon="book"></i>Guides <small>{GUIDE_COUNT}</small></a>
<a href="{PROFILE}"><i data-icon="github"></i>GitHub</a></nav></header>
<main>{content}</main>
<footer class="wrap"><a href="../index.html">Free browser tools</a><a href="index.html">All engineering guides</a>
<a href="https://x.com/{AUTHOR}">@{AUTHOR} on X</a></footer>
</body>
</html>"""


def article(a, topic, related):
    category, tab, item, product, kit, price = TOPICS[topic]
    title, desc, slug = a["title"], a["description"], a["slug"]
    url = BASE + "guides/" + slug + ".html"
    offer = tracked(STORE + product, slug, "pseo_batch2")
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
            f'<a class="banner" href="../index.html#{tab}">{banner}</a>']
    md = [f"# {title}", f"> {desc}", f"[{banner}]({BASE}index.html#{tab})"]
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
                                      structured(tech) + "\n" + structured(faq)))
    markdown = "\n\n".join(md)
    write(f"guides/{slug}.md", markdown)
    return markdown


def build():
    (ROOT / "guides").mkdir(exist_ok=True)
    pages = [BASE, BASE + "guides/index.html"]
    index = ['<div class="wrap catalog"><a href="../index.html">Browser tools</a>',
             f'<h1>Engineering guides</h1><p>{GUIDE_COUNT} practical guides with runnable examples, failure analysis and verification checklists.</p>']
    links = ["# StackCheck", "> Three free, zero-upload diagnostic tools for AI engineers and video creators. All inputs stay in the browser.",
             "Base URL: " + BASE, "## Interactive tools"]
    links.append("\n".join(f"- [{name}]({BASE}index.html#{tab}): {summary}" for name, tab, summary in TOOLS))
    links.extend(["## Engineering guides", f"- [All {GUIDE_COUNT} guides]({BASE}guides/index.md)\n- [Full text and code]({BASE}llms-full.txt)"])
    catalog, full = [], []
    for topic, (category, *_) in TOPICS.items():
        group = json.loads((ROOT / "content" / (topic + ".json")).read_text(encoding="utf-8"))
        if len(group) != PER_TOPIC:
            raise ValueError(f"Expected {PER_TOPIC} articles for {topic}")
        index.append(f'<h2 id="{topic}">{escape(category)}</h2><div class="directory">')
        entries = []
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
            pages.append(BASE + "guides/" + slug + ".html")
            related = neighbors[slug] + [group[i - 1]["slug"], group[(i + 1) % len(group)]["slug"]]
            full.append(article(a, topic, [by_slug[key] for key in dict.fromkeys(related)]))
            index.append(f"""<a class="guide-link" href="{slug}.html"><strong>{escape(a['title'])}</strong>
<p>{inline(a['description'])}</p></a>""")
            entries.append(f"- [{a['title']}]({BASE}guides/{slug}.md): {a['description']}")
        catalog.extend(["## " + category, "\n".join(entries)])
        index.append("</div>")
    index.append("</div>")
    collection = {"@context": "https://schema.org", "@type": "CollectionPage",
                  "name": "Engineering guides", "url": pages[1],
                  "hasPart": [{"@type": "TechArticle", "url": u} for u in pages[2:]]}
    write("guides/index.html", shell("Engineering guides", "Practical guides to coding agents, FFmpeg video preflight, Stripe webhooks and PostgreSQL ledgers.",
                                     "index", "\n".join(index), structured(collection)))
    write("guides/index.md", "\n\n".join(["# StackCheck engineering guides"] + catalog))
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
    for url in pages:
        ET.SubElement(ET.SubElement(urls, "url"), "loc").text = url
    ET.indent(urls)
    ET.ElementTree(urls).write(ROOT / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    write("robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {BASE}sitemap.xml")
    print(f"Built {len(full)} guides, Markdown mirrors, directory and discovery files.")


if __name__ == "__main__":
    build()
