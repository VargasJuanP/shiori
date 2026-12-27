"""Fetch AIUEO's grammar entries as its pages print them (`data/layouts/aiueo_pages.json.gz`).

    python scripts/acquire_aiueo_pages.py <folder>    # keeps every page in <folder>; run it again to resume

The Anki deck behind data/sources/aiueo holds the same entries without their addresses, their
themes, how often each one is used, the furigana of the examples and the grammar each entry is
related to. The result:

    {"order": [number, …], "pages": {number: {"title", "note", "level", "themes", "stars",
     "forms": […], "ja", "en", "examples": [{"ja", "tr"}, …], "related": [number, …]}}}

`order` is the one of the site's lists, from N5 to N1. Text is in the format of
`src/bugd/source_layout.py`: `{漢字|かんじ}`, `**what the page highlights**`, `~~struck out~~`.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import gzip
import html
import json
import pathlib
import re
import sys
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "layouts" / "aiueo_pages.json.gz"
SITE = "https://aiueo.cc/pages_v2/en/grammar/"
AGENT = {"User-Agent": "Mozilla/5.0 (compatible; grammar-reader/1.0)"}


def page(folder: pathlib.Path, address: str) -> str:
    path = folder / address.replace("/", "-")
    if not path.is_file():
        for wait in (2, 10, 0):
            try:
                with urllib.request.urlopen(urllib.request.Request(SITE + address, headers=AGENT), timeout=30) as answer:
                    data = answer.read()
                break
            except OSError:
                if not wait:
                    raise
                time.sleep(wait)
        path.write_bytes(data)
        time.sleep(0.3)
    return path.read_text(encoding="utf-8")


def text(markup: str) -> str:
    """The HTML of a line in the format of a layout."""
    markup = re.sub(r"\s*\n\s*", "", markup)
    markup = re.sub(r"<ruby>(.*?)<rt>(.*?)</rt></ruby>", r"{\1|\2}", markup)
    markup = re.sub(r'<span class="u-(?:plus|sym)">(.*?)</span>', r" \1 ", markup)
    markup = re.sub(r'<span class="(?:hl|u-mk)">(.*?)</span>', r"**\1**", markup)
    markup = re.sub(r'<span class="u-del">(.*?)</span>', r"~~\1~~", markup)
    markup = markup.replace("****", "").replace("&lt;br&gt;", "\n")   # some pages print the tag itself
    if left := re.search("<[^>]+>", markup):
        raise ValueError(f"unknown markup {left[0]}")
    plain = html.unescape(markup).replace("\xa0", " ").replace("\u3000", " ")
    return re.sub(r" *\n *", "\n", re.sub(r" {2,}", " ", plain)).strip()


def title(markup: str) -> str:
    """The site puts spaces in its titles only where a line may break."""
    return re.sub(r"\s+", "", html.unescape(markup)).replace("～", "〜")


def read(markup: str) -> dict:
    body = markup[markup.index("<main"):markup.index('<section class="app-promo')]
    name, note = re.search(r'<h1[^>]*>(.*?)(?:<span class="sub">（(.*?)）</span>)?</h1>', body, re.S).groups()
    said, english = re.search(r'<div class="desc">(.*?)<span class="tr">(.*?)</span></div>', body, re.S).groups()
    examples = re.findall(r'<div class="ex-main">(.*?)<span class="tr">(.*?)</span></div>', body, re.S)
    assert len(examples) == body.count('class="ex-main"')
    return {
        "title": title(name), **({"note": note} if note else {}),
        "level": re.search(r'<span class="lv [^>]*>(N\d)<', body)[1],
        "themes": re.findall(r'<span class="thm">(.*?)</span>', body),
        "stars": re.search(r'class="stars">(.*?)<', body)[1],
        "forms": [text(form) for form in re.findall(r'<div class="pat">(.*?)</div>', body, re.S)],
        "ja": text(said), "en": text(english),
        "examples": [{"ja": text(ja), "tr": text(tr)} for ja, tr in examples],
        "related": [int(number) for number in re.findall(r'<a class="gi [^>]*href="(\d+)\.php"', body)],   # a few name themselves
    }


def main() -> int:
    folder = pathlib.Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    order = [int(number) for level in range(5, 0, -1)
             for number in re.findall(r'data-gram="(\d+)"', page(folder, f"level/{level}.php"))]
    with ThreadPoolExecutor(3) as workers:
        pages = dict(zip(order, workers.map(lambda number: read(page(folder, f"web/{number}.php")), order)))
    data = json.dumps({"order": order, "pages": pages}, ensure_ascii=False, indent=0).encode()
    OUTPUT.write_bytes(gzip.compress(data, 9, mtime=0))
    print(len(pages), "pages")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
