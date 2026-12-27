"""Write the laid-out とびら entries the website shows (`src/bugd/source_layouts/tobira.json`).

    python scripts/layout_tobira.py            # rebuild the layouts
    python scripts/layout_tobira.py --check    # fail if the file is not up to date

Every note of the transcription in `data/sources/tobira` is one entry, in the book's order. The
Spanish, the furigana and the grammar are in `data/layouts/tobira_*` (see `scripts/layout_books.py`).
"""

from __future__ import annotations

import pathlib
import re
import sys

sys.path[:0] = [str(pathlib.Path(__file__).resolve().parent)]

from layout_books import JAPANESE, Book, Page, is_prose, main, spaced  # noqa: E402

ROW = re.compile(r"\| ?(\S*) ?\| (.*) \|\s*$")
PLACE = re.compile(r"\s*\[((?:読|会|発|討|本|ス)[^\]]*)\]")
ORDINAL = re.compile(r"(\(?[a-n][.)])\s+(.*)")
#: `L.10, 文法ノート⑭`, or a note of the same lesson, and `p.126, 言語ノート6`, written with their furigana.
OTHER_NOTE = re.compile(r"(?:L\.? ?(\d+)(?:, )?)?(?:\{文法\|ぶんぽう\}|文法)ノート([①-⑳㉑-㉟])")
LANGUAGE_NOTE = re.compile(r"(?:\{言語\|げんご\}|言語)ノート(\d+)")


#: The parts of a lesson that the examples come from.
PARTS = {"読": "Lectura", "会": "Conversación", "発": "Presentación", "討": "Debate"}


class Tobira(Book):
    source = "tobira"
    files = ("tobira.md",)
    heads = {"本文": "En el texto", "説明": "Explicación", "英訳": "Significado", "文型": "Cómo se forma", "例文": "Ejemplos"}

    def pages(self, name: str, lines: list[str]) -> list[Page]:
        pages, lesson, page = [], "", None
        for line in lines:
            section = re.match(r"## 第(\d+)課 (.+)", line)
            point = re.match(r"### (?:([①-⑳㉑-㉟])|(言語ノート\d+)) (.+)", line)
            if section:
                lesson, page = section[1], None
            elif point:
                page = Page(f"第{lesson}課-{point[1] or point[2]}", point[3])
                pages.append(page)
            elif page is not None:
                page.lines.append(line.rstrip())
            elif line.strip() and not line.startswith("# ") and line != "---":
                raise SystemExit(f"tobira: {line}")
        return pages

    def layout(self, page: Page) -> None:
        for line in page.lines:
            row = ROW.fullmatch(line)
            if not line or line.startswith(("|---", "| | |")) or line == "---":
                continue
            if row:
                page.add("h", row[1])
                getattr(self, {"本文": "quotes", "説明": "prose", "英訳": "glosses", "文型": "forms", "例文": "sentences"}[row[1]])(page, row[2].split("<br>"))
            else:
                self.prose(page, [line])

    @staticmethod
    def quotes(page: Page, lines: list[str]) -> None:
        for line in lines:
            page.example([PLACE.sub("", line.removeprefix("・"))])
            if found := PLACE.findall(line):
                page.blocks[-1]["examples"][-1]["tag"] = " · ".join(found)

    @staticmethod
    def prose(page: Page, lines: list[str]) -> None:
        for line in lines:
            line = line.strip()
            example = ORDINAL.fullmatch(line)
            if line.startswith("・") and JAPANESE.search(line):
                page.example([line[1:]])
            elif example and JAPANESE.search(example[2]) and not is_prose(example[2]):
                page.example([example[2]], n=example[1])
            elif line.startswith("A: "):
                page.example([line])
            elif line.startswith("B: ") and "examples" in page.blocks[-1]:
                page.example([line], onto=True)
            else:
                page.add("p", line)

    @staticmethod
    def glosses(page: Page, lines: list[str]) -> None:
        for line in lines:
            for gloss in line.split("　"):
                page.add("sense", gloss.strip())

    @staticmethod
    def forms(page: Page, lines: list[str]) -> None:
        for line in lines:
            for form in re.split(r"　(?=[a-g]\. )", line):
                page.add("forms", form.strip())

    @staticmethod
    def sentences(page: Page, lines: list[str]) -> None:
        for line in lines:
            number = re.match(r"(\d+)\. (.*)", line)
            if number:
                page.example([number[2]], n=number[1])
            elif re.fullmatch(r"〜て(くる|いく)：", line):
                page.add("sub", line.rstrip("："))
            else:
                page.example([line], onto=True)

    def linked(self, text: str, spanish: bool) -> str:
        def link(match: re.Match) -> str:
            lesson = match[1] or re.match(r"第(\d+)課", self.page.place)[1]
            name = (f"lección {lesson}, " if match[1] else "") + f"nota {match[2]}" if spanish else match[0]
            return f"[{name}](lesson:{self.number_of[f'第{lesson}課-{match[2]}']})"

        def language_link(match: re.Match) -> str:
            name = f"nota de lengua {match[1]}" if spanish else match[0]   # the transcription has two of them
            number = next((number for place, number in self.number_of.items() if place.endswith(f"言語ノート{match[1]}")), None)
            return f"[{name}](lesson:{number})" if number else name
        return LANGUAGE_NOTE.sub(language_link, OTHER_NOTE.sub(link, text))

    def tag(self, text: str, spanish: bool) -> str:
        if not spanish:
            return text
        text = re.sub(r"^第(\d+)課-(?:言語ノート(\d+))?", lambda match: f"Lección {match[1]}, " + (f"nota de lengua {match[2]}" if match[2] else "nota "), text)
        text = re.sub(r"^(読|会|発|討)(?=[\d:])(\d*)", lambda match: PARTS[match[1]] + (" " + match[2] if match[2] else ""), text)
        text = re.sub(r":\s*ll\. ?(?=\d)", ", líneas ", re.sub(r":\s*[lL]\.\s?(?=\d+-)", ", líneas ", text))
        return re.sub(r":\s*[lL]\. ?(?=\d)", ", línea ", text)

    def fixed(self, text: str) -> str:
        text = re.sub("_{4,}", "＿＿＿", text)   # a blank, and not an underline
        if re.search(r"[A-Za-z]{2,}", text) and (is_prose(text) or not JAPANESE.search(text)):
            text = re.sub(r"(?<=[A-Za-z0-9)\]\"'~.])、\s*", ", ", text)
            text = re.sub(r"(?<=[A-Za-z0-9)\]\"'}])。(?=\"|$)", ".", text)
            text = re.sub(r"(?<=[A-Za-z0-9)\]\"'}])。\s*", ". ", text)
            text = re.sub(r"(?<=[a-z][〜～])。(?=\")", ".", text)
            text = re.sub(r"、(?=[a-z])", ", ", text)
            text = re.sub(r"。(?=\()|。(?=[ぁ-ヿ㐀-鿿、/〜()]{1,25} (?:is|are|has|have|can|cannot|occurs|and|with|refers|literally|commonly|does|may|also|expresses|means)\b)", ". ", text)
        return spaced(text)


if __name__ == "__main__":
    raise SystemExit(main(Tobira()))
