"""Write the laid-out entries of 日本語文型辞典 the website shows (`src/bugd/source_layouts/hjgp_en.json`).

    python scripts/layout_hjgp.py            # rebuild the layouts
    python scripts/layout_hjgp.py --check    # fail if the file is not up to date

The English edition (くろしお出版, 2015) of 『教師と学習者のための日本語文型辞典』. The Japanese original (1998) has the same
entries and examples, so the website shows only this one, the newer and slightly fuller of the two: the records of the
original count as the entry of the same number (`bugd.source_layout.SAME_BOOK`). Inputs, in `data/layouts`:
* `hjgp_entries.json.gz`: every entry in the order of the book, with its blocks (see `bugd.source_layout`) in English
  and in Spanish. The text comes from `data/sources/hjgp_en`, checked against the printed pages: the structure of
  the entries, the examples the records had lost and their misread characters come from the print. The front matter
  and the indexes are left out;
* `hjgp_grammar.txt`: the grammar points each entry is filed under, reviewed, and its records in the data of both
  editions. An entry that only points to another one has `-`, and its own page.
"""

from __future__ import annotations

import gzip
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from bugd.standard_sections import standardised  # noqa: E402
from layout_edewakaru import read_table  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "hjgp_en.json"


def build() -> dict:
    entries = json.loads(gzip.decompress((DATA / "hjgp_entries.json.gz").read_bytes()))
    grammar = read_table("hjgp_grammar.txt", ":")
    layouts = {}
    for entry in entries:
        forms, _, records = re.split(r"\s{2,}#", grammar[str(entry["number"])])[0].partition(" < ")
        layouts[f"hjgp_en:post-{entry['number']}"] = {
            "number": entry["number"], "url": "", "grammar": [] if forms.strip() == "-" else forms.strip().split(" | "),
            "records": records.split(), "language": "en", "source": entry["source"], "es": entry["es"]}
    return standardised(layouts)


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
