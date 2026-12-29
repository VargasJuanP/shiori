"""Write the laid-out entries of Tobira: Beginning Japanese the website shows (`src/bugd/source_layouts/tobira_beginning.json`).

    python scripts/layout_tobira_beginning.py            # rebuild the layouts
    python scripts/layout_tobira_beginning.py --check    # fail if the file is not up to date

『とびら 初級日本語 Tobira: Beginning Japanese』 (Kurosio Publishers), the grammar sections of lessons 1-20 with their
Language and Culture Notes, transcribed from the printed pages in their order: volume I (lessons 1-10) and
volume II (11-20). The source has no extracted records: only the website shows it
(`bugd.source_layout.WEBSITE_ONLY`). Inputs, in `data/layouts`:
* `tobira_beginning_entries.json`: the entries with their blocks (see `bugd.source_layout`) in English and in Spanish.
  Dialogues, vocabulary, kanji, readings, activities and the drawings are left out;
* `tobira_beginning_grammar.txt`: the grammar points each entry is filed under, reviewed.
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
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "tobira_beginning.json"


def build() -> dict:
    entries = json.loads((DATA / "tobira_beginning_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("tobira_beginning_grammar.txt", ":")
    return standardised({f"tobira_beginning:post-{entry['number']}": {
        "number": entry["number"], "url": "",
        "grammar": [name for name in grammar[str(entry["number"])].strip().split(" | ") if name],
        "language": "en", "level": entry["level"], "source": entry["source"], "es": entry["es"]} for entry in entries})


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
