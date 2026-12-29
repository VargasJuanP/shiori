"""Write the laid-out entries of くらべてわかる てにをは日本語助詞辞典 (`src/bugd/source_layouts/kurabete_joshi.json`).

    python scripts/layout_kurabete_joshi.py            # rebuild the layouts
    python scripts/layout_kurabete_joshi.py --check    # fail if the file is not up to date

Inputs, in `data/layouts`:
* `kurabete_joshi_entries.json`: the 112 entries in the order of the book, each with its blocks (see
  `bugd.source_layout`) in the book's Japanese and in Spanish. They come from `data/sources/kurabete_joshi`, corrected
  against the printed pages: the order, the marks, the bold and the examples for the class (授業用例文) of each entry;
* `kurabete_joshi_grammar.txt`: the grammar points each entry is filed under, reviewed, and its record in
  `data/sources/kurabete_joshi`.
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
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "kurabete_joshi.json"


def build() -> dict:
    entries = json.loads((DATA / "kurabete_joshi_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("kurabete_joshi_grammar.txt", ":")
    layouts = {}
    for entry in entries:
        forms, _, records = re.split(r"\s{2,}#", grammar[str(entry["number"])])[0].partition(" <")
        layouts[f"kurabete_joshi:post-{entry['number']}"] = {
            "number": entry["number"], "url": "", "grammar": forms.strip().split(" | "),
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
