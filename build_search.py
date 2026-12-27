#!/usr/bin/env python3
"""Builds what search engines and AI assistants read, from the home page itself, so the two never say different things.

    python build_search.py            write the files
    python build_search.py --check    only say whether they are up to date (exit code 1 when not)

Run it after changing web/index.html or the words in web/home.js. It writes:
  web/index.html     the block of business facts and questions (JSON-LD) between the two "search facts" comments
  web/ml/index.html  the same page with the Malayalam words already in it, at its own address, so it can be found in Malayalam
  web/sitemap.xml    the pages to list in search
  web/robots.txt     what crawlers may open
The site's address is the one in the canonical link of web/index.html: when the site moves to its own domain, change it
there, in the og: tags beside it and in web/join/index.html, then run this again.
"""
import html
import json
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent / "web"
OPEN, CLOSE = "<!-- search facts, written by build_search.py -->", "<!-- /search facts -->"
QUESTIONS = ["5", "1", "6", "3", "2", "7", "4"]  # the order they stand in on the page
ML_DESC = "കേരളത്തിലെ അടുത്തുള്ള കടകളിലെ മീനും ഇറച്ചിയും പച്ചക്കറിയും പലചരക്കും ഒറ്റ ഓർഡറിൽ വീട്ടിലെത്തിക്കാൻ FrescoKart. ഉടൻ വരുന്നു. നിങ്ങളുടെ സ്ഥലത്തിന്റെ ലിസ്റ്റിൽ സൗജന്യമായി ചേരൂ."
ML_OG = "പല കടകൾ, ഒറ്റ ഓർഡർ, ഒറ്റ ഡെലിവറി. കേരളത്തിൽ ഉടൻ. നിങ്ങളുടെ സ്ഥലത്തിന്റെ ലിസ്റ്റിൽ ചേരൂ."


def words(js):
    """The two word lists in home.js as {lang: {key: text}}."""
    out = {}
    body = js[js.index("var T = {"):]
    ends = {"en": body.index("    ml: {"), "ml": body.index("\n  };")}
    starts = {"en": body.index("    en: {"), "ml": ends["en"]}
    for lang in ("en", "ml"):
        part = body[starts[lang]:ends[lang]]
        out[lang] = {k: json.loads(v) for k, v in re.findall(r'(?<![\w"])([a-zA-Z]\w*): ("(?:[^"\\]|\\.)*")', part)}
    return out


def meta(page, name):
    return html.unescape(re.search(r'<meta (?:name|property)="%s" content="([^"]*)"' % re.escape(name), page).group(1))


def facts(site, lang, title, desc, t):
    page = site + ("/ml/" if lang == "ml" else "/")
    org = {"@type": "Organization", "@id": site + "/#org", "name": "FrescoKart", "alternateName": "Fresco Kart", "url": site + "/",
           "logo": {"@type": "ImageObject", "url": site + "/app/icon-512.png", "width": 512, "height": 512},
           "image": site + "/img/og.jpg",
           "description": "FrescoKart is a marketplace of nearby shops in Kerala, India. People order fish, meat, vegetables and groceries "
                          "from several shops near them in one order, delivered once by a local rider. It is getting ready to launch, place by place.",
           "areaServed": {"@type": "State", "name": "Kerala", "containedInPlace": {"@type": "Country", "name": "India"}},
           "contactPoint": {"@type": "ContactPoint", "contactType": "customer support", "telephone": "+91-99951-36137",
                            "url": "https://wa.me/919995136137", "availableLanguage": ["en", "ml"]},
           "sameAs": ["https://www.instagram.com/frescokart", "https://www.facebook.com/frescokart.india"]}
    web = {"@type": "WebSite", "@id": site + "/#site", "name": "FrescoKart", "alternateName": "Fresco Kart", "url": site + "/",
           "inLanguage": ["en", "ml"], "publisher": {"@id": site + "/#org"}}
    faq = {"@type": ["WebPage", "FAQPage"], "@id": page + "#page", "url": page, "name": title, "description": desc, "inLanguage": lang,
           "isPartOf": {"@id": site + "/#site"}, "about": {"@id": site + "/#org"}, "primaryImageOfPage": site + "/img/og.jpg",
           "mainEntity": [{"@type": "Question", "name": t["q" + n], "acceptedAnswer": {"@type": "Answer", "text": t["a" + n]}} for n in QUESTIONS]}
    data = json.dumps({"@context": "https://schema.org", "@graph": [org, web, faq]}, ensure_ascii=False, separators=(",", ":"))
    return OPEN + '\n<script type="application/ld+json">' + data.replace("</", "<\\/") + "</script>\n" + CLOSE


def put_facts(page, block):
    a, b = page.index(OPEN), page.index(CLOSE) + len(CLOSE)
    return page[:a] + block + page[b:]


def swap(page, old, new):
    assert page.count(old) == 1, (page.count(old), old)
    return page.replace(old, new)


def malayalam(page, site, t):
    esc = lambda s: html.escape(s, quote=False)
    total = len(re.findall(r'\bdata-t="', page))
    page, n = re.subn(r'(<(\w+)\b[^>]*\bdata-t="(\w+)"[^>]*>)[^<]*(</\2>)', lambda m: m.group(1) + esc(t[m.group(3)]) + m.group(4), page)
    assert n == total, "some data-t text was not replaced: %d of %d" % (n, total)
    page = re.sub(r'placeholder="[^"]*" data-tp="(\w+)"', lambda m: 'placeholder="%s" data-tp="%s"' % (html.escape(t[m.group(1)]), m.group(1)), page)
    page = re.sub(r'(<a [^>]*data-join="[^"]*"[^>]*href="[^"]*)"', r'\1&amp;lang=ml"', page)
    page = page.replace('class="brand" href="/"', 'class="brand" href="/ml/"').replace('class="brand small" href="/"', 'class="brand small" href="/ml/"')
    page = swap(page, '<html lang="en">', '<html lang="ml">')
    page = swap(page, "<body>", '<body class="is-ml">')
    page = swap(page, 'data-lang="en" aria-pressed="true"', 'data-lang="en" aria-pressed="false"')
    page = swap(page, 'data-lang="ml" aria-pressed="false"', 'data-lang="ml" aria-pressed="true"')
    page = swap(page, '<link rel="canonical" href="%s/">' % site, '<link rel="canonical" href="%s/ml/">' % site)
    page = swap(page, '<meta property="og:url" content="%s/">' % site, '<meta property="og:url" content="%s/ml/">' % site)
    page = swap(page, '<meta property="og:locale" content="en_IN">\n<meta property="og:locale:alternate" content="ml_IN">',
                '<meta property="og:locale" content="ml_IN">\n<meta property="og:locale:alternate" content="en_IN">')
    title = html.escape(t["title"])
    page = re.sub(r"<title>.*?</title>", "<title>" + title + "</title>", page)
    page = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + title, page)
    page = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + html.escape(ML_DESC), page)
    page = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + html.escape(ML_OG), page)
    page = swap(page, "<!-- FrescoKart home page, before launch.", "<!-- Written by build_search.py from ../index.html and home.js: change those, not this file.\n     FrescoKart home page, before launch.")
    return put_facts(page, facts(site, "ml", t["title"], ML_DESC, t))


def main():
    page = (WEB / "index.html").read_text(encoding="utf-8")
    t = words((WEB / "home.js").read_text(encoding="utf-8"))
    site = re.search(r'<link rel="canonical" href="(https://[^"/]+)/">', page).group(1)
    assert html.unescape(re.search(r"<title>(.*?)</title>", page).group(1)) == t["en"]["title"], "the title differs in index.html and home.js"
    for key, text in re.findall(r'data-t="([aq]\d)">([^<]*)<', page):
        assert html.unescape(text) == t["en"][key], "different words in index.html and home.js: " + key
    assert re.findall(r'data-t="q(\d)"', page) == QUESTIONS, "the questions stand in another order on the page"
    page = put_facts(page, facts(site, "en", t["en"]["title"], meta(page, "description"), t["en"]))
    alt = "".join('\n    <xhtml:link rel="alternate" hreflang="%s" href="%s%s"/>' % (h, site, p) for h, p in (("en", "/"), ("ml", "/ml/"), ("x-default", "/")))
    files = {
        "index.html": page,
        "ml/index.html": malayalam(page, site, t["ml"]),
        "sitemap.xml": '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
                       + "".join("  <url>\n    <loc>%s%s</loc>%s\n  </url>\n" % (site, p, a) for p, a in (("/", alt), ("/ml/", alt), ("/join/", ""))) + "</urlset>\n",
        "robots.txt": "# Search engines and AI assistants are welcome.\nUser-agent: *\nAllow: /api/d/board\nDisallow: /api/\nDisallow: /admin\n\nSitemap: %s/sitemap.xml\n" % site,
    }
    old = []
    for name, text in files.items():
        f = WEB / name
        if not f.exists() or f.read_text(encoding="utf-8") != text:
            old.append(name)
            if "--check" not in sys.argv:
                f.parent.mkdir(exist_ok=True)
                f.write_text(text, encoding="utf-8", newline="\n")
    print(("out of date: " if "--check" in sys.argv else "written: ") + ", ".join(old) if old else "up to date")
    return 1 if old and "--check" in sys.argv else 0


if __name__ == "__main__":
    sys.exit(main())
