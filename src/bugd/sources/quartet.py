"""Quartet — 文型・表現ノート (grammar and expression notes) of Quartet 1 and 2.

Source: two Markdown transcriptions supplied by the repository owner, locked as
`quartet1.md` (lessons 1-6) and `quartet2.md` (lessons 7-12). The book is in
English with Japanese examples; the notes of lessons 1-6 and 7-12 differ only in
small conventions: numbered examples are `1.` in the first and `[1]` in the
second, and a point's uses are `#### ①` headings in the first and bold
`**1) …**` lines in the second.

Every numbered point of a lesson (`### 3. ～とおり（に）／Nどおり（に） 〈as〉`), or
each of its uses when it has them (`#### ② Nなら 〈as for N〉`,
`**2) XからこそY 〈…〉**`), is one grammar point:

- `meaning` is the book's English gloss (the text in 〈 〉);
- `structure` is its formation line (`**Patrón:** Vる／Vた＋とおり（に）`, the
  transcription's label), or the bold form line that stands in its place;
- `explanation` is the notes in the book's order: bullet points, judged
  sentences (`例）× … ○ …`), cross-referenced boxes (`☞ …`) and tables;
- `examples` are the model dialogue (each Japanese line with the English line
  that follows it, kept together as one example) and the numbered examples,
  which the book gives in Japanese only.

The lesson's review sections (初級文法チェック, 上級へのチャレンジ: exercises with
answers, idiom, proverb and onomatopoeia lists) and reading strategies are not
grammar points and are not extracted. A section heading this module does not
recognise fails extraction, as does a point with no example or no explanation.
"""

from __future__ import annotations

import html
import re

from ..model import Example, GrammarPoint
from ..jsonio import MalformedPayload
from .base import Extractor, ExtractResult, assign_row_uids, load_source_lock, write_points_jsonl
from .registry import register_extractor

FILES = ("quartet1.md", "quartet2.md")
SOURCE_LABEL = "Quartet 文型・表現ノート"
BOOKS = {"quartet1.md": "Quartet 1", "quartet2.md": "Quartet 2"}

_LESSON = re.compile(r"## 第(\d+)課\s*$")
#: Sections that are not lessons of grammar points.
_SKIPPED_SECTION = re.compile(r"## (?:初級文法チェック|上級へのチャレンジ|読みのストラテジー)")
_POINT = re.compile(r"### (\d+)\.\s*(.+?)\s*$")
_USE = re.compile(r"#### ([①-⑳])\s*(.+?)\s*$")
#: Quartet 2 marks the uses of a point in bold inside it: `**2) XからこそY 〈…〉**`.
_BOLD_USE = re.compile(r"\*\*(\d)\)\s*(.+?)\s*\*\*\s*$")
_CIRCLED = "①②③④⑤⑥⑦⑧⑨"
_SKIPPED_POINT = re.compile(r"### 読みのストラテジー")
_REFERENCE = re.compile(r"\[(?:読み物|会話)[^\]]*\]")
_EXAMPLE = re.compile(r"(?:(\d+)\.|\[(\d+)\])\s+(.*)")
_GLOSS = re.compile(r"〈([^〉]*)〉")
_CJK = re.compile(r"[\u3040-\u30ff\u3400-\u9fff々〆ヶ]")
_BOLD = re.compile(r"\*\*(.+?)\*\*")
_STRUCTURE = re.compile(r"\*\*Patrón:\*\*\s*(.*)")
_BOLD_LINE = re.compile(r"\*\*(.+)\*\*\s*$")
_BULLET = re.compile(r"[-・]\s+(.*)")
_TABLE = re.compile(r"\|.*\|\s*$")
_TABLE_RULE = re.compile(r"\|(?:\s*:?-+:?\s*\|)+\s*$")

#: Placeholders and optional parts that are not part of a lookup form.
_LEADING = re.compile(r"^(?:[～~〜]|Question word\s*|Number \+ counter\s*|V1|N|V|X|（[^）]*）|\([^)]*\))+")
#: Forms the generic rule would get wrong, by the book's own heading.
FORMS: dict[str, tuple[str, ...]] = {
    "動詞て-formのフォーマルな表現": ("連用中止形",),
    "～とおり（に）／Nどおり（に）": ("とおり", "とおりに", "どおり", "どおりに"),
    "～ためのN": ("ための",),
    "Number + counter しか～ない": ("しかない",),
    "Nしか～ない": ("しかない",),
    "「気」を使った表現": ("気",),
    "「おかげ」を使った表現": ("おかげ",),
    "XばXほどY": ("ば～ほど",),
    "（まるで）Nのようだ": ("のようだ", "まるで"),
    "～べきだ／べきではない": ("べきだ", "べきではない"),
    "～さえ～ば": ("さえ～ば",),
    "～ないで済む／～ずに済む": ("ないで済む", "ずに済む"),
    "（Xは）Yほど～ない": ("ほど～ない",),
    "～ば～のに": ("ば～のに",),
    "Question word ～ても": ("ても",),
    "～ておく／～ないでおく": ("ておく", "ないでおく"),
    "まず／次に／それから／最後に": ("まず", "次に", "それから", "最後に"),
    "Nからみると／すると／いうと": ("からみると", "からすると", "からいうと"),
    "～（よ）うとする／しない": ("ようとする", "うとする", "ようとしない"),
    "~どころか(~も／さえ)": ("どころか",),
    "いったい Question Word(か)": ("いったい",),
    "V1かV1ないか": ("か～ないか",),
    "~得る／得ない": ("得る", "得ない", "うる", "える"),
    "~なり~なり": ("なり～なり",),
    "Nはさておくとして／さておき": ("はさておき", "はさておくとして"),
    "Nこそ Y": ("こそ",),
    "XからこそY": ("からこそ",),
    "Vるばかり": ("ばかりだ",),
    "Vてばかり／Nばかり": ("てばかり", "ばかり"),
    "一口にNといっても": ("一口に～といっても",),
    "XといってもY": ("といっても",),
    "Vる／Nのうえで": ("うえで", "のうえで", "上で"),
    "V1た／NのうえでV2": ("たうえで", "た上で", "のうえで"),
    "いずれにしても／せよ／しろ": ("いずれにしても", "いずれにせよ", "いずれにしろ"),
}


#: The Markdown copy kept a Spanish gloss in one English sentence; the book's
#: English already says "the more/less X, the more/less Y" in the heading.
_CLEANUP = {
    "- XばXほどY expresses that X and Y are in a proportional relationship, meaning that the degree "
    "of Y increases as X increases (más X, más Y).":
    "- XばXほどY expresses that X and Y are in a proportional relationship, meaning that the degree "
    "of Y increases as X increases.",
}


def plain(fragment: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", fragment))


#: The transcription lost the spaces around Japanese quoted in English prose
#: (`XからこそYemphasizes`, `betweenするandなる`). A lowercase English word that
#: touches Japanese gets its space back; `Vる`, `Nの` and `なA` are labels, not words.
_JAPANESE = "\u3040-\u30ff\u4e00-\u9fff～〜"
_WORD_AFTER = re.compile(rf"(?<=[{_JAPANESE}）」』])(?=[a-z]{{2,}})")
_WORD_BEFORE = re.compile(rf"(?<=[a-z]{{2}})(?=[{_JAPANESE}（「『])")
_ENGLISH_PROSE = re.compile(r"[a-z]{3,}")
#: A one-letter label closing a quoted form, then a word: `XからこそYemphasizes`.
_LABEL_WORD = re.compile(rf"(?<=[{_JAPANESE}）」』])([XYNVA])([a-z]{{2,}})")
_CAPITALISED = frozenset({"as", "an", "and", "any", "also", "after", "although", "another", "are",
                          "no", "not", "now", "note", "verb", "verbs", "adjective", "adjectives",
                          "yes", "yet", "you", "your", "noun", "nouns", "never"})


def _spaced(text: str) -> str:
    if not _ENGLISH_PROSE.search(text):
        return text
    text = _LABEL_WORD.sub(lambda m: m[0] if (m[1] + m[2]).lower() in _CAPITALISED
                           else f"{m[1]} {m[2]}", text)
    return _WORD_BEFORE.sub(" ", _WORD_AFTER.sub(" ", text))


def _inline(text: str) -> str:
    """Escape a Markdown line and keep its bold spans."""
    return _BOLD.sub(lambda m: f"<b>{m.group(1)}</b>", html.escape(_spaced(text.strip()), quote=False))


def _is_japanese(line: str) -> bool:
    return bool(_CJK.search(line))


def forms(heading: str) -> tuple[str, ...]:
    """The lookup forms a heading names: every alternative, with and without its optional part."""
    text = _GLOSS.sub("", heading).strip()
    if text in FORMS:
        return FORMS[text]
    result: list[str] = []
    for alternative in re.split(r"[／/]", text):
        alternative = _LEADING.sub("", alternative.strip()).strip()
        alternative = re.sub(r"\s+", "", alternative)
        if not alternative:
            continue
        optional = re.fullmatch(r"(.+?)[（(]([^）)]+)[）)]", alternative)
        if optional:
            result += [optional[1], optional[1] + optional[2]]
        else:
            result.append(alternative)
    if not result or not all(_is_japanese(form) for form in result):
        raise MalformedPayload(f"quartet: no Japanese form in heading {heading!r}")
    return tuple(dict.fromkeys(result))


def _table(rows: list[str]) -> str:
    cells = [[_inline(cell).replace("&lt;br&gt;", "<br>") for cell in row.strip().strip("|").split("|")]
             for row in rows if not _TABLE_RULE.fullmatch(row.strip())]
    head, *body = cells
    return ("<table><thead><tr>" + "".join(f"<th>{cell}</th>" for cell in head) + "</tr></thead><tbody>"
            + "".join("<tr>" + "".join(f"<td>{cell}</td>" for cell in row) + "</tr>" for row in body)
            + "</tbody></table>")


def parse_body(lines: list[str], where: str) -> dict:
    """Examples, formation line and notes of one point, from its lines after the heading."""
    lines = [_REFERENCE.sub("", line).rstrip() for line in lines]
    while lines and not lines[0].strip():
        lines.pop(0)
    # Examples: the model (Japanese line, English line) pairs, then numbered examples.
    model_ja: list[str] = []
    model_en: list[str] = []
    examples: list[Example] = []
    index = 0
    numbered: list[str] | None = None

    def close_numbered() -> None:
        nonlocal numbered
        if numbered:
            examples.append(Example(japanese="\n".join(numbered)))
        numbered = None

    while index < len(lines):
        line = lines[index].strip()
        if (line.startswith("**") or _BULLET.match(line) or _TABLE.match(line) or line.startswith("例")
                or line.startswith("☞")):
            break
        number = _EXAMPLE.fullmatch(line)
        if number:
            close_numbered()
            numbered = [number[3].strip()]
        elif not line:
            pass
        elif numbered is not None:
            if not _is_japanese(line):
                raise MalformedPayload(f"quartet: English line inside numbered examples at {where}: {line!r}")
            numbered.append(line)
        elif _is_japanese(line):
            model_ja.append(line)
            model_en.append("")
        else:
            if not model_ja or model_en[-1]:
                raise MalformedPayload(f"quartet: English line with no Japanese line at {where}: {line!r}")
            model_en[-1] = line
        index += 1
    close_numbered()
    if model_ja:
        english = " / ".join(text for text in model_en if text) or None
        examples.insert(0, Example(japanese="\n".join(model_ja), english=english))

    structure = None
    blocks: list[str] = []
    bullets: list[str] = []
    table: list[str] = []

    def flush() -> None:
        nonlocal bullets, table
        if bullets:
            blocks.append("<ul>" + "".join(f"<li>{item}</li>" for item in bullets) + "</ul>")
            bullets = []
        if table:
            blocks.append(_table(table))
            table = []

    rest = [raw.strip() for raw in lines[index:]]
    for position, line in enumerate(rest):
        # A formation written over several lines (`**Patrón:**` then one line per
        # word class, ending `＋ほど`) is one structure; its lines are joined.
        if line == "**Patrón:**" and structure is None:
            following = []
            for later in rest[position + 1:]:
                if not later or _BULLET.fullmatch(later) or later.startswith("**"):
                    break
                following.append(later)
            rest[position] = "**Patrón:** " + "　".join(following)
            del rest[position + 1:position + 1 + len(following)]
            break
    for line in rest:
        line = _CLEANUP.get(line, line)
        if not line or line == "---":
            flush()
            continue
        if _TABLE.match(line):
            if bullets:
                flush()
            table.append(line)
            continue
        if table:
            flush()
        formation = _STRUCTURE.fullmatch(line)
        bullet = _BULLET.fullmatch(line)
        bold = _BOLD_LINE.fullmatch(line)
        if formation and structure is None:
            flush()
            structure = formation[1].strip()
        elif bullet:
            bullets.append(_inline(bullet[1]))
        elif bold and structure is None and not blocks and not line.startswith("**☞"):
            flush()
            structure = bold[1].strip()
        else:
            flush()
            blocks.append(f"<div>{_inline(line)}</div>")
    flush()
    if not examples:
        raise MalformedPayload(f"quartet: no example at {where}")
    if not blocks:
        raise MalformedPayload(f"quartet: no explanation at {where}")
    return {"examples": tuple(examples), "structure": structure, "explanation": "".join(blocks)}


def parse_file(name: str, text: str) -> list[GrammarPoint]:
    book = BOOKS[name]
    points: list[GrammarPoint] = []
    lesson: int | None = None
    current: dict | None = None
    group: dict | None = None   # a point with ①②③ uses

    def close() -> None:
        nonlocal current
        if current is None:
            return
        where = f"{book} L{current['lesson']}-{current['label']}"
        body = parse_body(current["lines"], where)
        heading = current["heading"]
        gloss = _GLOSS.search(heading)
        found = forms(heading)
        points.append(GrammarPoint(
            source=QuartetExtractor.name,
            source_id=f"L{current['lesson']}-{current['label']}",
            expression=found[0],
            variants=found[1:],
            meaning=gloss[1].strip() if gloss else None,
            structure=body["structure"],
            explanation=body["explanation"],
            examples=body["examples"],
            provenance={
                "sourceLabel": SOURCE_LABEL,
                "attachOnly": True,
                "book": book,
                "file": name,
                "lesson": current["lesson"],
                "point": current["label"],
                "printedHeading": heading,
                "sectionTitle": f"L{current['lesson']}-{current['label']} {heading}",
            },
        ))
        current = None

    for line in text.splitlines():
        if line.startswith("## "):
            close()
            match = _LESSON.match(line)
            lesson = int(match[1]) if match else None
            if lesson is None and not _SKIPPED_SECTION.match(line):
                raise MalformedPayload(f"quartet: unrecognised section {line!r} in {name}")
            group = None
            continue
        if lesson is None:
            continue
        if line.startswith("### "):
            close()
            group = None
            if _SKIPPED_POINT.match(line):
                continue
            match = _POINT.match(line)
            if not match:
                raise MalformedPayload(f"quartet: unrecognised point heading {line!r} in {name}")
            current = {"lesson": lesson, "label": match[1], "heading": match[2], "lines": []}
            group = current
            continue
        bold_use = _BOLD_USE.match(line) if group is not None else None
        if line.startswith("#### ") or bold_use:
            match = bold_use and (None, _CIRCLED[int(bold_use[1]) - 1], bold_use[2]) or _USE.match(line)
            if not match or group is None:
                raise MalformedPayload(f"quartet: unrecognised use heading {line!r} in {name}")
            parent = group
            if current is parent:
                stray = [l for l in parent["lines"] if _REFERENCE.sub("", l).strip()]
                if stray:
                    raise MalformedPayload(f"quartet: text before the first use of {parent['heading']!r}: {stray[:2]}")
                current = None
            else:
                close()
            current = {"lesson": lesson, "label": parent["label"] + match[1], "heading": match[2], "lines": []}
            continue
        if current is not None:
            current["lines"].append(line)
    close()
    return points


@register_extractor
class QuartetExtractor(Extractor):
    name = "quartet"
    label = SOURCE_LABEL

    def extract(self) -> ExtractResult:
        lock = load_source_lock(self.input_dir)
        points: list[GrammarPoint] = []
        for name in FILES:
            points += parse_file(name, self.read_locked_bytes(name).decode("utf-8"))
        points = assign_row_uids(self.name, points)
        write_points_jsonl(self.input_dir, points)
        return ExtractResult(
            source=self.name,
            points=points,
            consumed={name: lock[name]["sha256"] for name in FILES},
            stats={"points": len(points), "examples": sum(len(p.examples) for p in points),
                   "lessons": len({p.provenance["lesson"] for p in points})},
        )


__all__ = ["QuartetExtractor", "forms", "parse_body", "parse_file", "plain"]
