"""Write the laid-out Quartet entries the website shows (`src/bugd/source_layouts/quartet.json`).

    python scripts/layout_quartet.py            # rebuild the layouts
    python scripts/layout_quartet.py --check    # fail if the file is not up to date

Every section of the two transcriptions in `data/sources/quartet` is one entry, in the book's order:
the numbered points, and also the reviews (初級文法チェック), the reading strategies and the
challenges (上級へのチャレンジ), which may explain no grammar point. The Spanish, the furigana and
the grammar are in `data/layouts/quartet_*` (see `scripts/layout_books.py`).
"""

from __future__ import annotations

import pathlib
import re
import sys

sys.path[:0] = [str(pathlib.Path(__file__).resolve().parent)]

from layout_books import ENGLISH, JAPANESE, Book, Page, is_prose, main  # noqa: E402

LESSON = re.compile(r"## 第(\d+)課\s*$")
REFERENCE = re.compile(r"\[((?:読み物|会話)[^\]]*)\]")
ITEM = re.compile(r"(?:(\d+)\.|\[(\d+)\]|(\([0-9a-z]\)|\(1\d\)))\s*(.*)")
CASE = re.compile(r"(例\d?)[）):]\s*(.*)")
PATTERN = re.compile(r"\*\*Patrón:\*\*\s*(.*)")
BOLD = re.compile(r"\*\*([^*]+)\*\*\s*$")
ANSWERS = re.compile(r"(?:答え：|\*\*答え\*\*\s*▸)\s*(.*)")
OTHER_POINT = re.compile(r"第(\d+)課-(\d+)")


class Quartet(Book):
    source = "quartet"
    files = ("quartet1.md", "quartet2.md")

    def pages(self, name: str, lines: list[str]) -> list[Page]:
        pages: list[Page] = []
        lesson, page = None, None
        for line in lines:
            line = line.rstrip()
            section = LESSON.match(line)
            if section:
                lesson, page = section[1], None
                continue
            title = None
            if line.startswith("## "):
                lesson, title, place = None, line[3:], f"Quartet {name[7]}"
            elif line.startswith("### 読みのストラテジー"):
                title, place = line[4:], f"第{lesson}課"
            elif line.startswith("### ") and lesson:
                number, title = re.fullmatch(r"### (\d+)\.\s*(.+)", line).groups()
                place = f"第{lesson}課-{number}"
            if title:
                page = Page(place, title, regular=place.count("-") > 0)
                pages.append(page)
            elif page is not None:
                page.lines.append(line)
        return pages

    def layout(self, page: Page) -> None:
        """The blocks of one entry."""
        gloss = re.search(r"\s*〈(.*)〉$", page.title)
        if gloss:
            page.title = page.title[:gloss.start()]
        uses = page.regular and any(re.match(r"#### [①-⑳]|\*\*\d\)", line) for line in page.lines)
        if gloss:
            page.add("sense", gloss[1])
        state = "models" if page.regular else "text"   # what the next lines without a mark are
        formed = False
        page.japanese = page.title.startswith("上級へのチャレンジ") and page.title[9] in "②③④⑦"   # its explanations too
        answers: list[str] = []
        lines = [line for line in page.lines if line != "---"]
        index = 0

        def until(stop) -> list[str]:
            nonlocal index
            taken = []
            while index < len(lines) and lines[index].strip() and not stop(lines[index].strip()):
                taken.append(lines[index].strip(" \u3000"))
                index += 1
            return taken

        def marked(line: str) -> bool:
            return bool(ITEM.fullmatch(line) or CASE.match(line) or line.startswith(("- ", "**", "|", "☞", "#", "答え", "[読", "[会", "→×"))) 

        while index < len(lines):
            line = lines[index].strip(" \u3000")
            index += 1
            if not line:
                if state == "case":
                    state = "text"
                continue
            use = re.fullmatch(r"#### ([①-⑳])\s*(.+)|\*\*(\d)\)\s*(.+?)\s*\*\*", line)
            if REFERENCE.match(line):
                mark = page.use if uses and page.use else ""
                page.tags += [(mark + " " if mark else "") + place for place in REFERENCE.findall(line)]
            elif line.startswith("☞第"):
                page.tags.append(line)
            elif use and page.regular:
                number = use[1] or "①②③④⑤"[int(use[3]) - 1]
                said = use[2] or use[4]
                gloss = re.search(r"\s*〈(.*)〉$", said)
                page.use = number
                page.add("h", f"{number} {said[:gloss.start()] if gloss else said}")
                if gloss:
                    page.add("sense", gloss[1])
                state, formed = "models", False
            elif PATTERN.fullmatch(line):
                first = PATTERN.fullmatch(line)[1]
                more = [] if first else until(marked)
                page.section("form")
                for form in ([first] if first else more):
                    page.add("forms", form)
                state, formed = "text", True
            elif ANSWERS.fullmatch(line):
                answers.append(ANSWERS.fullmatch(line)[1])
                answers += until(lambda text: False)
            elif line.startswith("**Ejercicio:**"):
                page.section("exercise")
                page.add("p", line.removeprefix("**Ejercicio:**").strip())
                state = "exercise"
            elif line.startswith("### "):
                page.add("h", line[4:])
                state = "text"
            elif BOLD.fullmatch(line):
                said = BOLD.fullmatch(line)[1]
                if page.regular and not formed and state != "text" and not said.startswith(("☞", "❖")):
                    page.section("form")
                    page.add("forms", said)
                    formed = True
                else:
                    said = re.sub(r"^☞\s*", "", said)
                    gloss = re.search(r"\s*〈(.*)〉$", said) if not page.regular or line.startswith("**☞") else None
                    page.add("sub", said[:gloss.start()] if gloss else said)
                    if gloss:
                        page.add("sense", gloss[1])
                state = "text"
            elif line.startswith("|"):
                rows = [line, *until(lambda text: not text.startswith("|"))]
                page.table(rows)
            elif line.startswith("- "):
                page.section("notes") if page.regular and state != "note" and formed else None
                page.add("list", line[2:])
                state = "note"
            elif CASE.match(line):
                number, said = CASE.match(line).groups()
                said = [said] if said else []
                page.example([*said, *until(marked)], n=number)
                state = "case"
            elif ITEM.fullmatch(line):
                groups = ITEM.fullmatch(line).groups()
                page.section("examples") if page.regular and not formed else None
                page.example([groups[3], *until(marked)], n=groups[0] or groups[1] or groups[2])
                state = "examples" if state == "models" else state
            elif state == "models":
                page.section("examples")
                page.model(line)
            elif state == "case" and (JAPANESE.search(line) and not ENGLISH.search(line)):
                page.example([line, *until(marked)])
            elif state == "case":
                page.example([line], onto=True)
            else:
                following = until(marked)
                poem = JAPANESE.search(line) and following and not line.startswith("[")
                if poem or JAPANESE.search(line) and not is_prose(line) and not page.japanese and not re.match(r"[①-⑨▸＊[]|単語|Fact|肯定|社会", line):
                    page.example([line, *following])
                else:
                    for text in [line, *following]:
                        page.add("p", text)
        if answers:
            page.section("answers")
            page.add("p", "\n".join(filter(None, answers)))

    def linked(self, text: str, spanish: bool) -> str:
        return OTHER_POINT.sub(lambda match: f"[{self.tag(match[0], spanish).lower() if spanish else match[0]}](lesson:{self.number_of[match[0]]})", text)

    def tag(self, text: str, spanish: bool) -> str:
        if not spanish:
            return text
        text = re.sub(r"第(\d+)課-(\d+)", r"Lección \1, punto \2", text)
        text = re.sub(r"読み物(\d+)-行(\d+)(?=[・-])", r"Lectura \1, líneas \2", text)
        text = re.sub(r"読み物(\d+)-行(\d+)", r"Lectura \1, línea \2", text)
        return re.sub(r"第(\d+)課", r"Lección \1", text).replace("・", ", ")


if __name__ == "__main__":
    raise SystemExit(main(Quartet()))
