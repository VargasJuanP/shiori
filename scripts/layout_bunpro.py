"""Write the laid-out Bunpro points the website shows (`src/bugd/source_layouts/bunpro.json`).

    python scripts/layout_bunpro.py            # rebuild the layouts
    python scripts/layout_bunpro.py --check    # fail if the file is not up to date

Inputs, in `data/layouts`:
* `bunpro_points.json.gz`: every point as its page prints it (`scripts/acquire_bunpro_points.py`);
* `bunpro_es.json`: the reviewed Spanish of each point: {"text": {English: Spanish}, "examples": {Japanese: Spanish}};
* `bunpro_terms_es.txt`: the words of the formulas (`Noun = Sustantivo`) and of the details;
* `bunpro_titles_es.txt`: the titles that have English words;
* `bunpro_readings.json`: the reviewed furigana of what Bunpro prints without it;
* `bunpro_grammar.txt`: the grammar points each one is filed under, reviewed.

The original keeps every block where Bunpro prints it. The Spanish says the same things in the
same order; it leaves out the version of the explanation in Japanese, which repeats it.
"""

from __future__ import annotations

import gzip
import json
import pathlib
import re
import sys
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from bugd.source_layout import plain_text, standard_heading  # noqa: E402
from layout_edewakaru import KANJI, as_printed, read_table, with_readings  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "bunpro.json"
LEVELS = {f"JLPT{number}": f"N{number}" for number in range(1, 6)}
RUBY = re.compile(r"\{([^{}|]+)\|([^{}|]+)\}")


#: Readings that some pages paste behind their word (`赤あかい`), and a kanji typed for a kana.
PASTED = [(re.compile(old), new) for old, new in (
    ("年代ねんだい", "{年代|ねんだい}"), ("(?<!年)代だい", "{代|だい}"), ("真ま(?=[っん(])", "{真|ま}"),
    ("平ぴら", "{平|ぴら}"), ("裸ぱだか", "{裸|ぱだか}"), ("赤あかい", "{赤|あか}い"), (r"(?<=っ\*\*)赤か(?!い)", "{赤|か}"),
    ("青あおい", "{青|あお}い"), ("青さお", "{青|さお}"), ("頼たの", "{頼|たの}"), ("命めい", "{命|めい}"),
    ("触さわる", "{触|さわ}る"), ("触ふれる", "{触|ふ}れる"), ("子こ(?![ぁ-ん])", "{子|こ}"), ("二(?=ング|ュ)", "ニ"),
    (r"\{必\|かならず\}ず", "{必|かなら}ず"), (r"\{触\|ふれ\}れ", "{触|ふ}れ"))]


#: Slips of the furigana of the site: word, what it says, what it is.
SLIPS = [row.split() for row in """
仕事 しこと しごと
状況 じょうたい じょうきょう
一段 いっぱん いちだん
場合 ばあ ばあい
友人 ともだち ゆうじん
頑張 かんば がんば
特定 とくねい とくてい
否定形 ていけい ひていけい
不合格 ふごうがく ふごうかく
事情 じょうほう じじょう
文学的 ぶんかくてき ぶんがくてき
文型 ぶんぽう ぶんけい
図々 ずうすう ずうずう
形容詞 いけいようし けいようし
読点 どくてん とうてん
缶詰 かんずめ かんづめ
菓子 おかし かし
度合 どあい どあ
表 さらわ あらわ
示 しめす しめ
取 とり と
起 おこ お
互 おたが たが
忘 わすれ わす
望 のぞま のぞ
結 むすび むす
硬 かたい かた
伴 ともなう ともな
伴 とも ともな
対 つか たい
似 よ に
混 こん こ
使 つかわ つか
使 かた つか
持 い も
返 か かえ
強 べんきょう きょう
""".strip().splitlines()]


def plain(text: str) -> str:
    """What a text says, without how it is written: the key of its Spanish."""
    return re.sub(r"[\W_]", "", plain_text(text))


def split_forms(blocks: list[dict]) -> list[dict]:
    """`Exceptions:` among the formulas is the title of the ones under it."""
    out: list[dict] = []
    for block in blocks:
        if "forms" not in block:
            out.append(block)
            continue
        for line in block["forms"]:
            if re.fullmatch(r"[A-Za-z][^+]*[:：]", plain_text(line)):
                out.append({"sub": line.rstrip(":：").replace("**", "")})
            elif out and "forms" in out[-1]:
                out[-1]["forms"].append(line)
            else:
                out.append({"forms": [line]})
    return out


def furigana(text: str, readings: dict[str, str], missing: set[str]) -> str:
    """The text with Bunpro's own readings and the reviewed ones of the words it leaves without them."""
    given: list[str] = []
    for pattern, new in PASTED:
        text = pattern.sub(new, text)
    for word, slip, reading in SLIPS:
        text = text.replace(f"{{{word}|{slip}}}", f"{{{word}|{reading}}}")

    def keep(match: re.Match) -> str:
        given.append(match[0])
        return chr(0xE100 + len(given) - 1)
    out = with_readings(RUBY.sub(keep, text), readings, missing, whole=False)
    return re.sub("[\ue100-\uefff]", lambda match: given[ord(match[0]) - 0xE100], out)


def read_blocks(blocks: list[dict], readings: dict[str, str], missing: set[str]) -> list[dict]:
    def fix(value):
        if isinstance(value, str):
            return furigana(value, readings, missing) if KANJI.search(value) else value
        return [fix(item) for item in value] if isinstance(value, list) else {key: fix(item) for key, item in value.items()}
    return [fix(block) for block in blocks]


def tidy(text: str) -> str:
    """A translation with Spanish quotation marks and one name for each term of the grammar."""
    text = re.sub(r"(?<![\w'])'((?:[^'\n]|(?<=\w)'(?=\w))+?)'(?![\w'])", r"«\1»", text)
    text = re.sub(r'"([^"\n]+?)"', r"«\1»", text)
    text = re.sub(r"‘([^‘’\n]+)’", r"«\1»", text)
    for english, spanish in {"Adjective +": "Adjetivo +", "Noun +": "Sustantivo +", "Verb +": "Verbo +", "Verb［": "Verbo［",
                             "Verb[": "Verbo[", "[volitional]": "［volitivo］", "［volitiva］": "［volitivo］",
                             "(Negative-Past)": "(negativo de pasado)", "(Past)": "(pasado)", "(on top of that)": "(además de eso)"}.items():
        text = text.replace(english, spanish)
    text = re.sub(r"(?<=[ぁ-ん]) or (?=[ぁ-ん])", " o ", text)
    text = re.sub(r"([いなうる])-([Vv]erbos?|[Aa]djetivos?)\b", r"\2 en \1", text)
    text = re.sub(r"\b([Vv]erbos?|[Aa]djetivos?)[- ]([いなうる])(?![ぁ-んァ-ヶー])", r"\1 en \2", text)

    def small(match: re.Match) -> str:
        before = text[:match.start()].rstrip(" *(«¿¡")
        return match[0] if not before or before[-1] in ".!?\n" else match[0].lower()
    return re.sub(r"\b(?:Verbos?|Adjetivos?) en (?=[いなうる])", small, text)


def once(meaning: str) -> str:
    """A list of meanings without the ones that are the same in Spanish (`Isn't, Is not`)."""
    if "(" in meaning:
        return meaning
    parts = re.split(r", ", meaning)
    return ", ".join(part for n, part in enumerate(parts) if part.lower() not in [other.lower() for other in parts[:n]])


class Spanish:
    def __init__(self, number: str, texts: dict, terms: dict[str, str], titles: dict[str, str]):
        self.number, self.texts, self.terms, self.titles = number, texts, terms, titles
        self.problems: list[str] = []

    def said(self, text: str) -> str:
        spanish = self.texts["text"].get(plain(text))
        if spanish is None:
            if not re.search("[A-Za-z]{2}", plain_text(text)):
                return text
            self.problems.append(f"{self.number}: {text}")
            return text
        return tidy(spanish)

    def formula(self, text: str) -> str:
        """`［い］Adjective + **から**` in Spanish; its Japanese and its marks stay."""
        if "\n" in text:
            return "\n".join(map(self.formula, text.split("\n")))
        if text in self.terms:
            return self.terms[text]
        text = re.sub(r"［([いな])］Adjectives?", r"Adjetivo en \1", text)
        text = re.sub(r"(［[^［］]+］)Verb", r"Verbo\1", text)
        text = re.sub(r"[A-Za-z][A-Za-z'’\-]*(?:[ /][A-Za-z][A-Za-z'’\-]*)*", lambda match: self.term(match[0]), text)
        return text

    def term(self, text: str) -> str:
        if text in self.terms:
            return self.terms[text]
        if re.fullmatch("[A-Z]|Adjetivo en|Verbo", text):
            return text
        self.problems.append(f"{self.number}: term {text}")
        return text

    def blocks(self, blocks: list[dict]) -> list[dict]:
        out: list[dict] = [{"h": "Significado"}]
        section = None
        for block in blocks:
            (kind, value), = block.items()
            if kind in ("h", "sub"):
                section = value if kind == "h" else section
                out.append({kind: standard_heading(value) or self.formula(value)})
            elif kind == "sense" or kind == "p":
                out.append({kind: self.said(value)} if kind == "p" else {kind: [once(self.said(item)) for item in value]})
            elif kind == "forms" or (kind == "note" and re.match(r"[¹²³⁴⁵⁶⁷⁸⁹]|\(\\\*", value)):
                out.append({kind: [self.formula(item) for item in value] if kind == "forms" else self.formula(value)})
            elif kind == "note":
                out.append({kind: self.said(value)})
            elif kind == "table":
                rows = [[self.term(name), " — ".join(self.term(part) if re.search("[A-Za-z]", part) else part for part in cell.split(" — "))]
                        for name, cell in value["rows"]]
                out.append({kind: {"head": [], "rows": rows}})
            elif kind == "list":
                items = []
                for item in value:
                    head, _, body = item.partition("\n")
                    link, meaning = re.fullmatch(r"(\*\*\[.*?\]\(lesson:\d+\)\*\*): ?(.*)", head).groups()
                    target = re.search(r"lesson:(\d+)", link)[1]
                    if target in self.titles:
                        link = f"**[{self.titles[target].replace('[', '［').replace(']', '］')}](lesson:{target})**"
                    items.append(f"{link}: {once(self.said(meaning))}" + (f"\n{self.said(body)}" if body else ""))
                out.append({kind: items})
            elif kind == "examples":
                items = []
                for item in value:
                    spanish = self.texts["examples"].get(plain(item["ja"])) if "tr" in item else None
                    if "tr" in item and spanish is None:
                        self.problems.append(f"{self.number}: {item['ja']}")
                    items.append({"ja": item["ja"].replace("(Unnatural Japanese, due to the lady being a stranger)",
                                                           "(Japonés poco natural, porque la señora es una desconocida)"), **({"tr": tidy(spanish or item["tr"])} if "tr" in item else {})})
                out.append({kind: items})
        return out


def build(*, partial: bool = False) -> tuple[dict, set[str]]:
    points = json.loads(gzip.decompress((DATA / "bunpro_points.json.gz").read_bytes()))
    texts = json.loads((DATA / "bunpro_es.json").read_text(encoding="utf-8"))
    terms, titles = read_table("bunpro_terms_es.txt"), read_table("bunpro_titles_es.txt")
    path = DATA / "bunpro_grammar.txt"
    grammar = {number: [form.strip() for form in re.split(r"\s{2,}#", rest)[0].split(" | ")]
               for number, rest in read_table("bunpro_grammar.txt", ":").items()} if path.is_file() or not partial else {}
    path = DATA / "bunpro_readings.json"
    readings = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    layouts, problems, missing = {}, [], set()
    for number, point in points.items():
        # A title such as `Verb[て] + B` would end its own link.
        blocks = [{"list": [re.sub(r"(?<=\*\*\[).*?(?=\]\(lesson:)", lambda title: title[0].replace("[", "［").replace("]", "］"), item)
                            for item in block["list"]]} if "list" in block else block for block in split_forms(point["blocks"])]
        reader = Spanish(number, texts.get(number, {"text": {}, "examples": {}}), terms, titles)
        spanish = reader.blocks(blocks)
        japanese = point.get("japanese", [])
        # `316:上`: the reading of a word in one point only
        local = {**readings, **{key.split(":", 1)[1]: value for key, value in readings.items() if key.startswith(f"{number}:")}}
        original = [*blocks, *([{"h": "説明"}, *japanese] if japanese else [])]
        title = titles.get(number, point["title"])
        problems += reader.problems
        printed, translated = read_blocks(original, local, missing), read_blocks(spanish, local, missing)
        # The Spanish has one more title, `Significado`, and leaves out the Japanese explanation.
        translated = [translated[0], *as_printed(translated[1:], printed[:len(translated) - 1])]
        layouts[f"bunpro:post-{number}"] = {
            "number": int(number), "url": "https://bunpro.jp/grammar_points/" + urllib.parse.quote(point["slug"]),
            "grammar": grammar.get(number, [point["title"]]), "language": "en",
            **({"level": LEVELS[point["level"]]} if point["level"] in LEVELS else {}),
            "source": {"title": point["title"], "blocks": printed},
            "es": {"title": title, "blocks": translated},
        }
    if problems and not partial:
        raise SystemExit(f"{len(problems)} lines without Spanish:\n" + "\n".join(problems[:60]))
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
    print(f"{len(layouts)} points, {len(missing)} texts without a reading")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
