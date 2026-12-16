"""Tests for the Quartet 文型・表現ノート (quartet) extractor."""

from __future__ import annotations

import pathlib

import pytest

from bugd.jsonio import MalformedPayload
from bugd.keymap import ATTACH_ONLY_ORDER, is_publication_neutral
from bugd.sources.quartet import QuartetExtractor, forms, parse_file

REPO = pathlib.Path(__file__).resolve().parents[1]

LESSON = """# 文型・表現ノート

## 第7課

### 4. ~こそ

**1) Nこそ Y 〈it is N that Y〉**

A: 今度こそ合格したい。
This time I really want to pass.

[1] 今年こそ日本へ行きたい。
[2] A: よろしくお願いします。
　　B: こちらこそ。

**Patrón:** N＋こそ

- Nこそ emphasizes N.

**2) XからこそY 〈it is precisely because X that Y〉**

[1] 大変だからこそ、おもしろい。

**Patrón:**
普
＋からこそ

- XからこそY stresses the cause.
"""


def test_quartet_is_attach_only_and_publication_neutral():
    assert ATTACH_ONLY_ORDER.index("quartet") == ATTACH_ONLY_ORDER.index("kurabete_joshi") + 1
    assert is_publication_neutral("quartet")


def test_forms_normalise_headings_and_keep_reviewed_overrides():
    assert forms("～とおり（に）／Nどおり（に）") == ("とおり", "とおりに", "どおり", "どおりに")
    assert forms("XばXほどY") == ("ば～ほど",)
    assert forms("V1た／NのうえでV2") == ("たうえで", "た上で", "のうえで")
    with pytest.raises(MalformedPayload):
        forms("Question")


def test_bold_uses_split_a_point_and_keep_their_examples():
    first, second = parse_file("quartet2.md", LESSON)
    assert (first.source_id, first.expression, first.meaning) == ("L7-4①", "こそ", "it is N that Y")
    assert (second.source_id, second.expression) == ("L7-4②", "からこそ")
    assert first.examples[0].english == "This time I really want to pass."
    assert first.examples[2].japanese == "A: よろしくお願いします。\nB: こちらこそ。"
    assert first.examples[2].english is None
    assert first.structure == "N＋こそ"
    assert second.structure == "普　＋からこそ"
    assert second.provenance["sectionTitle"] == "L7-4② XからこそY 〈it is precisely because X that Y〉"


def test_point_without_examples_fails_closed():
    with pytest.raises(MalformedPayload):
        parse_file("quartet1.md", "## 第1課\n\n### 1. ～といえば 〈speaking of N〉\n\n- Notes only.\n")


def test_quartet_real_extraction():
    input_dir = REPO / "data/sources/quartet"
    if not (input_dir / "quartet1.md").is_file():
        pytest.skip("quartet source data is not present")
    result = QuartetExtractor(input_dir).extract()
    assert result.stats == {"points": 140, "examples": 730, "lessons": 12}
    assert len({p.source_id for p in result.points}) == 140
    for point in result.points:
        assert point.structure and point.meaning and point.explanation
        assert point.provenance["attachOnly"] is True
        assert "más" not in point.explanation
