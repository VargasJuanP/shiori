"""Write the laid-out entries of 日本語総まとめ the website shows (`src/bugd/source_layouts/sou_matome.json`).

    python scripts/layout_sou_matome.py            # rebuild the layouts
    python scripts/layout_sou_matome.py --check    # fail if the file is not up to date

The books 日本語総まとめ 文法 N5, N4, N3, N2 and N1 (アスク出版), one after another from the easiest to the hardest,
transcribed from the printed pages in their order. The source has no extracted records: only the website shows it
(`bugd.source_layout.WEBSITE_ONLY`). Inputs, in `data/layouts`:
* `sou_matome_entries.json`: the entries with their blocks (see `bugd.source_layout`) in Japanese and in Spanish.
  The English, Chinese and Korean translations, which repeat the text, the exercises, the drawings and the indexes
  are left out;
* `sou_matome_grammar.txt`: the grammar points each entry is filed under, reviewed; an entry about no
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
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "sou_matome.json"


def build() -> dict:
    entries = json.loads((DATA / "sou_matome_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("sou_matome_grammar.txt", ":")
    # `number` is the place in the books; `id` names the entry for good, so that nothing saved under it moves.
    return standardised({f"sou_matome:post-{entry.get('id', entry['number'])}": {
        "number": entry["number"], "url": "",
        "grammar": [name for name in grammar[str(entry.get("id", entry["number"]))].strip().split(" | ") if name],
        "language": "ja", "level": entry["level"], "source": entry["source"], "es": entry["es"]} for entry in entries}, only_bare=True, lead="examples")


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
