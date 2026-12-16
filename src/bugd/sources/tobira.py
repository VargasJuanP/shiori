"""Tobira — 文法ノート (grammar notes) of 『とびら：Gateway to Advanced Japanese』.

Source: a Markdown transcription supplied by the repository owner, locked as
`tobira.md` (lessons 1-15). The notes are in English with Japanese examples.

Every numbered point of a lesson (`### ⑥ Verb-non-past こと{が/も}ある`) is one
grammar point, written as a two-column table:

- `本文` quotes the lesson's reading or dialogue where the point appears; the
  quotes are kept after the notes, without their line references;
- `説明` is the explanation and `英訳` the English equivalents (`meaning`);
- `文型` is the formation (`structure`);
- `例文` are the numbered examples, in Japanese only (a word gloss in brackets
  is the book's: `石油(petroleum)`). An example of the form `Japanese = English`
  (phrases such as `友達へのプレゼント = a present for a friend`) keeps its English.
  A point with no `例文` uses its `本文` quotes as examples.

The one language note (`言語ノート14 助詞の省略`) is prose with lettered examples
and is one grammar point too. A heading, section or table row this module does
not recognise fails extraction.
"""

from __future__ import annotations

import html
import itertools
import re

from ..jsonio import MalformedPayload
from ..model import Example, GrammarPoint
from .base import Extractor, ExtractResult, assign_row_uids, load_source_lock, write_points_jsonl
from .registry import register_extractor

FILE = "tobira.md"
SOURCE_LABEL = "とびら 文法ノート"

_LESSON = re.compile(r"## 第(\d+)課\s*(.*?)\s*$")
_POINT = re.compile(r"### ([①-⑳])\s*(.+?)\s*$")
_NOTE = re.compile(r"### 言語ノート(\d+)\s*(\S+)\s*\((.+)\)\s*$")
_ROW = re.compile(r"\|\s*(本文|説明|英訳|文型|例文)\s*\|(.*)\|\s*$")
_TABLE_HEAD = re.compile(r"\|(?:\s*\|)+\s*$|\|(?:\s*:?-+:?\s*\|)+\s*$")
_REFERENCE = re.compile(r"\s*\[[^\]\s:：]+\s*[:：]\s*[lL]{1,2}\.[^\]]*\]")
_NUMBERED = re.compile(r"(\d+)\.\s*(.*)")
_LETTERED = re.compile(r"([a-z])\.\s+(.*)")
_CJK = re.compile(r"[぀-ヿ㐀-鿿々〆ヶ]")
_BREAK = re.compile(r"<br\s*/?>")

#: English placeholders in headings; they are not part of a lookup form. Inside a
#: form they leave a gap (`Noun さえ Verb ば` → `さえ～ば`).
_PLACEHOLDER = re.compile(
    r"Question[- ]?[Ww]ord|Verb-(?:masu|non-past|plain|te|ta|past|nai|volitional|stem)(?:\.\w+)?|"
    r"(?:i|na|no)-Adjective(?:-stem)?|Adjective(?:-stem)?|Noun\d?|Verb\d?|Sentence\d?|Counter|Particle|"
    r"Number\d?|Clause|Phrase|-?stem|etc\.|[〜～~…]|(?<![A-Za-z])[ABXY](?![A-Za-z])")
_GAP = "\x01"
_BRACKET_NOTE = re.compile(r"\s*\[[^\]]*\]")
_ALTERNATIVES = re.compile(r"\{([^{}]*)\}")
_OPTIONAL = re.compile(r"[(（]([^()（）]*)[)）]")
_NOISE = re.compile(r"[\s+＋、。・？?]")

#: Headings the generic rule gets wrong, by the book's own heading.
FORMS: dict[str, tuple[str, ...]] = {
    "{Nounの/Verb}ように": ("ように", "のように"),
    "〜は〜で{有名だ/知られている}": ("で有名だ", "で知られている"),
    # The continuative form (`食べ、`, `多く、`): the name Quartet's note has too.
    "Verb-masu; i-Adjective-stem + く": ("連用中止形",),
    "{Noun1/Question-word〜か/〜かどうか}はNoun2に{よって違う/よる}": ("によって違う", "による"),
    # A noun with a particle modifying a noun: the book's examples.
    "Noun1 + Particle + の + Noun2": ("での", "への", "との", "からの", "までの"),
    "〜はSentenceと言われている": ("と言われている",),
    "〜というのは{Nounのこと/Nounということ/Sentenceという意味}だ": (
        "というのは", "というのは～のことだ", "というのは～ということだ", "というのは～という意味だ"),
    "〜だけ{でなく(て)/じゃなく(て)}、〜も": ("だけでなく", "だけでなくて", "だけじゃなく", "だけじゃなくて",
                                       "だけでなく～も"),
    "〜は〜の一つだ": ("の一つだ",),
    "Xは Y(という)ことなの{である/だ}": ("ということなのだ", "ことなのだ", "ということなのである", "ことなのである"),
    # `(two or three) days`: 2、3回, 3、4時間.
    "Number1、Number2 + Counter": ("二、三",),
    "Number(+Counter)({ぐらい/くらい})は; Noun(だけ)は": ("くらいは", "ぐらいは", "だけは"),
    "真(っ) + i-Adjective-stem/Noun": ("真っ", "真"),
    "〜は〜となっている": ("となっている",),
    "X は Y に当たる；Y に当たる X": ("に当たる",),
    "Noun が〜する": ("がする",),
    "Noun は Noun {と/に}関係がある": ("と関係がある", "に関係がある"),
    "前者は〜、後者は〜。": ("前者は～後者は", "前者", "後者"),
    "Noun の上で；Noun上(で)": ("の上で", "上で"),
    "Noun1、Noun2共(に)": ("共に", "共"),
    "(期間の表現)に入る": ("に入る",),
    "後(の) Noun": ("後の", "後"),
}


def plain(fragment: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", fragment))


def _english(text: str) -> str:
    """Fix the transcription's Japanese punctuation inside English prose (`occur。Note`)."""
    text = re.sub(r"(?<=[A-Za-z0-9)\"'.])[。．](?=\s*(?:[A-Z(\"]|$|<))", ".", text)
    text = re.sub(r"(?<=[A-Za-z0-9)\"'])[。．]", ".", text)
    text = re.sub(r"[、，](?=\s*[A-Za-z(\"])", ",", text)
    text = re.sub(r"(?<=[A-Za-z)])、", ",", text)
    text = re.sub(r"(?<=[A-Za-z)])\.(?=[A-Z](?:[a-z]| ))", ". ", text)
    text = re.sub(r",(?=[A-Za-z(])", ", ", text)
    text = re.sub(r"(?<=[。？！])(?=[A-Z])", " ", text)  # a Japanese sentence, then English
    # The spaces around Japanese quoted in English prose were lost (`ないindicates`).
    if re.search(r"[a-z]{3,}", text):
        # A one-letter label closing a quoted form, then a word: `のようなNare`.
        text = re.sub(r"(?<=[\u3040-\u30ff\u4e00-\u9fff])([XYNVA])(and|are|is|or|can|must|should|has|have|was|were)\b",
                      r"\1 \2", text)
        text = re.sub(r"(?<=[\u3040-\u30ff\u4e00-\u9fff〜～）」])(?=[a-z]{2,})", " ", text)
        text = re.sub(r"(?<=[a-z]{2})(?=[\u3040-\u30ff\u4e00-\u9fff〜～（「])", " ", text)
    return text


def _top_level_split(text: str) -> list[str]:
    """Split `A; B`, `A；B` and `A/B` where the separator is outside braces and brackets."""
    parts, depth, current = [], 0, ""
    for char in text:
        depth += char in "{(（" 
        depth -= char in "})）"
        if depth == 0 and char in ";；/":
            parts.append(current)
            current = ""
        else:
            current += char
    return [part.strip() for part in parts + [current] if part.strip()]


def _expand_optional(text: str) -> list[str]:
    """`ため(に)` → `ため`, `ために`; `場合(は/には)` → `場合`, `場合は`, `場合には`; an English
    note in brackets (`(contracted forms)`) is dropped."""
    match = _OPTIONAL.search(text)
    if not match:
        return [text]
    before, after = text[:match.start()], text[match.end():]
    if not _CJK.search(match[1]) and not _PLACEHOLDER.fullmatch(match[1]):
        return _expand_optional(before + after)
    result = _expand_optional(before + after)
    for option in match[1].split("/"):
        result += _expand_optional(before + option + after)
    return result


def _form(text: str) -> str:
    gapped = _NOISE.sub("", _PLACEHOLDER.sub(_GAP, text))
    gapped = re.sub(f"{_GAP}+", _GAP, gapped).strip(_GAP)
    return gapped.replace(_GAP, "～")


def forms(heading: str) -> tuple[str, ...]:
    """Lookup forms of a printed heading: `Verb-masu 始める` → (`始める`,)."""
    text = _BRACKET_NOTE.sub("", heading).strip()
    if text in FORMS:
        return FORMS[text]
    result: list[str] = []
    for alternative in _top_level_split(text):
        parts = [group.split("/") for group in _ALTERNATIVES.findall(alternative)]
        template = _ALTERNATIVES.sub(_GAP * 2, alternative)
        for choice in itertools.product(*parts) if parts else [()]:
            filled = template
            for option in choice:
                filled = filled.replace(_GAP * 2, option, 1)
            for optional in _expand_optional(filled):
                form = _form(optional)
                if form and _CJK.search(form) and form not in result:
                    result.append(form)
    if not result:
        raise MalformedPayload(f"tobira: no Japanese form in heading {heading!r}")
    return tuple(result)


def _inline(text: str) -> str:
    return html.escape(_english(text.strip()), quote=False)


def _cells(row: str) -> list[str]:
    return [line.strip() for line in _BREAK.split(row) if line.strip()]


def _examples(lines: list[str], where: str) -> list[Example]:
    examples: list[list[str]] = []
    for line in lines:
        numbered = _NUMBERED.fullmatch(line)
        if re.fullmatch(r"[〜～][^\s：:]+[：:]", line):
            continue  # a group label (`〜てくる：`); each example shows its own form
        if numbered:
            examples.append([numbered[2]])
        elif examples:
            examples[-1].append(line)  # the next line of a dialogue
        else:
            raise MalformedPayload(f"tobira: example text before example 1 at {where}: {line!r}")
    result = []
    for parts in examples:
        japanese, english = "\n".join(parts), None
        gloss = re.fullmatch(r"(.+?)\s+=\s+([^぀-ヿ一-鿿]+)", japanese)
        if gloss:
            japanese, english = gloss[1], gloss[2]
        result.append(Example(japanese=japanese, english=english))
    return result


def _quotes(row: str) -> list[str]:
    return [_REFERENCE.sub("", line).lstrip("・").strip() for line in _cells(row)]


def parse_point(lines: list[str], where: str) -> dict:
    rows: dict[str, str] = {}
    for line in lines:
        if not line.strip() or _TABLE_HEAD.fullmatch(line.strip()):
            continue
        row = _ROW.fullmatch(line.strip())
        if not row:
            raise MalformedPayload(f"tobira: unrecognised line at {where}: {line[:60]!r}")
        if row[1] in rows:
            raise MalformedPayload(f"tobira: repeated {row[1]} row at {where}")
        rows[row[1]] = row[2].strip()
    if "説明" not in rows or "本文" not in rows:
        raise MalformedPayload(f"tobira: no explanation at {where}")
    quotes = _quotes(rows["本文"])
    if "例文" in rows:
        examples = _examples(_cells(rows["例文"]), where)
    else:
        examples = [Example(japanese=quote) for quote in quotes]
        quotes = []
    explanation = "".join(f"<div>{_inline(line)}</div>" for line in _cells(rows["説明"]))
    if quotes:
        explanation += ("<div>本文:</div><ul>" + "".join(f"<li>{html.escape(q, quote=False)}</li>" for q in quotes)
                        + "</ul>")
    meaning = " / ".join(_english(line) for line in _cells(rows.get("英訳", ""))) or None
    structure = "　".join(_english(line) for line in _cells(rows.get("文型", ""))) or None
    if not examples:
        raise MalformedPayload(f"tobira: no example at {where}")
    return {"examples": tuple(examples), "explanation": explanation, "meaning": meaning, "structure": structure}


def parse_note(lines: list[str], where: str) -> dict:
    """A language note: prose paragraphs and lettered examples (`a. このケーキØ、おいしいね。 (=このケーキは)`)."""
    blocks, examples = [], []
    for line in (line.strip() for line in lines):
        if not line:
            continue
        lettered = _LETTERED.fullmatch(line)
        if lettered and _CJK.search(lettered[2]):
            examples.append(Example(japanese=lettered[2]))
            blocks.append(f"<div>({lettered[1]}) {html.escape(lettered[2], quote=False)}</div>")
        else:
            blocks.append(f"<div>{_inline(line)}</div>")
    if not examples:
        raise MalformedPayload(f"tobira: no example at {where}")
    return {"examples": tuple(examples), "explanation": "".join(blocks), "meaning": None, "structure": None}


def parse_text(text: str) -> list[GrammarPoint]:
    points: list[GrammarPoint] = []
    lesson: int | None = None
    current: dict | None = None

    def close() -> None:
        nonlocal current
        if current is None:
            return
        where = f"Tobira L{current['lesson']}-{current['label']}"
        if current["note"]:
            body = parse_note(current["lines"], where)
            body["meaning"] = current["gloss"]
            found = (current["heading"],)
        else:
            body = parse_point(current["lines"], where)
            found = forms(current["heading"])
        points.append(GrammarPoint(
            source=TobiraExtractor.name,
            source_id=f"L{current['lesson']}-{current['label']}",
            expression=found[0],
            variants=found[1:],
            meaning=body["meaning"],
            structure=body["structure"],
            explanation=body["explanation"],
            examples=body["examples"],
            provenance={
                "sourceLabel": SOURCE_LABEL,
                "attachOnly": True,
                "lesson": current["lesson"],
                "lessonTopic": current["topic"],
                "point": current["label"],
                "printedHeading": current["printed"],
                "sectionTitle": f"L{current['lesson']}-{current['label']} {current['printed']}",
            },
        ))
        current = None

    topic = None
    for line in text.splitlines():
        if line.startswith("# "):
            continue
        if line.startswith("## "):
            close()
            match = _LESSON.match(line)
            if not match:
                raise MalformedPayload(f"tobira: unrecognised section {line!r}")
            lesson, topic = int(match[1]), match[2]
            continue
        if line.startswith("### "):
            close()
            if lesson is None:
                raise MalformedPayload(f"tobira: point before the first lesson: {line!r}")
            point, note = _POINT.match(line), _NOTE.match(line)
            if point:
                current = {"label": point[1], "heading": point[2], "printed": point[2], "note": False}
            elif note:
                current = {"label": f"言語ノート{note[1]}", "heading": note[2], "gloss": note[3].split("/")[0].strip(),
                           "printed": f"{note[2]} ({note[3]})", "note": True}
            else:
                raise MalformedPayload(f"tobira: unrecognised point heading {line!r}")
            current.update(lesson=lesson, topic=topic, lines=[])
            continue
        if current is not None:
            current["lines"].append(line)
        elif line.strip():
            raise MalformedPayload(f"tobira: text outside a point: {line[:60]!r}")
    close()
    return points


@register_extractor
class TobiraExtractor(Extractor):
    name = "tobira"
    label = SOURCE_LABEL

    def extract(self) -> ExtractResult:
        lock = load_source_lock(self.input_dir)
        points = assign_row_uids(self.name, parse_text(self.read_locked_bytes(FILE).decode("utf-8")))
        write_points_jsonl(self.input_dir, points)
        return ExtractResult(
            source=self.name,
            points=points,
            consumed={FILE: lock[FILE]["sha256"]},
            stats={"points": len(points), "examples": sum(len(p.examples) for p in points),
                   "lessons": len({p.provenance["lesson"] for p in points})},
        )


__all__ = ["TobiraExtractor", "forms", "parse_note", "parse_point", "parse_text", "plain"]
