"""みんなの日本語 初級 I and II — 文法解説 of the Spanish translation edition.

Source: Markdown transcriptions of the book's Notas gramaticales (the publisher's
Spanish edition), supplied by the repository owner and locked as `shokyu1.md`
(lessons 1-25) and `shokyu2.md` (lessons 26-50). The explanations are in Spanish
and every example is followed by its Spanish translation, which is kept as the
example's translation. The English edition translates this source from Spanish.

- Lessons 1-25 give a point as a bold line (`**3. S₁ は S₂ ですか** (Oración
  interrogativa)`); lessons 26-50 as a heading (`## 1. ~んです`).
- `**Estructura:** …` is the formation; `①` lines are examples, written as
  `Japanese — Spanish` or on two lines, a dialogue continuing on `……` lines.
- Points that are not grammar (how to count, tables of demonstratives, set
  phrases) are skipped: see `SKIPPED`.
"""

from __future__ import annotations

import html
import re

from ..jsonio import MalformedPayload
from ..model import Example, GrammarPoint
from .base import Extractor, ExtractResult, assign_row_uids, load_source_lock, write_points_jsonl
from .registry import register_extractor

FILES = ("shokyu1.md", "shokyu2.md")
BOOKS = {"shokyu1.md": "初級 I", "shokyu2.md": "初級 II"}
SOURCE_LABEL = "みんなの日本語 初級 Notas gramaticales"

_LESSON = re.compile(r"#{1,2} Lección (\d+)\s*$")
_BOLD_POINT = re.compile(r"\*\*(\d+)\.\s*(.+?)\*\*\s*(.*?)\s*$")
_HEAD_POINT = re.compile(r"## (\d+)\.\s*(.+?)\s*$")
_STRUCTURE = re.compile(r"\*\*Estructura:\*\*\s*(.+)")
_EXAMPLE = re.compile(r"([①-⑳㉑-㉟])\s*(.*)")
_CJK = re.compile(r"[぀-ヿ㐀-鿿々〆ヶ]")
_LATIN_WORDS = re.compile(r"[A-Za-zÁÉÍÓÚáéíóúñÑü]{2,}")
_BOLD = re.compile(r"\*\*(.+?)\*\*")
_TABLE = re.compile(r"\|.*\|\s*$")
_TABLE_RULE = re.compile(r"\|(?:\s*:?-+:?\s*\|)+\s*$")
_DASH = re.compile(r"\s+—\s+")
#: `わたしは日本語が話せます。 Sé hablar japonés.`: the Spanish follows without a dash.
_SAME_LINE = re.compile(r"(.*[\u3040-\u30ff\u4e00-\u9fff][。？！?」）)\]]*)\s+((?:……|…)?\s*[¿¡\"“(]?[A-ZÁÉÍÓÚÑ].*)")

#: Placeholders in headings (S, V, A-い, Spanish labels in brackets); inside a form they leave a gap.
_PLACEHOLDER = re.compile(
    r"[〜～~…]|\((?![぀-ヿ一-鿿])[^)]*\)|（[^）]*）|"
    r"(?<![A-Za-z])(?:S|V|A-い|A-な|A)(?:[₁₂₃]|\d)?(?![A-Za-z])|[₁₂₃]|"
    r"forma-\S+|forma informal|Cuantificador|Término interrogativo|Lugar|lugar|persona|etc\.?")
_GAP = "\x01"
_NOISE = re.compile(r"[\s、。？?！!「」\"“”]")
_OPTIONAL = re.compile(r"[(\[［]([^()\[\]［］]*)[)\]］]")

#: Forms the generic rule gets wrong, by the printed heading.
FORMS: dict[str, tuple[str, ...]] = {
    "S₁ は S₂ じゃ(では) ありません": ("ではありません", "じゃありません"),
    "~か、~か": ("か～か",),
    "の como sustituto del sustantivo": ("の",),
    "S は lugar です": ("は～です",),
    "S(tiempo)に V": ("に",),
    "S(lugar)へ 行きます／来ます／帰ります": ("へ行きます", "へ来ます", "へ帰ります"),
    "どこ[へ]も 行きません／行きませんでした": ("どこへも", "どこも"),
    "S(vehículo)で 行きます／来ます／帰ります": ("で行きます", "で来ます", "で帰ります"),
    "S(persona/animal)と V": ("と",),
    "S を V(transitivo)": ("を",),
    "なん y なに": ("何", "なん", "なに"),
    "S(lugar)で V": ("で",),
    "S(instrumento/medio)で V": ("で",),
    "\"Palabra/oración\" は ~語で 何ですか": ("は～語で何ですか",),
    "S₁(persona)に S₂ を あげます, etc.": ("あげる", "あげます"),
    "S₁(persona)に S₂ を もらいます, etc.": ("もらう", "もらいます"),
    "Omisión de partículas": ("助詞の省略",),
    "S は A-な[な]です / S は A-い(~い)です": ("は～です",),
    "A-な[な] S / A-い(~い) S": ("な",),
    "S が あります／わかります / S が 好きです／嫌いです／上手です／下手です": (
        "が", "があります", "がわかります", "が好きです", "が嫌いです", "が上手です", "が下手です"),
    "S が あります／います": ("がある", "がいる", "があります", "がいます"),
    "Lugar に S が あります／います": ("に～があります", "に～がいます"),
    "S は lugar に あります／います": ("は～にあります", "は～にいます"),
    "S₁(objeto/persona/lugar)の S₂(localización)": ("の",),
    "Cuantificador(período)に 一回 V": ("に～回",),
    "Cuantificador だけ／S だけ": ("だけ",),
    "S₁ と S₂ と どちらが A ですか / ……S₁／S₂ の ほうが A です": ("と～とどちらが", "のほうが"),
    "S₁[の 中]で {何／どこ／だれ／いつ} が いちばん A ですか / ……S₂ が いちばん A です": (
        "で～がいちばん", "の中で～がいちばん", "いちばん"),
    "A の (の como sustituto del sustantivo)": ("の",),
    "S が 欲しいです": ("が欲しい", "が欲しいです"),
    "V(forma-ます)たいです": ("たい", "たいです"),
    "S(lugar)へ {V(forma-ます) / S} に 行きます／来ます／帰ります": ("に行く", "に行きます", "に来ます", "に帰ります"),
    "V forma-て ください": ("てください",),
    "V forma-て います": ("ている", "ています"),
    "V(forma-ます)ましょうか": ("ましょうか",),
    "S が V": ("が",),
    "V forma-ても いいですか": ("てもいい", "てもいいですか"),
    "V forma-ては いけません": ("てはいけない", "てはいけません"),
    "S に V": ("に",),
    "S₁ に S₂ を V": ("に～を",),
    "V₁ forma-てから、V₂": ("てから",),
    "S₁ は S₂ が A": ("は～が",),
    "S を V": ("を",),
    "どれ／どの S": ("どれ", "どの"),
    "V(forma-ない)ないで ください": ("ないでください",),
    "V(forma-ない)なければ なりません": ("なければならない", "なければなりません"),
    "V(forma-ない)なくても いいです": ("なくてもいい", "なくてもいいです"),
    "Transformación del objeto en elemento principal": ("は",),
    "S(tiempo)までに V": ("までに",),
    "S / V forma de diccionario こと + が できます": ("ことができる", "ができます", "ことができます"),
    "わたしの 趣味は {S / V forma de diccionario こと} です": ("趣味は～ことです",),
    "{V₁ forma de diccionario / S の / Cuantificador(período de tiempo)} まえに、V₂": ("まえに",),
    "V forma-た ことが あります": ("たことがある", "たことがあります"),
    "V₁ forma-たり、V₂ forma-たり します": ("たり～たりする", "たりする", "たり"),
    "{A-い(~い) → ~く / A-な[な] → ~に / S に} なります": ("になる", "くなる", "になります", "くなります"),
    "Forma informal と 思います": ("と思う", "と思います"),
    "\"Oración\" / Forma informal + と 言います": ("と言う", "と言います"),
    "{V / A-い / A-な} forma informal + でしょう？": ("でしょう",),
    "S₁(lugar)で S₂ が あります": ("で～があります",),
    "S(situación)で": ("で",),
    "S でも V": ("でも",),
    "Sentencia modificadora del sustantivo": ("名詞修飾",),
    "V forma de diccionario + {時間／約束／用事}": ("時間", "約束", "用事"),
    "{V forma de diccionario / V(forma-ない)ない / A-い(~い) / A-な[な] / S の} とき、~(sentencia principal)": ("とき",),
    "{V forma de diccionario / V forma-た} とき、~(sentencia principal)": ("とき",),
    "V forma de diccionario と、~(sentencia principal)": ("と",),
    "S が A": ("が",),
    "S を V(que indica movimiento)": ("を",),
    "V forma-て + {あげます／もらいます／くれます}": ("てあげる", "てもらう", "てくれる"),
    "くれます": ("くれる", "くれます"),
    "S₁ は S₂ が V": ("は～が",),
    "Pretérito de la forma informal ら、~(sentencia principal)": ("たら",),
    "V forma-たら、~(sentencia principal)": ("たら",),
    "{V forma-て / V(forma-ない)なくて / A-い(~い) → ~くて / A-な[な] → ~で / S で} も、~(sentencia principal)": (
        "ても", "でも", "なくても", "くても"),
    "Sujeto de la sentencia subordinada": ("が",),
    "V forma-ていただけませんか": ("ていただけませんか",),
    "Término interrogativo + V forma-たらいいですか": ("たらいいですか",),
    "S (objeto)は 好きです/嫌いです、上手です/下手です、あります, etc.": ("は",),
    "Oraciones con verbos potenciales": ("可能形", "られる"),
    "見えます y 聞こえます": ("見える", "聞こえる", "見えます", "聞こえます"),
    "Sは (comparación)": ("は",),
    "できます": ("できる", "できます"),
    "は destaca palabras acompañadas de partículas": ("には", "では", "へは", "からは", "までは"),
    "V₁ (forma-ます)ながら V₂": ("ながら",),
    "V forma-ています": ("ている", "ています"),
    "Forma informal し、forma informal し、~": ("し",),
    "~とき + partícula": ("ときに", "ときは", "ときも"),
    "V forma-てしまいました/しまいます": ("てしまう", "てしまいました", "てしまいます"),
    "S(lugar)に行きます/来ます/帰ります": ("に行きます", "に来ます", "に帰ります"),
    "V forma-てあります": ("てある", "てあります"),
    "V forma-ておきます": ("ておく", "ておきます"),
    "まだ + afirmativo": ("まだ",),
    "Partícula indicadora de caso + も": ("にも", "でも", "からも", "とも", "へも"),
    "Uso de la forma volitiva": ("意向形", "う", "よう"),
    "V forma de diccionario / V(forma-ない)ない + つもりです": ("つもり", "つもりです", "ないつもりです"),
    "V forma de diccionario / S の + 予定です": ("予定", "予定です"),
    "まだ V forma-ていません": ("まだ～ていません",),
    "帰ります — 帰り": ("連用形名詞",),
    "V forma-た / V(forma-ない)ない + ほうがいいです": ("ほうがいい", "たほうがいい", "ないほうがいい"),
    "V / A-い / A-な (forma informal, ~だ) + でしょう": ("でしょう",),
    "V / A-い / A-な (forma informal, ~だ) + かもしれません": ("かもしれない", "かもしれません"),
    "V (forma-ます)ましょう": ("ましょう",),
    "Cuantificador + で": ("で",),
    "何か心配なこと": ("何か～こと",),
    "Uso de las formas imperativa y prohibitiva": ("命令形", "な"),
    "~と書いてあります/~と読みます": ("と書いてあります", "と読みます"),
    "Xは Yという意味です": ("という意味", "という意味です"),
    "\"Oración\" forma informal + と言っていました": ("と言っていました",),
    "\"Oración\" forma informal + と伝えていただけませんか": ("と伝えていただけませんか",),
    "V₁ forma-た / S の + とおりに、V₂": ("とおりに", "どおりに"),
    "V₁ forma-た / S の + あとで、V₂": ("あとで",),
    "V₁ forma-て / V₁ (forma-ない)ないで + V₂": ("ないで",),
    "Forma condicional、~": ("ば",),
    "Interrogativo + V forma condicional いいですか": ("ばいいですか", "ばいい"),
    "S なら、~": ("なら",),
    "V₁ forma de diccionario / V₁(forma-ない)ない + ように、V₂": ("ように",),
    "V forma de diccionario + ようになります": ("ようになる", "ようになります"),
    "V forma de diccionario / V(forma-ない)ない + ようにします": ("ようにする", "ようにします"),
    "早い→早く　上手な→上手に": ("く", "に"),
    "S₁ (persona₁)は S₂ (persona₂)に V pasivo": ("受身", "られる"),
    "S₁ (persona₁)は S₂ (persona₂)に S₃を V pasivo": ("受身", "られる"),
    "S (objeto/hecho)が/は V pasivo": ("受身", "られる"),
    "Sから/Sで つくります": ("からつくります", "でつくります"),
    "S₁の S₂": ("の",),
    "この/その/あの S (posición)": ("この", "その", "あの"),
    "V forma de diccionario のは A です": ("のは",),
    "V forma de diccionario のが A です": ("のが",),
    "V forma de diccionario のを忘れました": ("のを忘れました",),
    "V forma informal のを知っていますか": ("のを知っていますか",),
    "V / A-い / A-な (forma informal, ~だ→~な) / S (forma informal, ~だ→~な) + のは S₂です": ("のは～です", "のは"),
    "~て(で)、~": ("て", "で"),
    "V / A-い / A-な (forma informal, ~だ→~な) / S (forma informal, ~だ→~な) + ので、~": ("ので",),
    "V / A-い / A-な (forma informal, ~だ) + か、~": ("か",),
    "V / A-い / A-な (forma informal, ~だ) + かどうか、~": ("かどうか",),
    "V forma-て みます": ("てみる", "てみます"),
    "A-い(~い)→~さ": ("さ",),
    "V forma-て くださいませんか": ("てくださいませんか",),
    "V forma de diccionario / S の + ために、~": ("ために",),
    "V forma de diccionario / S の + に ~": ("のに", "に"),
    "Cuantificador + は/も": ("は", "も"),
    "~によって": ("によって",),
    "~そうです": ("そうだ", "そうです"),
    "V forma-て 来ます": ("てくる", "て来ます", "てきます"),
    "V forma-て くれませんか": ("てくれませんか",),
    "V forma-ます / A-い(~く) / A-な[な] + すぎます": ("すぎる", "すぎます"),
    "V forma-ます + やすいです/にくいです": ("やすい", "にくい"),
    "S₁を A-い(~く) / A-な[な](~に) + します": ("くする", "にする", "をくします", "をにします"),
    "S に します": ("にする", "にします"),
    "V forma de diccionario / V(forma-ない)ない / V forma-た / A-い(~い) / A-な[な] / S の + 場合は、~": ("場合は", "場合"),
    "V / A-い / A-な (forma informal, ~だ→~な) / S (forma informal, ~だ→~な) + のに、~": ("のに",),
    "V forma de diccionario / V forma-ている / V forma-た + ところです": ("ところだ", "ところです"),
    "V forma-た ばかりです": ("たばかり", "ばかりです"),
    "V forma de diccionario / V(forma-ない)ない / A-い(~い) / A-な[な] / S の + はずです": ("はずだ", "はずです"),
    "Forma informal + そうです": ("そうだ", "そうです"),
    "V / A-い / A-な (forma informal, ~だ→~な) / S (forma informal, ~だ→~の) + ようです": ("ようだ", "ようです"),
    "声/音/におい/味が します": ("がする", "声がします", "音がします", "においがします", "味がします"),
    "Oraciones con verbos causativos": ("使役", "させる"),
    "Uso de los verbos causativos": ("使役", "させる"),
    "V causativo forma-て いただけませんか": ("させていただけませんか",),
    "敬語 (Expresiones honoríficas)": ("敬語",),
    "尊敬語 (Expresiones respetuosas)": ("尊敬語",),
    "Expresiones honoríficas y estilo de la oración": ("敬語",),
    "~まして": ("まして",),
    "~ますので": ("ますので",),
    "謙譲語 I (Expresiones humildes del tipo I - verbos)": ("謙譲語",),
    "謙譲語 II (Expresiones humildes del tipo II - verbos)": ("謙譲語",),
    "Expresiones referentes a dar y recibir": ("やる", "くださる", "いただく"),
    "Dar y recibir acciones": ("てやる", "てくださる", "ていただく"),
    "Estilo cortés y estilo informal": ("普通形", "丁寧形"),
    "Uso de los estilos cortés e informal": ("普通形", "丁寧形"),
    "Conversación de estilo informal": ("普通体の会話",),
    "Tiempos verbales, formas afirmativa y negativa de oraciones nominales y oraciones adjetivas-な": (
        "でした", "じゃありませんでした"),
    "Tiempos verbales, formas afirmativa y negativa de oraciones adjetivas-い": ("かったです", "くなかったです"),
    "V forma-て": ("て形", "て"),
    "Modo de conectar dos o más oraciones": ("て",),
    "V forma-ない": ("ない形", "ない"),
    "V forma de diccionario": ("辞書形",),
    "V forma-た": ("た形", "た"),
    "Verbos potenciales": ("可能形", "られる"),
    "Forma volitiva": ("意向形", "う", "よう"),
    "Formas imperativa y prohibitiva": ("命令形", "な"),
    "Construcción de la forma condicional (véase la práctica A1 de la lección 35 del Texto Principal)": ("ば",),
    "Verbos pasivos": ("受身", "られる"),
    "Sustantivación con la partícula の": ("の",),
    "Verbos causativos": ("使役", "させる"),
}
#: Headings that are not a grammar point: set phrases, numbers, lists of words.
SKIPPED: frozenset[str] = frozenset({
    "そうですか", "そうですね", "アジアストアですか", "今 一時一分です", "すみませんが",
    "Tabla de términos demostrativos こ／そ／あ／ど", "Numerales", "Uso del cuantificador", "Adjetivos",
    "Grupos de verbos",
})


def plain(fragment: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", fragment))


def _inline(text: str) -> str:
    text = html.escape(text.strip(), quote=False)
    return _BOLD.sub(lambda m: f"<b>{m.group(1)}</b>", text)


def _is_japanese(line: str) -> bool:
    return bool(_CJK.search(line)) and len(_LATIN_WORDS.findall(line)) < 2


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


def forms(heading: str) -> tuple[str, ...]:
    """Lookup forms of a heading: `S₁ は S₂ じゃ(では) ありません` → (`は～じゃありません`, …)."""
    if heading in FORMS:
        return FORMS[heading]
    result: list[str] = []
    for alternative in re.split(r"\s*[／/]\s*", heading):
        for optional in _expand_optional(alternative):
            gapped = _NOISE.sub("", _PLACEHOLDER.sub(_GAP, optional))
            form = re.sub(f"{_GAP}+", _GAP, gapped).strip(_GAP).replace(_GAP, "～")
            if form and _CJK.search(form) and not re.search(r"[A-Za-z]", form) and form not in result:
                result.append(form)
    if not result:
        raise MalformedPayload(f"minna_shokyu: no Japanese form in heading {heading!r}")
    return tuple(result)


def _table(rows: list[str]) -> str:
    cells = [[_inline(cell) for cell in row.strip().strip("|").split("|")]
             for row in rows if not _TABLE_RULE.fullmatch(row.strip())]
    head, *body = cells
    return ("<table><thead><tr>" + "".join(f"<th>{cell}</th>" for cell in head) + "</tr></thead><tbody>"
            + "".join("<tr>" + "".join(f"<td>{cell}</td>" for cell in row) + "</tr>" for row in body)
            + "</tbody></table>")


def _split(line: str) -> tuple[str, str | None]:
    """`りんごを 4つ 買いました。 — Compré cuatro manzanas.` → the Japanese and the Spanish."""
    parts = _DASH.split(line, maxsplit=1)
    if len(parts) == 2 and _CJK.search(parts[0]):
        return parts[0].strip(), parts[1].strip()
    same = _SAME_LINE.fullmatch(line.strip())
    if same and (len(_LATIN_WORDS.findall(same[2])) >= 2 or not _CJK.search(same[2])):
        return same[1].strip(), same[2].strip()
    return line.strip(), None


def parse_body(lines: list[str], where: str) -> dict:
    structure = None
    blocks: list[str] = []
    examples: list[Example] = []
    table: list[str] = []
    rows = [line.strip() for line in lines]
    index = 0
    while index < len(rows):
        line = rows[index]
        index += 1
        if _TABLE.match(line):
            table.append(line)
            continue
        if table:
            blocks.append(_table(table))
            table = []
        if not line or line == "---" or line.startswith(">") or line.startswith("*Fin de la transcripción"):
            continue  # Transcriber's notes, not the book.
        line = line.replace("[Diagrama descriptivo del PDF:", "[Ilustración:")
        formation = _STRUCTURE.fullmatch(line)
        if formation and structure is None:
            structure = formation[1].strip()
            continue
        example = _EXAMPLE.fullmatch(line)
        if example:
            japanese, spanish = [], []
            first, translation = _split(example[2])
            japanese.append(first)
            if translation:
                spanish.append(translation)
            while index < len(rows) and rows[index] and not _EXAMPLE.fullmatch(rows[index]) \
                    and rows[index] != "---" and not rows[index].startswith(("**", "[Nota", "|", "#")):
                follow = rows[index]
                ja, es = _split(follow)
                if es is not None:
                    japanese.append(ja)
                    spanish.append(es)
                elif _is_japanese(follow) and not spanish:
                    japanese.append(follow)
                elif _is_japanese(follow) and follow.startswith(("……", "…", "×", "○")):
                    japanese.append(follow)
                elif not _is_japanese(follow):
                    spanish.append(follow)
                else:
                    break
                index += 1
            examples.append(Example(japanese="\n".join(japanese), english="\n".join(spanish) or None))
            continue
        blocks.append(f"<div>{_inline(line)}</div>")
    if table:
        blocks.append(_table(table))
    if not examples and not blocks:
        raise MalformedPayload(f"minna_shokyu: no example and no explanation at {where}")
    return {"structure": structure, "explanation": "".join(blocks), "examples": tuple(examples)}


def parse_file(name: str, text: str) -> list[GrammarPoint]:
    book = BOOKS[name]
    points: list[GrammarPoint] = []
    lesson: int | None = None
    current: dict | None = None

    def close() -> None:
        nonlocal current
        if current is None:
            return
        heading = current["heading"]
        if heading in SKIPPED:
            current = None
            return
        body = parse_body(current["lines"], f"{book} L{current['lesson']}-{current['label']}")
        found = forms(heading)
        points.append(GrammarPoint(
            source=MinnaShokyuExtractor.name,
            source_id=f"L{current['lesson']}-{current['label']}",
            expression=found[0],
            variants=found[1:],
            meaning=current["note"] or (None if _CJK.search(heading) else heading),
            structure=body["structure"] or (heading if _CJK.search(heading) else None),
            explanation=body["explanation"],
            examples=body["examples"],
            provenance={
                "sourceLabel": SOURCE_LABEL,
                "attachOnly": True,
                "book": book,
                "file": name,
                "lesson": current["lesson"],
                "point": current["label"],
                "printedHeading": current["printed"],
                # Japanese only: the Spanish heading is the meaning or the structure, which are translated.
                "sectionTitle": f"第{current['lesson']}課 {current['label']}. {'／'.join(found)}",
            },
        ))
        current = None

    for line in text.splitlines():
        lesson_match = _LESSON.match(line)
        if lesson_match:
            close()
            lesson = int(lesson_match[1])
            continue
        if line.startswith("# "):
            continue
        if lesson is None:
            continue
        point = (_HEAD_POINT.match(line) if name == FILES[1] else
                 _BOLD_POINT.match(line) if re.match(r"\*\*\d+\.", line) else None)
        if point:
            close()
            note = point[3].strip("() ") if name == FILES[0] else ""
            current = {"lesson": lesson, "label": point[1], "heading": point[2].strip(), "note": note,
                       "printed": f"{point[2].strip()} {point[3]}".strip() if name == FILES[0] else point[2],
                       "lines": []}
            continue
        if line.startswith("#"):
            raise MalformedPayload(f"minna_shokyu: unrecognised heading {line!r} in {name}")
        if current is not None:
            current["lines"].append(line)
    close()
    return points


@register_extractor
class MinnaShokyuExtractor(Extractor):
    name = "minna_shokyu"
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


__all__ = ["MinnaShokyuExtractor", "forms", "parse_body", "parse_file", "plain"]
