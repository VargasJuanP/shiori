"""Write the laid-out entries of 新完全マスター 文法 the website shows (`src/bugd/source_layouts/shin_kanzen.json`).

    python scripts/layout_shin_kanzen.py            # rebuild the layouts
    python scripts/layout_shin_kanzen.py --check    # fail if the file is not up to date

The grammar books 新完全マスター 文法 日本語能力試験 N4, N3, N2 and N1 (スリーエーネットワーク), one after another from
the easiest to the hardest, transcribed from the printed pages in their order. The source has no extracted
records: only the website shows it (`bugd.source_layout.WEBSITE_ONLY`). Inputs, in `data/layouts`:
* `shin_kanzen_entries.json`: the entries with their blocks (see `bugd.source_layout`) in Japanese, with the
  English the N4 and N3 books print next to it, and in Spanish. The books' Chinese and Vietnamese versions, which
  repeat the text, the exercises, the mock exams, the title pages of the parts, the drawings and the index are left out;
* `shin_kanzen_grammar.txt`: the grammar points each entry is filed under, reviewed; an entry about no
  grammar point has none and gets its own page.
"""

from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from bugd.standard_sections import standardised  # noqa: E402
from layout_edewakaru import read_table  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "shin_kanzen.json"


def build() -> dict:
    entries = json.loads((DATA / "shin_kanzen_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("shin_kanzen_grammar.txt", ":")
    return standardised({f"shin_kanzen:post-{entry['number']}": {
        "number": entry["number"], "url": "",
        "grammar": [name for name in grammar[str(entry["number"])].strip().split(" | ") if name],
        "language": "ja", "level": entry["level"], "source": entry["source"], "es": entry["es"]} for entry in entries}, only_bare=True, lead="sense", text="sense")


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
