"""Write the laid-out AIUEO entries the website shows (`src/bugd/source_layouts/aiueo.json`).

    python scripts/layout_aiueo.py            # rebuild the layouts
    python scripts/layout_aiueo.py --check    # fail if the file is not up to date

Inputs, in `data/layouts`:
* `aiueo_pages.json.gz`: every entry as its page prints it (`scripts/acquire_aiueo_pages.py`);
* `aiueo_es.json`: the reviewed Spanish of each entry: {"text": explanation, "examples": [...]}; for the
  two entries that the site has withdrawn and nothing replaces, also "page", what it printed;
* `aiueo_terms_es.txt`: the themes, the notes of the titles and the words of the formulas (`動詞=`);
* `aiueo_slips.json`: what the site prints wrong, and right;
* `aiueo_readings.json`: the reviewed furigana of what the site prints without it (`227:上`: only in that entry);
* `aiueo_grammar.txt`: the grammar points each entry is filed under, reviewed, and the records of
  data/sources/aiueo that it is.

The original keeps the page in its order, with the explanation in Japanese and in English. The
Spanish says it once.
"""

from __future__ import annotations

import gzip
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from layout_edewakaru import read_table, with_readings  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "aiueo.json"
RUBY = re.compile(r"\{([^{}|]+)\|([^{}|]+)\}")

#: How often each entry is used, by its stars (the names of the site's own lists).
STARS = {"★": "very low", "★☆": "low", "★★": "medium", "★★☆": "high", "★★★": "very high"}
USE = {"★": "Uso muy poco frecuente", "★☆": "Uso poco frecuente", "★★": "Uso medio", "★★☆": "Uso frecuente", "★★★": "Uso muy frecuente"}

#: Slips of the site: what it prints and what it says.
SLIPS = json.loads((DATA / "aiueo_slips.json").read_text(encoding="utf-8"))

#: The kind of word at the start of a part of a formula, its number and its form.
PART = re.compile(r"(\(?)([^\s~()（）ぁ-ん0-9]+?)(\d?)(?:(~~[^~]+~~|[ぁ-ん]+|辞書|可能|意向|受身|使役て)形(~~[^~]+~~)?|(語幹)|(~~い~~))?(?=$|[\sぁ-んァ-ヶ()（）]|る)(.*)", re.S)


def formula(text: str, terms: dict[str, str], problems: list[str]) -> str:
    """`動詞~~ます~~形 + がち` in Spanish: `Verbo (forma ~~ます~~) + がち`."""
    out = []
    text = re.sub(r"(?<=[^\s)])\(", " (", text.replace("**", "").replace("（", "(").replace("）", ")"))
    for piece in re.split(r"( \+ | or |(?<=\)) (?=[名動]))", text):
        if piece == " or ":
            out.append(" o ")
            continue
        if piece in (" + ", " "):
            out.append(piece)
            continue
        match = PART.fullmatch(piece.strip())
        if not match or f"{match[2]}=" not in terms:
            if re.search("[詞形句文]", piece):
                problems.append(f"formula: {piece} in {text}")
            out.append(piece.strip())
            continue
        opened, word, number, form, struck, stem, bare, rest = match.groups()
        name = terms[f"{word}="] + (f" {number}" if number else "")
        if form or stem:
            how = "raíz" if stem else terms.get(form, f"forma {form}")
            name += f" ({how}{', ' + struck if struck else ''})"
        if bare:
            name += f" ({bare})"
        rest = rest.strip()
        closing = re.match(r"^[)）]", rest)
        out.append(opened + name + (rest if closing else f" + {rest}" if rest and rest[0] not in "(（" else f" {rest}" if rest else ""))
    line = "".join(out).replace("( ", "(").replace(" )", ")")
    return line[:1].upper() + line[1:]


def lowered(line: str) -> str:
    """A formula with its first word in upper case only."""
    head, rest = line[:1], line[1:]
    return head + re.sub(r"\b(Verbo|Adjetivo|Sustantivo|Oración|Palabra|Cantidad|Partícula|Forma|Lugar|Tiempo)", lambda match: match[0].lower(), rest)


def joined(text: str) -> str:
    """Japanese without the spaces that the site puts where a line may break."""
    return re.sub(r"(?<=[ぁ-んァ-ヶ㐀-鿿]) (?=[ぁ-んァ-ヶ㐀-鿿])", "", text)


def furigana(text: str, readings: dict[str, str], missing: set[str], *, whole: bool = False) -> str:
    """The text with the furigana of the site and the reviewed one of what it leaves without it."""
    given: list[str] = []

    def keep(match: re.Match) -> str:
        given.append(match[0])
        return chr(0xE100 + len(given) - 1)
    out = "~~".join(with_readings(part, readings, missing, whole=whole) for part in RUBY.sub(keep, text).split("~~"))
    return re.sub("[\ue100-\uefff]", lambda match: given[ord(match[0]) - 0xE100], out)


def build(*, partial: bool = False) -> tuple[dict, set[str]]:
    source = json.loads(gzip.decompress((DATA / "aiueo_pages.json.gz").read_bytes()))
    pages, order = source["pages"], [str(number) for number in source["order"]]
    spanish = json.loads((DATA / "aiueo_es.json").read_text(encoding="utf-8"))
    for number, texts in spanish.items():   # the ones the site has withdrawn come last
        if "page" in texts:
            pages[number] = texts["page"]
            order.append(number)
    terms = read_table("aiueo_terms_es.txt")
    grammar, records = {}, {}
    for number, rest in read_table("aiueo_grammar.txt", ":").items():
        forms, ids = re.split(r"\s{2,}#", rest)[0].split(" < ")
        grammar[number], records[number] = forms.split(" | "), [f"aiueo:{record}" for record in ids.split()]
    path = DATA / "aiueo_readings.json"
    readings = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    layouts, problems, missing = {}, [], set()

    def name(page: dict, es: bool) -> str:
        if not es:
            return page["title"] + (f'（{page["note"]}）' if "note" in page else "")
        title = terms.get(page["title"], page["title"])
        return title + (f' ({terms["（" + page["note"] + "）"]})' if "note" in page else "")
    for position, number in enumerate(order, 1):
        page, texts = pages[number], spanish[number]
        for old, new in SLIPS.get(number, []):
            changed = json.loads(json.dumps(page, ensure_ascii=False).replace(old, new))
            assert changed != page, (number, old)
            page = changed
        # The one word that the site often leaves without its furigana.
        page = dict(page, examples=[dict(item, ja=re.sub(r"(?<![{|㐀-鿿])言(?=[いわっえ])", "{言|い}", item["ja"])) for item in page["examples"]])

        own = {key.split(":", 1)[1]: value for key, value in readings.items() if key.startswith(f"{number}:")}

        def read(text: str, *, whole: bool = False) -> str:
            return furigana(text, readings | own, missing, whole=whole)
        related = [target for target in map(str, page["related"]) if target != number]
        forms = {"ja": [read(joined(form), whole=True) for form in page["forms"]],
                 "es": [read(joined(lowered(formula(form, terms, problems)))) for form in page["forms"]]}
        said = {"ja": read(page["ja"], whole=True), "en": read(page["en"]), "es": read(texts["text"])}
        examples = {"ja": [read(item["ja"], whole=True) for item in page["examples"]]}
        if len(texts["examples"]) != len(examples["ja"]):
            problems.append(f"{number}: {len(texts['examples'])} examples in Spanish")

        def blocks(es: bool) -> list[dict]:
            out: list[dict] = []
            if page["forms"]:
                out += [{"h": "Cómo se forma" if es else "Usage"}, {"forms": forms["es" if es else "ja"]}]
            out += [{"h": "Explicación" if es else "Description"}, *([{"p": said["es"]}] if es else [{"p": said["ja"]}, {"p": said["en"]}])]
            translations = texts["examples"] if es else [item["tr"] for item in page["examples"]]
            out += [{"h": "Ejemplos" if es else "Examples"},
                    {"examples": [{"ja": ja, "tr": read(tr)} for ja, tr in zip(examples["ja"], translations)]}]
            if related:
                out += [{"sub": "Gramática relacionada" if es else "Relation"},
                        {"list": [f'[{name(pages[target], es)}](lesson:{target}) {pages[target]["level"]}' for target in related]}]
            return out
        layouts[f"aiueo:post-{number}"] = {
            "number": position, "url": "" if "page" in texts else f"https://aiueo.cc/pages_v2/en/grammar/web/{number}.php",
            "grammar": grammar[number], "records": records[number], "language": "en", "level": page["level"],
            "source": {"title": name(page, False), "tags": [*page["themes"], *([f'Frequency of usage: {STARS[page["stars"]]}'] if page["stars"] else [])],
                       "blocks": blocks(False)},
            "es": {"title": name(page, True), "tags": [*(terms[theme] for theme in page["themes"]), *([USE[page["stars"]]] if page["stars"] else [])],
                   "blocks": blocks(True)},
        }
    if problems and not partial:
        raise SystemExit(f"{len(problems)} problems:\n" + "\n".join(problems[:60]))
    return layouts, missing


def main() -> int:
    partial = "--partial" in sys.argv
    layouts, missing = build(partial=partial)
    if missing and not partial:
        raise SystemExit(f"{len(missing)} texts without a reviewed reading: " + ", ".join(sorted(missing)[:20]))
    text = json.dumps(layouts, ensure_ascii=False, indent=0) + "\n"
    if "--check" in sys.argv:
        if OUTPUT.read_text(encoding="utf-8") != text:
            raise SystemExit(f"{OUTPUT.name} is not up to date")
        return 0
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(layouts)} entries, {len(missing)} texts without a reading")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
