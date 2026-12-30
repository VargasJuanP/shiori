"""The entries that bring the sources of a grammar point together (data/synthesis)."""

import re

import pytest

from bugd import synthesis
from bugd.source_layout import blocks_html, layouts

HEAD = "gramática: うちに\nniveles: N3 N2\ntambién: 内に · ないうちに\npárrafo: Mientras.\nquitar: imabi:post-541 > ったら\n---\n"


def test_the_text_becomes_blocks():
    entry = synthesis.parse(HEAD + "## Uso\nUn párrafo.\n+ A + うちに\n- × {熱|あつ}い = Caliente. // → Nota.\n| a | b |\n| {熱|あつ}い | c |\n% Solo aquí.\n")
    assert (entry["levels"], entry["forms"], entry["remove"]) == (["N3", "N2"], ["内に", "ないうちに"], {"imabi:post-541": "ったら"})
    assert entry["blocks"] == [{"h": "Uso"}, {"p": "Un párrafo."}, {"forms": ["A + うちに"]},
                               {"examples": [{"n": "×", "ja": "{熱|あつ}い", "tr": "Caliente.\n→ Nota."}]},
                               {"table": {"head": ["a", "b"], "rows": [["{熱|あつ}い", "c"]]}}]
    assert synthesis.parse(HEAD + "% Solo aquí.\n", local=True)["blocks"] == [{"p": "Solo aquí."}]


def test_a_card_text_that_would_be_cut_is_refused():
    with pytest.raises(ValueError):
        synthesis.parse(HEAD.replace("Mientras.", "a" * (synthesis.LIMIT + 1)) + "Texto.")


def test_a_lesson_goes_to_the_grammar_it_is_about():
    lessons = {"imabi:post-541": {"grammar": ["たら", "うちに"]}}
    synthesis.refile(lessons, {"うちに": synthesis.parse(HEAD + "Texto.")})
    assert lessons["imabi:post-541"]["grammar"] == ["たら", "ったら"]


def test_every_entry_is_whole():
    for local in (False, True):
        for name, entry in synthesis.entries(local=local).items():
            assert entry["blocks"] and entry["summary"] and "·" not in name, name
            assert set(entry["levels"]) <= {"N5", "N4", "N3", "N2", "N1"}, name
            assert name not in entry["forms"] and len(set(entry["forms"])) == len(entry["forms"]), name
            assert not re.search(r"[㐀-鿿]", "".join(re.findall(r"\|([^{}|]+)\}", str(entry["blocks"])))), name
            for block in entry["blocks"]:
                if "table" in block:
                    assert all(len(row) == len(block["table"]["head"]) for row in block["table"]["rows"]), (name, block)
            shown = blocks_html(entry["blocks"], "es", str)
            assert not re.search(r"\*\*|__|\]\(|\{[^{}]*\|", shown), name
            plain = re.sub(r"<ruby>.*?</ruby>", "", shown)
            assert not re.findall(r"[㐀-鿿]+", re.sub(r"<[^>]+>", "", plain)), name   # every kanji has its reading


def test_the_lessons_named_exist():
    for name, entry in synthesis.entries().items():
        for key in [*entry["remove"], *entry["add"]]:
            assert key in layouts() or key.startswith("maggie_sensei:"), (name, key)
