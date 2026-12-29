"""Write the laid-out entries of GENKI the website shows (`src/bugd/source_layouts/genki.json`).

    python scripts/layout_genki.py            # rebuild the layouts
    python scripts/layout_genki.py --check    # fail if the file is not up to date

『初級日本語 げんき』 I and II (third edition, The Japan Times), lessons 1-23, transcribed from the printed pages in
their order: the Greetings, every point of the Grammar sections, every item of the Expression Notes and the pages of
Useful Expressions, kinship terms and gestures that the books' grammar index cites. The source has no extracted
records: only the website shows it (`bugd.source_layout.WEBSITE_ONLY`). Inputs, in `data/layouts`:
* `genki_entries.json`: the entries with their blocks (see `bugd.source_layout`) in English and in Spanish, the
  latter after the books' own Spanish edition. Dialogues, vocabulary, exercises, readings, the other culture notes,
  the drawings, the reading and writing part and the indexes are left out;
* `genki_grammar.txt`: the grammar points each entry is filed under, reviewed; an entry about no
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
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "genki.json"


def build() -> dict:
    entries = json.loads((DATA / "genki_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("genki_grammar.txt", ":")
    return standardised({f"genki:post-{entry['number']}": {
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
