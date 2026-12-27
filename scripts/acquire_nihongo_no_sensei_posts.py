"""Get the grammar pages of 毎日のんびり日本語教師 as the site has them today.

The site moved from nihongonosensei.net to mainichi-nonbiri.com and kept the numbers of its
pages. The packaged term banks (data/sources/nihongo_no_sensei) are of 2023: they lack the
pages written since then and their later corrections, and lost where each link goes.

    python scripts/acquire_nihongo_no_sensei_posts.py [saved-answers.json]

Writes data/layouts/nihongo_no_sensei_posts.json: for each page its address, title, lines (as
the term banks write them) and the pages its links go to. Left out: the Chinese and English
under each example, the recordings and the pictures. With a file, the answers of the site's
WordPress API are kept there and used again.
"""

from __future__ import annotations

import html
import json
import pathlib
import re
import sys
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "layouts" / "nihongo_no_sensei_posts.json"
API = "https://mainichi-nonbiri.com/wp-json/wp/v2/posts?categories=44&per_page=100&_fields=id,link,title,modified,content&page="


def download() -> list[dict]:
    posts: list[dict] = []
    for page in range(1, 100):
        request = urllib.request.Request(API + str(page), headers={"User-Agent": "Mozilla/5.0 (compatible; grammar-study)"})
        with urllib.request.urlopen(request, timeout=120) as answer:
            posts += json.load(answer)
            if page >= int(answer.headers["X-WP-TotalPages"]):
                return posts
        time.sleep(1)
    raise SystemExit("too many pages")


def lines(content: str) -> list[str]:
    text = re.sub(r"<(script|iframe|section|blockquote)\b.*?</\1>", "", content, flags=re.S)
    text = re.sub(r'<a [^>]*class="sounds".*?</a>', "", text, flags=re.S)
    text = re.sub(r"<rt>.*?</rt>", "", text).replace("\n", "")
    text = re.sub(r"<h[24][^>]*>(.*?)</h[24]>", lambda found: f"\n## {found[1].strip()}\n", text)
    text = re.sub(r"<br\s*/?>|</p>|</li>|</div>", "\n", text)
    text = re.sub(r'<span class="gray">.*?</span>', "", text, flags=re.S)
    text = re.sub(r'<span class="bold">(.*?)</span>', lambda found: re.sub(r"([^\s　].*)", r"**\1**", found[1]), text, flags=re.S)
    text = re.sub(r"<h3[^>]*>(.*?)</h3>", r"\n\1\n", text)
    text = re.sub(r"</table>", "\n\n　\n", re.sub(r"</t[dh]>", "\n", re.sub(r"<tr[^>]*>", "\n\n", re.sub(r"<table[^>]*>", "\n", text))))
    text = html.unescape(re.sub(r"<[^>]+>", "", text)).replace("\u200b", "").replace("****", "")
    text = re.sub(r"^\*\*([\s　]+)", r"\1**", text, flags=re.M)
    return [line.rstrip() if line.strip() else "" for line in text.split("\n")]


def main() -> int:
    saved = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
    posts = json.loads(saved.read_text(encoding="utf-8")) if saved and saved.is_file() else download()
    if saved and not saved.is_file():
        saved.write_text(json.dumps(posts, ensure_ascii=False), encoding="utf-8")
    numbers = {post["link"]: str(post["id"]) for post in posts}
    found = {}
    for post in sorted(posts, key=lambda post: post["id"]):
        content = post["content"]["rendered"]
        links = [[html.unescape(re.sub(r"<[^>]+>", "", label)).strip(), numbers[address]]
                 for address, label in re.findall(r'<a [^>]*href="([^"#]+)"[^>]*>(.*?)</a>', content, flags=re.S) if address in numbers]
        found[str(post["id"])] = {"url": post["link"], "title": html.unescape(post["title"]["rendered"]).strip(),
                                  "lines": lines(content), "links": [link for link in links if link[0]]}
    OUTPUT.write_text(json.dumps(found, ensure_ascii=False, indent=0) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(found)} pages")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
