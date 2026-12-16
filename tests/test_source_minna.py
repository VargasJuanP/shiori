"""Tests for the みんなの日本語 中級 (minna_chukyu) and 初級 (minna_shokyu) extractors."""

from __future__ import annotations

import pathlib

import pytest

from bugd.english import SPANISH_SOURCES
from bugd.english import point_requests as english_requests
from bugd.jsonio import MalformedPayload
from bugd.keymap import ATTACH_ONLY_ORDER, is_publication_neutral
from bugd.spanish import point_requests as spanish_requests
from bugd.sources import minna_chukyu, minna_shokyu

REPO = pathlib.Path(__file__).resolve().parents[1]

CHUKYU_II = """# Grammar Notes

## Lesson 13

### 読む・書く

**1.** 来日した**たて**の頃、辞書を詰めて歩いた。

「〜たて」 is used to indicate that what is described occurred just after a scenario.

① 田中さんはまだ入社したてですから、この会社のことがよく分かりません。
Mr. Tanaka has only just joined the company, so he doesn't know much about it yet.

② お母さん、怒らない?
…試験の点数なんかで怒ったりしませんよ。
Mum, aren't you going to get angry?
I don't get angry or anything over something like examination marks.

**2.** **たとえ**「月極」と書いてあっ**ても**、読み違えたりしない。

「たとえ〜ても」 indicates that an extreme example is being hypothetically postulated.

① たとえ今回の実験に失敗しても、またチャレンジするつもりだ。
Even if I fail at the experiment this time, I intend to try again.
"""

SHOKYU_I = """# Notas Gramaticales

## Lección 1

**2. S₁ は S₂ じゃ(では) ありません**

じゃ(では) ありません es la forma negativa de です.

③ サントスさんは 学生じゃ ありません。 — Santos no es estudiante.

**3. S₁ は S₂ ですか** (Oración interrogativa)

1) Partícula か
La partícula か es usada para expresar duda.

④ ミラーさんは アメリカ人ですか。 — ¿Es el Sr. Miller estadounidense?
……はい、アメリカ人です。 — ……Sí, es estadounidense.

⑦ ミラーさんは 会社員です。グプタさんも 会社員です。
El Sr. Miller es empleado de una empresa. El Sr. Gupta también es empleado de una empresa.

**4. そうですか**

Expresión de asentimiento.

① そうですか。 — Ya veo.
"""

SHOKYU_II = """# Notas Gramaticales — Lecciones 26 a 50

# Lección 27

## 1. Verbos potenciales

**Estructura:** V forma-ます + れます

| | Verbos potenciales |
|---|---|
| I | かきます → かけます |

## 3. 見えます y 聞こえます

① 新幹線から富士山が見えます。 Se ve el monte Fuji desde el Shinkansen.
② 止まれ。 Pare.
"""


def test_minna_sources_are_attach_only_and_publication_neutral():
    assert ATTACH_ONLY_ORDER[-2:] == ("minna_chukyu", "minna_shokyu")
    assert is_publication_neutral("minna_chukyu") and is_publication_neutral("minna_shokyu")
    assert SPANISH_SOURCES == {"minna_shokyu"}


def test_chukyu_ii_points_take_their_form_from_the_bold_words():
    first, second = minna_chukyu.parse_file("chukyu2.md", CHUKYU_II)
    assert (first.source_id, first.expression) == ("II-L13-1", "たて")
    assert (second.source_id, second.expression) == ("II-L13-2", "たとえ～ても")
    assert [e.japanese for e in first.examples] == [
        "田中さんはまだ入社したてですから、この会社のことがよく分かりません。",
        "お母さん、怒らない?\n…試験の点数なんかで怒ったりしませんよ。"]
    assert first.examples[1].english == ("Mum, aren't you going to get angry?\n"
                                         "I don't get angry or anything over something like examination marks.")
    assert "「〜たて」 is used" in minna_chukyu.plain(first.explanation)


def test_chukyu_quotes_in_english_prose_are_spaced():
    assert minna_chukyu.plain(minna_chukyu._inline("Use the form「ても」after「いつ」, etc.")) == \
        "Use the form 「ても」 after 「いつ」, etc."


def test_shokyu_forms():
    assert minna_shokyu.forms("S₁ は S₂ ですか") == ("は～ですか",)
    assert minna_shokyu.forms("S₁ と S₂") == ("と",)
    assert minna_shokyu.forms("どこ／どちら") == ("どこ", "どちら")
    assert minna_shokyu.forms("S₁ は S₂ じゃ(では) ありません") == ("ではありません", "じゃありません")
    with pytest.raises(MalformedPayload):
        minna_shokyu.forms("Adjetivos sin forma")


def test_shokyu_points_keep_the_spanish_translations_and_skip_set_phrases():
    negative, question = minna_shokyu.parse_file("shokyu1.md", SHOKYU_I)  # そうですか is skipped
    assert negative.structure == "S₁ は S₂ じゃ(では) ありません"
    assert negative.examples[0].english == "Santos no es estudiante."
    assert question.meaning == "Oración interrogativa"
    assert question.provenance["sectionTitle"] == "第1課 3. は～ですか"
    dialogue, two_lines = question.examples
    assert dialogue.japanese == "ミラーさんは アメリカ人ですか。\n……はい、アメリカ人です。"
    assert dialogue.english == "¿Es el Sr. Miller estadounidense?\n……Sí, es estadounidense."
    assert two_lines.english.startswith("El Sr. Miller es empleado")
    assert "<div>1) Partícula か</div>" in question.explanation


def test_shokyu_ii_headings_structures_tables_and_same_line_translations():
    potential, see = minna_shokyu.parse_file("shokyu2.md", SHOKYU_II)
    assert potential.expression == "可能形" and potential.meaning == "Verbos potenciales"
    assert potential.structure == "V forma-ます + れます"
    assert "<table>" in potential.explanation and not potential.examples
    assert [(e.japanese, e.english) for e in see.examples] == [
        ("新幹線から富士山が見えます。", "Se ve el monte Fuji desde el Shinkansen."), ("止まれ。", "Pare.")]


def test_the_english_edition_translates_shokyu_and_the_spanish_edition_keeps_it():
    point = {"source": "minna_shokyu", "expression": "と", "meaning": "Conjunción",
             "structure": "S₁ と S₂", "explanation": "<div>La partícula と une sustantivos.</div>",
             "examples": [{"japanese": "パンと卵を食べます。", "english": "Como pan y huevos."}]}
    assert list(english_requests(point)) == [
        ("meaning", "definition", "Conjunción"),
        ("explanation", "definition", "<div>La partícula と une sustantivos.</div>"),
        ("example:0", "sentence", "パンと卵を食べます。")]
    assert list(spanish_requests(point)) == []


@pytest.mark.skipif(not (REPO / "data/sources/minna_shokyu/shokyu1.md").exists(), reason="source not present")
def test_the_real_books_parse():
    chukyu = [p for name in minna_chukyu.FILES
              for p in minna_chukyu.parse_file(name, (REPO / "data/sources/minna_chukyu" / name).read_text("utf-8"))]
    shokyu = [p for name in minna_shokyu.FILES
              for p in minna_shokyu.parse_file(name, (REPO / "data/sources/minna_shokyu" / name).read_text("utf-8"))]
    assert (len(chukyu), sum(len(p.examples) for p in chukyu)) == (226, 733)
    assert (len(shokyu), sum(len(p.examples) for p in shokyu)) == (242, 666)
    assert all(e.english for p in shokyu for e in p.examples)
