"""Lay out every 日本語NET grammar post in the order the site prints it.

    python scripts/layout_nihongo_net.py [--check | --partial]

Reads the posts (`nihongo_net_posts.json`, from scripts/acquire_nihongo_net_posts.py) and the
reviewed files beside them in data/layouts: `nihongo_net_es.txt` (Spanish for the explanations),
`nihongo_net_examples_es.txt` (for the examples), `nihongo_net_forms_es.txt` (for how a pattern
attaches), `nihongo_net_titles_es.txt`, `nihongo_net_grammar.txt` (the library entries each post
explains) and `nihongo_net_readings.json` (furigana). Writes src/bugd/source_layouts/nihongo_net.json.

The site says each meaning in Japanese and then in English. The original keeps both; the Spanish
version says it once, and shows the level as the label of the card instead of as a section.
A line without its Spanish, or a post without its grammar, stops the script.
"""

from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from acquire_nihongo_net_posts import is_english as mostly_english  # noqa: E402
from bugd.source_layout import is_series, standard_heading  # noqa: E402
from layout_edewakaru import read_table, with_readings  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "nihongo_net.json"

#: Headings of the site that say what kind of examples or words follow.
HEADINGS = {
    "動詞文": "Con verbos", "い形容詞文": "Con adjetivos en い", "イ形容詞文": "Con adjetivos en い",
    "な形容詞文": "Con adjetivos en な", "ナ形容詞文": "Con adjetivos en な", "名詞文": "Con sustantivos", "形容詞文": "Con adjetivos",
    "置き換えできないケース": "Cuándo no son intercambiables", "導入例": "Ejemplo para presentarla en clase", "板書": "En la pizarra",
    "例文比較": "Comparación de ejemplos", "メモ": "Nota", "ポイント": "Clave", "イメージ": "Imagen",
    "よく使われる語": "Palabras frecuentes", "よく使う言葉": "Palabras frecuentes",
    "よく一緒に使う言葉": "Palabras que suelen acompañarla", "よく一緒に使われる言葉": "Palabras que suelen acompañarla",
    "一緒によく使われる言葉": "Palabras que suelen acompañarla", "一緒に使われる動詞": "Verbos que la acompañan",
    "関連記事": "Artículos relacionados", "変化": "Cambio", "移動": "Movimiento",
}
SIMILAR = ("類似文型", "類字文型", "類似表現", "関連記事")
LEVEL = "JLPT レベル"
#: What a level section says besides the level.
LEVEL_NOTES = {"※N4では意味①のみ扱う。": "Nota: en el N4 solo entra el significado ①."}
#: Titles that leave out what the heading under them says.
TITLES = {"3947": "〜なんて（驚き）"}
ONE_LINK = re.compile(r"\[[^\]]*\]\((?:lesson|entry):[^)]+\)")


def is_english(line: str) -> bool:
    return mostly_english(line) or (not re.search("[\u3040-\u30ff\u3400-\u9fff０-９]", line) and len(re.findall("[A-Za-z]", line)) > 2)


def read_lines(name: str) -> dict[str, list[str]]:
    """`=== 6508 〜かたわら` and the lines under it"""
    found = {}
    for part in re.split(r"^=== ", (DATA / name).read_text(encoding="utf-8"), flags=re.M)[1:]:
        head, *lines = part.rstrip("\n").split("\n")
        found[head.split(" ", 1)[0]] = [line.replace("\\\\", "\n") for line in lines]
    return found


def arranged(blocks: list[dict]) -> list[dict]:
    """The site's blocks, with its links to other posts as references instead of plain lists."""
    out: list[dict] = []
    section = None
    for block in blocks:
        (kind, value), = block.items()
        if kind in ("h", "sub"):
            section = value
        elif kind == "list" and is_series(value):
            if section in SIMILAR and out and ("h" in out[-1] or "sub" in out[-1]):
                out[-1] = {"sub": section}   # the title of the box
            elif section == LEVEL:
                section = "関連記事"
                out.append({"sub": section})
            else:
                block = {"see": value}
        elif kind == "table" and value["head"][0]:   # its first row is one more row
            block = {"table": {"head": [], "rows": [value["head"], *value["rows"]]}}
        out.append(block)
    return points_together(out)


def points_together(blocks: list[dict]) -> list[dict]:
    """Numbered meanings (`① …`) and lines with a dot (`・…`) as one list, though some are sentences and some are not."""
    out: list[dict] = []
    section = None
    numbered = {}
    for block in blocks:
        section = block.get("h", section)
        for item in block.get("sense", []):
            numbered[section] = numbered.get(section) or item[0] in "①②③④"
    section = None
    for block in blocks:
        section = block.get("h", section)
        text = block.get("p", "")
        if text and out and out[-1].get("sense", [""])[-1] in tuple("①②③④"):   # its number is on a line of its own
            out[-1] = {"sense": [*out[-1]["sense"][:-1], f'{out[-1]["sense"][-1]} {text}']}
            continue
        kind = "sense" if section == "意味" and numbered.get(section) and text[:1] in tuple("①②③④") else "list" if text.startswith("・") else None
        if kind and "\n" not in text:
            block = {kind: [text.removeprefix("・").strip()]}
        (kind, value), = block.items()
        if out and kind in ("sense", "list") and kind in out[-1] and not is_series(value) and not is_series(out[-1][kind]):
            out[-1] = {kind: out[-1][kind] + value}
        else:
            out.append(block)
    return out


def heading_in_spanish(text: str, labels: dict[str, str]) -> str | None:
    """The Spanish of a heading that the site repeats; None for one of its own."""
    if text == "対比":   # a meaning of は, not the section of くらべてわかる that compares patterns
        return None
    if name := standard_heading(text):
        return name.replace("１", "1").replace("２", "2")
    number, name = re.fullmatch(r"(\d\. )?(.*)", text).groups()
    if name in HEADINGS:
        return (number or "") + HEADINGS[name]
    if pattern := re.match("文型([１-３]?)：(.*)", text):
        return (f"Estructura {int(pattern[1])}: " if pattern[1] else "") + title_in_spanish(pattern[2], labels)
    return None


def repeats_title(heading: str, title: str) -> bool:
    """Whether `文型：〜ことだ` at the top of 〜ことだ（助言・忠告） only says the title again."""
    def squeeze(text: str) -> str:
        return re.sub(r"[\s〜～…・、。]", "", text)
    pattern = re.sub("（[^（）]*）|\\([^()]*\\)", "", heading.removeprefix("文型："))
    names = squeeze(title) + "/" + squeeze(re.sub("（[^（）]*）", "", title))
    return heading.startswith("文型：") and all(squeeze(part) in names for part in pattern.split("/"))


def title_in_spanish(title: str, labels: dict[str, str]) -> str:
    title = title.replace("<伝聞・結論>", "（伝聞・結論）")
    title = title.replace("（自動詞）", "Verbo intransitivo + ").replace("移動V", "Verbo de movimiento + ").replace("（形容詞）", "Adjetivo + ")
    title = title.replace("（疑問詞）", "Palabra interrogativa + ").replace("（目的）に行く / 来る / 帰る", "に行く / 来る / 帰る（目的）").replace("数量", "Cantidad").replace("連用中止", "連用中止 (forma para enlazar frases)")
    return re.sub(r"\s*（([^（）]+)）", lambda m: f" ({labels[m[1]]})" if m[1] in labels else m[0], title).strip()


class Post:
    def __init__(self, number: str, post: dict, lines: list[str], examples: list[str], forms: dict[str, str], labels: dict[str, str]):
        self.number, self.post, self.forms, self.labels = number, post, forms, labels
        self.lines, self.examples = iter(lines), iter(examples)
        self.problems: list[str] = []

    def take(self, text: str, source=None) -> str:
        line = next(source or self.lines, None)
        if line is None:
            self.problems.append(f"{self.number}: {text}")
            return text
        return "" if line == "-" else line

    def translated(self, items: list[str]) -> list[str]:
        """The Spanish of these lines; the English ones say the same again."""
        return [spanish.removeprefix("・") for item in items if item.strip() and not is_english(item) and (spanish := self.take(item))]

    def spanish(self, blocks: list[dict]) -> list[dict]:
        out: list[dict] = []
        section = None
        meaning = False   # 意味 says it in Japanese, so 英訳 repeats it
        for number, block in enumerate(blocks):
            (kind, value), = block.items()
            if number == 0 and kind == "h" and repeats_title(value, self.post["title"]):
                continue
            if kind in ("h", "sub"):
                section = value
                if value == LEVEL:   # the card shows it as a badge
                    continue
                out.append({kind: heading_in_spanish(value, self.labels) or self.take(value)})
            elif section == LEVEL and kind == "p":
                notes = [LEVEL_NOTES[line] for line in value.split("\n")[1:]]
                if notes:
                    while "h" in out[-1]:   # 英訳 and the level itself, which the Spanish leaves out
                        out.pop()
                    out += [{"note": note} for note in notes]
            elif section == "英訳" and meaning:
                continue
            elif kind == "p":
                if lines := self.translated(value.split("\n")):
                    out.append({"note" if lines[0].startswith("Nota:") else "p": "\n".join(lines)})
            elif kind in ("sense", "list"):
                if kind == "sense" and section == "意味":
                    meaning = meaning or not all(map(is_english, value))
                items = value if is_series(value) else [
                    item if ONE_LINK.fullmatch(item) else line
                    for item in value for line in ([item] if ONE_LINK.fullmatch(item) else self.translated([item]))]
                if items:
                    out.append({kind: items})
            elif kind == "see":
                out.append(block)
            elif kind == "forms":
                forms = [self.forms[item] for item in value]
                notes = [form for form in forms if form.startswith(("Nota:", "**Nota:"))]
                if len(notes) < len(forms):
                    out.append({kind: [form for form in forms if form not in notes]})
                out += [{"note": note.removeprefix("**").removesuffix("**")} for note in notes]
            elif kind == "examples":
                out.append({kind: [{"ja": item["ja"], "tr": self.take(item["ja"], self.examples if "tr" in item else None)} for item in value]})
                out[-1][kind] = once(out[-1][kind])
            elif kind == "table":
                rows = [[self.take(cell) if cell and not is_english(cell) else cell for cell in row]
                        for row in ([value["head"]] if value["head"] else []) + value["rows"]]
                out.append({kind: {"head": rows[0] if value["head"] else [], "rows": rows[1:] if value["head"] else rows}})
        if left := list(self.lines) + list(self.examples):
            self.problems.append(f"{self.number}: unused {left}")
        return without_empty(out)


def once(examples: list[dict]) -> list[dict]:
    """The examples without the sentences that the site prints twice in one group; a dialogue may repeat a line."""
    kept: list[dict] = []
    for item in examples:
        if "：" in item["ja"] or all(item["ja"] != other["ja"] for other in kept):
            kept.append(item)
    return kept


def without_empty(blocks: list[dict]) -> list[dict]:
    """The blocks without the headings that nothing follows, now that the English and the level are not repeated."""
    kept: list[dict] = []
    for block in reversed(blocks):
        if ("h" in block and (not kept or ("h" in kept[-1] and not re.match("Estructura|.*〜", block["h"])))) or ("sub" in block and (not kept or "h" in kept[-1] or "sub" in kept[-1])):
            continue
        kept.append(block)
    return kept[::-1]


def furigana(text: str, readings: dict[str, str], missing: set[str], *, japanese: bool) -> str:
    """The text with its reviewed readings; what is struck out (`V~~ます~~`) is apart from the words around it."""
    return "~~".join(with_readings(part, readings, missing, whole=japanese and not is_english(text)) for part in text.split("~~"))


def read_blocks(blocks: list[dict], readings: dict[str, str], missing: set[str], *, japanese: bool) -> list[dict]:
    def fix(text: str) -> str:
        return furigana(text, readings, missing, japanese=japanese)
    result = []
    for block in blocks:
        (kind, value), = block.items()
        if kind == "examples":
            value = [{key: furigana(text, readings, missing, japanese=True) if key == "ja" else fix(text) for key, text in item.items()}
                     for item in value]
        elif kind == "table":
            value = {"head": [fix(cell) for cell in value["head"]], "rows": [[fix(cell) for cell in row] for row in value["rows"]]}
        else:
            value = [fix(item) for item in value] if isinstance(value, list) else fix(value)
        result.append({kind: value})
    return result


def build(*, partial: bool = False) -> tuple[dict, set[str]]:
    posts = json.loads((DATA / "nihongo_net_posts.json").read_text(encoding="utf-8"))
    lines, examples = read_lines("nihongo_net_es.txt"), read_lines("nihongo_net_examples_es.txt")
    forms, labels = read_table("nihongo_net_forms_es.txt"), read_table("nihongo_net_titles_es.txt")
    grammar = {post: [form.strip() for form in re.split(r"\s{2,}#", rest)[0].split(",")]
               for post, rest in read_table("nihongo_net_grammar.txt", ":").items()}
    path = DATA / "nihongo_net_readings.json"
    readings = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    position = {post: place for place, post in enumerate((DATA / "nihongo_net_order.txt").read_text(encoding="utf-8").split(), 1)}
    layouts, problems, missing = {}, [], set()
    for number, post in posts.items():
        reader = Post(number, post, lines.get(number, []), examples.get(number, []), forms, labels)
        blocks = arranged(post["blocks"])
        spanish = reader.spanish(blocks)
        problems += reader.problems
        level = next(blocks[n + 1]["p"].split("\n")[0] for n, block in enumerate(blocks) if block.get("h") == LEVEL)
        layouts[f"nihongo_net:post-{number}"] = {
            "number": position[number], "url": post["url"], "grammar": grammar[number], "language": "ja", "level": level,
            "source": {"title": post["title"], "blocks": read_blocks(blocks, readings, missing, japanese=True)},
            "es": {"title": title_in_spanish(TITLES.get(number, post["title"]), labels), "blocks": read_blocks(spanish, readings, missing, japanese=False)},
        }
    if problems and not partial:
        raise SystemExit("Lines without Spanish: " + "\n".join(problems))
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
    print(f"{len(layouts)} posts, {len(missing)} texts without a reading")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
