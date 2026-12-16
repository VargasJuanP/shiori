"""みんなの日本語 中級 I and II — grammar notes (English translation edition).

Source: Markdown transcriptions supplied by the repository owner, locked as
`chukyu1.md` (lessons 1-12) and `chukyu2.md` (lessons 13-24). The notes are in
English with Japanese examples, each example followed by its English translation.

- 中級 I numbers its points `### 3. 〜ことは／が／を` (a point with uses is
  `### 2. (1) …ことにする`), and lists the points of its 話す・聞く and 読む・書く
  sections as `#### 〜じゃなくて、〜`.
- 中級 II gives each point as the textbook sentence that uses it, with the form in
  bold: `**2.** **たとえ**「月極」と書いてあっ**ても**、…`. That sentence is kept as
  the first line of the explanation.

In a point, bold lines before the notes (or a `| Form |` table followed by
`\\+ ほど`) are the formation; `①` lines are examples, with any further Japanese
lines (the rest of a dialogue) and the English lines after them; `**Ref:**` notes,
tables and the rest of the prose are the explanation, in the book's order.
"""

from __future__ import annotations

import html
import itertools
import re

from ..jsonio import MalformedPayload
from ..model import Example, GrammarPoint
from .base import Extractor, ExtractResult, assign_row_uids, load_source_lock, write_points_jsonl
from .registry import register_extractor

FILES = ("chukyu1.md", "chukyu2.md")
BOOKS = {"chukyu1.md": "中級 I", "chukyu2.md": "中級 II"}
SOURCE_LABEL = "みんなの日本語 中級 文法解説"

_LESSON = re.compile(r"## Lesson (\d+)\s*$")
_SECTION = re.compile(r"### (話す・聞く|読む・書く)\s*$")
_NUMBERED = re.compile(r"### (\d+)\.\s*((?:\(\d\)\s*)*)(.+?)\s*$")
_SUBPOINT = re.compile(r"#### (.+?)\s*$")
_SENTENCE = re.compile(r"\*\*(\d+)\.\*\*\s*(.+?)\s*$")
_EXAMPLE = re.compile(r"([①-⑳])\s*(.*)")
_CJK = re.compile(r"[぀-ヿ㐀-鿿々〆ヶ]")
_LATIN_WORDS = re.compile(r"[A-Za-z]{2,}")
_BOLD = re.compile(r"\*\*(.+?)\*\*")
_ITALIC = re.compile(r"(?<!\*)\*([^*\s][^*]*?)\*(?!\*)")
_TABLE = re.compile(r"\|.*\|\s*$")
_TABLE_RULE = re.compile(r"\|(?:\s*:?-+:?\s*\|)+\s*$")
#: An example sentence and its English on one line: `① あの病院はホテルのようだ。 That hospital is like a hotel.`
_SAME_LINE = re.compile(r"(.*[぀-ヿ㐀-鿿。？！?」』）)…])\s+([A-Z\"'‘“(].*)")
_GLOSS = re.compile(r"\s*\(([A-Za-z][^()]*(?:\([^()]*\)[^()]*)*)\)\s*$")

#: Placeholders in headings and the bold forms of 中級 II; inside a form they leave a gap.
_PLACEHOLDER = re.compile(r"[〜～~…]|(?<![A-Za-z])(?:N\d?|V\d?|[XY]|いA|なA)(?![A-Za-z])|[₁₂]")
_GAP = "\x01"
_NOISE = re.compile(r"[\s、。？?！!「」]")
_OPTIONAL = re.compile(r"[(（\[［]([^()（）\[\]［］]*)[)）\]］]")

#: Forms the generic rule gets wrong, by the printed heading (or 中級 II's bold forms joined by ～).
FORMS: dict[str, tuple[str, ...]] = {
    "お〜ますです": ("お～です", "お～ますです"),
    "〜ことは／が／を": ("ことは", "ことが", "ことを"),
    "いつ／どこ／何／だれ／どんなに〜ても": ("ても", "どんなに～ても"),
    "何人も、何回も、何枚も…": ("何人も", "何回も", "何枚も"),
    "…ように言う／注意する／伝える／頼む": ("ように言う", "ように注意する", "ように伝える", "ように頼む"),
    "〜(さ)せてもらえませんか・〜(さ)せていただけませんか / 〜(さ)せてもらえないでしょうか・〜(さ)せていただけないでしょうか": (
        "させてもらえませんか", "させていただけませんか", "させてもらえないでしょうか", "させていただけないでしょうか"),
    "〜である (である style)": ("である",),
    # The continuative form (`食べ、`, `多く、`): the name Quartet and とびら have too.
    "〜ます、〜ます、… / 〜く、〜く、…": ("連用中止形",),
    "〜(さ)せられる・〜される": ("させられる", "せられる", "される"),
    "あ〜・そ〜": ("あの", "その"),
    "そ〜": ("その",),
    "こ〜": ("この",),
    "〜たところに／で": ("たところに", "たところで"),
    "〜(よ)う (volitional form) とする／しない": ("ようとする", "ようとしない"),
    "〜なくてはならない／いけない・〜なくてもかまわない": ("なくてはならない", "なくてはいけない", "なくてもかまわない"),
    "髪／目／形 (hair / eyes / shape) をしている": ("をしている",),
    "〜ほど〜はない／いない": ("ほど～はない", "ほど～はいない"),
    "〜たら／〜ば、…た": ("たら～た", "ば～た"),
    "…はずが／はない": ("はずがない", "はずはない"),
    "…ことが／もある": ("ことがある", "こともある"),
    "…もの／もんだから": ("ものだから", "もんだから"),
    # 中級 II: the bold forms of the sentence, joined by ～.
    "に(も)わたっ": ("にわたって", "にもわたって"),
    "ほどのものじゃ": ("ほどのものではない", "ほどのものじゃない"),
    "から": ("あまり～から", "あんまり～から"),
    "せざるを得な": ("ざるを得ない",),
    "うる": ("得る", "うる"),
    "もうにも～ない": ("ようにも～ない",),
    "として～ません": ("として～ない",),
    "きった": ("きる",),
    "ってことです": ("ってことだ", "ということだ"),
    "までもありません": ("までもない", "言うまでもない"),
    "ぬかぎり": ("ぬかぎり", "ない限り"),
    "わけにはゆきません": ("わけにはいかない", "わけにはゆかない"),
    "べきです": ("べきだ",),
    "しかなかった": ("しかない",),
    "と言えます": ("と言える",),
    "次第です": ("次第だ",),
    "恐れのある": ("恐れがある", "恐れのある"),
    "なのである": ("のである",),
    "の末": ("末", "の末"),
    "んだって": ("んだって",),
}
#: English glosses the generic rule cannot read from a heading.
MEANINGS = {
    "〜である (である style)": "である style",
    "〜てくる (approach)・〜ていく (withdraw)": "approach / withdraw",
    "髪／目／形 (hair / eyes / shape) をしている": "hair / eyes / shape",
    "〜(よ)う (volitional form) とする／しない": "volitional form",
}
#: 中級 II sentences whose form is not in bold: the form their notes explain.
UNMARKED = {
    "優太:お父さんは優しいよ。お母さんのほうが怖い。": "ったら",
    "ここにあるスーパーの袋の山、何だよ。": "だって",
}
#: Points that are not grammar (a list of counters, a table of demonstratives).
SKIPPED: frozenset[str] = frozenset()


def plain(fragment: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", fragment))


def _is_japanese(line: str) -> bool:
    return bool(_CJK.search(line)) and len(_LATIN_WORDS.findall(line)) < 3


_ENGLISH_WORD = re.compile(r"[A-Za-z]{3,}")


def _inline(text: str) -> str:
    text = text.strip().replace("\\+", "+")
    if len(_ENGLISH_WORD.findall(text)) >= 3:  # English prose: a space around each 「quote」.
        text = re.sub(r"(?<=[A-Za-z,.:;)])「", " 「", re.sub(r"」(?=[A-Za-z(])", "」 ", text))
    text = html.escape(text, quote=False)
    text = _BOLD.sub(lambda m: f"<b>{m.group(1)}</b>", text)
    return _ITALIC.sub(lambda m: f"<i>{m.group(1)}</i>", text)


def _expand_optional(text: str) -> list[str]:
    match = _OPTIONAL.search(text)
    if not match:
        return [text]
    before, after = text[:match.start()], text[match.end():]
    if not _CJK.search(match[1]):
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
    """Lookup forms of a heading: `〜のようだ・〜のような〜` → (`のようだ`, `のような`)."""
    if heading in FORMS:
        return FORMS[heading]
    result: list[str] = []
    for alternative in re.split(r"\s*[・／/]\s*", heading):
        for optional in _expand_optional(alternative):
            form = _form(optional)
            if form and _CJK.search(form) and form not in result:
                result.append(form)
    if not result:
        raise MalformedPayload(f"minna_chukyu: no Japanese form in heading {heading!r}")
    return tuple(result)


def bold_form(sentence: str) -> str:
    """中級 II's form: the bold parts of its sentence, joined by ～ where text separates them."""
    if sentence in UNMARKED:
        return UNMARKED[sentence]
    parts, last = [], None
    for match in _BOLD.finditer(sentence):
        if last is not None and match.start() > last:
            parts.append("～")
        parts.append(match[1])
        last = match.end()
    if not parts:
        raise MalformedPayload(f"minna_chukyu: no bold form in {sentence!r}")
    return "".join(parts)


def _table(rows: list[str]) -> str:
    cells = [[_inline(cell) for cell in row.strip().strip("|").split("|")]
             for row in rows if not _TABLE_RULE.fullmatch(row.strip())]
    head, *body = cells
    return ("<table><thead><tr>" + "".join(f"<th>{cell}</th>" for cell in head) + "</tr></thead><tbody>"
            + "".join("<tr>" + "".join(f"<td>{cell}</td>" for cell in row) + "</tr>" for row in body)
            + "</tbody></table>")


def parse_body(lines: list[str], where: str) -> dict:
    structure: list[str] = []
    blocks: list[str] = []
    examples: list[Example] = []
    rows = [line.strip() for line in lines]
    index = 0
    # The formation: bold lines (or a Form table and its `\+ …` line) before any prose.
    while index < len(rows):
        line = rows[index]
        if not line:
            index += 1
            continue
        if line.startswith("**") and not line.startswith("**Ref") or line.startswith("- **"):
            structure.append(plain(_inline(line.removeprefix("- "))))
        elif _TABLE.match(line) and (structure or rows[index].startswith("| Form")):
            table = []
            while index < len(rows) and _TABLE.match(rows[index]):
                table.append(rows[index])
                index += 1
            body = [r for r in table[1:] if not _TABLE_RULE.fullmatch(r)]
            structure.append(" ／ ".join(" ".join(c.strip() for c in r.strip("|").split("|") if c.strip())
                                        for r in body))
            continue
        elif line.startswith("\\+") or line.startswith("+ "):
            structure.append(line.replace("\\+", "+"))
        else:
            break
        index += 1
    table: list[str] = []
    while index < len(rows):
        line = rows[index]
        index += 1
        if _TABLE.match(line):
            table.append(line)
            continue
        if table:
            blocks.append(_table(table))
            table = []
        if not line or line == "---":
            continue
        example = _EXAMPLE.fullmatch(line)
        if example:
            japanese, english = [], []
            same = _SAME_LINE.fullmatch(example[2])
            if same and _CJK.search(same[1]) and not _CJK.search(same[2]):
                japanese.append(same[1].strip())
                english.append(same[2].strip())
            else:
                japanese.append(example[2].strip())
            while index < len(rows) and rows[index] and not _EXAMPLE.fullmatch(rows[index]) \
                    and rows[index] != "---" and not rows[index].startswith("**"):
                follow = rows[index]
                if _is_japanese(follow) and not english:
                    japanese.append(follow)
                elif not _CJK.search(follow) or english or not _is_japanese(follow):
                    english.append(follow)
                else:
                    break
                index += 1
            examples.append(Example(japanese="\n".join(japanese), english="\n".join(english) or None))
            continue
        blocks.append(f"<div>{_inline(line)}</div>")
    if table:
        blocks.append(_table(table))
    if not examples and not blocks:
        raise MalformedPayload(f"minna_chukyu: no example and no explanation at {where}")
    return {"structure": "　".join(structure) or None, "explanation": "".join(blocks), "examples": tuple(examples)}


def parse_file(name: str, text: str) -> list[GrammarPoint]:
    book = BOOKS[name]
    points: list[GrammarPoint] = []
    lesson: int | None = None
    section = None
    current: dict | None = None

    def close() -> None:
        nonlocal current
        if current is None:
            return
        where = f"{book} L{current['lesson']}-{current['label']}"
        heading = current["heading"]
        if heading in SKIPPED:
            current = None
            return
        body = parse_body(current["lines"], where)
        if current["sentence"] is not None:
            found = forms(bold_form(current["sentence"]))
            sentence = f"<div>{_inline(current['sentence'])}</div>"
            body["explanation"] = sentence + body["explanation"]
            meaning = None
        else:
            gloss = _GLOSS.search(heading) if heading not in MEANINGS else None
            meaning = MEANINGS.get(heading) or (gloss[1] if gloss else None)
            found = forms(heading if heading in FORMS or not gloss else heading[:gloss.start()])
        points.append(GrammarPoint(
            source=MinnaChukyuExtractor.name,
            source_id=f"{'I' if name == FILES[0] else 'II'}-L{current['lesson']}-{current['label']}",
            expression=found[0],
            variants=found[1:],
            meaning=meaning,
            structure=body["structure"],
            explanation=body["explanation"],
            examples=body["examples"],
            provenance={
                "sourceLabel": SOURCE_LABEL,
                "attachOnly": True,
                "book": book,
                "file": name,
                "lesson": current["lesson"],
                "section": current["section"],
                "point": current["label"],
                "printedHeading": current["printed"],
                # 中級 II prints a model sentence, shown in the explanation: the title names the form.
                "sectionTitle": f"{book} L{current['lesson']}-{current['label']} "
                                + ("／".join(found) if current["sentence"] is not None else current["printed"]),
            },
        ))
        current = None

    sub = itertools.count()
    for line in text.splitlines():
        if line.startswith("# "):
            continue
        if line.startswith("## "):
            close()
            match = _LESSON.match(line)
            if not match:
                raise MalformedPayload(f"minna_chukyu: unrecognised section {line!r} in {name}")
            lesson, section, sub = int(match[1]), None, itertools.count(1)
            continue
        if lesson is None:
            continue
        section_match = _SECTION.match(line)
        if section_match:
            close()
            section = section_match[1]
            continue
        numbered = _NUMBERED.match(line) if line.startswith("### ") else None
        subpoint = _SUBPOINT.match(line) if line.startswith("#### ") else None
        sentence = _SENTENCE.match(line) if name == FILES[1] else None
        if line.startswith("#") and not (numbered or subpoint):
            raise MalformedPayload(f"minna_chukyu: unrecognised heading {line!r} in {name}")
        if numbered or subpoint or sentence:
            close()
            if numbered:
                uses = "".join(re.findall(r"\(\d\)", numbered[2]))
                label, heading = numbered[1] + uses, numbered[3]
                printed = f"{numbered[2]}{heading}".strip()
            elif subpoint:
                label, heading, printed = f"{section}-{next(sub)}", subpoint[1], subpoint[1]
            else:
                label, heading, printed = sentence[1], sentence[2], plain(_inline(sentence[2]))
            current = {"lesson": lesson, "section": section, "label": label, "heading": heading,
                       "printed": printed, "sentence": sentence[2] if sentence else None, "lines": []}
            continue
        if current is not None:
            current["lines"].append(line)
    close()
    return points


@register_extractor
class MinnaChukyuExtractor(Extractor):
    name = "minna_chukyu"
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
                   "lessons": len({(p.provenance["book"], p.provenance["lesson"]) for p in points})},
        )


__all__ = ["MinnaChukyuExtractor", "bold_form", "forms", "parse_body", "parse_file", "plain"]
