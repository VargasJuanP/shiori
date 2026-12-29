"""Write the laid-out entries of くらべてわかる 日本語表現文型辞典 (`src/bugd/source_layouts/kurabete.json`).

    python scripts/layout_kurabete.py            # rebuild the layouts
    python scripts/layout_kurabete.py --check    # fail if the file is not up to date

『くらべてわかる 日本語表現文型辞典』 (Ｊリサーチ出版) is one source made of three books, by level: 初級編 (entries 1–76),
初中級編 (77–147) and the dictionary of 2008 (148–510). Inputs, in `data/layouts`:
* `kurabete_entries.json`: every entry in the order of its book, with its blocks (see `bugd.source_layout`) in the book's
  Japanese, with the English of the first two, and in Spanish. The first two come from the printed pages, the third from
  `data/sources/kurabete`; its diagrams are tables or a line of text;
* `kurabete_grammar.txt`: the grammar points each entry is filed under, reviewed, and its record in
  `data/sources/kurabete`. The entries of 初級編 and 初中級編 compare several patterns, and have no records.
"""

from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from bugd.standard_sections import standardised  # noqa: E402
from layout_edewakaru import read_table  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "kurabete.json"


def build() -> dict:
    entries = json.loads((DATA / "kurabete_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("kurabete_grammar.txt", ":")
    layouts = {}
    for entry in entries:
        forms, _, records = re.split(r"\s{2,}#", grammar[str(entry["number"])])[0].partition(" <")
        layouts[f"kurabete:post-{entry['number']}"] = {
            "number": entry["number"], "url": "", "grammar": forms.strip().split(" | "),
            "records": records.split(), "language": "ja", "source": entry["source"], "es": entry["es"]}
    return standardised(layouts, only_bare=True, lead="sense")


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
