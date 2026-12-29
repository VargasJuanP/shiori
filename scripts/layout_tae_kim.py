"""Write the laid-out lessons of Tae Kim's guide the website shows (`src/bugd/source_layouts/tae_kim.json`).

    python scripts/layout_tae_kim.py            # rebuild the layouts
    python scripts/layout_tae_kim.py --check    # fail if the file is not up to date

*Tae Kim's Guide to Learning Japanese* (https://guidetojapanese.org/learn/grammar, CC BY-NC-SA 3.0 US), the 56 lessons
of its grammar guide in the order of its table of contents. The source has no extracted records: only the website shows
it (`bugd.source_layout.WEBSITE_ONLY`). Inputs, in `data/layouts`:
* `tae_kim_entries.json`: the lessons with their blocks (see `bugd.source_layout`) in English and in Spanish: texts,
  vocabulary, examples, tables and summaries. The videos, the recordings and the pages of exercises are left out;
* `tae_kim_grammar.txt`: the grammar points each lesson is filed under, reviewed.
"""

from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from layout_edewakaru import read_table  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "tae_kim.json"


def build() -> dict:
    entries = json.loads((DATA / "tae_kim_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("tae_kim_grammar.txt", ":")
    return {f"tae_kim:post-{entry['number']}": {
        "number": entry["number"], "url": entry["url"],
        "grammar": [name for name in grammar[str(entry["number"])].strip().split(" | ") if name],
        "language": "en", "source": entry["source"], "es": entry["es"]} for entry in entries}


def main() -> int:
    layouts = build()
    text = json.dumps(layouts, ensure_ascii=False, indent=0) + "\n"
    if "--check" in sys.argv:
        if OUTPUT.read_text(encoding="utf-8") != text:
            raise SystemExit(f"{OUTPUT.name} is not up to date")
        return 0
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(layouts)} entries")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
