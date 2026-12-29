"""Write the laid-out みんなの日本語 entries the website shows (`src/bugd/source_layouts/minna_*.json`).

    python scripts/layout_minna.py            # rebuild the layouts of 初級 and 中級
    python scripts/layout_minna.py --check    # fail if a file is not up to date

Every point of the grammar notes in `data/sources/minna_shokyu` (in Spanish: the Spanish edition
of the book) and `data/sources/minna_chukyu` (in English) is one entry, in the books' order. The
Spanish, the furigana and the grammar are in `data/layouts/minna_*` (see `scripts/layout_books.py`).
"""

from __future__ import annotations

import pathlib
import re
import sys

sys.path[:0] = [str(pathlib.Path(__file__).resolve().parent)]

from layout_books import JAPANESE, Book, Page, main  # noqa: E402

CIRCLED = re.compile(r"([①-⑳㉑-㉟])\s*(.*)")
#: The end of a Japanese sentence and the start of its translation on the same line.
BOTH = re.compile(r"(.*?(?:[。？?！!」）)…]|です)) +(?=[¿¡A-ZÁÉÍÓÚ\"'“(\[…])([^ぁ-ヿ]*[A-Za-z]{2}.*)")


def halves(line: str) -> tuple[str, str]:
    """The Japanese and the translation of a line; either may be missing."""
    if " — " in line:
        japanese, translation = line.split(" — ", 1)
        return japanese.strip(), translation.strip()
    if not JAPANESE.search(line):
        return ("", line) if re.search("[A-Za-z]{2}", line) else (line, "")
    both = BOTH.fullmatch(line)
    if both and JAPANESE.search(both[1]):
        return both[1], both[2]
    words = len(re.findall(r"[A-Za-zÀ-ÿ]{2,}", line))
    return ("", line) if words > 3 and words > len(JAPANESE.findall(line)) / 3 else (line, "")


def put(page: Page, lines: list[str], *, n: str = "") -> None:
    """An example from its lines, with the answers of its translation on lines of their own."""
    pairs = [halves(line) for line in lines]
    japanese = "\n".join(ja for ja, _ in pairs if ja)
    translation = re.sub(r"(?<=\S) +(?=……)", "\n", "\n".join(tr for _, tr in pairs if tr))
    item = {key: value for key, value in (("n", n), ("ja", japanese), ("tr", translation)) if value}
    if page.blocks and "examples" in page.blocks[-1]:
        page.blocks[-1]["examples"].append(item)
    else:
        page.blocks.append({"examples": [item]})


class Shokyu(Book):
    source = "minna_shokyu"
    sections = {}
    files = ("shokyu1.md", "shokyu2.md")
    language = "es"

    def pages(self, name: str, lines: list[str]) -> list[Page]:
        pages, lesson, page = [], "", None
        for line in lines:
            line = line.rstrip()
            section = re.fullmatch(r"##? Lección (\d+)", line)
            point = re.fullmatch(r"\*\*(\d+)\. (.+?)\*\*(?: \((.+)\))?" if name == "shokyu1.md" else r"## (\d+)\. (.+?)()", line)
            if section:
                lesson, page = section[1], None
            elif point:
                page = Page(f"第{lesson}課-{point[1]}", point[2] + (f" ({point[3]})" if point[3] else ""))
                pages.append(page)
            elif page is not None and not line.startswith("*Fin de la"):
                page.lines.append(line)
            elif line and not line.startswith(("# ", ">", "---", "*Fin de la")):
                raise SystemExit(f"{name}: {line}")
        return pages

    def layout(self, page: Page) -> None:
        lines, index = [line for line in page.lines if line != "---"], 0
        first = True

        def rest(stop=lambda line: False) -> list[str]:
            nonlocal index
            taken = []
            while index < len(lines) and lines[index] and not CIRCLED.match(lines[index]) and not stop(lines[index]):
                taken.append(lines[index])
                index += 1
            return taken
        while index < len(lines):
            line = lines[index]
            index += 1
            if not line:
                continue
            opening, first = first, False
            label = re.fullmatch(r"\*\*(Estructura|Significado):\*\* (.+)", line)
            note = re.match(r"\[(Nota(?: \d)?|Referencia)\] ?(.*)", line)
            sample = re.match(r"(?:\*\*)?Ejemplos?:(?:\*\*)? ?(.*)", line)
            if CIRCLED.match(line):
                number, said = CIRCLED.match(line).groups()
                put(page, [said, *rest(lambda text: not JAPANESE.search(text) and "……" not in text and bool(page_said(text, said)))], n=number)
            elif label:
                page.section("form" if label[1] == "Estructura" else "meaning")
                page.add("forms" if label[1] == "Estructura" else "sense", label[2])
                first = True
            elif opening and len(line) < 75 and "..." in line or line in GLOSSES:
                page.add("sense", line)
            elif note:
                page.add("note", f"**{note[1]}.** {note[2]}")
            elif line.startswith("|"):
                page.table([line, *rest(lambda text: not text.startswith("|"))])
            elif sample:
                items = [item for item in re.split(r" / (?=[ぁ-ヿ])", sample[1]) if item]
                for item in items or rest():
                    if " — " in item:
                        put(page, [item], n="")
                    else:
                        page.add("list", item)
            elif re.fullmatch(r"\*\*(.+?):?\*\*", line):
                page.add("sub", line.strip("*:"))
            elif re.match(r"\d+\) ", line) and len(line) < 90 and line[-1] not in ".:。" or line in HEADS:
                page.add("sub", line)
            elif line.startswith("- "):
                page.add("list", line[2:])
            elif line.startswith(("×", "○", "……")):
                put(page, [line, *([] if line.startswith("×") else rest(lambda text: text.startswith(("×", "○"))))])
            elif " — " in line and JAPANESE.search(line.split(" — ")[0]) and len(re.findall("[a-z]{3,}", line.split(" — ")[0])) < 2:
                put(page, [line])
            elif re.search(r"[→~]", line) and len(re.findall(r"[a-záéíóú]{3,}", line)) < 4 and JAPANESE.search(line):
                page.add("list", line)
            elif JAPANESE.search(line) and not re.search("[a-z]{3,}", line):
                put(page, [line, *rest(lambda text: bool(re.search("[→]", text)))])
            else:
                page.add("p", line)

    def linked(self, text: str, spanish: bool) -> str:
        def link(match: re.Match) -> str:
            place = f"第{match['lesson']}課-{match['point']}"
            if place not in self.number_of:
                raise SystemExit(f"{self.source}: {match[0]}")
            return f"[{match[0]}](lesson:{self.number_of[place]})"
        return re.sub(r"(?:(?:el|al) )?(?:punto )?(?<![A-Za-z\d])(?P<point>\d+),? (?:en|de) la lección (?P<lesson>\d+)", link, text)

    def tag(self, text: str, spanish: bool) -> str:
        return re.sub(r"第(\d+)課-(\d+)", r"Lección \1, punto \2", text)

    def fixed(self, text: str) -> str:
        return text


def page_said(text: str, said: str) -> bool:
    """Whether a line without Japanese is a paragraph, and not the translation of the example before it."""
    return " — " in said or bool(halves(said)[1])


#: Meanings and headings of 初級 that their form does not tell from a paragraph.
GLOSSES = {"Tengo la experiencia de V", "V₁, V₂, etc.", "Puedo....?"}
HEADS: set[str] = set()


def joined(rows: list[str]) -> list[str]:
    """The formulas that 中級 writes over several lines, with `}` for what the lines above share, on one line each."""
    out: list[str] = []
    groups: list[str] = []   # the ways to attach that share what comes next
    open_: list[str] = []

    def close(tail: str = "") -> None:
        nonlocal groups, open_
        groups += open_
        if len(groups) > 1 and tail:
            out.append(f"{{{' ・ '.join(groups)}}} {tail}")
        elif groups:
            out.extend([*groups[:-1], (groups[-1] + " " + tail).strip()])
        elif tail:
            out.append(tail)
        groups, open_ = [], []
    for row in rows:
        row = row.replace("**", "").replace("\\+", "+").strip()
        if row.startswith("- "):   # the endings that the line above takes
            target = open_ or groups or out
            target[-1] += ("／" if "\1" in target[-1] else "\1 " if target[-1].endswith("+") else "\1 + ") + row[2:]
            continue
        if re.match(r"\d\) ", row):
            close()
        pairs = re.sub(r"\{[^{}]*\}", lambda match: match[0].replace("}", "\2"), row)
        shared = re.fullmatch(r"(.*?)\s*\}\s*(.*)", pairs)
        if row.startswith("+") or shared and shared[2].startswith("+"):
            if shared and shared[1]:
                open_.append(shared[1])
            close((shared[2] if shared else row).replace("\2", "}"))
        elif shared:
            groups.append("／".join([*open_, shared[1]]) + " " + shared[2].replace("\2", "}"))
            open_ = []
        else:
            open_.append(row)
    close()
    return [re.sub(r"^\{(\d\)) ", r"\1 {", form).replace("\1", "").replace("\2", "}").replace("*", "\\*") for form in out]


class Chukyu(Book):
    source = "minna_chukyu"
    files = ("chukyu1.md", "chukyu2.md")

    def pages(self, name: str, lines: list[str]) -> list[Page]:
        pages, lesson, page, part, count = [], "", None, "", 0
        titles = self.data("titles", {})
        for line in lines:
            line = line.rstrip()
            section = re.fullmatch(r"## Lesson (\d+)", line)
            area = re.fullmatch(r"### (話す・聞く|読む・書く)", line)
            numbered = re.fullmatch(r"### (\d+)\. ((?:\(\d\) ?)*)(.+)", line)
            unnumbered = re.fullmatch(r"#### (.+)", line)
            sentence = re.fullmatch(r"\*\*(\d+)\.\*\* (.+)", line) if name == "chukyu2.md" else None
            if section:
                lesson, page, part, count = section[1], None, "", 0
            elif area:
                page, part = None, area[1]
            elif numbered or unnumbered or sentence:
                count += 1
                if numbered:
                    uses = re.findall(r"\((\d)\)", numbered[2])
                    page = Page(f"第{lesson}課-{numbered[1]}" + "".join(f"({use})" for use in uses), numbered[3])
                elif unnumbered:
                    page = Page(f"第{lesson}課", unnumbered[1])
                else:
                    page = Page(f"第{lesson}課-{sentence[1]}", titles.get(f"{lesson}-{sentence[1]}", sentence[2]))
                    page.old = [sentence[2]]
                if part:
                    page.tags.append(part)
                pages.append(page)
            elif page is not None:
                page.lines.append(line)
            elif line and not line.startswith("# ") and line != "---":
                raise SystemExit(f"{name}: {line}")
        return pages

    def layout(self, page: Page) -> None:
        if page.old:   # 中級 II opens each point with the sentence of the lesson that has it
            page.section("quote")
            page.example(page.old)
        lines, index = [line for line in page.lines if line != "---"], 0
        formula: list[str] = []

        def close() -> None:
            if formula:
                page.section("form")
                for form in joined(formula):
                    page.add("forms", form)
                formula.clear()
        while index < len(lines):
            line = lines[index].strip()
            index += 1
            if not line:
                continue
            circled = CIRCLED.match(line)
            if line.startswith("|") and (line.startswith("| Form") or formula or not page.blocks or list(page.blocks[-1]) == ["examples"] and page.part == "quote"):
                rows = [line]
                while index < len(lines) and lines[index].startswith("|"):
                    rows.append(lines[index])
                    index += 1
                formula += flat(rows)
                continue
            starts = line.startswith(("**", "- **", "\\+", "***")) and not line.startswith("**Ref")
            if re.match(r"(?:- )?\**[a-e]\. ", line):
                close()
                page.add("list", line.removeprefix("- "))
                continue
            use = re.match(r"\*\*\(\d\)(?:\*\*)? ", line) and len(re.findall("[a-z]{2,}", line)) > 3
            if starts and not use:
                formula.append(line)
                continue
            close()
            if use:
                page.add("sub" if line.endswith("**") else "p", line.replace("**", ""))
            elif circled:
                number, said = circled.groups()
                taken = [said]
                while index < len(lines) and lines[index].strip() and not CIRCLED.match(lines[index]) and not lines[index].startswith(("**", "|", "*cf")):
                    taken.append(lines[index].strip())
                    index += 1
                page.section("examples") if not page.blocks else None
                put(page, taken, n=number)
            elif line.startswith("**Ref:**"):
                taken = [line.removeprefix("**Ref:**").strip()]
                while index < len(lines) and lines[index].strip():
                    taken.append(lines[index].strip())
                    index += 1
                self.reference(page, [text for text in taken if text])
            elif line.startswith("*cf.*"):
                put(page, [line.removeprefix("*cf.*").strip()], n="cf.")
            elif line.startswith("|"):
                rows = [line]
                while index < len(lines) and lines[index].startswith("|"):
                    rows.append(lines[index])
                    index += 1
                page.table(rows)
            elif halves(line)[0] and len(re.findall("[A-Za-z]{2,}", line)) < 3 and "」 means 「" not in line:
                taken = [line]
                while index < len(lines) and lines[index].strip() and not CIRCLED.match(lines[index]):
                    taken.append(lines[index].strip())
                    index += 1
                put(page, taken)
            else:
                page.section("notes")
                page.add("p", line)
        close()

    @staticmethod
    def reference(page: Page, lines: list[str]) -> None:
        """`Ref: 「〜ても」: いくら考えても、わかりません。 (☞『みんなの日本語初級I』Lesson 25)`: what the book already taught."""
        page.add("sub", "Ref.")
        for line in "\n".join(lines).split("\n"):
            found = re.search(r"\s*\(☞『(.+?)』(Lesson \d+)\)", line)
            line = line.replace(found[0], "") if found else line
            named = re.fullmatch(r"(「.+?」.*?):\s*(.*)", line)
            if re.fullmatch("「[^」]*」", line):
                page.add("p", line)
                line = ""
            elif named:
                page.add("p", named[1])
                line = named[2]
            if line.startswith("…") and "examples" in page.blocks[-1]:   # what another speaker answers
                page.blocks[-1]["examples"][-1]["ja"] += "\n" + line
            elif line:
                put(page, [line]) if halves(line)[0] else page.add("p", line)
            if found and "examples" in page.blocks[-1]:
                page.blocks[-1]["examples"][-1]["tag"] = f"☞ {found[1]}, {found[2]}"
            elif found:
                page.add("p", f"☞ {found[1]}, {found[2]}")

    def tag(self, text: str, spanish: bool) -> str:
        if not spanish:
            return text
        text = re.sub(r"第(\d+)課(?:-(\d+))?", lambda match: f"Lección {match[1]}" + (f", punto {match[2]}" if match[2] else ""), text)
        text = {"話す・聞く": "Hablar y escuchar", "読む・書く": "Leer y escribir"}.get(text, text)
        return text.replace(", Lesson ", ", lección ")


def flat(rows: list[str]) -> list[str]:
    """A formation table of 中級 II as the lines of a formula: the rows that share their last cell go together."""
    out: list[str] = []
    cells = [[cell.strip() for cell in row.strip("|").split("|")] for row in rows[rows[0].startswith("| Form"):] if not re.fullmatch(r"\|[-|]+\|?", row)]
    for row in cells:
        row = [cell for cell in row if cell]
        if out and len(row) > 1 and out[-1].endswith(" " + row[-1]) and row[-1].startswith("plain"):
            out[-1] = out[-1].removesuffix(" " + row[-1]) + "／" + " ".join(row)
        else:
            out.append(" ".join(row))
    return out


if __name__ == "__main__":
    raise SystemExit(main(Shokyu()) or main(Chukyu()))
