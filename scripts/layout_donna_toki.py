"""Write the laid-out entries of どんなときどう使う 日本語表現文型辞典 (`src/bugd/source_layouts/donna_toki.json`).

    python scripts/layout_donna_toki.py            # rebuild the layouts
    python scripts/layout_donna_toki.py --check    # fail if the file is not up to date

『どんなときどう使う 日本語表現文型辞典』 (友松悦子・宮本淳・和栗雅子, アルク). Inputs, in `data/layouts`:
* `donna_toki_entries.json`: every entry in the order of the book, with its blocks (see `bugd.source_layout`) in the
  book's Japanese, with its English glosses and explanations, and in Spanish. It comes from the printed pages; the two
  tables at the end of the book that the entries cite (conjugations and respectful language) close the list;
* `donna_toki_grammar.txt`: the grammar points each entry is filed under, reviewed, and its records in
  `data/sources/donna_toki`, which had one per spelling. The two tables have `-`, and their own page.
"""

from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from layout_edewakaru import read_table  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "donna_toki.json"


def build() -> dict:
    entries = json.loads((DATA / "donna_toki_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("donna_toki_grammar.txt", ":")
    layouts = {}
    for entry in entries:
        forms, _, records = re.split(r"\s{2,}#", grammar[str(entry["number"])])[0].partition(" < ")
        layouts[f"donna_toki:post-{entry['number']}"] = {
            "number": entry["number"], "url": "", "grammar": [] if forms.strip() == "-" else forms.strip().split(" | "),
            "records": records.split(), "language": "ja", "source": entry["source"], "es": entry["es"]}
    return layouts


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
