"""Write the laid-out Yokubi lessons the website shows (`src/bugd/source_layouts.json`).

    python scripts/layout_yokubi.py            # rebuild the layouts
    python scripts/layout_yokubi.py --check    # fail if the file is not up to date

Inputs:
* `data/sources/yokubi/src`: the lessons (`scripts/acquire_yokubi.py` fetches them);
* `data/layouts/yokubi_es.txt`: the reviewed Spanish version, in the format below;
* `data/layouts/yokubi_readings.json`: the reviewed furigana, by Japanese text;
* `data/layouts/yokubi_grammar.txt`: the grammar points each lesson explains, reviewed.

The original keeps every block of the lesson where Yokubi prints it, with its own words;
furigana is the only addition. The Spanish file says the same things in the same order:

    === 5 | Title                a lesson
    ## Heading
    A paragraph (a blank line ends it).
    - list item
    ! note
    |cell|cell|                  a table; its first row is the head ("||" alone: no head)
    >                            examples: one line per example, taken in order from the
    Translation | tag            lesson itself, so none can be lost, moved or altered
                                 ("-": no translation; "\\\\": line break; "| tag" optional)
"""

from __future__ import annotations

import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
LESSONS = ROOT / "data/sources/yokubi/src"
SPANISH = ROOT / "data/layouts/yokubi_es.txt"
READINGS = ROOT / "data/layouts/yokubi_readings.json"
GRAMMAR = ROOT / "data/layouts/yokubi_grammar.txt"
OUTPUT = ROOT / "src/bugd/source_layouts.json"

JAPANESE = re.compile(r"[぀-ヿ㐀-鿿々]")
KANJI = re.compile(r"[㐀-鿿々]")
#: A run of Japanese text, with the marks that may sit inside it.
RUN = re.compile(r"(?:\*\*|[぀-ヿ㐀-鿿々〆])(?:\*\*|[぀-ヿ㐀-鿿々〆〜～、。！？・「」（）…])*")


def clean(text: str) -> str:
    """Yokubi's inline markup as the layouts write it."""
    text = text.replace("\t", " ").strip()
    text = re.sub(r"\{f\|([^|{}]+)\|([^|{}]+)\}", r"{\1|\2}", text)
    text = re.sub(r"</?b>", "**", text)
    text = re.sub(r"</?i>", "*", text)
    text = re.sub(r"</?ins>", "__", text)
    text = re.sub(r'<a href="([^"]+)">(.*?)</a>', r"[\2](\1)", text)
    text = re.sub(r"\]\([^)]*Lesson(\d+)\.md\)", r"](lesson:\1)", text)
    text = re.sub(r"\\([<>=+\-])", r"\1", text)
    text = html.unescape(text).replace("->", "→").replace("****", "")
    return re.sub(r" {2,}", " ", text)


def pre_blocks(body: str) -> list[dict]:
    """The blocks of a `<pre>`: examples, or a table when Yokubi aligns columns with tabs."""
    body = re.sub(r"^(\s*)\*", r"\1" + r"\\*", body, flags=re.M)
    lines = [line for line in body.split("\n") if line.strip()]
    if any("\t" in line for line in lines):
        rows = [[clean(cell) for cell in re.split(r"\t+", line.strip())] for line in lines]
        return [{"table": {"head": [], "rows": rows}}]
    items: list[dict] = []
    for group in re.split(r"\n[ \t]*\n", body):
        last = ""
        for line in filter(str.strip, group.split("\n")):
            text = clean(line)
            japanese = bool(JAPANESE.search(re.sub(r"\[.*?\]\(.*?\)", "", text)))
            # `書く to write`, `見る／見ます, ichidan verb.`: the form and its gloss on one line.
            pair = re.match(r"^(\S+) (\S.* form)$", text) or re.match(
                r"^((?:\*\*|[^A-Za-z])*?[^A-Za-z\s,=](?:\*\*)?)(?:,\s*|\s+=?\s*)([A-Za-z(][^぀-ヿ㐀-鿿]*(?:[るうぬ]\.)?)$", text)
            if japanese and pair and JAPANESE.search(pair[1]):
                items.append({"ja": pair[1].strip(), "tr": pair[2].strip()})
                last = "pair"
            elif japanese:
                if last == "ja":
                    items[-1]["ja"] += "\n" + text
                else:
                    items.append({"ja": text})
                last = "ja"
            else:
                if not last or last == "pair":
                    items.append({"tr": text})
                else:
                    items[-1]["tr"] = items[-1]["tr"] + "\n" + text if "tr" in items[-1] else text
                last = "tr"
    return [{"examples": items}]


def markdown_blocks(markdown: str) -> tuple[str, list[dict]]:
    """(title, blocks) of a lesson, in its own order."""
    title, blocks = "", []
    parts = re.split(r'(<pre>.*?</pre>|<div class="warning">.*?</div>)', markdown.replace("\r", ""), flags=re.S)
    for part in parts:
        if part.startswith("<pre>"):
            blocks += pre_blocks(part[5:-6])
            continue
        if part.startswith("<div"):
            blocks.append({"note": clean(part[part.index(">") + 1:-6])})
            continue
        paragraph: list[str] = []

        def flush() -> None:
            if paragraph:
                blocks.append({"p": "\n".join(paragraph)})
                paragraph.clear()
        previous = ""
        for line in [*part.split("\n"), ""]:
            text = line.strip()
            if text.startswith("# "):
                title = clean(text[2:])
            elif not text or text == "<br />":
                flush()
            elif text.startswith("|"):
                flush()
                cells = [clean(cell) for cell in text.strip("|").split("|")]
                if previous != "|":
                    blocks.append({"table": {"head": cells if any(cells) else [], "rows": []}})
                elif not all(re.fullmatch(r":?-+:?", cell) for cell in cells):
                    blocks[-1]["table"]["rows"].append(cells)
            elif text.startswith("- "):
                flush()
                if previous == "-":
                    blocks[-1]["list"].append(clean(text[2:]))
                else:
                    blocks.append({"list": [clean(text[2:])]})
            else:
                paragraph.append(clean(text))
            previous = text[:1]
    return title, blocks


def spanish_lessons(text: str) -> dict[int, tuple[str, list[dict]]]:
    """The Spanish file. Examples hold only translations here (see `fill_examples`)."""
    lessons: dict[int, tuple[str, list[dict]]] = {}
    for part in re.split(r"^=== ", text.replace("\r", ""), flags=re.M)[1:]:
        head, body = part.split("\n", 1)
        number, title = (piece.strip() for piece in head.split("|", 1))
        blocks: list[dict] = []
        for chunk in filter(str.strip, re.split(r"\n[ \t]*\n", body)):
            lines = [line.strip() for line in chunk.strip().split("\n")]
            while lines and lines[0].startswith("## "):
                blocks.append({"h": lines.pop(0)[3:]})
            if not lines:
                continue
            if lines[0] == ">":
                items = []
                for line in lines[1:]:
                    translation, _, tag = line.partition(" | ")
                    item = {} if translation == "-" else {"tr": translation.replace("\\\\", "\n").strip()}
                    items.append({**item, **({"tag": tag.strip()} if tag else {})})
                blocks.append({"examples": items})
            elif lines[0].startswith("|"):
                rows = [[cell.strip() for cell in line[1:].rstrip("|").split("|")] if line != "||" else [] for line in lines]
                blocks.append({"table": {"head": rows[0], "rows": rows[1:]}})
            elif lines[0].startswith("! "):
                blocks.append({"note": "\n".join(lines)[2:]})
            elif lines[0].startswith("- "):
                blocks.append({"list": [line[2:] for line in lines]})
            else:
                lead = [line for line in lines if not line.startswith("- ")]
                items = [line[2:] for line in lines if line.startswith("- ")]
                blocks.append({"p": "\n".join(lead)})
                if items:
                    blocks.append({"list": items})
        lessons[int(number)] = (title, blocks)
    return lessons


def fill_examples(number: int, source: list[dict], spanish: list[dict]) -> None:
    """Give each Spanish example its Japanese, in the lesson's order; all must be used."""
    queue = [item for block in source for item in block.get("examples", [])]
    wanted = [item for block in spanish for item in block.get("examples", [])]
    if len(queue) != len(wanted):
        raise ValueError(f"Lesson {number}: {len(queue)} examples in Yokubi, {len(wanted)} in Spanish")
    for item, original in zip(wanted, queue):
        if "tr" in original and "tr" not in item:
            raise ValueError(f"Lesson {number}: untranslated example {original}")
        if "ja" in original:
            translation = dict(item)
            item.clear()
            japanese = original["ja"].replace("<verb>", "<verbo>").replace("<noun>", "<sustantivo>").replace(" or ", " / ")
            item.update({"ja": japanese, **translation})


def strip_marks(text: str) -> str:
    return re.sub(r"\{([^{}|]+)\|[^{}|]+\}", r"\1", text.replace("**", "").replace("\\*", "*"))


def with_readings(text: str, readings: dict[str, str], missing: set[str], *, whole: bool = False) -> str:
    """`text` with the reviewed furigana. `whole`: an example line; otherwise its Japanese runs."""
    def annotate(piece: str) -> str:
        plain = strip_marks(piece)
        if not KANJI.search(plain) or "{" in piece:
            return piece
        if plain not in readings:
            missing.add(plain)
            return piece
        # Put the emphasis back where it was, around the furigana.
        ruby = re.findall(r"\{[^{}|]+\|[^{}|]+\}|.", readings[plain], re.S)
        marks, position, index = {}, 0, 0
        while index < len(piece):
            if piece.startswith("**", index):
                marks.setdefault(position, "")
                marks[position] += "**"
                index += 2
            elif piece.startswith("\\*", index):
                marks.setdefault(position, "")
                marks[position] += "\\"
                position, index = position + 1, index + 2
            else:
                position, index = position + 1, index + 1
        out, at = "", 0
        for unit in ruby:
            size = len(unit[1:].split("|")[0]) if unit.startswith("{") and len(unit) > 1 else 1
            if any(at < mark < at + size for mark in marks):
                raise ValueError(f"Emphasis starts inside a furigana group: {piece} / {readings[plain]}")
            out += marks.pop(at, "") + unit
            at += size
        return out + "".join(marks.values())
    if whole:
        return "\n".join(annotate(line) for line in text.split("\n"))
    # Links, and the furigana Yokubi itself gives, stay as they are.
    return re.sub(r"\[[^\]]*\]\([^)]*\)|\{[^{}]*\}|" + RUN.pattern,
                  lambda m: m[0] if m[0][0] in "[{" else balanced(m[0], annotate), text)


def balanced(run: str, annotate) -> str:
    """A run may start or end with the emphasis of the words around it; only its inside is annotated."""
    lead = re.match(r"(?:\*\*)*", run)[0]
    tail = re.search(r"(?:\*\*)*$", run[len(lead):])[0]
    inner = run[len(lead):len(run) - len(tail)] if tail else run[len(lead):]
    return lead + annotate(inner) + tail


def read_blocks(blocks: list[dict], readings: dict[str, str], missing: set[str]) -> list[dict]:
    fix = lambda text: with_readings(text, readings, missing)  # noqa: E731
    result = []
    for block in blocks:
        (kind, value), = block.items()
        if kind == "examples":
            value = [{key: with_readings(text, readings, missing, whole=True) if key == "ja" else
                      text if key == "tag" else fix(text) for key, text in item.items()} for item in value]
        elif kind == "list":
            value = [fix(item) for item in value]
        elif kind == "table":
            value = {"head": [fix(cell) for cell in value["head"]], "rows": [[fix(cell) for cell in row] for row in value["rows"]]}
        else:
            value = fix(value)
        result.append({kind: value})
    return result


def lesson_files() -> dict[int, pathlib.Path]:
    found = {int(re.search(r"Lesson(\d+)\.md$", path.name)[1]): path for path in LESSONS.glob("Section*/Part*/Lesson*.md")}
    return dict(sorted(found.items()))


def lesson_grammar() -> dict[int, list[str]]:
    lines = [line for line in GRAMMAR.read_text(encoding="utf-8").splitlines() if line and not line.startswith("#")]
    return {int(line.split(":", 1)[0]): [form.strip() for form in line.split(":", 1)[1].split(",")] for line in lines}


def build(*, partial: bool = False) -> tuple[dict, set[str]]:
    readings = json.loads(READINGS.read_text(encoding="utf-8")) if READINGS.is_file() else {}
    spanish = spanish_lessons(SPANISH.read_text(encoding="utf-8")) if SPANISH.is_file() else {}
    grammar = lesson_grammar()
    layouts, missing = {}, set()
    for number, path in lesson_files().items():
        title, blocks = markdown_blocks(path.read_text(encoding="utf-8"))
        address = path.relative_to(LESSONS).with_suffix(".html").as_posix()
        layout = {"number": number, "url": f"https://yoku.bi/{address}", "grammar": grammar[number],
                  "language": "en", "source": {"title": title, "blocks": blocks}}
        if number in spanish:
            spanish_title, translated = spanish[number]
            fill_examples(number, blocks, translated)
            layout["es"] = {"title": spanish_title, "blocks": read_blocks(translated, readings, missing)}
        elif not partial:
            raise ValueError(f"Lesson {number} has no Spanish version")
        layout["source"]["blocks"] = read_blocks(blocks, readings, missing)
        layouts[f"yokubi:lesson-{number}"] = layout
    return layouts, missing


def main() -> int:
    layouts, missing = build(partial="--partial" in sys.argv)
    if missing and "--partial" not in sys.argv:
        raise SystemExit("No reviewed reading for: " + ", ".join(sorted(missing)))
    text = json.dumps(layouts, ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if OUTPUT.read_text(encoding="utf-8") != text:
            raise SystemExit(f"{OUTPUT.name} is not up to date")
        return 0
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(layouts)} lessons, {len(missing)} texts without a reading")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
