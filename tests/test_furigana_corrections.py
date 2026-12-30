"""The wrong furigana of the lessons, corrected when they are read (furigana_corrections.json)."""

import json
import re

import pytest

from bugd.source_layout import FURIGANA, TEXTS, correct_furigana, layouts

RUBY = re.compile(r"\{([^{}|]+)\|([^{}|]+)\}")
CORRECTIONS = json.loads(FURIGANA.read_text(encoding="utf-8"))
SLIPS = json.loads(TEXTS.read_text(encoding="utf-8"))


def test_only_readings_change():
    assert CORRECTIONS.keys() <= layouts().keys()
    plain = lambda text: RUBY.sub(r"\1", text)  # noqa: E731
    for key, pairs in CORRECTIONS.items():
        for old, new in pairs:
            assert old != new and plain(old) == plain(new), key


def test_the_lessons_have_the_right_readings():
    for key, pairs in CORRECTIONS.items():
        text = json.dumps([layouts()[key]["source"], layouts()[key].get("es")], ensure_ascii=False)
        for old, new in pairs:
            assert json.dumps(old, ensure_ascii=False)[1:-1] not in text, (key, old)
    assert "{百発百中|ひゃっぱつひゃくちゅう}" in str(layouts()["quartet:post-131"]["source"])
    assert "{正|ただ}しく" in str(layouts()["edewakaru:post-7103043"]["source"])


def test_a_correction_without_its_text_is_an_error():
    pages = {"a": {"source": {"title": "{明日|あひ}"}}}
    correct_furigana(pages, {"a": [["{明日|あひ}", "{明日|あした}"]]})
    assert pages["a"]["source"]["title"] == "{明日|あした}"
    with pytest.raises(ValueError):
        correct_furigana(pages, {"a": [["{明日|あひ}", "{明日|あした}"]]})


def test_a_correction_of_the_text_leaves_its_furigana():
    assert SLIPS.keys() <= layouts().keys()
    for key, versions in SLIPS.items():
        assert versions.keys() <= {"source", "es"}, key
        for pairs in versions.values():
            for old, new in pairs:
                assert old != new and RUBY.findall(old) == RUBY.findall(new), key


def test_the_slips_of_the_text_are_gone():
    forms = [form for block in layouts()["bunpro:post-575"]["source"]["blocks"] for form in block.get("forms", [])]
    assert forms[-1] == "Noun + **じゃなくたって**"
    tables = [block["table"] for block in layouts()["genki:post-31"]["source"]["blocks"] if "table" in block]
    assert [table["rows"][0][-1] for table in tables] == ["{食|た}べません", "{飲|の}みません", "しません"]
    whole = {"a": {"source": {"title": "x", "blocks": ["x y", "x"]}}}
    correct_furigana(whole, {"a": [["^x$", "z"]]})
    assert whole["a"]["source"] == {"title": "z", "blocks": ["x y", "z"]}
