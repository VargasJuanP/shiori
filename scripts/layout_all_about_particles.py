"""Write the laid-out entries of All About Particles the website shows (`src/bugd/source_layouts/all_about_particles.json`).

    python scripts/layout_all_about_particles.py            # rebuild the layouts
    python scripts/layout_all_about_particles.py --check    # fail if the file is not up to date

Naoko Chino's book, whose text is at https://ixrec.neocities.org/all-about-particles. Inputs, in `data/layouts`:
* `all_about_particles_entries.json`: the 69 particles under the number the book gives them, which its notes
  refer to, then its preface (70) and the introduction to the sentence-ending particles (71). Each has its
  blocks (see `bugd.source_layout`) in English and in Spanish, with its furigana, which was checked against
  the romanization the book prints under every example, and the `anchor` of the entry in that page;
* `all_about_particles_grammar.txt`: the grammar points each entry is filed under, reviewed; `-` when none.
"""

from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from layout_edewakaru import read_table  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "all_about_particles.json"
PAGE = "https://ixrec.neocities.org/all-about-particles"
#: The last numbered particle; the producer's file has a record for each one and none for the two texts after it.
PARTICLES = 69


def build() -> dict:
    entries = json.loads((DATA / "all_about_particles_entries.json").read_text(encoding="utf-8"))
    grammar = read_table("all_about_particles_grammar.txt", ":")
    return {f"all_about_particles:post-{entry['number']}": {
        "number": entry["number"], "url": f"{PAGE}#{entry['anchor']}",
        "grammar": [] if (forms := grammar[str(entry["number"])].strip()) == "-" else forms.split(" | "),
        "records": [f"all_about_particles:{entry['number']}"] if entry["number"] <= PARTICLES else [],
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
