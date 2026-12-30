"""What the laid-out textbooks share: Quartet, とびら and みんなの日本語 (初級 and 中級).

`scripts/layout_quartet.py`, `layout_tobira.py` and `layout_minna.py` read the transcriptions of
the books in `data/sources` into entries (`Page`), every line of them in its order; this module
writes the entries in the format of `src/bugd/source_layout.py`. Inputs, in `data/layouts`:
* `<source>_es.json`: the reviewed Spanish of every text, by the text itself; `12:text` only in entry 12;
* `<source>_slips.json`: what the transcription writes wrong, and right;
* `<source>_grammar.txt`: the grammar points each entry is filed under, reviewed, and the records
  of the source's extractor that it is: `3: とおり | とおりに < 4 5  # title`. An entry that
  explains no grammar has `-`: the site shows it among the source's entries, with a page of its own;
* `<source>_readings.json`: the reviewed furigana.
"""

from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from bugd.practice import drop_undoable  # noqa: E402
from bugd.standard_sections import standardised  # noqa: E402
from layout_aiueo import furigana  # noqa: E402
from layout_edewakaru import read_table  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts"
JAPANESE = re.compile(r"[ぁ-ヿ㐀-鿿々]")
KANJI = re.compile(r"[㐀-鿿々]")
ENGLISH = re.compile(r"[A-Za-z]{3,}")
RULE = re.compile(r"\|(?:\s*:?-+:?\s*\|)+\s*")

#: The headings that the Spanish edition adds, and the ones that say what the book marks with a sign.
SECTIONS = {"examples": ("", "Ejemplos"), "form": ("", "Cómo se forma"), "notes": ("", "Explicación"), "meaning": ("", "Significado"),
            "exercise": ("Exercises", "Ejercicios"), "answers": ("Keys", "Respuestas"), "quote": ("", "En el texto")}


class Page:
    """An entry of a book: its lines while it is read and its blocks, with every text as the book has it."""

    def __init__(self, place: str, title: str, *, regular: bool = True) -> None:
        self.place, self.title, self.regular = place, title.strip(), regular
        self.lines: list[str] = []
        self.blocks: list[dict] = []
        self.tags: list[str] = [place]
        self.use = ""
        self.number = 0
        self.part = ""   # the section of the entry being written
        self.old: list[str] = []

    def add(self, kind: str, text) -> None:
        if kind in ("list", "forms", "sense") and self.blocks and kind in self.blocks[-1]:
            self.blocks[-1][kind].append(text)
        else:
            self.blocks.append({kind: [text] if kind in ("list", "forms", "sense") else text})
        if kind == "h":
            self.part = ""

    def section(self, name: str) -> None:
        if name != self.part or name == "exercise":
            self.blocks.append({"section": name})
            self.part = name

    def example(self, lines: list[str], *, n: str = "", onto: bool = False, tr: str = "") -> None:
        """Japanese lines and, among them, their translation."""
        japanese, translation = [], [tr] if tr else []
        for line in lines:
            both = re.match(r"([^A-Za-z]*[ぁ-ん][^A-Za-z]*[。？か])\s*([A-Z][a-z]+ .*)$", line)
            if both:   # a question of the book in both languages
                japanese.append(both[1])
                translation.append(both[2])
                continue
            note = re.search(r"\s*[（(]([^（）()ぁ-ヿ㐀-鿿]*[A-Za-z]{2,} [^（）()]*)[）)]。?$", line)
            if note and JAPANESE.search(line[:note.start()]) and len(re.findall("[A-Za-z]{2,}", note[1])) > 2:
                japanese.append(line[:note.start()])
                translation.append(note[1])
            elif not ENGLISH.search(line) or JAPANESE.search(line) and not is_prose(line):
                japanese.append(line)
            else:
                translation.append(line)
        item = {key: value for key, value in (("n", n), ("ja", "\n".join(japanese)), ("tr", "\n".join(translation))) if value}
        if onto and self.blocks and "examples" in self.blocks[-1]:
            last = self.blocks[-1]["examples"][-1]
            for key in ("ja", "tr"):
                if key in item:
                    last[key] = last[key] + "\n" + item[key] if key in last else item[key]
        elif self.blocks and "examples" in self.blocks[-1]:
            self.blocks[-1]["examples"].append(item)
        else:
            self.blocks.append({"examples": [item]})

    def model(self, line: str) -> None:
        """A line of the dialogue that opens a point: Japanese, or the English of the one before."""
        self.example([line], onto=True)

    def table(self, rows: list[str], *, head: bool = True) -> None:
        cells = [[cell.strip().replace("<br>", "\n") for cell in re.split(r"(?<!\\)\|", row.strip()[1:-1])] for row in rows if not RULE.fullmatch(row.strip())]
        first, *body = cells if head else [[], *cells]
        self.blocks.append({"table": {"head": first if any(first) else [], "rows": body}})


def is_prose(line: str) -> bool:
    """English that quotes Japanese, and not Japanese with a word in English."""
    line = re.sub(r"[（(][^（）()]*[）)]", "", line)
    return len(re.findall(r"[A-Za-z]{2,}", line)) > len(JAPANESE.findall(line)) / 3


#: The transcriptions lost the spaces around the Japanese quoted in English.
_JA = "\u3040-\u30ff\u3400-\u9fff々～〜~"
_CLOSED = "）」』\\])"
_CAPITALS = {"as", "an", "and", "any", "also", "after", "although", "another", "are", "no", "not", "now", "note", "verb", "verbs",
             "adjective", "adjectives", "adj", "yes", "yet", "you", "your", "noun", "nouns", "never", "number"}


def spaced(text: str) -> str:
    """The text with the spaces that English needs around the Japanese it quotes."""
    if not re.search(r"[a-z]{3,}", text) or not JAPANESE.search(text) or not is_prose(text):
        return text
    text = re.sub(r"(?<=[a-z])\((?!e?s\))(?=[A-Za-z~～])", " (", re.sub(r"\)(?=[a-z]{2})", ") ", text))
    text = re.sub(rf"(?<=[{_JA}{_CLOSED}])。(?= ?[A-Z][a-z]|$)", ". ", text).strip().replace(".  ", ". ")
    text = re.sub(rf"(?<=[{_JA}{_CLOSED}])([XYNVA]\d?)([a-z]{{2,}})", lambda match: match[0] if match[0].lower() in _CAPITALS else f"{match[1]} {match[2]}", text)
    text = re.sub(rf"(?<=[{_JA}{_CLOSED}])(?=[a-z]{{2,}})", " ", text)
    text = re.sub(rf"(?<=[a-z]{{2}})(?=[{_JA}（「『\[(])", " ", text)
    text = re.sub(rf"(?<=[a-z]{{2}})(?=[XYVN]\d?[ぁ-ん～])|(?<=[{_JA}]\")(?=[a-z]{{2}})", " ", text)
    return re.sub(r"(?<=[a-z][,;:.])(?=[A-Za-z]{2}|[ぁ-ヿ㐀-鿿「『])", " ", text)


class Book:
    source = ""
    files: tuple[str, ...] = ()
    language = "en"
    page: Page   # the one that is being written

    def pages(self, name: str, lines: list[str]) -> list[Page]:
        raise NotImplementedError

    def layout(self, page: Page) -> None:
        raise NotImplementedError

    def linked(self, text: str, spanish: bool) -> str:
        """The text with its references to other entries of the book as links."""
        return text

    def tag(self, text: str, spanish: bool) -> str:
        return text

    def fixed(self, text: str) -> str:
        # A blank of an exercise, with what goes in it given as a hint.
        return spaced(re.sub(r"(?:_([^_\s]{1,4}))?_{3,}", lambda match: (f"__{match[1]}__" if match[1] else "") + "＿＿＿", text))

    #: How its entries get the headings the book does not print (`bugd.standard_sections`).
    sections: dict = {"only_bare": True, "lead": "sense"}
    #: Headings that every entry of the book has, and their Spanish.
    heads: dict[str, str] = {}

    def data(self, name: str, default):
        path = DATA / f"{self.source}_{name}.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else default

    def read(self) -> list[Page]:
        slips = self.data("slips", {})
        pages: list[Page] = []
        for name in self.files:
            text = (ROOT / "data" / "sources" / self.source / name).read_text(encoding="utf-8")
            for old, new in slips.items():
                if old.startswith(name + ":"):
                    old = old.removeprefix(name + ":")
                    if text.count(old) != 1:
                        raise SystemExit(f"{name}: {text.count(old)} times: {old}")
                    text = text.replace(old, new)
            pages += self.pages(name, text.splitlines())
        for number, page in enumerate(pages, 1):
            page.number = number
        self.number_of = {page.place: page.number for page in pages}
        for page in pages:
            self.layout(page)
        return pages

    def build(self, *, partial: bool = False) -> tuple[dict, dict[int, list[str]], set[str]]:
        """The layouts, the texts without Spanish of each entry and the ones without a reviewed reading."""
        spanish, readings = self.data("es", {}), self.data("readings", {})
        path = DATA / f"{self.source}_grammar.txt"
        grammar = read_table(path.name, ":") if path.is_file() else {}
        layouts, untranslated, missing, used = {}, {}, set(), set()
        for page in self.read():
            self.page = page
            own = {key.split(":", 1)[1]: value for key, value in readings.items() if key.startswith(f"{page.number}:")}

            def ruby(text: str, *, whole: bool = False) -> str:
                return furigana(text, readings | own, missing, whole=whole)

            def translated(text: str, *, ja: bool = False) -> str:
                """The Spanish of a text; a formula or a word without one stays as it is."""
                if not text or self.language == "es":
                    return text
                for key in (f"{page.number}:{text}", text):
                    if key in spanish:
                        used.add(key)
                        return spanish[key]
                if ja or ENGLISH.search(text) or KANJI.search(text):
                    untranslated.setdefault(page.number, []).append(text)
                return text

            def written(value, es: bool):
                if isinstance(value, list):
                    return [written(item, es) for item in value]
                text = self.fixed(value)
                text = (self.heads.get(text) or translated(text)) if es else text
                return self.linked(ruby(text, whole=not ENGLISH.search(text)), es)

            def blocks(es: bool) -> list[dict]:
                out = []
                uses = any("h" in block for block in page.blocks)
                for block in page.blocks:
                    (kind, value), = block.items()
                    if kind == "section":
                        if name := SECTIONS[value][es]:
                            out.append({"sub" if uses else "h": name})
                    elif kind == "examples":
                        items = []
                        for item in value:
                            new = {"n": item["n"]} if "n" in item else {}
                            if "ja" in item:
                                new["ja"] = ruby(self.fixed(item["ja"]), whole=True)
                            if es and self.language != "es":   # a book in Spanish has its own translation
                                new["tr"] = ruby(translated(self.fixed(item.get("ja") or item["tr"]), ja=True))
                            elif "tr" in item:
                                new["tr"] = ruby(self.fixed(item["tr"]))
                            if "tag" in item:
                                new["tag"] = self.tag(item["tag"], es)
                            items.append(new)
                        out.append({kind: items})
                    elif kind == "table":
                        out.append({kind: {"head": written(value["head"], es), "rows": written(value["rows"], es)}})
                    else:
                        out.append({kind: written(value, es)})
                return out
            forms, _, ids = re.split(r"\s{2,}#", grammar.get(str(page.number), "-"))[0].partition(" < ")
            layout = {"number": page.number, "url": "", "grammar": [] if forms.strip() == "-" else forms.split(" | "),
                      "records": [f"{self.source}:{record}" for record in ids.split()], "language": self.language}
            for version in ("source", "es"):
                es = version == "es"
                title = self.fixed(page.title)
                layout[version] = {"title": ruby(translated(title) if es else title, whole=not ENGLISH.search(title)),
                                   "tags": [self.tag(tag, es) for tag in page.tags], "blocks": blocks(es)}
            layouts[f"{self.source}:post-{page.number}"] = layout
        if not partial and (unused := [key for key in spanish if key not in used]):
            raise SystemExit(f"{len(unused)} Spanish texts that nothing uses: {unused[:5]}")
        return drop_undoable(standardised(layouts, **self.sections)), untranslated, missing


def main(book: Book) -> int:
    partial = "--partial" in sys.argv
    layouts, untranslated, missing = book.build(partial=partial)
    if not partial:
        if untranslated:
            raise SystemExit(f"{sum(map(len, untranslated.values()))} texts without Spanish: {list(untranslated.items())[:3]}")
        if missing:
            raise SystemExit(f"{len(missing)} texts without a reviewed reading: " + ", ".join(sorted(missing)[:20]))
    text = json.dumps(layouts, ensure_ascii=False, indent=0) + "\n"
    output = OUTPUT / f"{book.source}.json"
    if "--check" in sys.argv:
        if output.read_text(encoding="utf-8") != text:
            raise SystemExit(f"{output.name} is not up to date")
        return 0
    output.write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(layouts)} entries, {sum(map(len, untranslated.values()))} texts without Spanish, {len(missing)} without a reading")
    return 0
