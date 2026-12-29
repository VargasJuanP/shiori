"""Write the laid-out entries of 日本語の森 the website shows (`src/bugd/source_layouts/nihongo_no_mori.json`).

    python scripts/layout_nihongo_no_mori.py            # rebuild the layouts
    python scripts/layout_nihongo_no_mori.py --check    # fail if the file is not up to date

The grammar chapters of the three books 日本語の森 JLPT N3 / N2 / N1 この一冊で合格する, from the easiest to
the hardest, each with its grammar points in the order and under the headings of the book. Inputs, in `data/layouts`:
* `nihongo_no_mori_entries.json`: the 375 entries with their blocks (see `bugd.source_layout`) in Japanese,
  with the furigana the books print, and in Spanish; `record` is the number of the entry in the extracted
  records. Two formulas of the N2 book that the records keep in pieces are as the book prints them;
  the page of symbols that opens each book is left out, and what its ★ means is said beside each sample;
* `nihongo_no_mori_grammar.txt`: the grammar points each entry is filed under, reviewed.
"""

from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from layout_edewakaru import read_table  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "nihongo_no_mori.json"


def build() -> dict:
    entries = json.loads((DATA / "nihongo_no_mori_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("nihongo_no_mori_grammar.txt", ":")
    return {f"nihongo_no_mori:post-{entry['number']}": {
        "number": entry["number"], "url": "",
        "grammar": grammar[str(entry["number"])].strip().split(" | "),
        "records": [f"nihongo_no_mori:{entry['record']}"],
        "language": "ja", "level": entry["level"], "source": entry["source"], "es": entry["es"]} for entry in entries}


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
