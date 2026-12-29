"""Fetch ODFW recreation reports and regulation updates into data/odfw.json.

ODFW's pages send no CORS headers, so a browser page cannot read them directly.
This script runs on the dev desktop (by hand or on a schedule), pulls the pages,
keeps only safe formatting tags, and writes one JSON file the site reads.
Standard library only.
"""
import datetime as dt
import html
import json
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser

BASE = "https://myodfw.com"
ZONES = ["northwest", "southwest", "willamette", "central", "southeast", "northeast", "snake", "columbia", "marine"]
UA = "Mozilla/5.0 (RiverLevels personal dashboard)"
OUT = pathlib.Path(__file__).parent / "data" / "odfw.json"

ALLOWED = {"p", "ul", "ol", "li", "strong", "b", "em", "i", "u", "a", "h3", "h4", "br", "table", "thead", "tbody", "tr", "td", "th"}
VOID = {"br"}


class Clean(HTMLParser):
    """Whitelist sanitizer: drops scripts, styles, images, attributes; keeps http(s) links only."""

    def __init__(self, base):
        super().__init__(convert_charrefs=True)
        self.base, self.out, self.skip = base, [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "iframe", "noscript", "svg"):
            self.skip += 1
            return
        if self.skip:
            return
        if tag in ("h1", "h2"):
            tag = "h3"
        if tag not in ALLOWED:
            return
        if tag == "a":
            href = dict(attrs).get("href") or ""
            url = urllib.parse.urljoin(self.base, href)
            if url.startswith(("http://", "https://")) and "#" not in href[:1]:
                self.out.append('<a href="%s" target="_blank" rel="noopener">' % html.escape(url, quote=True))
            else:
                self.out.append("<a>")
            return
        self.out.append("<%s>" % tag)

    def handle_endtag(self, tag):
        if tag in ("script", "style", "iframe", "noscript", "svg"):
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        if tag in ("h1", "h2"):
            tag = "h3"
        if tag in ALLOWED and tag not in VOID:
            self.out.append("</%s>" % tag)

    def handle_data(self, data):
        if not self.skip:
            self.out.append(html.escape(data, quote=False))

    def result(self):
        s = "".join(self.out)
        s = re.sub(r"<(p|li|h3|h4|strong|em|u|b|i)>\s*(&nbsp;|\xa0|\s)*</\1>", "", s)
        s = re.sub(r"<a[^>]*>\s*back to top\s*</a>", "", s, flags=re.I)
        s = re.sub(r"\.{8,}", "", s)
        s = re.sub(r"\s+", " ", s)
        for _ in range(3):
            s = re.sub(r"<(p|li|h3|h4|strong|em|u|b|i)>\s*</\1>", "", s)
        return s.strip()


def clean(fragment, base):
    c = Clean(base)
    c.feed(fragment)
    c.close()
    return c.result()


def text(fragment):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode("utf-8", "replace"), r.headers.get("Last-Modified")


def field(page, name):
    """Inner HTML of a Drupal text field (field--name-<name>), minus its label."""
    i = page.find("field--name-" + name)
    if i < 0:
        return ""
    start = page.find(">", i) + 1
    depth, pos = 1, start
    tag = re.compile(r"<(/?)div\b[^>]*>", re.I)
    while depth:
        m = tag.search(page, pos)
        if not m:
            break
        depth += -1 if m.group(1) else 1
        pos = m.end()
    inner = page[start:m.start() if m else len(page)]
    return re.sub(r'<div class="field__label"[^>]*>.*?</div>', "", inner, count=1, flags=re.S)


def summary(cleaned, n=240):
    t = text(cleaned)
    return t if len(t) <= n else t[: n].rsplit(" ", 1)[0] + "…"


def report(kind, zone):
    url = "%s/recreation-report/%s/%s-zone" % (BASE, kind, zone)
    try:
        page, modified = get(url)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    body = clean(field(page, "field-recreation-report"), url)
    body = re.sub(r"^<h3>\s*Recreation Report\s*</h3>", "", body).strip()
    if body and not body.startswith("<"):  # drop the loose photo caption ODFW puts first
        body = body[body.find("<"):] if "<" in body else ""
    when = re.search(r"(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}", text(body)[:120])
    regs = clean(field(page, "field-regulation-updates"), url)
    regs = re.sub(r"^<h3>\s*Regulation Updates\s*</h3>", "", regs).strip()
    if text(regs).lower().startswith("please see the regulation update page"):
        regs = ""
    return {"zone": zone, "url": url, "html": body, "summary": summary(body), "regs": regs,
            "date": when.group(0) if when else None, "modified": modified}


def regulation_updates():
    url = BASE + "/articles/regulation-updates"
    page, modified = get(url)
    date = re.search(r"(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}", page)
    zones = []
    marks = [(m.start(), m.group(1).lower().split()[0]) for m in re.finditer(r"<h1[^>]*>\s*<strong>\s*<u>\s*([A-Za-z]+) Zone\s*</u>", page)]
    end = page.find("Sign up for ODFW email")
    for k, (pos, z) in enumerate(marks):
        stop = marks[k + 1][0] if k + 1 < len(marks) else end
        chunk = re.sub(r"^.*?</h1>", "", page[pos:stop], count=1, flags=re.S)
        body = clean(chunk, url)
        sections = re.findall(r"<h3>(.*?)</h3>", body)
        zones.append({"zone": z, "html": body, "sections": [text(s) for s in sections
                     if text(s) and not text(s).lower().startswith(("effective", "starting")) and not text(s).endswith(":")]})
    return {"url": url, "date": date.group(0) if date else None, "modified": modified, "zones": zones}


def main():
    data = {"fetched": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "fishing": [], "crab": [], "errors": []}
    for kind, key in (("fishing-report", "fishing"), ("crabbing-clamming-report", "crab")):
        for z in ZONES:
            try:
                r = report(kind, z)
                if r:
                    data[key].append(r)
            except Exception as e:  # keep going; one zone failing should not drop the rest
                data["errors"].append("%s/%s: %s" % (kind, z, e))
    try:
        data["regs"] = regulation_updates()
    except Exception as e:
        data["errors"].append("regulation-updates: %s" % e)
        data["regs"] = None
    if not data["fishing"] and OUT.exists():
        print("fetch failed; keeping previous file", data["errors"], file=sys.stderr)
        return 1
    OUT.parent.mkdir(exist_ok=True)
    tmp = OUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False))
    tmp.replace(OUT)
    print("fishing %d, crab %d, reg zones %d, errors %d" % (
        len(data["fishing"]), len(data["crab"]), len((data["regs"] or {}).get("zones", [])), len(data["errors"])))
    return 0


if __name__ == "__main__":
    sys.exit(main())
