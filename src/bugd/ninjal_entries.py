"""NINJAL's 日本語文型データベース on the website: its order, its grammar and its look.

The database already has a structure of its own (senses, connections and their examples), so
its records are shown as they are, not laid out again. `ninjal_entries.json` holds, reviewed,
for each of the 800 entries: its number in the database's own list (`headwords.txt`), its
title there and the one library entry it explains. The extractor's keys filed some entries
under pieces of their form too (お～ください under ください, ～は～で under は and で).
Only the website uses this; the dictionaries keep the extractor's records.
"""

from __future__ import annotations

import json
import pathlib
import re

ENTRIES = pathlib.Path(__file__).with_name("ninjal_entries.json")
SOURCE = "ninjal_bunkei"
#: The database is a download: its entries have no page of their own to link to.
DATABASE_URL = "https://doi.org/10.15084/0002000610"
_entries: dict[str, tuple[int, str, str]] | None = None
_places: tuple[dict[str, str], dict[str, set[str]]] | None = None


def entries() -> dict[str, tuple[int, str, str]]:
    """row_uid -> (number in the database's list, title, library entry)."""
    global _entries
    if _entries is None:
        _entries = {uid: tuple(value) for uid, value in json.loads(ENTRIES.read_text(encoding="utf-8")).items()}
    return _entries


def file_entries(groups: dict[str, dict], main_of: dict[str, str]) -> None:
    """Show each entry on the grammar point it explains, once, with its number and title.

    `groups` are the library's pages after joining spellings. A page whose only explanations
    are entries filed elsewhere keeps them: its address is published.
    """
    if not any(point.get("row_uid") in entries() for group in groups.values() for point in group["contributions"]):
        return
    shown = {}
    for form, group in groups.items():
        points = []
        for point in group["contributions"]:
            if point["source"] == SOURCE and (entry := entries().get(point.get("row_uid"))):
                number, title, _ = entry
                point = shown.setdefault(point["row_uid"], dict(
                    point, provenance=dict(point["provenance"], lessonNumber=number, sectionTitle=title)))
            points.append(point)
        groups[form] = dict(group, contributions=points)
    wanted: dict[str, list[dict]] = {}
    for uid, point in shown.items():
        form = entries()[uid][2]
        if form in main_of:
            wanted.setdefault(main_of[form], []).append(point)
    for form, group in groups.items():
        if main_of[form] != form:
            continue
        own = wanted.get(form, [])
        ids = {point["row_uid"] for point in own}
        kept = [point for point in group["contributions"]
                if point.get("row_uid") not in shown or point["row_uid"] in ids
                or main_of.get(entries()[point["row_uid"]][2]) is None]
        present = {point.get("row_uid") for point in kept}
        kept += [point for point in own if point["row_uid"] not in present]
        if kept:
            groups[form] = dict(group, contributions=kept)


def _key(form: str) -> str:
    return re.sub(r"[\s〜～]", "", form).replace("Ｎ", "N")


def place(form: str) -> tuple[str, str] | None:
    """The library entry (and the database's entry there, if it is one) that explains a form the database names."""
    global _places
    if _places is None:
        exact, alike = {}, {}
        for uid, (_, title, _) in entries().items():
            exact.setdefault(_key(title), uid)
        for uid, (_, title, main) in entries().items():
            for part in title.split("・"):
                exact.setdefault(_key(part), uid)
                # 〜によって names （原因）, （手段）… at once: a link only if all are one library entry.
                if (bare := re.sub(r"（[^）]*）$", "", part)) != part:
                    alike.setdefault(_key(bare), set()).add(main)
        _places = exact, alike
    exact, alike = _places
    if uid := exact.get(_key(form)):
        return entries()[uid][2], uid
    if len(mains := alike.get(_key(form), ())) == 1:
        return next(iter(mains)), ""
    return None


#: The database's classification, one name for each term (it was translated entry by entry).
CATEGORIES = {
    "たとえ": "Comparación figurada", "とりたて": "Focalización", "並列・列挙": "Coordinación y enumeración",
    "使役": "Causativa", "例示": "Ejemplificación", "依頼・命令": "Petición y orden", "出来事の局面": "Fase de un suceso",
    "時": "Tiempo", "判断": "Juicio", "原因・理由": "Causa y razón", "程度": "Grado", "受身": "Pasiva",
    "可能性": "Posibilidad", "可能": "Potencial", "否定": "Negación", "変化": "Cambio", "対比": "Contraste",
    "対象": "Objeto", "希望": "Deseo", "引用": "Cita", "意志": "Voluntad", "感嘆": "Exclamación", "感情": "Emoción",
    "手段・方法": "Medio y método", "授受": "Dar y recibir", "提案": "Propuesta", "敬語": "Lenguaje honorífico",
    "条件": "Condición", "根拠に基づく判断": "Juicio basado en indicios", "根拠": "Fundamento", "様子": "Estado o manera",
    "比較": "Comparación", "決定": "Decisión", "添加": "Adición", "状況": "Situación", "目的": "Propósito",
    "移動": "Desplazamiento", "範囲": "Alcance", "経験": "Experiencia", "義務": "Obligación", "自発": "Espontaneidad",
    "観点": "Punto de vista", "許可": "Permiso", "話題": "Tema", "説明": "Explicación", "逆接": "Contraposición",
    "関連": "Relación",
}


def category(spanish: str, japanese: str) -> str:
    """The reviewed Spanish of a classification: `原因・理由｜目的` -> `Causa y razón › Propósito`."""
    terms, names = (re.split(r"\s*[|｜]\s*", text.strip()) for text in (japanese, spanish))
    if len(terms) != len(names):
        return spanish
    found: list[str] = []
    for term, name in zip(terms, names):
        parts = re.split(r"\s*／\s*", term)
        if all(part in CATEGORIES for part in parts):
            name = " / ".join(CATEGORIES[part] for part in parts)
        else:
            words = [word if number == 0 or re.match(r"[^a-záéíóúñ]", word[:1].lower()) else word[0].lower() + word[1:]
                     for number, word in enumerate(re.split(r"\s*[/・·]\s*", name))]
            name = words[0] + "".join((" e " if re.match(r"h?i(?!e)", word) else " y ") + word for word in words[1:])
            name = re.sub(r"\s*／\s*", " / ", name[:1].upper() + name[1:])
        if name not in found:   # 目的｜目的 says it twice
            found.append(name)
    return " › ".join(found)


def fixed(text: str) -> str:
    """Slips of the database's own files that show on the page: an escaped ₂ and two missing readings."""
    text = re.sub(r"&(?:amp;)?#8322;", "₂", text)
    return (text.replace("が有名ブランドのバッグ", "が<ruby>有名<rt>ゆうめい</rt></ruby>ブランドのバッグ")
            .replace("オリンピックで金メダル", "オリンピックで<ruby>金<rt>きん</rt></ruby>メダル"))


#: The kinds of word that the forms name with letters: (letters, class, Spanish, Japanese, English).
KINDS = (("V", "verb", "verbo", "動詞", "verb"), ("N", "noun", "sustantivo", "名詞", "noun"),
         ("i-A", "i-adjective", "adjetivo en い", "イ形容詞", "i-adjective"), ("na-A", "na-adjective", "adjetivo en な", "ナ形容詞", "na-adjective"))
_WIDE = str.maketrans({"Ｎ": "N", "Ｖ": "V", "Ⅴ": "V", "Ａ": "A", "１": "1", "２": "2", "＋": "+"})
_WORD = r"(?:ii?-A|[Nn]a-A|[NV])(?![A-Za-z])"
_HELD = re.compile(r'<ruby>.*?</ruby>|<span class="omitted">.*?</span>|<[^>]+>|&#?\w+;')
_PIECE = re.compile(rf"(?P<word>{_WORD})(?P<number>[12]?)|(?P<shape>\s*(?:en )?[［\[]?(?:forma (?:simple|cortés)|普通形|丁寧形)[］\]]?\s*|[（(][^（）()]*[a-zé]{4,}[^（）()]*[）)])|(?P<plus>\s*\+\s*)")
_SHAPE = re.compile(r"<ruby>(?:普通|丁寧)<rt>[^<]*</rt></ruby><ruby>形<rt>[^<]*</rt></ruby>")
#: Where another way of attaching starts: `Nだろう・Vるだろう`, `Nなら／Nでないなら`.
_ANOTHER = re.compile(rf"\s*(?:[・／]|<br>)\s*(?=(?:[おご]\+?)?{_WORD})")


def _split_forms(form: str) -> list[tuple[str, str]]:
    """[(how it attaches, the remark in brackets after it)]"""
    parts, depth, start = [], 0, 0
    remark: list[tuple[int, int]] = []
    for at, char in enumerate(form):
        if char in "（(":
            if not depth:
                start = at
            depth += 1
        elif char in "）)" and depth:
            depth -= 1
            inside = form[start + 1:at]
            if not depth and len(inside) > 6 and re.search(r"[→、,。「]| es | puede|こともある", inside):
                remark.append((start, at + 1))
    if depth and re.search("→|こともある", form[start:]):      # the source forgot to close it
        remark.append((start, len(form)))
    said, last = "", 0
    marks = []
    for number, (begin, end) in enumerate(remark):
        said += form[last:begin] + chr(0xE800 + number)
        marks.append(form[begin + 1:end].removesuffix("）").removesuffix(")") if end <= len(form) and form[end - 1] in "）)" else form[begin + 1:end])
        last = end
    said += form[last:]
    # The brackets that stay are not a place to divide: `（Nで（は））`.
    pieces, begin, depth = [], 0, 0
    for match in re.finditer(rf"[（(]|[）)]|{_ANOTHER.pattern}|$", said):
        if match[0] in ("（", "("):
            depth += 1
        elif match[0] in ("）", ")"):
            depth = max(0, depth - 1)
        elif not depth or match.start() == len(said):
            pieces.append(said[begin:match.start()])
            begin = match.end()
    for piece in pieces:
        notes = [marks[ord(char) - 0xE800] for char in piece if 0xE800 <= ord(char) < 0xE800 + len(marks)]
        text = re.sub("[\ue800-\ue8ff]", "", piece).strip(" ・／")
        if text or notes:
            parts.append((text, " ".join(notes)))
    return parts


def form_html(form: str, lang: str) -> tuple[str, set[str]]:
    """How an expression attaches, with each kind of word set apart, and the kinds it names.

    `form` is the source's line as HTML. Every way of attaching has a line of its own and
    the remark about it goes under it; nothing is reworded."""
    held: list[str] = []

    def hold(match: re.Match) -> str:
        if match[0] == "<br>":
            return match[0]
        held.append(match[0])
        return chr(0xE000 + len(held) - 1)
    form = _SHAPE.sub(lambda match: hold(re.match("(.*)", f'<span class="form-shape">{match[0]}</span>', re.S)), form)
    text = _HELD.sub(hold, form).translate(_WIDE)
    if text.endswith("）") and text.count("（") < text.count("）"):   # a bracket that nothing opens
        text = text[:-1]
    back = lambda out: re.sub("[\ue000-\ue7ff]", lambda one: held[ord(one[0]) - 0xE000], out).replace("+", "＋")
    used: set[str] = set()
    names = {letters: (kind, {"es": es, "ja": ja}.get(lang, en)) for letters, kind, es, ja, en in KINDS}

    def shown(line: str) -> str:
        out, last = "", 0
        for match in _PIECE.finditer(line):
            before = line[last:match.start()]
            if before:
                out += f'<span class="form-text" lang="ja">{before}</span>'
            last = match.end()
            if match["word"]:
                letters = {"ii-A": "i-A", "Na-A": "na-A"}.get(match["word"], match["word"])
                kind, name = names[letters]
                used.add(letters)
                if before and not re.fullmatch(r"[おご（(「]|.*[（(「]", before):
                    out += '</span> <span class="form-part">'     # a second word: `N1から N2にかけて`
                number = f"<sub>{match['number']}</sub>" if match["number"] else ""
                out += f'<span class="form-word is-{kind}" title="{name}">{letters}{number}</span>'
            elif match["shape"]:
                out += f'<span class="form-shape">{match["shape"].strip()}</span>'
            else:
                out += '<span class="form-plus">＋</span>'
        rest = line[last:]
        return out + (f'<span class="form-text" lang="ja">{rest}</span>' if rest else "")
    lines = []
    for line, remark in _split_forms(text):
        remark = f'<div class="form-remark">{remark[:1].upper() + remark[1:] if lang == "es" else remark}</div>' if remark else ""
        lines.append(f'<div class="form-line"><span class="form-part">{shown(line)}</span></div>{remark}')
    return back("".join(lines)), used


def key_html(used: set[str], lang: str) -> str:
    """What the letters of the forms stand for, only the ones that are used."""
    items = "".join(f'<span><span class="form-word is-{kind}">{letters}</span> {({"es": es, "ja": ja}).get(lang, en)}</span>'
                    for letters, kind, es, ja, en in KINDS if letters in used)
    return f'<p class="form-key" lang="{lang}">{items}</p>' if items else ""
