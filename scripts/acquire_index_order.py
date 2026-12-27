"""Get the order in which 毎日のんびり日本語教師 and 日本語NET list their grammar.

    python scripts/acquire_index_order.py

Neither site numbers its pages (the number in an address is only the one its blog gave it), but
both have an index: that is the order of the source. Writes data/layouts/<source>_order.txt, one
page per line, from the first to the last; the pages the index lacks go at the end.
"""

from __future__ import annotations

import json
import pathlib
import re
import urllib.request

DATA = pathlib.Path(__file__).resolve().parents[1] / "data" / "layouts"
INDEXES = {"nihongo_no_sensei": "https://mainichi-nonbiri.com/japanese-grammar/",
           "nihongo_net": "https://nihongokyoshi-net.com/jlpt-grammars/"}


def index_order(page: str, posts: dict[str, dict]) -> list[str]:
    """The posts in the order their links first appear."""
    numbers = {post["url"].rstrip("/"): number for number, post in posts.items() if post["url"]}
    links = (address.rstrip("/") for address in re.findall(r'<a [^>]*href="([^"#]+)"', page))
    listed = list(dict.fromkeys(numbers[address] for address in links if address in numbers))
    return listed + [number for number in posts if number not in set(listed)]


def main() -> int:
    for source, address in INDEXES.items():
        posts = json.loads((DATA / f"{source}_posts.json").read_text(encoding="utf-8"))
        request = urllib.request.Request(address, headers={"User-Agent": "Mozilla/5.0 (compatible; grammar-study)"})
        page = urllib.request.urlopen(request, timeout=120).read().decode("utf-8")
        order = index_order(page, posts)
        (DATA / f"{source}_order.txt").write_text("\n".join(order) + "\n", encoding="utf-8", newline="\n")
        print(source, len(order))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
