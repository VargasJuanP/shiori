"""Write the laid-out 毎日のんびり日本語教師 pages the website shows (`src/bugd/source_layouts/nihongo_no_sensei.json`).

    python scripts/layout_nihongo_no_sensei.py            # rebuild the layouts
    python scripts/layout_nihongo_no_sensei.py --check    # fail if the file is not up to date

Inputs: the pages of the site (`scripts/read_nihongo_no_sensei.py`) and, in `data/layouts`:
* `nihongo_no_sensei_meanings.json`: the 意味 the page gives in Chinese, in Japanese and in Spanish;
* `nihongo_no_sensei_zh.txt`: the other things it says only in Chinese, in Japanese;
* `nihongo_no_sensei_es.json`: the reviewed Spanish of each page: {Japanese: Spanish}; `""` holds what several pages share;
* `nihongo_no_sensei_terms_es.txt`: the words of the 接続;
* `nihongo_no_sensei_readings.json`: the reviewed furigana;
* `nihongo_no_sensei_order.txt`: the pages in the order of the site's index (`scripts/acquire_index_order.py`), without the one it no longer has;
* `nihongo_no_sensei_grammar.txt`: the grammar points each page is filed under, reviewed.

The original keeps every line where the page prints it, without its Chinese: what repeats the
Japanese is left out, and what says something else is put in Japanese. The Spanish says the
same things in the same order.
"""

from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from bugd.source_layout import is_series, plain_text, standard_heading  # noqa: E402
from layout_edewakaru import KANJI, as_printed, read_table, with_readings  # noqa: E402
from read_nihongo_no_sensei import KANA, read  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "nihongo_no_sensei.json"
JAPANESE = "\u3040-\u30ff\u3400-\u9fff々〆〇ー"
NUMBER = re.compile(r"^(（[\s0-9０-９]+[）)]|[①-⑨]|(?:（例）)?[〇○◯×✕✖])[　 ]*")


LEVEL = re.compile(r"【Ｎ.文法】")
NOTHING = "特になし"
#: A word with its reading after it: `術（すべ）`, but not `以上（は）` or `言う（ところの）`.
GIVEN = re.compile(r"[㐀-鿿々]+[ぁ-ん]*(?=\*{0,2}（(?!(?:[にはでのやもとて]|して|として|では|ごちそうばかり|べき.*|ところの|そんなこと.*|きっかけ.*|ない|ようやく|どうしようもない)）)[ぁ-んァ-ヶー]+）)")


#: What repeats in Chinese the 意味 above it, and the name of a link to another site.
LEFT_OUT = {("30438", "趁着"), ("30438", "利用"), ("30438", "凭借"), ("30438", "以…借口做某事"), ("36675", "黙活 – Wikipedia")}


def load(name: str) -> dict:
    path = DATA / name
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}


def chinese() -> list[tuple[str, str]]:
    rows = (line.rstrip("\n") for line in (DATA / "nihongo_no_sensei_zh.txt").open(encoding="utf-8"))
    return [(row.partition(" =")[0], row.partition(" =")[2].strip()) for row in rows if row and row[0] != "#"]


def key(text: str) -> str:
    """What a text says, without how it is written: the key of its Spanish."""
    return re.sub(r"[\s*]", "", NUMBER.sub("", plain_text(text)) if len(plain_text(text)) > 12 else plain_text(text))


def only_chinese(line: str) -> bool:
    return not KANA.search(line) or "…" in line and bool(re.search("[\u4e00-\u9fff]…|…[\u4e00-\u9fff]", line)) or bool(re.search("应该|作为|不可或缺", line))


def japanese(number: str, page: dict, meanings: dict, table: list[tuple[str, str]]) -> list[dict]:
    """The blocks of a page without Chinese."""
    given = iter(meanings.get(number, []))

    def fix(value):
        if isinstance(value, dict):
            return {name: item if name == "lesson" else fix(item) for name, item in value.items()}
        if isinstance(value, list):
            return [fix(item) for item in value]
        for old, new in table:
            value = value.replace(old, new)
        return value.strip()
    out: list[dict] = []
    for block in page["blocks"]:
        (kind, value), = block.items()
        if kind == "sense":
            if value in (["-"], ["－"]):
                out.pop()   # an empty 意味
                continue
            chinese_too = any(map(only_chinese, value))
            pair = next(given, {"ja": value, "es": value}) if chinese_too else {"ja": value}
            out.append({"sense": pair["ja"] if chinese_too else fix(value), **({"es": numbered(pair)} if chinese_too else {})})
        elif kind == "series":
            title, items = value["title"], value["items"]
            if title:
                out.append({"sub": title})
            columns = [name for name in ("meaning", "example") if any(name in item for item in items)]
            head = ["文法", *({"meaning": "特徴" if title == "理由、原因の文法" else "意味", "example": "例文"}[name] for name in columns)]
            rows = []
            for item in items:
                if "group" in item:
                    rows.append([f'**{item["group"]}**', *[""] * len(columns)])
                    continue
                name = LEVEL.sub("", item["name"]).replace("[", "［").replace("]", "］")
                target = item.get("lesson")
                name = f"**{name}**" if target == number else f"[{name}](lesson:{target})" if target else name
                level = item.get("level", "N0")
                rows.append([name + (f" {level}" if level != "N0" else ""), *(item.get(column, "") for column in columns)])
            if columns:
                out.append({"table": {"head": head, "rows": fix(rows)}})
                continue
            out.append({"list": [f'## {item["group"]}' if "group" in item else name for item, (name,) in zip(items, rows)]})
        elif kind == "forms" and value == ["－"]:
            out.pop()
        elif kind == "p" and (value in ("（）", "…") or not fix(value)) or kind == "p" and re.match("（(如果你|这部漫画)", value):
            continue
        elif kind == "p" and (value.isprintable() and not re.search(f"[{JAPANESE}]", value) and re.search("[a-z]{2} [a-z]", value) or (number, value) in LEFT_OUT):
            continue   # the English of an example
        elif kind == "list":   # the page itself among its related ones has no link
            out.append({kind: [re.sub(rf"^\[(.*)\]\(lesson:{number}\)", r"**\1**", item) for item in fix(value)]})
        elif kind in ("h", "sub"):
            out.append({kind: fix(value).replace("**", "")})
        else:
            out.append({kind: fix(value)})
    # a heading with nothing under it
    out = [block for n, block in enumerate(out) if "h" not in block or n + 1 < len(out) and "h" not in out[n + 1]]
    out = [linked(block, page["links"], number) for block in out]
    listed: list[dict] = []
    for block in out:   # lines that start with ・ are a list
        if not block.get("p", "").startswith("・"):
            listed.append(block)
        elif "list" in (listed[-1] if listed else {}):
            listed[-1]["list"].append(block["p"][1:].strip())
        else:
            listed.append({"list": [block["p"][1:].strip()]})
    if any("](lesson:" in item for block in listed for item in block.get("list", [])):
        for block in listed:
            if "list" in block:   # the page itself among its related ones
                block["list"] = [re.sub(f"^{re.escape(page['title'])}(?=$|（)", r"**\g<0>**", item) for item in block["list"]]
    return listed


def linked(block: dict, links: list[list[str]], number: str) -> dict:
    """An explanation with the links the page has in it."""
    text = block.get("p", "")
    for name, target in links:
        name = LEVEL.sub("", name)
        if text and target != number and len(name) > 1 and f"[{name}]" not in text:
            text = re.sub(rf"(?<!\[)(?:{re.escape(name)})(?![ぁ-ん]|[^\[\]]*\])", lambda found: f"[{found[0]}](lesson:{target})", text, count=1)
    return {**block, "p": text} if text else block


def numbered(pair: dict) -> list[str]:
    """The Spanish meanings with the ①, ②… of the Japanese ones."""
    out = []
    for japanese, spanish in zip(pair["ja"], pair["es"], strict=True):
        mark = re.match("[①-⑨]?", japanese)[0]
        out.append(mark + re.sub("^[①-⑨] *", "", tidy(spanish)))
    return out


def tidy(text: str) -> str:
    """A translation with the marks of a Spanish text: `「～から」` as ～から, `Ｎ４` as N4."""
    text = re.sub(rf"「([{JAPANESE}～〜／、。！？・（）＋…*]+)」", r"\1", text)
    text = re.sub(r"「([^「」]*)」", r"«\1»", text)
    text = re.sub(rf"(?<![{JAPANESE}])[０-９Ａ-Ｚａ-ｚ]+(?![{JAPANESE}])", lambda found: found[0].translate({n: n - 0xFEE0 for n in range(0xFF10, 0xFF5B)}), text)
    text = re.sub(rf"（([^（）]*[A-Za-zÀ-ÿ0-9][^（）]*)）", r"(\1)", text)
    text = re.sub(r"(?<=[A-Za-zÀ-ÿ])\(", " (", text)
    text = re.sub(r"\)(?=[A-Za-zÀ-ÿ])", ") ", text)
    text = re.sub(r"\b([Aa])djetivo(s?)-([いな])", r"\1djetivo\2 en \3", text)
    text = re.sub(r"(?<=[a-záéíóúñ,.;:] )(Sustantivo|Verbo|Adjetivo)(s?)\b", lambda found: found[0].lower(), text)
    return re.sub(r"[ 　]+", " ", text).strip()


#: Titles that several pages have, with one name.
HEADINGS = {
    "動作の並立シリーズ": "Serie sobre acciones paralelas", "似ていて紛らわしい文法": "Gramática parecida y fácil de confundir",
    "似ている文法の比較": "Comparación de gramática similar", "①伝聞": "①Información de oídas", "①比喩": "①Metáfora",
    "物の移動": "Traslado de objetos", "行為の方向": "Dirección de la acción",
    "ヴォイス系": "Expresiones de voz", "原因・理由": "Causa y motivo",
    "①読み直す": "①読み直す — Releer", "②読み返す": "②読み返す — Volver a leer",
    "前件と後件が連動して変化する文法": "Gramática en la que la primera y la segunda cláusula cambian de forma vinculada",
}


def with_links(spanish: str, japanese: str) -> str:
    """A translation with the links of its Japanese, the longest name first."""
    for name, target in sorted(re.findall(r"\[([^\]]+)\]\(lesson:(\d+)\)", japanese), key=lambda link: -len(link[0])):
        if f"[{name}]" not in spanish:
            spanish = re.sub(rf"(?<!\[){re.escape(name)}(?![^\[\]]*\]\()", lambda _: f"[{name}](lesson:{target})", spanish, count=1)
        base = re.sub("（[^（）]*）$", "", name)   # `～れる（尊敬）` as `～れる (honorífico)`
        if f"(lesson:{target})" not in spanish and len(base) > 2:
            spanish = re.sub(rf"(?<!\[){re.escape(base)}(?![^\[\]]*\]\()", lambda _: f"[{base}](lesson:{target})", spanish, count=1)
    # `«【N１文法】[～ぶる](…)»`: the link says it all.
    spanish = re.sub(r"«?【[NＮ].文法】(\[[^\]]+\]\(lesson:\d+\))(?:»)?", r"\1", spanish)
    return re.sub(r"(\(lesson:\d+\))\((?!lesson)", r"\1 (", spanish)


class Spanish:
    def __init__(self, number: str, texts: dict, shared: dict, terms: dict[str, str]) -> None:
        self.number, self.texts, self.shared, self.terms = number, texts, shared, terms
        self.problems: list[tuple[str, str, str]] = []

    def said(self, text: str, kind: str = "p") -> str:
        """`text` in Spanish; one without words to translate stays as it is."""
        found = self.texts.get(key(text), self.shared.get(key(text)))
        if found is None:
            self.problems.append((self.number, kind, text))
            return text
        spanish = tidy(found)
        mark = re.match("[①-⑨]|[〇○◯×✕✖](?=[　 ])", text) if kind != "examples" else None
        return f"{mark[0]}{'' if mark[0] in '①②③④⑤⑥⑦⑧⑨' else ' '}{spanish.removeprefix(mark[0]).strip()}" if mark else spanish

    def formula(self, text: str) -> str:
        """`名詞＋の＋ため` as `Sustantivo + の + ため`."""
        for old, new in [*FORMULAS.get(text, []), *PHRASES]:
            text = text.replace(old, new)
        parts = re.split(r"(＋|→|[（）／・、：　]|^[①-⑨]|\[|\]| [はをにから]+ |～(?=動))", text)
        out = "".join({"＋": " + ", "→": " → ", "／": " / ", "　": " ", "（": " (", "）": ")", "[": "[", "]": "]"}.get(part, self.terms.get(part.strip(), part)) for part in parts)
        out = re.sub(r" +", " ", out).strip()
        out = re.sub(r"(?<=\+ )([A-Z])(?=[a-zá-ú])", lambda found: found[1].lower(), out)
        out = re.sub(rf"(?:(?<!\+) )?\(([{JAPANESE}～ /]+)\)", lambda found: f"（{found[1]}）", out)
        out = re.sub(r"(?<=[a-z])[、・](?=[A-Za-z])", " o ", out)
        out = re.sub(r"(?<=[a-z] [o/] )[A-Z](?=[a-z])", lambda found: found[0].lower(), out)
        out = re.sub(r"(?<=[a-z])：", ": ", out).replace("( + ", "(+ ").replace("/（", "/ （")
        return re.sub(r"(?<=[^ ] \()[A-Z](?=[a-z])", lambda found: found[0].lower(), out)

    def row(self, row: list[str], *, named: bool) -> list[str]:
        """A row in Spanish; the first cell of a list of grammar points is a name, or the group of the ones below."""
        kept = named and any(row[1:]) or named and "～" in row[0]
        return [cell if not cell or kept and n == 0 else self.said(cell, "table") for n, cell in enumerate(row)]

    def item(self, item: str) -> str:
        """An item of a list: a name, or a name with something said about it."""
        if key("・" + item) in self.texts:
            spanish = with_links(self.said("・" + item).removeprefix("・").strip(), item)
            name = re.match(r"\*\*(.+?)\*\*", item)
            if name and not spanish.startswith(name[1]):   # `～れる（尊敬）` as `～れる (honorífico)`
                name = re.match(r"\*\*(.+?)(?=（[^（）]*）\*\*)", item)
            return re.sub(f"^{re.escape(name[1])}", f"**{name[1]}** ", spanish).replace("**  ", "** ").strip() if name else spanish
        if item.startswith("## "):
            return f"## {HEADINGS[item[3:]]}"
        return item if item.startswith("[") or "：" not in item else self.said(item, "list")

    def blocks(self, blocks: list[dict]) -> list[dict]:
        out: list[dict] = []
        for block in blocks:
            kind, value = next(iter(block.items()))
            if kind in ("h", "sub"):
                title = standard_heading(value) or HEADINGS.get(value) or re.sub(rf"^(?:La serie|Serie)(?: de)? (?=[{JAPANESE}～])", "Serie de ", self.said(value, kind))
                title = re.sub(r"^Uso ([①-⑨])\s*:?\s*(\S)", lambda found: f"Uso {found[1]}: {found[2].upper()}", title)
                if (count := re.match("（([０-９])）", value)) and not title.startswith("("):
                    title = f"({int(count[1])}) {title}"
                out.append({kind: re.sub("humilde Ⅰ(?: y |・)Ⅱ", "humilde I y II", title.replace("**", "").replace("Uso 2: f", "Uso ②: F"))})
            elif kind == "p":
                if value == NOTHING:
                    out.pop()
                elif name := re.fullmatch(r"（(.*) 様）", value):
                    out.append({"p": f"(Ejemplos de {name[1]})"})
                else:
                    out.append({"p": with_links(self.said(value), value)})
            elif kind == "sense":
                out.append({kind: block["es"] if "es" in block else [self.said(item, kind) for item in value]})
            elif kind == "forms":
                out.append({kind: [self.formula(item) for item in value]})
            elif kind == "list":
                out.append({kind: [self.item(item) for item in value]})
            elif kind == "table":
                out.append({kind: {"head": [self.said(cell, "table") if cell else "" for cell in value["head"]],
                                   "rows": [self.row(row, named=value["head"][:1] == ["文法"]) for row in value["rows"]]}})
            elif kind == "examples":
                out.append({kind: [{"ja": item["ja"], "tr": self.said(item["ja"], "examples")} for item in value]})
        return out


#: 接続 whose words are not between marks.
FORMULAS: dict[str, list[tuple[str, str]]] = {
    "名詞Ａ＋に名詞Ａ＋を重ねて": [("に名詞", "に＋名詞")], "会話文＋だの会話文＋だの（と）": [("だの会話文", "だの＋会話文")],
}
#: What the 接続 say in whole phrases.
PHRASES = [
    ("［相手に負担を与えそうな状態・行為］", "［estado o acción que puede suponer una carga para la otra persona］"),
    ("［謝罪表現］", "［expresión de disculpa］"), ("例えば、", "Por ejemplo, "),
]
#: What a title says besides its forms; `（難くない）` is only their kanji.
TITLE_NOTES = {
    "原因": "causa", "称賛": "elogio", "願望": "deseo", "推測／懸念": "suposición o temor", "自発態": "espontaneidad", "尊敬": "respeto",
    "使役受身／使役受動態": "causativa pasiva", "使役態": "causativa", "受身／受動態": "pasiva", "可能態": "potencial",
}


TITLE_NOTES |= {
    "目的": "finalidad", "賭博": "apuesta", "数量": "cantidad", "逆接・対比・意外・遺憾": "contraste, sorpresa o pesar", "肯定": "afirmación",
    "逆接": "contraste", "推量・意志": "suposición o voluntad", "意志": "voluntad", "侮辱・謙遜": "insulto o modestia", "序数": "número ordinal",
    "～に値する": "merecer ～", "判断": "juicio", "規則": "norma", "禁止／アドバイス": "prohibición o consejo", "大きさ": "tamaño",
    "程度が大きい": "grado alto", "強調": "énfasis", "架空の設定": "situación fingida", "前置き": "preámbulo", "私が思うに": "en mi opinión",
    "有名": "famoso", "強い主張": "afirmación enérgica", "とても": "muy",
}


def title_in_spanish(title: str) -> str:
    return re.sub("（([^（）]+)）$", lambda note: f" ({TITLE_NOTES[note[1]]})" if note[1] in TITLE_NOTES else note[0], title)


def read_blocks(blocks: list[dict], readings: dict[str, str], missing: set[str], *, whole: bool) -> list[dict]:
    """The blocks with furigana, also in the names of the links."""
    def fix(value, whole: bool = whole):
        if isinstance(value, dict):
            return {name: fix(item, whole or name == "ja") for name, item in value.items()}
        if isinstance(value, list):
            return [fix(item, whole) for item in value]
        if not KANJI.search(value):
            return value
        if value.startswith("## "):   # a group of a series
            return "## " + fix(value[3:], whole)
        value = with_readings(value, readings, missing, whole=whole, given=GIVEN)
        return re.sub(r"\[([^\]]*)\](?=\()", lambda label: f"[{with_readings(label[1], readings, missing, whole=True, given=GIVEN)}]", value)
    return [fix(block) for block in blocks]


def with_levels(blocks: list[dict], levels: dict[str, str], level: str) -> list[dict]:
    """The series with the level of each page, which most of them print before its name: `【Ｎ４文法】～もらう`."""
    def item(text: str) -> str:
        named = re.match(r"\[[^\]]*\]\(lesson:(\d+)\)|\*\*[^*]+\*\*", text)
        found = (levels[named[1]] if named[1] else level) if named else "N0"
        return text if found == "N0" or re.search(r" N\d$", text) else f"{named[0]} {found}{text[named.end():]}"
    return [{"list": [item(text) for text in block["list"]]} if is_series(block.get("list", [])) else block for block in blocks]


def build(*, partial: bool = False) -> tuple[dict, set[str]]:
    pages, table = read(), chinese()
    texts, meanings, readings = (load(f"nihongo_no_sensei_{name}.json") for name in ("es", "meanings", "readings"))
    terms = read_table("nihongo_no_sensei_terms_es.txt")
    grammar = {number: [form.strip() for form in re.split(r"\s{2,}#", rest)[0].split(" | ")]
               for number, rest in read_table("nihongo_no_sensei_grammar.txt", ":").items()}
    position = {page: place for place, page in enumerate((DATA / "nihongo_no_sensei_order.txt").read_text(encoding="utf-8").split(), 1)}
    levels = {number: page["level"] for number, page in pages.items()}
    layouts, problems, missing = {}, [], set()
    for number, page in pages.items():
        blocks = japanese(number, page, meanings, table)
        reader = Spanish(number, texts.get(number, {}), texts.get("", {}), terms)
        spanish = reader.blocks(blocks)
        problems += reader.problems
        # `4097:上`: the reading of a word in one page only
        local = {**readings, **{word.split(":", 1)[1]: value for word, value in readings.items() if word.startswith(f"{number}:")}}
        original = [{kind: value for kind, value in block.items() if kind != "es"} for block in blocks]
        printed, translated = read_blocks(original, local, missing, whole=True), read_blocks(spanish, local, missing, whole=False)
        # The Spanish leaves out the 備考 that only say 特になし.
        same = [block for n, block in enumerate(printed) if original[n].get("p") != NOTHING and original[min(n + 1, len(original) - 1)].get("p") != NOTHING]
        assert len(same) == len(translated), number
        translated = as_printed(translated, same)
        printed, translated = (with_levels(blocks, levels, page["level"]) for blocks in (printed, translated))
        layouts[f"nihongo_no_sensei:post-{number}"] = {
            "number": position.get(number, len(position) + 1), "url": page["url"], "grammar": grammar[number], "language": "ja",
            **({"level": page["level"]} if page["level"] != "N0" else {}),
            "source": {"title": page["title"], "blocks": printed},
            "es": {"title": title_in_spanish(page["title"]), "blocks": translated},
        }
    if problems and not partial:
        raise SystemExit(f"{len(problems)} lines without Spanish:\n" + "\n".join(map(str, problems[:60])))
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
    print(f"{len(layouts)} pages, {len(missing)} texts without a reading")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
