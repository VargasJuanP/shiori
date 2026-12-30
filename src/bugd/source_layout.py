"""Explanations laid out in the order their source prints them.

The extractors store a record's examples apart from its text, so the page used to print
them after it. `source_layouts.json` (Yokubi, `scripts/layout_yokubi.py`) and the files in
`source_layouts/` (絵でわかる日本語, `scripts/layout_edewakaru.py`; 日本語NET,
`scripts/layout_nihongo_net.py`; Bunpro, `scripts/layout_bunpro.py`; 毎日のんびり日本語教師,
`scripts/layout_nihongo_no_sensei.py`; IMABI, `scripts/layout_imabi.py`; AIUEO,
`scripts/layout_aiueo.py`; Quartet, とびら and みんなの日本語, `scripts/layout_books.py`; DOJG,
`scripts/layout_dojg.py`; All About Particles, `scripts/layout_all_about_particles.py`; 日本語の森,
`scripts/layout_nihongo_no_mori.py`; 新完全マスター, `scripts/layout_shin_kanzen.py`; TRY!,
`scripts/layout_try_jlpt.py`; 日本語総まとめ, `scripts/layout_sou_matome.py`; GENKI, `scripts/layout_genki.py`;
日本語文型辞典, `scripts/layout_hjgp.py`; どんなときどう使う, `scripts/layout_donna_toki.py`; くらべてわかる,
`scripts/layout_kurabete.py`, `scripts/layout_kurabete_joshi.py`; Tae Kim's guide, `scripts/layout_tae_kim.py`;
Tobira: Beginning Japanese, `scripts/layout_tobira_beginning.py`) hold, for
the lessons or posts they cover, the source's own sequence of blocks:

* `source`: the original text, block by block, with nothing moved or reworded (furigana
  is the only addition);
* `es`: the Spanish version. It says the same things in the same order, but may split
  paragraphs, add headings and set forms in a table to make them easier to read;
* `grammar`: the library entries the lesson explains, reviewed. The site shows the lesson
  as one explanation on each of them (`one_card_per_lesson`). An entry too simple to have a
  grammar point (a greeting, a reading strategy) has none: it gets a page of its own, which
  the source's list opens and the library does not count.

A block is one of
  {"p": text}  {"h": heading}  {"list": [text, …]}  {"note": text}
  {"examples": [{"ja": text, "tr": translation, "tag": register, "n": number, "parts": parts}, …]}
     words listed under one number, (a) 始まる · やめる…, are a group; `group` on its first word says what they share
  {"sub": secondary heading}  {"forms": [how it attaches, …]}  {"sense": [meaning, …]}
  {"see": [link, …]}, also a key of an example: other posts that the source embeds there
  {"table": {"head": [cell, …], "rows": [[cell, …], …]}}
  {"figure": number}, a picture of the version's `figures` ([{"path", "figure", "alt", "caption"}, …])
The `parts` of a sentence are its pieces with the name the source gives each: [[label, text], …], where a
piece may have pieces of its own ([label, [[label, text], …]]). Together they read as the sentence.
Text may hold **bold**, *italics*, __underline__, ==double underline==, ::dotted underline::, ~~struck out~~, links (`[lesson 5](lesson:5)`, `[たばかり](entry:たばかり)`) and
furigana written {漢字|かんじ}; ^{superscript}, _{subscript}, the mark of a footnote ^[1] and a picture of
the source with its width, `![40](https://…)`. `\\*`, `\\_` and `\\~` are those characters.
"""

from __future__ import annotations

from collections.abc import Callable
import functools
import html
import json
import pathlib
import re

LAYOUTS = pathlib.Path(__file__).with_name("source_layouts.json")
#: One file per source, for the ones laid out later.
MORE_LAYOUTS = LAYOUTS.with_name("source_layouts")
MERGES = LAYOUTS.with_name("grammar_merges.json")
#: Wrong furigana of the lessons, put right in both versions when they are read: {lesson: [[text, corrected], …]},
#: each text with enough around it to be that sentence only, the longest first.
FURIGANA = LAYOUTS.with_name("furigana_corrections.json")
#: Slips of format and typing, put right after the furigana: {lesson: {"source": [[text, corrected], …], "es": […]}}.
#: `source` has only errors; what just reads better is changed in the Spanish alone. A text written `^…$` is a whole one.
TEXTS = LAYOUTS.with_name("text_corrections.json")
_layouts: dict | None = None

_JAPANESE = re.compile(r"[぀-ヿ㐀-鿿々〆〜～]+(?:[（）、。！？・]*[぀-ヿ㐀-鿿々〆〜～]+)*[。！？]?")
_RUBY = re.compile(r"\{([^{}|]+)\|([^{}|]+)\}")
_IMAGE = re.compile(r"!\[(\d*)\]\((https://[^)\s]+)\)")
_LINK = re.compile(r"\[([^\]]*)\]\((lesson:\d+|entry:[^)\s]+|https?://[^)\s]+)\)")
#: A Japanese form and its gloss in one table cell (`ここ — aquí`).
_GLOSS = re.compile(r"^(.*[぀-ヿ㐀-鿿].*?) — (.+)$", re.S)


def _corrected(value, pairs: list[list[str]], found: set[int]):
    if isinstance(value, str):
        for index, (old, new) in enumerate(pairs):
            whole = old[:1] == "^" and old[-1:] == "$"
            if value == old[1:-1] if whole else old in value:
                found.add(index)
                value = new if whole else value.replace(old, new)
        return value
    if isinstance(value, dict):
        return {key: _corrected(item, pairs, found) for key, item in value.items()}
    return [_corrected(item, pairs, found) for item in value] if isinstance(value, list) else value


def _put_right(page: dict, versions: tuple[str, ...], pairs: list[list[str]], key: str) -> None:
    """The corrections in these versions of a lesson. One whose text is not there any more is an error."""
    found: set[int] = set()
    for version in versions:
        if version in page:
            page[version] = _corrected(page[version], pairs, found)
    if len(found) != len(pairs):
        raise ValueError(f"{key}: no text for {[pair for index, pair in enumerate(pairs) if index not in found]}")


def correct_furigana(pages: dict[str, dict], corrections: dict[str, list[list[str]]]) -> None:
    """Put the right readings in both versions of the lessons."""
    for key, pairs in corrections.items():
        _put_right(pages[key], ("source", "es"), pairs, key)


def furigana_corrected(pages: dict[str, dict]) -> dict[str, dict]:
    """The lessons a script builds, or all of them, with their corrections."""
    corrections = json.loads(FURIGANA.read_text(encoding="utf-8"))
    correct_furigana(pages, {key: pairs for key, pairs in corrections.items() if key in pages})
    for key, versions in json.loads(TEXTS.read_text(encoding="utf-8")).items():
        if key in pages:
            for version, pairs in versions.items():
                _put_right(pages[key], (version,), pairs, key)
    return pages


def layouts() -> dict[str, dict]:
    global _layouts
    if _layouts is None:
        _layouts = {}
        for path in [LAYOUTS, *sorted(MORE_LAYOUTS.glob("*.json"))]:
            if path.is_file():
                _layouts.update(json.loads(path.read_text(encoding="utf-8")))
        furigana_corrected(_layouts)
    return _layouts


def layout_key(source: str, number: int | str) -> str:
    """The layout another one links to as `lesson:<number>`."""
    key = f"{source}:lesson-{number}"
    return key if key in layouts() else f"{source}:post-{number}"


def layout_for(point: dict) -> dict | None:
    """The layout of a record, or None when it is not laid out."""
    return layouts().get(f'{point["source"]}:{point["source_id"]}')


#: Sections that say what a part of an explanation is, the same in every source: one name and one look.
STANDARD_HEADINGS = {
    "接続": "Cómo se forma", "意味": "Significado", "例文": "Ejemplos", "基本例文": "Ejemplos básicos", "説明": "Explicación",
    "使う時": "Cuándo se usa", "注意": "Atención", "例": "Ejemplo", "使い方": "Cómo se usa", "まとめ": "Resumen",
    "補足説明": "Explicación complementaria", "補足": "Explicación complementaria", "例外": "Excepciones",
    "注意しましょう": "Ten cuidado", "余裕のある人へ": "Para quienes quieran ir más allá",
    "上級レベルの人へ": "Para quienes tienen nivel avanzado", "中級〜上級レベルの人へ": "Para quienes tienen nivel intermedio o avanzado",
    "中級以上の人へ": "Para quienes tienen nivel intermedio o superior", "N１を受ける人へ": "Para quienes se presentan al N1",
    "本文": "En el texto", "文型": "Cómo se forma", "Ref.": "Referencia",
    "備考": "Notas", "英訳": "Traducción al inglés", "JLPT レベル": "Nivel del JLPT", "類似文型": "Estructuras parecidas",
    "類似表現": "Expresiones parecidas", "誤用例": "Usos incorrectos", "対比": "Comparación", "基本の形": "Cómo se forma",
    "くらべてみよう": "Comparemos", "考えよう": "Pensemos", "公式": "Regla", "授業用例文": "Ejemplos para la clase",
    "解説": "Explicación", "関連文法": "Gramática relacionada", "関連": "Gramática relacionada", "似ている文法": "Gramática parecida",
    "似ている文型": "Estructuras parecidas", "注意点": "Atención", "豆知識": "Dato curioso",
    "Structure": "Cómo se forma", "Details": "Detalles", "About": "Explicación", "Caution": "Atención", "Fun Fact": "Dato curioso",
    "Synonyms": "Sinónimos", "Antonyms": "Antónimos", "Related": "Gramática relacionada", "Miscellaneous": "Otras relaciones",
    "Examples": "Ejemplos", "Standard": "Estándar", "Polite": "Cortés",
    "Notes": "Notas", "Exercises": "Ejercicios", "Keys": "Respuestas", "Example Sentences": "Ejemplos", "More Examples": "Más ejemplos",
    "Vocabulary": "Vocabulario", "Summary": "Resumen", "Note": "Nota", "Exceptions": "Excepciones",
    "Usage": "Cómo se forma", "Description": "Explicación", "Relation": "Gramática relacionada",
    "FYI": "Explicación complementaria",
    "これだけは": "Lo esencial", "もう少し": "Un poco más",
    "関連文型": "Estructuras relacionadas", "関連記事": "Artículos relacionados", "復習": "Para repasar",
    "よく一緒に使われる文型": "Estructuras que suelen usarse juntas", "よく使われる形": "Formas de uso frecuente",
    "よく使われるもの": "Usos frecuentes", "よく使われる単語": "Palabras de uso frecuente", "慣用表現": "Expresiones idiomáticas",
    "使用例": "Ejemplos de uso", "応用例文": "Ejemplos de aplicación", "練習": "Práctica", "参照系の文法": "Gramática de referencia",
    "参考文献": "Bibliografía", "もう一歩進んでみると": "Un paso más allá", "似ている文法の比較": "Comparación de gramática similar",
    "Vocabulary Notes": "Notas de vocabulario", "Vocabulary Note": "Nota de vocabulario", "Grammar Notes": "Notas gramaticales",
    "Grammar Note": "Nota gramatical", "Word Notes": "Notas de palabras", "Word Note": "Nota de palabras",
    "Usage Notes": "Notas de uso", "Usage Note": "Nota de uso", "Particle Notes": "Notas sobre partículas",
    "Particle Note": "Nota sobre partículas", "Kanji Notes": "Notas de kanji", "Kanji Note": "Nota de kanji",
    "Reading Notes": "Notas de lectura", "Reading Note": "Nota de lectura", "Orthography Notes": "Notas de ortografía",
    "Orthography Note": "Nota de ortografía", "Etymology Notes": "Notas etimológicas", "Etymology Note": "Nota etimológica",
    "Example Dialogue": "Diálogo de ejemplo", "In Conclusion": "En conclusión",
    "Key Sentences": "Oraciones clave", "Formation": "Cómo se forma", "Related Expressions": "Expresiones relacionadas",
}
_SAME_HEADING = {"余裕があるひとへ": "余裕のある人へ", "余裕がある人へ": "余裕のある人へ", "中級レベル〜上級レベルの人へ": "中級〜上級レベルの人へ",
                 "中級レベル以上の人へ": "中級以上の人へ", "類字文型": "類似文型", "Fun-fact": "Fun Fact", "Fun fact": "Fun Fact"}
_HEADING = re.compile(r"^[【［\[]?(.+?)[】］\]]?(\s*[①-⑳😀-🙏]*|\s*[1-9１-９][0-9]?(?:(?:[，～-]| y )[1-9])*)[】］\]]?[:：]?$")
#: Lists of the posts or patterns around a word, which are named after it.
_FAMILY = re.compile(r"^[【［\[]?(?:(?:Serie|Estructuras) (?:de|con|sobre) .+|.*(?:シリーズ|がつく文型|がつく用法))[】］\]]?$")


def standard_heading(text: str) -> str | None:
    """The Spanish name of a standard section, from its Japanese or Spanish heading; None for a title of its own."""
    match = _HEADING.match(plain_text(text).strip())
    if not match:
        return None
    name = _SAME_HEADING.get(match[1], match[1])
    name = STANDARD_HEADINGS.get(name) or (name if name in STANDARD_HEADINGS.values() else None)
    return name and name + (" " + match[2].strip() if match[2].strip() else "")


def plain_heading(text: str) -> str:
    """A heading without the brackets the source writes around it."""
    match = re.fullmatch(r"[【［\[](.+)[】］\]]", text.strip())
    return match[1] if match and not re.search(r"[【】［］]", match[1]) else text


def plain_text(text: str) -> str:
    text = _LINK.sub(r"\1", _IMAGE.sub("", _RUBY.sub(r"\1", text)))
    for sign, code in zip("*_~", "\1\2\3"):
        text = text.replace("\\" + sign, code)
    text = re.sub(r"\^\[\d+\]", "", re.sub(r"(?<!_)[_^]\{([^{}|]*)\}", r"\1", text))
    text = re.sub(r"\*\*|__|==|::|~~|\*", "", text)
    return text.replace("\1", "*").replace("\2", "_").replace("\3", "~")


def _plain_blocks(blocks: list[dict], *kinds: str) -> str:
    return "\n".join(plain_text(text) for block in blocks for kind, value in block.items() if kind in kinds
                     for text in (value if isinstance(value, list) else [value]))


#: Grammar that a laid-out lesson explains and no entry of the dictionaries names.
NEW_GRAMMAR = ("くは", "の次に", "なん〜か", "って感じ", "弱", "強", "たはいいが",
               "たら〜ところだ", "ても〜ても", "と〜ない", "お〜なさる", "お〜になれる",
               "だけ〜てみる", "過ぎやしないか", "散らかす", "まである", "追い", "呼ばわりする", "盛り", "に〜だ", "脱", "で草生える", "〜倒す",
               "に難がある", "〜まる・〜める", "黙", "ど〜", "活", "つきものだ", "たいがために", "でも〜のに", "に見る", "にまでなる",
               "というには〜すぎる", "ありき", "くそほど", "を彷彿とさせる", "もろとも", "分際で", "はぐれる", "お〜おきくださる", "たっての",
               "しな", "しろ（代）", "暁には", "抜け", "くはある", "ではある", "泣かせ", "でない", "大", "大の", "大〜", "こと〜においては",
               "てい", "もらってあげる", "もらってくれる",
               "なり（断定）", "たり（断定）", "たり（完了）", "つ（完了）", "ぬ（完了）", "ており", "お〜にあがる",
               "それに対して", "その反面", "そうはいっても", "さりとて", "このように", "こうして", "それゆえ", "丁寧形",
               "こそあれ", "とみると", "を〜として",
               "よう（様子）", "約", "といっしょに", "の近くに", "のそばに", "た瞬間", "とは言えない")
#: Sources that only the website shows: they have layouts and no records, so the dictionaries do not carry them.
WEBSITE_ONLY = {"shin_kanzen": "新完全マスター 文法", "try_jlpt": "TRY! 日本語能力試験", "sou_matome": "日本語総まとめ 文法",
                "genki": "GENKI 初級日本語", "tae_kim": "Tae Kim's Guide to Learning Japanese",
                "tobira_beginning": "Tobira: Beginning Japanese"}
#: Pages of 毎日のんびり日本語教師 that the site replaced with another one on the same grammar.
REPLACED_POSTS = {"3500": "13910", "3650": "13921"}
#: Old copies of an IMABI lesson that the site still serves, and the lesson.
REPLACED_LESSONS = {"294": "300", "366": "412"}


#: Records of a book's front matter: no list shows them, and the pages they had stay where they were.
FRONT_MATTER = {"hjgp_en:1"}


#: Another edition of a book that the website shows once -> the one it shows. The dictionaries keep both.
SAME_BOOK = {"hjgp": "hjgp_en"}


def with_website_sources(corpus: dict) -> dict:
    """The corpus the website is built from: the published one with the sources that only the website has, and with
    the records of an edition it does not show as the entry they are in the one it shows."""
    page = _page_of_record()

    def shown(point: dict) -> dict:
        if point["source"] not in SAME_BOOK:
            return point
        return {"source": SAME_BOOK[point["source"]], "source_id": "post-" + page[point["row_uid"]], "row_uid": point["row_uid"],
                "expression": point.get("expression", ""), "variants": [], "examples": [], "provenance": {},
                **({"reading": point["reading"]} if point.get("reading") else {})}
    labels = {source: label for source, label in corpus["sourceLabels"].items() if source not in SAME_BOOK}
    return dict(corpus, sourceLabels={**labels, **WEBSITE_ONLY},
                entries=[dict(entry, contributions=[shown(point) for point in entry["contributions"]]) for entry in corpus["entries"]])


def one_card_per_lesson(corpus: dict, *, spanish: bool = False, english: bool = False) -> dict:
    """The corpus with each laid-out lesson as one explanation, on every grammar point it explains.

    The extractor makes a record for each headword in a lesson's title, so the site listed
    lesson 36 six times, and lessons without a Japanese headword nowhere. Here the lesson is
    one record with one id, filed under its reviewed `grammar`. Only the website uses this:
    the dictionaries keep the extractor's records. The English edition keeps the records of
    a source written in Japanese, because only they have its English translation.
    """
    covered = {key.split(":", 1)[0] for key, layout in layouts().items() if not english or layout["language"] == "en"}
    present = {point["source"] for entry in corpus["entries"] for point in entry["contributions"]}
    present = (present | (WEBSITE_ONLY.keys() & corpus.get("sourceLabels", {}).keys())) & covered
    if not present:
        return corpus
    lessons: dict[str, list[dict]] = {}
    own_pages: list[dict] = []
    titles = {}   # what each post's old records were filed under is found by its address
    for key, layout in layouts().items():
        source, source_id = key.split(":", 1)
        if source not in present:
            continue
        version = layout["es"] if spanish and "es" in layout else layout["source"]
        point = {"source": source, "source_id": source_id, "row_uid": key, "expression": plain_text(version["title"]),
                 "explanation": "\n".join(plain_text(block["p"]) for block in version["blocks"] if "p" in block),
                 "examples": [], "variants": [],
                 "provenance": {"lessonNumber": layout["number"], "lessonUrl": layout["url"],
                                "producerLinks": [layout["url"]] if layout["url"] else []}}
        if meaning := _plain_blocks(version["blocks"], "sense"):
            point["meaning"] = meaning
        if version.get("figures"):
            point["provenance"]["illustrations"] = version["figures"]
        if "illustration" in layout:
            point["provenance"]["illustration"] = layout["illustration"]
            if not version["blocks"]:
                point["provenance"]["illustrationOnly"] = True
        if version.get("tags"):
            point["provenance"]["register"] = " · ".join(map(plain_text, version["tags"]))
        if "level" in layout:
            point["jlpt"] = layout["level"]
        if post := _post(point):
            titles[post] = point
        for form in layout["grammar"]:
            lessons.setdefault(form, []).append(point)
        if not layout["grammar"]:
            own_pages.append({"expression": key, "ownTitle": point["expression"], "variants": [], "contributions": [point]})
    entries, filed = [], set()
    alike = spellings() if titles else {}
    refiled: dict[str, list[dict]] = {}
    for entry in corpus["entries"]:
        for point in entry["contributions"]:
            target = REFILED_RECORDS.get(point["row_uid"])
            if target in lessons and entry["expression"] != target and point["source"] not in present:
                refiled.setdefault(target, []).append(point)
    for entry in corpus["entries"]:
        form = entry["expression"]
        kept = [point for point in entry["contributions"] if point["source"] not in present]
        if REFILED.get(form) in lessons:
            target = REFILED[form]
            kept = [point if not point.get("provenance", {}).get("aliasOf") else
                    dict(point, provenance=dict(point["provenance"], aliasOf=target)) for point in kept
                    if target != form or not point.get("provenance", {}).get("aliasOf")]
        kept = [point for point in kept
                if (target := REFILED_RECORDS.get(point["row_uid"], form)) == form or target not in lessons]
        kept += [point for point in refiled.pop(form, []) if all(point["row_uid"] != own["row_uid"] for own in kept)]
        others = len(kept)
        if form not in filed:
            kept += lessons.get(form, [])
            filed.add(form)
        if form in OWN_PAGE_OF and form not in lessons:
            kept += lessons.get(OWN_PAGE_OF[form], [])
        # A spelling of an entry (にいたる of に至る) keeps on its page the posts it already showed;
        # so does a page that had nothing else.
        for point in entry["contributions"]:
            post = titles.get(_post(point)) if point["source"] in present else None
            if post and all(post is not shown for shown in kept) and (
                    not kept or alike.get(form, {form}) & set(layouts()[post["row_uid"]]["grammar"])):
                kept.append(post)
        # The library shows an entry's reading, which only the old records had.
        for number, point in enumerate(kept[others:], others):
            reading = next((old["reading"] for old in entry["contributions"] if old["source"] == point["source"] and old.get("reading")), None)
            if reading:
                kept[number] = dict(point, reading=reading)
        if entry["contributions"] and not kept and all(point["row_uid"] in FRONT_MATTER for point in entry["contributions"]):
            entries.append(dict(entry, ownTitle=form))
            continue
        if entry["contributions"] and not kept:
            raise ValueError(f"{form} would lose its only explanation")
        entries.append(dict(entry, contributions=kept))
    entries += [{"expression": form, "variants": [], "contributions": lessons[form]}
                for form in NEW_GRAMMAR if form in lessons and form not in filed] + own_pages
    return dict(corpus, entries=entries)


#: Sources whose records number the rows of a deck or the headings of a book; the layouts say which entry each one is.
NUMBERED = ("aiueo", "quartet", "tobira", "minna_shokyu", "minna_chukyu", "dojg", "all_about_particles", "nihongo_no_mori",
            "shin_kanzen", "try_jlpt", "sou_matome", "genki", "hjgp_en", "donna_toki", "kurabete",
            "kurabete_joshi", "tae_kim", "tobira_beginning")


def _post(point: dict) -> str:
    """What tells a page of a source from the others: Bunpro's number, or the number or name in a blog's address."""
    if point["source"] == "bunpro":
        return "bunpro:" + point["source_id"].removeprefix("post-")
    if point["source"] == "imabi":
        return "imabi:" + REPLACED_LESSONS.get(number := str(point["source_id"]).removeprefix("post-"), number)
    if point["source"] in NUMBERED:
        number = str(point["source_id"])
        return point["source"] + ":" + (number[5:] if number.startswith("post-") else _page_of_record().get(point["row_uid"], ""))
    links = point.get("provenance", {}).get("producerLinks") or [""]
    if point["source"] == "nihongo_no_sensei":   # the site moved and kept its numbers
        match = re.fullmatch(r"post-(\d+)", str(point["source_id"])) or re.search(r"nihongonosensei\.net/\?p=(\d+)", links[0] or "")
        return f"nihongo_no_sensei:{REPLACED_POSTS.get(match[1], match[1])}" if match else ""
    match = re.search(r"/archives/(\d+)|(?<=nihongokyoshi-net\.com)(?:/\d+)*/([^/?#]+)", links[0] or "")
    return (match[1] or match[2]) if match else ""


@functools.cache
def _page_of_record() -> dict[str, str]:
    return {record: key.split(":post-")[1] for key, layout in layouts().items() for record in layout.get("records", ())}


def spellings() -> dict[str, set[str]]:
    """Every reviewed form -> the forms that are the same grammar (grammar_merges.json)."""
    found: dict[str, set[str]] = {}
    for group in json.loads(MERGES.read_text(encoding="utf-8"))["groups"]:
        together = set(group).union(*(found.get(form, ()) for form in group))
        for form in together:
            found[form] = together
    return found


#: Spellings of another entry (see grammar_merges.json) that a laid-out source explained
#: under their own heading: their published pages show what that entry gets from it.
OWN_PAGE_OF = {
    "事": "こと", "物": "もの", "の方が": "ほうが", "あいだ": "間", "時": "とき", "ぽい": "っぽい",
    "けれど": "けど", "けれども": "けど", "はず": "はずだ", "べき": "べきだ", "かも": "かもしれない",
    "たりする": "たり", "んだ": "のだ", "んです": "のだ",
}


#: Forms that the shared folding of spellings sends to another grammar point, and where they
#: belong: 行きつ戻りつ is not つつ (while), しか〜ない (only) is not しかない (no choice but to) and
#: 甲斐 (worth) is not かい (the final particle of a question).
REFILED = {"つ〜つ": "つ〜つ", "つ…つ": "つ〜つ", "つ...つ": "つ〜つ", "しか〜ない": "しか", "しか～ない": "しか",
           "甲斐": "かいがある"}
#: The explanations of the other sources that went along with those forms, and 毎 (every), which was under まい (will not).
REFILED_RECORDS = {
    "nihongo_no_mori:116": "つ〜つ", "hjgp:480": "つ〜つ", "hjgp_en:410": "つ〜つ",
    "ninjal_bunkei:222": "つ〜つ",
    "ninjal_bunkei:131": "しか", "dojg:587": "毎", "hjgp:136": "かいがある", "hjgp_en:98": "かいがある",
}


def inline_html(text: str, *, lang: str = "", lesson: Callable[[int | str], str] | None = None) -> str:
    """Text with its emphasis and furigana; Japanese inside prose is marked as Japanese."""
    out = html.escape(text, quote=False).replace("\\*", "&#42;").replace("\\_", "&#95;").replace("\\~", "&#126;")
    links: list[str] = []

    def keep(match: re.Match) -> str:
        # A link waits aside, so nothing inside its address is touched.
        label, target = _RUBY.sub(r"<ruby>\1<rt>\2</rt></ruby>", match[1]), match[2]
        if target.startswith("lesson:"):
            target = lesson(int(target[7:])) if lesson else ""
        elif target.startswith("entry:"):
            target = lesson(target[6:]) if lesson else ""
        links.append(f'<a href="{html.escape(target)}">{label}</a>' if target else label)
        return f"\0{len(links) - 1}\0"

    def picture(match: re.Match) -> str:
        size = f' width="{match[1]}"' if match[1] else ""
        links.append(f'<img class="source-picture" src="{match[2]}" alt=""{size} loading="lazy" referrerpolicy="no-referrer">')
        return f"\0{len(links) - 1}\0"
    out = _IMAGE.sub(picture, out)
    out = re.sub(r"\^\[(\d+)\]", r'<sup class="note-mark">\1</sup>', out)
    out = _LINK.sub(keep, out)
    if lang != "ja":
        # Furigana is part of the run around it, so it is set aside while the runs are marked.
        pattern = re.compile(rf"(?:{_RUBY.pattern}|{_JAPANESE.pattern})+")
        out = pattern.sub(lambda m: f'<span class="ja-term" lang="ja">{m.group(0)}</span>', out)
    out = _RUBY.sub(r"<ruby>\1<rt>\2</rt></ruby>", out)
    out = re.sub(r"\^\{([^{}|]*)\}", r"<sup>\1</sup>", out)
    out = re.sub(r"(?<!_)_\{([^{}|]*)\}", r"<sub>\1</sub>", out)
    out = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", out)
    out = re.sub(r"\*(.+?)\*", r"<em>\1</em>", out)
    out = re.sub(r"__(.+?)__", r"<u>\1</u>", out)
    out = re.sub(r"==(.+?)==", r'<u class="is-double">\1</u>', out)
    out = re.sub(r"::(.+?)::", r'<u class="is-dotted">\1</u>', out)
    out = re.sub(r"~~(.+?)~~", r"<s>\1</s>", out)
    out = re.sub(r"\0(\d+)\0", lambda m: links[int(m[1])], out)
    return out.replace("\n", "<br>")


#: An item of a list that brings its own number or sign.
_MARKED = re.compile(r"\s*(?:[①-⑳•・◎※☆★]|\d+[.．] |[ivx]+\. |[a-z]\. |\([a-z0-9]+\) )")

#: The lines under an example that say it in other words (`→…`) or name another post.
_ASIDE = re.compile(r"^(?:[→⇒＝]|= |（?復習|（\{復習|\(Repaso|＊|\* )")


def asides(text: str, inline: Callable[[str], str]) -> str:
    """The lines of an example, with the ones that comment on it set apart."""
    lines = text.split("\n")
    if not any(map(_ASIDE.match, lines[1:])):
        return inline(text)
    out, run = "", []
    for number, line in enumerate(lines):
        if number and _ASIDE.match(line):
            out += (inline("\n".join(run)) if run else "") + f'<span class="example-aside">{inline(line)}</span>'
            run = []
        else:
            run.append(line)
    return out + (inline("\n".join(run)) if run else "")


_ONE_LINK = r"\[[^\]]*\]\((?:lesson|entry):[^)\s]+\)"
_WORD = r"(?:Repaso: |(?:復習|\{復習\|ふくしゅう\})：)"
#: A reference to another post in the text: `(Repaso: [〜でも](lesson:…))`, or a line of its own without brackets.
_REFERENCE = re.compile(rf"[ \u3000]*[(（]{_WORD}({_ONE_LINK})[)）]|(?m:^{_WORD}({_ONE_LINK})$)")
#: What is left of a note that only said what the reference is about (`* 「もう〜」`).
_BARE_NOTE = re.compile(r"\\?[*＊]?\s*(?:「[^「」]*」)?[\s.;*＊]*")


def without_references(text: str, *, spanish: bool) -> tuple[str, list[str]]:
    """The text and, apart, its references to other posts, which the page shows on a line of their own.

    The original only gives up the ones that end a line: the others are part of its sentences.
    """
    links: list[str] = []

    def take(match: re.Match) -> str:
        rest = text[match.end():].split("\n", 1)[0]
        if not spanish and _REFERENCE.sub("", rest).strip():
            return match[0]
        links.append(match[1] or match[2])
        speaker = re.match(r"[A-Z]: ", rest)
        return "\n\0" if speaker else "\0 " if rest[:1].isalnum() else "\0"
    out = _REFERENCE.sub(take, text)
    if not links:
        return text, []
    lines = []
    for line in out.split("\n"):
        kept = re.sub(r"\0[ ;]*(?=\0)|(?<=\0);", "", line).replace("\0", "").rstrip()
        note = plain_text(kept) if not spanish else kept
        if "\0" in line and (not note.strip("*＊ \u3000") or (spanish and _BARE_NOTE.fullmatch(note))):
            continue
        lines.append(kept)
    return "\n".join(lines).strip("\n"), links


def references_apart(blocks: list[dict], *, spanish: bool) -> list[dict]:
    """The blocks with their references gathered in one `see` line under what they are about."""
    out: list[dict] = []

    def add(links: list[str]) -> None:
        if not links:
            return
        if out and "examples" in out[-1]:   # it was a line under the last example
            last = out[-1]["examples"][-1] = dict(out[-1]["examples"][-1])
            last["see"] = _once(last.get("see", []) + links)
        elif out and "see" in out[-1]:
            out[-1] = {"see": _once(out[-1]["see"] + links)}
        else:
            out.append({"see": _once(links)})
    for block in blocks:
        (kind, value), = block.items()
        if kind == "see":   # a block of its own is about the whole entry, not about the example above it
            if out and "see" in out[-1]:
                out[-1] = {"see": _once(out[-1]["see"] + value)}
            else:
                out.append({"see": _once(value)})
        elif kind == "p":
            text, links = without_references(value, spanish=spanish)
            if text:
                out.append({"p": text})
            add(links)
        elif kind == "sense":
            pairs = [without_references(item, spanish=spanish) for item in value]
            out.append({kind: [text for text, _ in pairs if text]})
            add([link for _, links in pairs for link in links])
        elif kind == "examples":
            items: list[dict] = []
            for item in value:
                item, links = dict(item), []
                for key in ("ja", "tr"):
                    if key in item:
                        item[key], found = without_references(item[key], spanish=spanish)
                        links = found or links   # the translation repeats the ones of the Japanese
                links = _once(links + item.pop("see", []))
                if item.get("ja") or item.get("tr"):
                    items.append(dict(item, see=links) if links else item)
                elif items:
                    items[-1] = dict(items[-1], see=_once(items[-1].get("see", []) + links))
                else:
                    add(links)
            if items:
                out.append({kind: items})
        else:
            out.append(block)
    return out


def _once(links: list[str]) -> list[str]:
    """The links without the ones that repeat an address."""
    return list({link.rsplit("](", 1)[-1]: link for link in reversed(links)}.values())[::-1]


#: An item of a series: its link (or its name), its level and what is said about it in brackets.
_IN_SERIES = re.compile(rf"({_ONE_LINK}|\*\*[^*\[\]]+\*\*|[^\[\]*（(]+)( N\d)?(?: ?([（(].*[)）]))?")
#: The first cell of a row of a series that is a table: a name and its level.
_LEVELLED = re.compile(r"(.*?)(?: (N\d))?", re.S)
#: The name of a group inside a series: `## 物の移動`.
_GROUP = "## "


def is_series(items: list[str]) -> bool:
    """A list of links to other posts; the post itself may be in it, without a link."""
    found = [_IN_SERIES.fullmatch(item) for item in items if not item.startswith(_GROUP)]
    if not all(found):
        return False   # something else is said about one of them
    names = [match[1] for match in found]
    linked, here = sum("](" in name for name in names), sum(name.startswith("**") for name in names)
    others = len(names) - linked - here
    return linked > 0 and here < 2 and (not others or others == 1 and linked + here > 1)


def is_series_table(table: dict) -> bool:
    """A series that also says what each grammar point means: 文法, 意味 (and 例文)."""
    return plain_text((table["head"] or [""])[0]) in ("文法", "Gramática") and any("](lesson:" in row[0] for row in table["rows"])


#: A grammar point compared with the one explained: its link, what it means and how they differ.
_COMPARED = re.compile(r"\*\*(\[[^\]]*\]\((?:lesson|entry):[^)]+\))\*\*: ?([^\n]*)(?:\n(.+))?", re.S)


def is_relations(items: list[str]) -> bool:
    """A list of synonyms, antonyms or related grammar, shown as one card each."""
    return bool(items) and all(_COMPARED.fullmatch(item) for item in items)


#: Whether a sentence is right (○), wrong (×) or doubtful (△), written where others have their number.
_JUDGED = re.compile("[(（]?[○◯◎×△？！][)）]?")
_SPEAKER = re.compile(r"^[A-Z]\d?[:：]")


def word_group(items: list[dict]) -> bool:
    """Whether a list holds words or phrases under numbers that name their group: (a) 始まる, やめる, …; (b) ける, 跳ぶ, …"""
    def short(item: dict) -> bool:
        text = plain_text(item.get("ja") or " " * 99)
        return (bool(item.get("tr")) and len(text) <= 26 and "\n" not in item["ja"] + item["tr"] and "parts" not in item and "see" not in item
                and not text.endswith(("。", "？", "！")) and not _SPEAKER.match(text))
    return bool(items[0].get("n")) and not all(item.get("n") for item in items) and all(map(short, items))


def is_english(text: str) -> bool:
    """Whether a line of a Japanese source is the English version it gives next to the Japanese."""
    plain = re.sub(r"[“\"「『（(][^”\"」』）)]*[”\"」』）)]", "", plain_text(text))
    japanese = len(re.findall("[\u3040-\u30ff\u3400-\u9fff]", plain))
    words = len(re.findall("[A-Za-z]{2,}", plain))
    return words > 1 and japanese < words or not re.search("[\u3040-\u30ff\u3400-\u9fff]", text) and bool(re.search("[a-z]{2}", text))


def label_lines(label: str) -> str:
    """The name of a piece of a key sentence: a long one is cut where its sense allows, never between any two words."""
    if len(label) <= 20:
        return label
    lines = [""]
    for piece in re.split(r" (?=\()| · ", label):
        if lines[-1] and len(lines[-1]) + len(piece) >= 20:
            lines.append(piece)
        else:
            lines[-1] = f'{lines[-1]} {"" if piece.startswith("(") else "· "}{piece}' if lines[-1] else piece
    return "\n".join(lines)


def blocks_html(blocks: list[dict], lang: str, lesson: Callable[[int | str], str] | None = None) -> str:
    def inline(text: str) -> str:
        return inline_html(text, lang="ja" if lang == "ja" and not is_english(text) else "", lesson=lesson)

    def said(text: str) -> str:
        """The text, marked as English where a Japanese source gives it in English."""
        return f'<span lang="en">{inline(text)}</span>' if lang == "ja" and is_english(text) else inline(text)

    def standard(text: str) -> str:
        return " is-standard" if standard_heading(text) or _FAMILY.match(plain_text(text).strip()) else ""

    def cell(text: str) -> str:
        pair = _GLOSS.match(text)
        return f'{inline(pair[1])}<br><small class="cell-gloss">{inline(pair[2])}</small>' if pair else inline(text)

    def see(links: list[str]) -> str:
        return f'<span class="see-label">{"復習" if lang == "ja" else "Repaso"}</span> ' + " ".join(map(inline, links))

    def sentence(item: dict) -> str:
        def part(label: str, text: str | list) -> str:
            named = f' data-label="{html.escape(label_lines(label))}"' if label else ""
            if isinstance(text, list):
                return f'<span class="part is-group"{named}><span class="part-group">{"".join(part(*piece) for piece in text)}</span></span>'
            return f'<span class="part"{named}><span class="part-text">{inline_html(text, lang="ja", lesson=lesson)}</span></span>'
        if "parts" in item:
            return f'<span class="example-parts">{"".join(part(*piece) for piece in item["parts"])}</span>'
        return asides(item["ja"], lambda text: inline_html(text, lang="ja", lesson=lesson))

    def listed(item: str) -> str:
        text, links = without_references(item, spanish=lang != "ja")
        return said(text) + (f' <span class="item-see">{see(links)}</span>' if links else "")

    def in_series(item: str) -> str:
        if item.startswith(_GROUP):
            return f'<li class="series-group">{inline(item.removeprefix(_GROUP))}</li>'
        name, level, note = _IN_SERIES.fullmatch(item).groups()
        return ("<li>" + (f'<span class="series-level">{level.strip()}</span>' if level else "")
                + (inline(name) if "](" in name else f'<span class="is-here">{inline(name)}</span>')
                + (f'<span class="series-note">{said(note[1:-1])}</span>' if note else "") + "</li>")
    parts = []
    blocks = references_apart(blocks, spanish=lang != "ja")
    titled = False   # the title of a series is written with its list
    for index, block in enumerate(blocks):
        (kind, value), = block.items()
        following = blocks[index + 1] if index + 1 < len(blocks) else {}
        if kind == "sub" and (is_series(following.get("list", [])) or "table" in following and is_series_table(following["table"])):
            titled = True
            continue
        if kind == "p":
            parts.append(f"<p>{said(value)}</p>")
        elif kind == "h":
            parts.append(f'<h4 class="layout-heading{standard(value)}">{inline(value)}</h4>')
        elif kind == "sub":
            parts.append(f'<h5 class="layout-subheading{standard(value)}">{inline(value)}</h5>')
        elif kind in ("forms", "sense"):
            parts.append(f'<ul class="layout-{kind}">' + "".join(f"<li>{said(item)}</li>" for item in value) + "</ul>")
        elif kind == "see":
            parts.append(f'<p class="layout-see">{see(value)}</p>')
        elif kind == "note":
            parts.append(f'<div class="layout-note">{inline(value)}</div>')
        elif kind == "list" and is_series(value):
            title = f'<h5 class="series-title">{inline(plain_heading(blocks[index - 1]["sub"]))}</h5>' if titled else ""
            titled = False
            items = "".join(map(in_series, value))
            parts.append(f'<div class="layout-series">{title}<ul>{items}</ul></div>')
        elif kind == "list" and is_relations(value):
            items = ""
            for link, meaning, text in (_COMPARED.fullmatch(item).groups() for item in value):
                items += (f'<li><div class="relation-head">{inline(link)}'
                          + (f'<span class="relation-meaning">{said(meaning)}</span>' if meaning else "") + "</div>"
                          + (f'<p class="relation-text">{said(text)}</p>' if text else "") + "</li>")
            parts.append(f'<ul class="layout-relations">{items}</ul>')
        elif kind == "list":
            numbered = " is-marked" if all(_MARKED.match(plain_text(item)) for item in value) else ""
            parts.append(f'<ul class="layout-list{numbered}">' + "".join(
                f"<li>{listed(item)}</li>" for item in value) + "</ul>")
        elif kind == "examples":
            items = []
            for item in value:
                tag = f' <span class="example-tag">{html.escape(item["tag"])}</span>' if item.get("tag") else ""
                japanese = (f'<div class="example-japanese" lang="ja">{sentence(item)}</div>'
                            if item.get("ja") else "")
                translation = f'<p class="example-english" lang="{"en" if lang == "ja" and is_english(item["tr"]) else lang}">{asides(item["tr"], inline)}{tag}</p>' if item.get("tr") else (
                    f'<p class="example-english" lang="{lang}">{tag.strip()}</p>' if tag else "")
                more = f'<p class="example-see">{see(item["see"])}</p>' if item.get("see") else ""
                group = f' <span class="example-group">{html.escape(item["group"])}</span>' if item.get("group") else ""
                name = html.escape(item.get("n") or "")
                if _JUDGED.fullmatch(name):
                    name = f'<span class="example-mark">{name}</span>'
                number = f'<span class="example-number">{name}{group}</span>' if name else ""
                items.append(f"<li>{number}{japanese}{translation}{more}</li>")
            words = len(value) > 2 and all(
                "tr" in item and not item.get("n") and len(plain_text(item.get("ja", "")) or " " * 99) <= 12 and "\n" not in item["ja"] + item["tr"] for item in value)
            shape = " word-examples word-groups" if word_group(value) else " word-examples" if words else ""
            parts.append(f'<ul class="inline-examples{shape}">{"".join(items)}</ul>')
        elif kind == "table" and is_series_table(value):
            title = f'<caption class="series-title">{inline(plain_heading(blocks[index - 1]["sub"]))}</caption>' if titled else ""
            titled = False
            head = f'<th scope="col">{"レベル" if lang == "ja" else "Nivel"}</th>' + "".join(f'<th scope="col">{inline(text)}</th>' for text in value["head"])
            rows = ""
            for name, *more in value["rows"]:
                name, level = _LEVELLED.fullmatch(name).groups()
                rows += (f'<tr><td class="series-level">{level or ""}</td><th scope="row"{"" if "](" in name else ' class="is-here"'}>{inline(name)}</th>'
                         + "".join(f"<td>{cell(text)}</td>" for text in more) + "</tr>")
            parts.append(f'<div class="layout-scroll"><table class="layout-table series-table">{title}<thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div>')
        elif kind == "table":
            head = "".join(f'<th scope="col">{inline(text)}</th>' for text in value["head"])
            rows = "".join("<tr>" + "".join(f'<th scope="row">{cell(text)}</th>' if n == 0 else f"<td>{cell(text)}</td>"
                                             for n, text in enumerate(row)) + "</tr>" for row in value["rows"])
            parts.append('<div class="layout-scroll"><table class="layout-table">'
                         + (f"<thead><tr>{head}</tr></thead>" if head else "") + f"<tbody>{rows}</tbody></table></div>")
        elif kind == "figure":   # website.inline_figures puts the picture here
            parts.append(f'<div>[{"Figura" if lang == "es" else "Figure"} {value}]</div>')
        else:
            raise ValueError(f"Unknown layout block: {kind}")
    return "".join(parts)


def layout_html(layout: dict, *, spanish: bool = False, lesson: Callable[[int | str], str] | None = None) -> tuple[str, str]:
    """(title, explanation) of a laid-out lesson for one edition. `lesson` gives the address of another lesson."""
    # The inner div travels with the text when a reader edits it, and so does its style.
    lang = "es" if spanish and "es" in layout else layout["language"]
    version = layout["es"] if lang == "es" else layout["source"]
    if not version["blocks"]:   # a post that is only a picture
        return plain_text(version["title"]), ""
    return plain_text(version["title"]), (f'<div class="definition-field"><div class="source-prose" lang="{lang}"><div class="source-layout">'
                                          f'{blocks_html(version["blocks"], lang, lesson)}</div></div></div>')
