"""Write the laid-out IMABI lessons the website shows (`src/bugd/source_layouts/imabi.json`).

    python scripts/layout_imabi.py            # rebuild the layouts
    python scripts/layout_imabi.py --check    # fail if the file is not up to date

Inputs, in `data/layouts`:
* `imabi_pages.json.gz`: every lesson as its page prints it, in the order of the table of contents
  (`scripts/acquire_imabi_pages.py`);
* `imabi_es.json.gz`: the reviewed Spanish of each page, {page: [line, …]}: one text for each line
  that `scripts/read_imabi.py` reads, or one for each cell when the line is a row of a table;
* `imabi_marks_es.json`: [marked words, their line, the same words in the translation], reviewed, for
  the bold, italics and links whose words are not written the same in both;
* `imabi_titles_es.json`: the Spanish title of each lesson;
* `imabi_grammar.txt`: the grammar points each lesson is filed under, reviewed.

Both editions keep every line where IMABI prints it. A numbered sentence and its translation
become an example that keeps its number, because the text refers to it («Ex. 8»). Pictures are
shown from the address the page gives them.
"""

from __future__ import annotations

from collections.abc import Callable
import gzip
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from bugd.source_layout import standard_heading  # noqa: E402
from read_imabi import Fragment, parse  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "imabi.json"
#: Old copies of a lesson, and the lesson.
SAME_LESSON = {"294": "300", "366": "412"}
#: Addresses of the old site that some lessons still link to.
OLD_ADDRESSES = {
    "adjectivesii.htm": "89", "barecoveredforms.htm": "1043", "classicaladjectivesii.htm": "1295", "dailyexpressionsii.htm": "320",
    "funeral.htm": "832", "hatsuon.htm": "1045", "holidays": "679", "l171kimigayoiroha.htm": "836", "l216nounspronouns.htm": "1326",
    "l55theparticlenagara.htm": "318", "nivskara.htm": "356", "the-affix-gu": "1081", "theseasons.htm": "1010", "timei.htm": "217"}
JAPANESE = re.compile("[\u3040-\u30ff\u3400-\u9fff々〆]")
LATIN = re.compile("[A-Za-zÀ-ɏ]")
NUMBER = re.compile(r"^\s*(\d{1,3}[a-z]{0,2}(?:[’'])?)\s?[.．]\s*(?=\S)")
#: `Grammar Note:`, `Spelling Notes:`…
NOTE = re.compile(r"^\W*(?:[A-Z][\w’'/&-]*\s+){0,4}Notes?(?:\s*\d+)?\s*[:：]")
SEPARATE = re.compile(r"^\s*(?:[ivx]+\.|[①-⑳]|[•・◎※☆★-]\s?|[a-z]\.\s|\([a-z0-9]+\)\s)")


# --- a line and its marks ------------------------------------------------------------------------
class Line:
    """One line of the page: its text with its marks, and its Spanish."""

    def __init__(self, piece: Fragment, spanish: str) -> None:
        self.piece, self.spanish = piece, spanish
        self.text = "".join(char for number, char in enumerate(piece.text) if not self._reading(number))
        self.plain = self.text.strip()

    def _reading(self, at: int) -> bool:
        return any(mark == "ruby" and int(value) <= at < end for _, end, mark, value in self.piece.marks)

    @property
    def japanese(self) -> int:
        return len(JAPANESE.findall(self.plain))

    @property
    def is_japanese(self) -> bool:
        """Whether it is written in Japanese, apart from a remark such as (Casual)."""
        text = re.sub(r"[(（][^()（）]*[)）]?", "", self.plain)
        count = len(JAPANESE.findall(text)) or (len(JAPANESE.findall(self.plain)) if not LATIN.search(text) else 0)
        return count > 0 and len(re.findall("[A-Za-zÀ-ɏ]", text)) <= count * 0.8

    @property
    def is_translation(self) -> bool:
        return bool(re.search(r"[A-Za-z]{2}|\d|^[A-Z]\b|^\W+$", self.plain)) and not self.is_japanese

    def marked(self, *kinds: str) -> bool:
        """Whether the whole line has one of these marks."""
        inside = [False] * len(self.piece.text)
        for start, end, mark, _ in self.piece.marks:
            if mark in kinds:
                inside[start:end] = [True] * (end - start)
        return bool(self.plain) and all(on or char.isspace() or char in ":：" for on, char in zip(inside, self.piece.text))


ESCAPED = re.compile(r"[*]|(?<=_)_|_(?=_)|~(?=~)|(?<=~)~")


def escape(text: str) -> str:
    return ESCAPED.sub(lambda match: "\\" + match[0], text)


def markup(text: str, marks: list[tuple[int, int, str, str]], link: Callable[[str], str | None]) -> str:
    """Text written with the marks of a layout. `text` holds each reading right after its word."""
    size = len(text)
    styles: list[set[str]] = [set() for _ in range(size)]
    links: list[str | None] = [None] * size
    units: dict[int, tuple[int, str]] = {}     # where a word with its reading starts -> (where it ends, how it is written)
    notes: dict[int, tuple[int, str]] = {}
    images: dict[int, list[str]] = {}
    for start, end, mark, value in marks:
        if mark == "img":
            width, address = value.split(" ", 1)
            address = re.sub(r"(upload\.wikimedia\.org/.*)/thumb/(.+?\.svg)/\d+px-.*", r"\1/\2", address)   # it no longer serves these sizes
            images.setdefault(start, []).append(f"![{width}]({address.replace('(', '%28').replace(')', '%29').replace(' ', '%20')})")
        elif mark == "ruby":
            middle = int(value)
            if text[start:middle].strip() and text[middle:end].strip():
                word, reading = text[start:middle].strip(), text[middle:end].strip()
                units[start] = (end, reading if word == "{" else f"{{{word}|{reading}}}")
        elif mark == "sup" and value == "fn":
            notes[start] = (end, f"^[{text[start:end].strip()}]")
        elif mark == "a":
            if target := link(value.strip()):
                for at in range(start, end):
                    links[at] = target
        else:
            for at in range(start, end):
                styles[at].add(mark)
    out: list[str] = []
    run, style, target = "", frozenset(), None

    def flush() -> None:
        nonlocal run
        body = run.strip()
        if body:
            before, after = run[:len(run) - len(run.lstrip())], run[len(run.rstrip()):]
            if target:   # a link is written plain: its label may hold a reading
                body = f"[{re.sub(r'[\[\]]', '', body)}]({target})"
            for mark, sign in (("s", "~~"), ("u", "__"), ("i", "*"), ("b", "**")):
                if mark in style and not target and not (mark == "i" and "b" in style):
                    body = f"{sign}{body}{sign}"
            if "sup" in style or "sub" in style:
                body = ("^" if "sup" in style else "_") + "{" + body + "}"
            out.append(before + body + after)
        else:
            out.append(run)
        run = ""
    at = 0
    while at <= size:
        for image in images.get(at, ()):
            flush()
            out.append(image)
        if at == size:
            break
        if at in notes:
            flush()
            end, written = notes[at]
            out.append(written)
            at = end
            continue
        now = frozenset(styles[at])
        if text[at].isspace() and at + 1 < size and not text[at + 1].isspace() and now != style and style <= now:
            now = style
        if (now, links[at]) != (style, target):
            flush()
            style, target = now, links[at]
        if at in units:
            end, written = units[at]
            run += written
            at = end
        else:
            run += escape(text[at])
            at += 1
    flush()
    written = "".join(out)
    # Two stretches of the same mark side by side are one.
    return re.sub(r"(?<=\S)\*\*\*\*(?=\S)", "", re.sub(r"[ \xa0]+", " ", written)).strip()


def shown(text: str) -> str:
    """A word written as base and reading, without its reading: `{漢字|かんじ}` -> `漢字`."""
    return re.sub(r"\{([^{}|]+)\|[^{}|]+\}", r"\1", text)


def plain_line(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def joined(source: str, marks: list[tuple[int, int, str, str]]) -> list[tuple[int, int, str, str]]:
    """The marks, with two stretches of one mark and nothing but a space between them as one."""
    out: list[tuple[int, int, str, str]] = []
    for start, end, mark, value in sorted(marks, key=lambda one: one[0]):
        last = next((n for n in range(len(out) - 1, -1, -1) if out[n][2] == mark), None) if mark in ("b", "i", "u", "s") else None
        if last is not None and not re.search(r"[^\s:：“”「」～]", source[out[last][1]:start]):
            out[last] = (out[last][0], max(end, out[last][1]), mark, value)
        else:
            out.append((start, end, mark, value))
    return out


class Spanish:
    """Puts the marks of a line on its translation."""

    def __init__(self, reviewed: dict[tuple[str, str], str]) -> None:
        self.reviewed = reviewed    # (marked words, their line) -> the same words in the translation
        self.lost: list[tuple[str, str, str, str]] = []

    def marks(self, line: Line, text: str) -> list[tuple[int, int, str, str]]:
        source, found = line.piece.text, []
        given = joined(source, line.piece.marks)
        cursor = {}
        whole = len(source.strip())
        for start, end, mark, value in given:
            if mark == "img":
                found.append((0 if start < whole / 2 else len(text),) * 2 + (mark, value))
                continue
            label = re.sub(r"\s+", " ", source[start:end]).strip()
            if not label:
                continue
            begin = cursor.get(mark, 0)
            if mark == "sup" and value == "fn":
                # Its number follows the word, sometimes a word that ends in a number (108 for 10 and the note 8).
                before, after = re.search(r"\d*$", source[:start])[0], re.match(r"\d*", source[end:])[0]
                pattern = re.compile(rf"(?<!\d){re.escape(before)}({re.escape(label)}){after}(?!\d)")
                match = next((one for one in pattern.finditer(text, begin) if before or one.start() and not text[one.start() - 1].isspace()), None) or pattern.search(text, begin)
                if match:
                    found.append((*match.span(1), mark, value))
                    cursor[mark] = match.end(1) - len(before)
                else:
                    self.lost.append((mark, label, source, text))
                continue
            if mark in "biuas" and len(label) >= whole * 0.95:
                found.append((0, len(text), mark, value))
                continue
            if mark == "ruby":
                middle = int(value)
                base, reading = source[start:middle].strip(), source[middle:end].strip()
                match = re.compile(re.escape(base) + r"\s?" + re.escape(reading)).search(text, begin) or re.search(re.escape(base) + r"\s?" + re.escape(reading), text)
                if match and all(not (kind == "ruby" and a < match.end() and match.start() < b) for a, b, kind, _ in found):
                    found.append((match.start(), match.end(), mark, str(match.start() + len(base))))
                    cursor[mark] = match.end()
                else:
                    self.lost.append((mark, label, source, text))
                continue
            if mark in ("sup", "sub"):
                before = re.sub(r"\s+", "", source[max(0, start - 2):start])
                before = "" if re.search("[a-z]", before) else before
                for english, said in (("non-past", "no pasado"), ("past", "pasado"), ("affirm", "afirm."), (" of ", " de "), ("parts", "partes")):
                    if english in label:
                        label = label.replace(english, said)
                        break
                match = re.compile(re.escape(before) + r"\s?(" + re.escape(label) + ")").search(text, begin)
                if match:
                    found.append((match.start(1), match.end(1), mark, value))
                    cursor[mark] = match.end()
                elif LATIN.search(label) and label not in ("th", "st", "nd", "rd"):
                    self.lost.append((mark, label, source, text))
                continue
            at = text.find(label, begin)
            if at < 0:
                at = text.find(label)
            if at >= 0:
                found.append((at, at + len(label), mark, value))
                cursor[mark] = at + len(label)
            elif (said := self.reviewed.get((label, plain_line(source)))) and (at := text.find(re.sub("[⟦⟧]", "", said))) >= 0:
                before, words = said.rstrip("⟧").rpartition("⟦")[::2]   # `con detalle ⟦aquí⟧`: the last of the two `aquí`
                found.append((at + len(before), at + len(before) + len(words), mark, value))
            elif not re.search(r"\w", source[:start]) and (cut := re.search("[:：]", text)) and re.search("[:：]", source[start:end + 2]):
                found.append((re.search(r"\w|$", text).start(), cut.end(), mark, value))   # `Grammar Note:` at the start
            else:
                self.lost.append((mark, label, source, text))
        return sorted(found, key=lambda one: (one[0], -one[1]))


#: Lessons whose tables lost the line breaks between the meanings of a cell (`SmallShows scorn`), and where they were.
GLUED_CELLS = {"324", "1010", "1029", "1076"}
APART = re.compile(r"(?<=[a-záéíóúñ.)])(?=[A-ZÁÉÍÓÚ¿][a-záéíóúñ])")
#: Words that name the columns of a table.
COLUMNS = {"Word", "Meaning", "Reading", "Translation", "Phrase", "Class", "Example", "Counter", "Kanji", "English", "Japanese", "Pattern", "Usage",
           "Definition", "Form", "Prefix", "Suffix", "Affix", "Verb", "Verb Class", "Adjective", "Adverb", "Noun", "Pronoun", "Type", "Spelling", "Nuance",
           "Importance", "Unit", "Symbol", "Quantity", "Note", "Number", "Particle", "Compound", "Name", "Kana", "Romaji", "Category", "Part of Speech"}

#: First cells of the rows that name the columns, where the words above are not enough (reviewed).
CORNERS = {"漢字", "国名", "品詞", "活用", "読み", "意味", "国字", "標準語", "標準形", "警察用語", "撥音添加", "言語", "活用形↓ 動詞の形態 →", "音",
           "１２時間制", "形容詞", "連体形", "文語", "だ≓です", "＃", "Basic Form (基本形)", "Number", "Part of Speech", "Predicate Type", "Meaning", "Function",
           "Tense", "Volition", "Deictic Phrase", "＋～め", "Country Name (国名)", "The Bases 活用形", "Comes From", "～た・ている Noun",
           "受ける (Receive)", "Meaning without お"}


#: The same for a table with a single row under them.
PAIRED = {"未然形", "終止形", "動詞", "丁寧語", "Auxiliary Verb", "Example Word", "Affirmative", "地名", "日本語", "かな Layout", "かな表記", "Verb Root",
          "Deep Structure", "だ Ellipsis Obligatory", "No Ellipsis", "一段", "Noun + だけ"}


# --- a page and its blocks -----------------------------------------------------------------------
#: Two sentences typed in one line: the example and its translation.
GLUED = re.compile(r"(?<=[。！？」])\s*(?=[A-Z“][a-z’]+[ ,])")
#: A second translation of the same sentence.
AGAIN = re.compile(r"^\s*(?:Lit(?:erally|\.|:)|Or[,:]|\(?Alternatively|Natural(?:ly)?:|Interpretation|Meaning:|[“\"(])")
SPEAKER = re.compile(r"^\s*(?!例|類義語|対義語|派生語|訓読文|意味|Exercise)(?:Person [A-Z]|[A-ZＡ-Ｚ]|[^\s:：「]{1,12})\s?[:：]")
#: Where a sentence was taken from.
TAKEN = re.compile(r"^\s*(?:(?:From|By|Source:|Written by|Adapted from|Quoted? (?:from|by))\b(?=.*(?:[\u3040-\u9fff]|\d|lyrics|Dictionary)).{1,110}|.{2,60}より[。）)]?)\s*$")


class Page:
    """The blocks of a lesson, each text with its line: `written(line)` gives it in one language."""

    def __init__(self, number: str, page: dict, spanish: list) -> None:
        self.number = number
        self.parsed, lines = parse(page["html"])
        if len(lines) != len(spanish):
            raise SystemExit(f"{number}: {len(lines)} lines and {len(spanish)} in Spanish")
        self.lines: dict[int, Line] = {}
        for pieces, said in zip(lines, spanish):
            cells = said if isinstance(said, list) else [said]
            if len(cells) != len(pieces):
                raise SystemExit(f"{number}: {[piece.text for piece in pieces]} / {cells}")
            for piece, cell in zip(pieces, cells):
                self.lines[id(piece)] = Line(piece, cell)
        self.title = html.unescape(page["title"])

    def body(self, pieces: list[Fragment]) -> list[Line]:
        """The lines of a paragraph or a cell, with the pictures that stand alone."""
        out = []
        for piece in pieces:
            line = self.lines.get(id(piece))
            if line is None:
                line = Line(piece, "")
            if line.plain in ("Previous Lesson", "Next Lesson"):   # the buttons of the page
                continue
            if line.plain or any(mark == "img" for _, _, mark, _ in piece.marks):
                out.append(line)
        return out

    def blocks(self) -> list[dict]:
        levels = sorted({block["level"] for position, block in enumerate(self.parsed)
                         if block["kind"] == "h" and self.body(block["body"]) and not (position < 3 and self._is_title(block))})
        out: list[dict] = []
        items: list[dict] | None = None     # the examples being read
        for position, block in enumerate(self.parsed):
            kind = block["kind"]
            if kind == "rule":
                continue
            if kind == "h":
                body = self.body(block["body"])
                if body and not (position < 3 and self._is_title(block)):
                    out.append({"h" if block["level"] == levels[0] else "sub": body})
                items = None
            elif kind == "p":
                after = self.parsed[position + 1] if position + 1 < len(self.parsed) else {}
                items = self.paragraph(self.body(block["body"]), out, items, self.body(after["body"])[:1] if after.get("kind") == "p" else [])
            elif kind == "list":
                entries = [(entry["depth"], self.body(entry["body"])) for entry in block["items"]]
                entries = [(depth, body) for depth, body in entries if body]
                counts: dict[int, int] = {}
                listed = []
                for depth, body in entries:
                    counts[depth] = counts.get(depth, 0) + 1
                    for deeper in [other for other in counts if other > depth]:
                        del counts[deeper]
                    listed.append(((f"{counts[depth]}. " if block["ordered"] else "") if not depth else "– ", body))
                if listed:
                    out.append({"list": listed})
                items = None
            elif kind == "notes":
                listed = [(f"**{number}** ", self.body(entry["body"])) for number, entry in enumerate(block["items"], 1)]
                out += [{"sub": "Notes"}, {"list": listed}]
                items = None
            elif kind == "table":
                self.table(block, out)
                items = None
        for block in out:
            self._share(block.get("examples", []))
            if len(block.get("examples", [])) == 1 and not block["examples"][0]["ja"] + block["examples"][0]["tr"]:   # a list was under the number
                block["p"] = [block.pop("examples")[0]["alone"]]
        return out

    @staticmethod
    def _share(items: list[dict]) -> None:
        """`27a. 27b.` and under them their translations, `27a. 27b.`: each one goes with its sentence."""
        for at, item in enumerate(items):
            numbers = [NUMBER.match(line.text) for _, line in item["tr"]]
            if len(numbers) < 2 or not all(numbers):
                continue
            waiting = {item.get("n"): item}
            for before in reversed(items[:at]):
                if before["tr"] or not before.get("n"):
                    break
                waiting[before["n"]] = before
            names = [number[1] for number in numbers]
            if len(set(names)) == len(names) and set(names) <= set(waiting) and item["n"] in names:
                lines, item["tr"] = item["tr"], []
                for name, (_, line) in zip(names, lines):
                    waiting[name]["tr"].append(("body", line))

    def _is_title(self, block: dict) -> bool:
        body = self.body(block["body"])
        key = lambda text: re.sub(r"\W", "", text).lower()
        return bool(body) and key("".join(line.plain for line in body)) == key(self.title)

    def paragraph(self, body: list[Line], out: list[dict], items: list[dict] | None, after: list[Line]) -> list[dict] | None:
        fresh = True        # the line starts a paragraph
        for at, line in enumerate(body):
            following = body[at + 1] if at + 1 < len(body) else None
            nearest = following or (after[0] if after else None)
            number = NUMBER.match(line.text)
            open_item = items[-1] if items else None
            alone = re.fullmatch(r"(\d{1,3}[a-z]?)\s?[.．]", line.plain)
            glued = GLUED.search(line.text) if line.japanese else None
            if alone and nearest and nearest.is_japanese and not NUMBER.match(nearest.text):   # the sentence is under its number
                if items is None:
                    items = []
                    out.append({"examples": items})
                items.append({"n": alone[1], "ja": [], "tr": [], "alone": line})
            elif glued and (number or line.japanese > 3) and "\t" in line.spanish or glued and number and line.japanese > 3 and not JAPANESE.search(line.text[glued.start():]):
                if items is None:
                    items = []
                    out.append({"examples": items})
                items.append({"ja": [("start", line)], "tr": [("end", line)], **({"n": number[1]} if number else {})})
            elif number and line.is_japanese:
                if items is None:
                    items = []
                    out.append({"examples": items})
                items.append({"n": number[1], "ja": [("body", line)], "tr": []})
            elif number and not line.plain[number.end():].strip():
                items = items if items is not None else []
                out.append({"examples": items}) if not any(block.get("examples") is items for block in out) else None
                items.append({"n": number[1], "ja": [], "tr": []})
            elif open_item and open_item["ja"] and TAKEN.match(line.plain):
                open_item["tr"].append(("line", line))
            elif open_item and line.is_japanese and not SEPARATE.match(line.text) and not line.marked("b", "u") and (
                    not open_item["tr"] or SPEAKER.match(line.plain) and SPEAKER.match(open_item["ja"][-1][1].plain if open_item["ja"] else "")):
                if open_item["tr"]:
                    items.append({"ja": [("line", line)], "tr": []})
                else:
                    open_item["ja"].append(("line", line))
            elif open_item and open_item["ja"] and line.is_translation and not NOTE.match(line.text) and (
                    self._translates(line, open_item, fresh)):
                open_item["tr"].append(("line", line))
            elif line.is_japanese and nearest and nearest.is_japanese and SPEAKER.match(line.plain) and SPEAKER.match(nearest.plain) and len(line.plain) < 120:
                if items is None:       # a conversation
                    items = []
                    out.append({"examples": items})
                items.append({"ja": [("line", line)], "tr": []})
            elif line.is_japanese and following and not fresh is None and following.is_translation and self._pair(line, following):
                if items is None:
                    items = []
                    out.append({"examples": items})
                items.append({"ja": [("line", line)], "tr": []})
            else:
                items = None
                self.prose(line, out, fresh)
            fresh = False
        return items

    @staticmethod
    def _translates(line: Line, item: dict, fresh: bool) -> bool:
        said, told = sum(len(one.plain) for _, one in item["ja"]), len(line.plain)
        if SEPARATE.match(line.text) or line.plain.startswith("Exercise"):
            return False
        if item["tr"]:
            last = item["tr"][-1][1]
            if len(item["tr"]) == 1 and last.marked("i") and not line.marked("i"):     # what came first was its reading in Latin letters
                return line.japanese < 4 and told < said * 6 + 60
            if (again := NUMBER.match(line.text)) and item.get("n") and re.match(r"\d+", again[1])[0] == re.match(r"\d+", item["n"])[0]:
                return line.japanese == 0       # `46a. …` and `46b. …`, two readings of the same sentence
            if not fresh and not again and line.japanese == 0 and not re.match(r"(?:Note|State|Compare|In |However|Though)\b", line.plain):
                return told < said * 4 + 30     # another translation in the same paragraph
            if AGAIN.match(line.text) or SPEAKER.match(line.plain) and SPEAKER.match(item["tr"][-1][1].plain):
                return line.japanese < 6 and told < said * 5 + 60
            if AGAIN.match(item["tr"][-1][1].text) and re.match("Lit|\\(Lit", item["tr"][-1][1].plain):
                return line.japanese == 0 and told < said * 5 + 40
            return len(item["ja"]) > len(item["tr"]) and line.japanese == 0 and told < said * 4 + 30
        if line.japanese > 8 and line.japanese > said * .5 or fresh and line.japanese > 3:
            return False
        return told < said * 6 + 60

    @staticmethod
    def _pair(line: Line, following: Line) -> bool:
        """A sentence without a number and the translation under it."""
        return (following.japanese == 0 and not SEPARATE.match(line.text) and not SEPARATE.match(following.text)
                and not line.marked("b", "u") and len(following.plain) < len(line.plain) * 5 + 40
                and not re.search(r"\d+[a-z]?[.．]", following.plain[:5]))

    def prose(self, line: Line, out: list[dict], fresh: bool) -> None:
        last = out[-1] if out else {}
        if (label := NOTE.match(line.text)) and not line.plain[len(label[0].lstrip()):].strip():     # its text is the list under it
            out.append({"sub": [line]})
        elif label:
            out.append({"note": [line]})
        elif re.match(r"\s*[■◆●]", line.text) and len(line.plain) < 90 or (
                line.marked("b", "u") and len(line.plain) < 70 and not re.search(r"[.。!?]$", line.plain) and line.japanese < 30):
            out.append({"sub": [line]})
        elif SEPARATE.match(line.text) and not line.text.lstrip().startswith("※"):
            if "list" in last and last.get("loose"):
                last["list"].append(("", [line]))
            else:
                out.append({"list": [("", [line])], "loose": True})
        else:
            out.append({"p": [line]})

    @staticmethod
    def _names_columns(grid: list[list]) -> bool:
        """The first row says what each column holds, though the source did not mark it: `Word`, `Reading`, `Meaning`."""
        plain = [["\n".join(line.plain for line in cell or []) for cell in row] for row in grid]
        first, others = plain[0], [row for row in plain[1:] if any(row)]
        if len(first) < 2 or not others:
            return False
        if len(others) == 1:
            return first[0] in CORNERS | COLUMNS | PAIRED or not first[0] and all(first[1:]) or first[0].startswith("形容詞・連用形")
        if first[0] in CORNERS or not first[0] and any(first) and not re.search(r"^\d+$|→", first[-1]):   # an empty corner
            return True
        if not all(first) or any(len(text) > 40 or re.search(r"^\d+$|→|X is", text) for text in first):
            return False
        if sum(re.sub(r"[^A-Za-z ]", "", text).strip().rstrip("s") in COLUMNS for text in first) > 1:
            return True
        return any(not JAPANESE.search(first[at]) and any(row[at] for row in others)
                   and all(JAPANESE.search(row[at]) for row in others if row[at]) for at in range(len(first)))

    def table(self, block: dict, out: list[dict]) -> None:
        grid: list[list[list[Line] | None]] = []
        waiting: dict[int, int] = {}    # column -> rows that a cell above still covers
        heads = []
        for row in block["rows"]:
            cells: list[list[Line] | None] = []
            for cell in row:
                while waiting.get(len(cells), 0):
                    waiting[len(cells)] -= 1
                    cells.append(None)
                body = self.body(cell["body"])
                for number in range(cell["colspan"]):
                    if cell["rowspan"] > 1:
                        waiting[len(cells)] = cell["rowspan"] - 1
                    cells.append(None if number else body)
            while waiting.get(len(cells), 0):
                waiting[len(cells)] -= 1
                cells.append(None)
            heads.append(bool(row) and all(cell["head"] or not cell["body"] for cell in row))
            grid.append(cells)
        width = max(map(len, grid), default=0)
        while width and all(len(row) < width or not row[width - 1] for row in grid):
            width -= 1
        if not width:
            return
        grid = [(row + [None] * width)[:width] for row in grid]
        table: dict | None = None
        for number, row in enumerate(grid):
            filled = [cell for cell in row if cell]
            if not filled:
                continue
            if width > 1 and len(filled) == 1 and row[0] and len(block["rows"][number]) == 1:   # a title across the table
                out.append({"sub": row[0]} if sum(len(line.plain) for line in row[0]) < 90 else {"p": row[0]})
                table = None
                continue
            if table is None:
                table = {"head": [], "rows": []}
                out.append({"table": table})
            bold = all(all(line.marked("b") for line in cell) for cell in filled)
            title = heads[number] or block["head"] and number == 0 or bold and len(filled) > 1
            title = title or number == 0 and self._names_columns(grid)
            if title and not table["rows"] and not table["head"]:
                table["head"] = row
            elif title and table["rows"] and len(filled) > 1 and bold:   # another table under it
                table = {"head": row, "rows": []}
                out.append({"table": table})
            else:
                table["rows"].append(row)


# --- from the lines to the text ------------------------------------------------------------------
class Writer:
    def __init__(self, link: Callable[[str], str | None], spanish: Spanish | None, glued: bool = False) -> None:
        self.link, self.spanish, self.glued = link, spanish, glued
        self.odd: list[tuple[str, str]] = []

    def line(self, line: Line, part: str = "line") -> str:
        if self.spanish is None:
            text, marks = line.piece.text, joined(line.piece.text, line.piece.marks)
        else:
            text = line.spanish.replace("\t", " ")
            if not re.search("[A-Za-z]{2}", line.plain) and not any(mark == "a" for _, _, mark, _ in line.piece.marks):
                text, marks = line.piece.text, line.piece.marks
            else:
                marks = self.spanish.marks(line, text)
        written = markup(text, marks, self.link)
        if part in ("start", "end"):
            glued = GLUED.search(shown(written)) and re.search(r"(?<=[。！？」])(\*\*|__|\*)?\s*(?=[A-Z“¿¡«][a-zé’]+[ ,])", written)
            if self.spanish is not None and "\t" in line.spanish:
                head, tail = line.spanish.split("\t")
                written_head = markup(head, self.spanish.marks(line, head), self.link)
                written = written_head if part == "start" else tail.strip()
            else:
                glued = re.search(r"(?<=[。！？」])\s*(?=[A-Z“¿¡«][a-zéíáóú’]+[ ,])", written)
                if not glued:
                    self.odd.append(("glued", written))
                    glued = re.search("$", written)
                written = written[:glued.start()] if part == "start" else written[glued.end():]
            if part == "start":
                written = NUMBER.sub("", written)
        elif part == "body":
            written = re.sub(r"^((?:\*\*|__|\*)?)\s*\d{1,3}[a-z]{0,2}(?:[’'])?\s?[.．]\s*", r"\1", written)
            written = re.sub(r"^\*\*\s*\*\*\s+", "", written)   # only the number was bold
        if self.spanish is not None and not line.is_japanese:
            written = quotes(written)
        return written.strip()

    def text(self, body: list) -> str:
        return "\n".join(filter(None, (self.line(*reversed(one)) if isinstance(one, tuple) else self.line(one) for one in body)))

    def blocks(self, blocks: list[dict]) -> list[dict]:
        out = []
        for block in blocks:
            (kind, value), *_ = block.items()
            if kind == "examples":
                items = []
                for item in value:
                    written = {key: item[key] if key == "n" else self.text(item[key]) for key in ("n", "ja", "tr") if item.get(key)}
                    items.append(written)
                out.append({"examples": items})
            elif kind == "table":
                cell = lambda body: (APART.sub("\n", self.text(body)) if self.glued else self.text(body)) if body else ""
                head = [re.sub(r"\*\*", "", cell(body)) for body in value["head"]]
                out.append({"table": {"head": head, "rows": [[cell(body) for body in row] for row in value["rows"]]}})
            elif kind == "list":
                out.append({"list": [sign + self.text(body) for sign, body in value]})
            elif kind in ("h", "sub"):
                text = value if isinstance(value, str) else re.sub(r"\*\*|__", "", self.text(value))
                source = value if isinstance(value, str) else "\n".join(line.plain for line in value)
                out.append({kind: (standard_heading(source) or text) if self.spanish is not None else text})
            else:
                out.append({kind: self.text(value)})
        return out


def quotes(text: str) -> str:
    """Spanish quotation marks, where each one has its pair."""
    if text.count("“") == text.count("”"):
        text = text.replace("“", "«").replace("”", "»")
    return text


def lesson_links(pages: dict) -> Callable[[str], str | None]:
    slug = lambda address: re.sub(r"^https?://(?:www\.)?imabi\.(?:org|net)", "", address).split("#")[0].strip("/").lower()
    known = {slug(page["url"]): number for number, page in pages.items()}

    def target(address: str) -> str | None:
        if re.match(r"https?://(?:www\.)?imabi\.(?:org|net)", address):
            number = known.get(slug(address)) or OLD_ADDRESSES.get(slug(address)) or (match[1] if (match := re.search(r"[?&]p(?:age_id)?=(\d+)", address)) else "")
            number = SAME_LESSON.get(number, number)
            if number in pages:
                return f"lesson:{number}"
            DEAD.append(address)
            return None
        return address.replace("(", "%28").replace(")", "%29").replace(" ", "%20") if re.match("https?://", address) else None
    return target


DEAD: list[str] = []


def build() -> tuple[dict, Spanish, list]:
    source = json.loads(gzip.decompress((DATA / "imabi_pages.json.gz").read_bytes()))
    texts = json.loads(gzip.decompress((DATA / "imabi_es.json.gz").read_bytes()))
    titles = json.loads((DATA / "imabi_titles_es.json").read_text(encoding="utf-8"))
    grammar = {}
    for row in (DATA / "imabi_grammar.txt").read_text(encoding="utf-8").splitlines():
        if row and not row.startswith("#"):
            number, forms = row.split(": ", 1)
            grammar[number] = [form.strip() for form in forms.split("  # ")[0].split(" | ")]
    path = DATA / "imabi_marks_es.json"
    reviewed = {(label, line): said for label, line, said in json.loads(path.read_text(encoding="utf-8"))} if path.is_file() else {}
    link, spanish, odd, layouts = lesson_links(source["pages"]), Spanish(reviewed), [], {}
    for position, number in enumerate(source["order"], 1):
        page = source["pages"][number]
        read = Page(number, page, texts[number])
        blocks = read.blocks()
        own = f"lesson:{number}"
        away = lambda address, own=own: None if (target := link(address)) == own else target   # not a link to this same page
        english, translated = (Writer(away, edition, number in GLUED_CELLS) for edition in (None, spanish))
        layouts[f"imabi:post-{number}"] = {
            "number": position, "url": page["url"], "grammar": grammar[number], "language": "en",
            "source": {"title": re.sub(r"\s+", " ", read.title).strip(), "blocks": english.blocks(blocks)},
            "es": {"title": titles[number], "blocks": translated.blocks(blocks)}}
        odd += [(number, *one) for one in english.odd + translated.odd]
    return layouts, spanish, odd


def main() -> int:
    layouts, spanish, odd = build()
    text = json.dumps(layouts, ensure_ascii=False, indent=0) + "\n"
    if "--check" in sys.argv:
        if OUTPUT.read_text(encoding="utf-8") != text:
            raise SystemExit(f"{OUTPUT.name} is not up to date")
        return 0
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(layouts)} lessons; {len(spanish.lost)} marks without a place in the translation, {len(odd)} odd lines, {len(set(DEAD))} dead links")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
