"""Write the laid-out entries of the DOJG the website shows (`src/bugd/source_layouts/dojg.json`).

    python scripts/layout_dojg.py            # rebuild the layouts
    python scripts/layout_dojg.py --check    # fail if the file is not up to date

A Dictionary of Basic, Intermediate and Advanced Japanese Grammar. Inputs, in `data/layouts`:
* `dojg_entries.json.gz`: every entry of the three books in their order, with its blocks (see
  `bugd.source_layout`) in English and in Spanish. The English is the one of `data/sources/dojg`
  (DOJG v2). What it leaves out and the user's Spanish edition of the books has (front matter,
  appendixes, indexes of terms, a few examples and notes) was translated into English from it;
* `dojg_readings.json`: the reviewed furigana (`12:上`: only in that entry);
* `dojg_grammar.txt`: the grammar points each entry is filed under, reviewed, and the records of
  data/sources/dojg that it is. An entry that explains no grammar has `-`.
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
from layout_aiueo import furigana  # noqa: E402
from layout_edewakaru import read_table  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "dojg.json"
#: Japanese inside prose that starts with a number, which says how the word after it is read (`10日`, `3本`).
COUNTED = re.compile(r"(?<![0-9０-９.,ぁ-ゖァ-ヺー㐀-鿿々〆〇ヶ])[0-9０-９][0-9０-９.,]*(?:[ぁ-ゖ]?[㐀-鿿々〆ヶ])[ぁ-ゖァ-ヺー㐀-鿿々〆〇ヶ]*")
#: The underlines, which take no part in how a sentence is read.
UNDERLINE = re.compile(r"\*\*|__|==|::")


def read(text: str, known: dict[str, str], missing: set[str], *, whole: bool = False) -> str:
    """The text with its furigana, looked up without its marks: bold and underlines alike."""
    marks = iter(UNDERLINE.findall(text))
    out = furigana(UNDERLINE.sub("**", text), known, missing, whole=whole)
    return re.sub(r"\*\*", lambda _: next(marks), out)


def build() -> tuple[dict, set[str]]:
    entries = json.loads(gzip.decompress((DATA / "dojg_entries.json.gz").read_bytes()))
    grammar = read_table("dojg_grammar.txt", ":")
    path = DATA / "dojg_readings.json"
    readings = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    own: dict[str, dict[str, str]] = {}
    for key, value in readings.items():
        if match := re.match(r"(\d+):", key):
            own.setdefault(match[1], {})[key[match.end():]] = value
    layouts, missing = {}, set()
    for entry in entries:
        number = str(entry["number"])
        known = readings | own.get(number, {})

        def ruby(value):
            """Every text of a block with its furigana."""
            if isinstance(value, str):
                counted = COUNTED.sub(lambda match: sentence(match[0]), value)
                return read(counted, known, missing)
            if isinstance(value, list):
                return [ruby(item) for item in value]
            if isinstance(value, dict):
                return {key: item if key in ("n", "tag", "figure") else pieces(item) if key == "parts"
                        else sentence(item) if key == "ja" else ruby(item)
                        for key, item in value.items()}
            return value

        def sentence(text: str) -> str:
            return read(text, known, missing, whole=True)

        def pieces(parts: list) -> list:
            return [[label, pieces(text) if isinstance(text, list) else sentence(text)] for label, text in parts]
        forms, _, ids = re.split(r"\s{2,}#", grammar[number])[0].partition(" < ")
        layout = {"number": entry["number"], "url": "", "grammar": [] if forms.strip() == "-" else forms.split(" | "),
                  "records": [f"dojg:{record}" for record in ids.split()], "language": "en"}
        for version in ("source", "es"):
            text = entry[version]
            layout[version] = {"title": ruby(text["title"]), "tags": text["tags"], "blocks": ruby(text["blocks"]),
                               **({"figures": text["figures"]} if "figures" in text else {})}
        layouts[f"dojg:post-{number}"] = layout
    return standardised(layouts, only_bare=True, lead="sense", prose=True), missing


def main() -> int:
    layouts, missing = build()
    if missing and "--partial" not in sys.argv:
        raise SystemExit(f"{len(missing)} texts without a reviewed reading: " + ", ".join(sorted(missing)[:20]))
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
