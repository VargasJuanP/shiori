"""The laid-out 日本語の森 JLPT この一冊で合格する (scripts/layout_nihongo_no_mori.py)."""

import collections
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import blocks_html, furigana_corrected, layouts, plain_text, standard_heading  # noqa: E402

KANJI = re.compile("[㐀-鿿々]")
BOOK = ROOT / "data" / "sources" / "nihongo_no_mori"
PAGES = {key: layout for key, layout in layouts().items() if key.startswith("nihongo_no_mori:")}
#: Formulas set over several lines in the N2 book, which the records keep in pieces: here they are whole.
SPATIAL = {"N2-121", "N2-132"}


def printed():
    """The entries of the producer's transcription, in the order of the site."""
    return {f"{level}-{row['printed_number']}": row for level in ("N3", "N2", "N1")
            for row in map(json.loads, (BOOK / f"{level}-reviewed-grammar.jsonl").read_text(encoding="utf-8").splitlines())}


def entries():
    return dict(zip(printed(), PAGES.values(), strict=True))


def letters(text):
    return collections.Counter(re.sub(r"[\s～〜*※（）()＋/=＝]", "", text.replace("Ｖ", "V")))


def texts(value):
    if isinstance(value, str):
        return [plain_text(value)]
    if isinstance(value, dict):
        return [text for item in value.values() for text in texts(item)]
    return [text for item in value for text in texts(item)] if isinstance(value, list) else []


def of(version, *kinds):
    return "".join(text for block in version["blocks"] for kind, value in block.items() if kind in kinds for text in texts(value))


def examples(version):
    return [item for block in version["blocks"] for item in block.get("examples", [])]


def test_the_books_go_from_the_easiest_to_the_hardest():
    assert [layout["number"] for layout in PAGES.values()] == list(range(1, 376))
    assert all(layout["grammar"] for layout in PAGES.values())
    assert [layout["records"] for layout in entries().values()] == [
        [f"nihongo_no_mori:{n}"] for n in (*range(266, 376), *range(131, 266), *range(1, 131))]
    for number, layout in entries().items():
        level, own = number.split("-")
        assert layout["level"] == level
        assert layout["source"]["tags"][0] == f"文法 {own}" and layout["es"]["tags"][0] == f"Gramática {own}"
        assert len(layout["source"]["tags"]) == len(layout["es"]["tags"]) >= 2


def test_nothing_of_the_books_is_lost_or_moved():
    for (number, row), layout in zip(printed().items(), entries().values(), strict=True):
        source = layout["source"]
        assert letters(plain_text(source["title"])) == letters(row["title_as_printed"]), number
        assert letters(of(source, "sense")) == letters("".join(item["text"] for item in row["meanings"])), number
        told = "".join(item["text"] for item in row["connection_rules"] + row["formation_examples"])
        if number not in SPATIAL:
            # the samples are separated by their place in a list instead of by a slash
            assert letters(of(source, "forms", "list", "note")) - letters("、") == letters(told) - letters("、"), number
        shown = [plain_text(item["ja"]) for item in examples(source)]
        if number == "N3-79":   # the table of contractions under its last example was read as part of it
            shown[-1] += of(source, "sub", "table")
        assert [item["n"] for item in examples(source)] == [item["printed_number"] for item in row["examples"]], number
        assert [letters(text) - letters("→") for text in shown] == [letters(item["text"]) - letters("→") for item in row["examples"]], number
        order = [kind for block in source["blocks"] for kind in block if kind not in ("h", "sub")]
        assert order == sorted(order, key=lambda kind: ("sense", "forms", "list", "note", "examples", "table").index(kind) if kind in ("sense", "examples", "table") else 1), number


def test_the_spanish_says_the_same_in_the_same_order():
    for key, layout in PAGES.items():
        source, spanish = layout["source"]["blocks"], layout["es"]["blocks"]
        same = {"list": "table"}   # the short samples have their translation beside them
        assert [same.get(kind, kind) for block in source for kind in block] == [kind for block in spanish for kind in block], key
        for a, b in zip(source, spanish, strict=True):
            (kind, left), (_, right) = *a.items(), *b.items()
            if kind == "list":
                assert [item.replace("★", "").strip() for item in left] == [row[0].replace("★", "").strip() for row in right["rows"]], key
                assert all(("uso especial" in row[1]) == row[0].startswith("★") for row in right["rows"]), key
                assert all(row[0].strip() and row[1].strip(" ?") for row in right["rows"]), key
            elif kind == "examples":
                assert [(item["n"], item["ja"]) for item in left] == [(item["n"], item["ja"]) for item in right], key
                for item in right:
                    assert item["tr"].strip() and item["tr"].count("\n") == item["ja"].count("\n"), (key, item)
                    assert not KANJI.search(re.sub(r"\{[^{}|]+\|[^{}]+\}|「[^」]*」|\([^)]*\)|«[^»]*»", "", item["tr"])), (key, item)
            elif kind in ("sense", "forms"):
                assert len(left) == len(right), key
            elif kind == "table":
                assert len(left["rows"]) == len(right["rows"]), key
        assert not re.search(r"～|“|”|√|（", json.dumps([{k: v for k, v in block.items() if k in ("sense", "p", "note")} for block in spanish], ensure_ascii=False)), key
    assert sum(len(examples(layout["es"])) for layout in PAGES.values()) == 1125


def test_the_spanish_spells_the_symbols_out():
    for key, layout in entries().items():
        formulas = [text for block in layout["es"]["blocks"] for text in block.get("forms", [])]
        for text in formulas:
            assert not re.search(r"(?<![A-Za-z])[VN](?![a-zú])|[イナ]A|＋|\{普通形", text), (key, text)
        assert [standard_heading(block["h"]) for block in layout["es"]["blocks"] if "h" in block][-1] == "Ejemplos", key


def test_every_kanji_has_its_reading():
    for key, layout in PAGES.items():
        for text in re.findall(r'"((?:[^"\\]|\\.)*)"', json.dumps([layout["source"]["blocks"], layout["es"]["blocks"], layout["es"]["title"]], ensure_ascii=False)):
            assert not KANJI.search(re.sub(r"\{[^{}|]+\|[ぁ-ヺー/]+\}", "", text)), (key, text)


def test_every_block_is_rendered():
    for key, layout in PAGES.items():
        for version in (layout["source"], layout["es"]):
            page = blocks_html(version["blocks"], lang="en")
            assert "**" not in page and "~~" not in page and "{" not in page, key


def test_the_file_is_up_to_date():
    import layout_nihongo_no_mori
    assert furigana_corrected(layout_nihongo_no_mori.build()) == PAGES


def test_a_record_filed_elsewhere_does_not_come_back_beside_its_entry():
    """行きつ戻りつ was moved from つつ to つ〜つ as an old record; its laid-out entry takes its place."""
    from bugd.source_layout import one_card_per_lesson
    old = {"source": "nihongo_no_mori", "source_id": "N1-116", "row_uid": "nihongo_no_mori:116"}
    other = {"source": "somewhere", "source_id": "1", "row_uid": "somewhere:1"}
    corpus = one_card_per_lesson({"entries": [
        {"expression": "つつ", "variants": [], "contributions": [old, other]}, {"expression": "つ〜つ", "variants": [], "contributions": [other]}]}, spanish=True)
    assert "nihongo_no_mori:116" not in {point["row_uid"] for entry in corpus["entries"] for point in entry["contributions"]}
