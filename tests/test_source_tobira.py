"""Tests for the とびら 文法ノート (tobira) extractor."""

from __future__ import annotations

import pathlib

import pytest

from bugd.jsonio import MalformedPayload
from bugd.keymap import ATTACH_ONLY_ORDER, is_publication_neutral
from bugd.sources.tobira import TobiraExtractor, _english, forms, parse_text

REPO = pathlib.Path(__file__).resolve().parents[1]

LESSON = """# とびら 文法ノート

## 第1課 日本の地理

### ⑥ Verb-non-past こと{が/も}ある

| | |
|---|---|
| 本文 | ・北海道では雪が降っていることもあります。 [読: ll.12-13] |
| 説明 | V-plain.non-past ことがある is used when something occurs occasionally。Note: not V-plain.past ことがある。 |
| 英訳 | There are times when〜; sometimes |
| 文型 | V-plain.non-past こと{が/も}ある |
| 例文 | 1. ときどき友達とレストランに行くこともあります。<br>2. A: 分からないことがある？<br>B: うん。 |

### ⑨ Noun1 + Particle + の + Noun2

| | |
|---|---|
| 本文 | ・日本には昔からの名所もたくさんあります。 [読: l.18] |
| 説明 | A in AのB is a noun with a particle such as へ、で、と、から、and まで。 |
| 文型 | N1 + Prt + の + N2 |
| 例文 | 1. 友達へのプレゼント = a present for a friend |

## 第11課 日本の歴史

### ⑱ まったく

| | |
|---|---|
| 本文 | ・日本の歴史はまったく変わっていただろうね。 [会1: ll.30-31] |
| 説明 | まったく〜(という)わけではないindicates partial negation。 |
| 英訳 | totally |
"""


def test_tobira_is_attach_only_and_publication_neutral():
    assert ATTACH_ONLY_ORDER.index("tobira") == ATTACH_ONLY_ORDER.index("quartet") + 1
    assert is_publication_neutral("tobira")


def test_forms_expand_alternatives_and_mark_gaps():
    assert forms("Verb-non-past こと{が/も}ある") == ("ことがある", "こともある")
    assert forms("〜ば〜ほど") == ("ば～ほど",)
    assert forms("Noun さえ Verb ば") == ("さえ～ば",)
    assert forms("〜場合(は/には)") == ("場合", "場合は", "場合には")
    assert forms("〜ため(に) [purpose]") == ("ため", "ために")
    assert forms("話し言葉の縮約形(contracted forms)") == ("話し言葉の縮約形",)
    assert forms("できれば；できたら") == ("できれば", "できたら")
    assert forms("Number1、Number2 + Counter") == ("二、三",)
    with pytest.raises(MalformedPayload):
        forms("Sentence")


def test_english_prose_gets_its_punctuation_and_spaces_back():
    assert _english("may also occur。Note: this") == "may also occur. Note: this"
    assert _english("V-plain.non-past (e.g. 行った)") == "V-plain.non-past (e.g. 行った)"
    assert _english("まったく〜わけではないindicates it") == "まったく〜わけではない indicates it"


def test_points_rows_examples_and_quotes():
    first, second, third = parse_text(LESSON)
    assert (first.source_id, first.expression, first.variants) == ("L1-⑥", "ことがある", ("こともある",))
    assert first.meaning == "There are times when 〜; sometimes"
    assert [e.japanese for e in first.examples] == ["ときどき友達とレストランに行くこともあります。",
                                                     "A: 分からないことがある？\nB: うん。"]
    assert "occasionally. Note:" in first.explanation
    assert "<li>北海道では雪が降っていることもあります。</li>" in first.explanation
    assert first.provenance["sectionTitle"] == "L1-⑥ Verb-non-past こと{が/も}ある"
    assert second.examples[0].english == "a present for a friend"
    assert second.meaning is None
    # No 例文: the textbook quote is the example.
    assert third.examples[0].japanese == "日本の歴史はまったく変わっていただろうね。"


def test_unknown_row_fails_closed():
    with pytest.raises(MalformedPayload):
        parse_text("## 第1課 x\n\n### ① 〜など\n\n| 備考 | something |\n")


def test_tobira_real_extraction():
    input_dir = REPO / "data/sources/tobira"
    if not (input_dir / "tobira.md").is_file():
        pytest.skip("tobira source data is not present")
    result = TobiraExtractor(input_dir).extract()
    assert result.stats == {"points": 247, "examples": 1020, "lessons": 15}
    assert len({p.source_id for p in result.points}) == 247
    for point in result.points:
        assert point.explanation and point.examples
        assert point.provenance["attachOnly"] is True
