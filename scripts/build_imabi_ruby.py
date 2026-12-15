#!/usr/bin/env python3
"""Write the furigana map that restores IMABI's readings on the website (no model calls).

IMABI's lessons mark readings with <ruby>, and the extractor flattens a lesson to
text, so 「<ruby>人種差別主義<rt>じんしゅさべつしゅぎ</rt></ruby>」 becomes
"人種差別主義じんしゅさべつしゅぎ". Re-extracting would change every lesson text (and so
every translation key). Instead this maps each flattened word back to its ruby,
taken from the same locked WordPress page (only that lesson's own words), and
the website puts the ruby back.

  python scripts/build_imabi_ruby.py   # writes website/data/imabi-ruby.json
"""

from __future__ import annotations

import html
import json
import pathlib
import re

PAGES = pathlib.Path("data/sources/imabi/pages")
OUT = pathlib.Path("website/data/imabi-ruby.json")
_RUBY = re.compile(r"<ruby>(.*?)</ruby>", re.S | re.I)
_RP = re.compile(r"<rp>.*?</rp>", re.S | re.I)
_TAG = re.compile(r"<[^>]+>")
_KANA = re.compile(r"[぀-ヿ]")


def main() -> int:
    lessons: dict[str, dict[str, str]] = {}
    for path in sorted(PAGES.glob("*.json"), key=lambda p: int(p.stem) if p.stem.isdigit() else 0):
        pairs = lessons.setdefault(path.stem, {})
        content = json.loads(path.read_text(encoding="utf-8")).get("content") or ""
        if isinstance(content, dict):
            content = content.get("rendered", "")
        for match in _RUBY.finditer(content):
            inner = match.group(1)
            flat = html.unescape(_TAG.sub("", inner))  # exactly what the extractor produced
            ruby = _RP.sub("", inner)
            readings = "".join(re.findall(r"<rt>(.*?)</rt>", ruby, re.S | re.I))
            if not readings or not _KANA.search(readings) or len(flat) < 2:
                continue
            kept = re.sub(r"<(?!/?(?:rt|rb)\b)[^>]+>", "", ruby)  # only base text, <rb> and <rt>
            pairs.setdefault(flat, html.unescape(kept))
    lessons = {page: dict(sorted(pairs.items())) for page, pairs in lessons.items() if pairs}
    OUT.write_text(json.dumps(lessons, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{sum(map(len, lessons.values())):,} furigana words in {len(lessons)} lessons -> {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
