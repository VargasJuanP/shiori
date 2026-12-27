#!/usr/bin/env python3
"""Fetch IMABI's lessons as they are today, with their place in the site's table of contents.

data/sources/imabi/ is the locked acquisition the dictionaries are built from. The website lays
out the current pages (scripts/layout_imabi.py), kept in data/layouts/imabi_pages.json.gz:
{"order": [page id, …], "pages": {id: {"title", "url", "html"}}}.

    python scripts/acquire_imabi_pages.py [--from downloaded.json]
"""

import gzip
import json
import pathlib
import re
import sys
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = ("https://imabi.org/wp-json/wp/v2/pages?per_page=100&page={}&orderby=id&order=asc"
       "&_fields=id,slug,link,title.rendered,content.rendered")
OUTPUT = ROOT / "data" / "layouts" / "imabi_pages.json.gz"
CONTENTS = "20"
#: Pages about the site, and two old copies that the site left out of its table of contents:
#: 294 is 300 (～てあげる, ～てくれる, & ～てもらう) and 366 is 412 (Honorifics I).
LEFT_OUT = {"7", "8", "11", "20", "33", "2207", "294", "366"}
#: ク語法 is served without its first half since a failed save; the locked copy has all of it.
FROM_LOCK = {"1097"}


def fetch() -> dict[str, dict]:
    found, number = {}, 1
    while True:
        request = urllib.request.Request(API.format(number), headers={"User-Agent": "grammar-library/1.0"})
        with urllib.request.urlopen(request, timeout=120) as response:
            batch = json.loads(response.read())
            total = int(response.headers["X-WP-TotalPages"])
        found.update((str(page["id"]), page) for page in batch)
        if number == total:
            return found
        number += 1
        time.sleep(0.5)


def main() -> None:
    pages = json.loads(pathlib.Path(sys.argv[2]).read_text(encoding="utf-8")) if "--from" in sys.argv else fetch()
    for key in FROM_LOCK:
        pages[key] = json.loads((ROOT / f"data/sources/imabi/pages/{key}.json").read_text(encoding="utf-8"))
    address = {page["link"].rstrip("/"): key for key, page in pages.items()}
    order = []
    for href in re.findall(r'<a [^>]*href="([^"]*)"', pages[CONTENTS]["content"]["rendered"]):
        key = address.get(re.sub(r"^https?://(www\.)?", "https://", href).split("#")[0].rstrip("/"))
        if key and key not in LEFT_OUT and key not in order:
            order.append(key)
    order += [key for key in pages if key not in LEFT_OUT and key not in order]
    kept = {key: {"title": pages[key]["title"]["rendered"], "url": pages[key]["link"], "html": pages[key]["content"]["rendered"]}
            for key in order}
    with OUTPUT.open("wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as packed:
        packed.write(json.dumps({"order": order, "pages": kept}, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    print(len(order), "lessons;", OUTPUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
