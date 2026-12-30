"""The laid-out どんなときどう使う 日本語表現文型辞典 (scripts/layout_donna_toki.py)."""

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import blocks_html, furigana_corrected, layouts, plain_text  # noqa: E402

KANJI = re.compile("[㐀-鿿々]")
PAGES = {key: layout for key, layout in layouts().items() if key.startswith("donna_toki:")}


def strings(value):
    return re.findall(r'"((?:[^"\\]|\\.)*)"', json.dumps(value, ensure_ascii=False))


def words(text):
    """The Japanese of a sentence, whose remarks are in the language of the edition."""
    return re.sub(r"[^぀-ヿ㐀-鿿々]", "", text)


def examples(version):
    return [item for block in version["blocks"] for item in block.get("examples", [])]


def test_the_entries_are_in_the_order_of_the_book():
    assert [layout["number"] for layout in PAGES.values()] == list(range(1, 634))
    titles = [plain_text(layout["es"]["title"]) for layout in PAGES.values()]
    assert (titles[0], titles[1], titles[630], titles[631]) == (
        "あいだ", "あいだに", "んばかりに", "動詞の活用表: tabla de conjugación de los verbos")


def test_every_record_is_in_one_entry():
    records = [record for layout in PAGES.values() for record in layout["records"]]
    assert len(records) == len(set(records))
    assert set(records) == {f"donna_toki:{number}" for number in range(1, 1083)}


def test_only_the_conjugation_tables_at_the_end_explain_no_grammar():
    assert [layout["number"] for layout in PAGES.values() if not layout["grammar"]] == [632]
    assert all(any("table" in block for block in PAGES[f"donna_toki:post-{number}"][version]["blocks"])
               for number in (632, 633) for version in ("source", "es"))


def test_the_spanish_has_everything_in_the_same_order():
    for key, layout in PAGES.items():
        ours, spanish = layout["source"], layout["es"]
        assert [words(item["ja"]) for item in examples(ours)] == [words(item["ja"]) for item in examples(spanish)], key
        assert all(item.get("tr", "").strip() for item in examples(spanish)), key
        assert all(re.search("[a-záéíóúñ]", re.sub(r"\{[^}]*\}", "", block["p"])) for block in spanish["blocks"] if "p" in block), key
    assert sum(len(examples(layout["source"])) for layout in PAGES.values()) == 2725


def test_every_kanji_has_its_reading():
    for key, layout in PAGES.items():
        for text in strings([layout["source"]["blocks"], layout["es"]["blocks"]]):
            assert not KANJI.search(re.sub(r"\{[^{}|]+\|[ぁ-ヺー]+\}", "", text)), (key, text)


def test_references_open_the_entry_they_name():
    for key, layout in PAGES.items():
        for version in ("source", "es"):
            for title, number in re.findall(r"\[([^\]]*)\]\(lesson:(\d+)\)", "\n".join(strings(layout[version]["blocks"]))):
                assert plain_text(title) == plain_text(PAGES[f"donna_toki:post-{number}"][version]["title"]), (key, title)


def test_a_reference_of_the_entry_is_not_part_of_its_last_example():
    page = blocks_html(PAGES["donna_toki:post-1"]["es"]["blocks"], lang="es")
    assert "example-see" not in page and page.index("layout-see") > page.rindex("8/31")


def test_every_block_is_rendered():
    for key, layout in PAGES.items():
        for version, lang in ((layout["source"], layout["language"]), (layout["es"], "es")):
            page = blocks_html(version["blocks"], lang=lang)
            assert "**" not in page and not re.search(r"\{[^{}|]*\|", page), key


def test_the_file_is_up_to_date():
    import layout_donna_toki
    assert furigana_corrected(layout_donna_toki.build()) == PAGES
