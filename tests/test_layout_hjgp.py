"""The laid-out 日本語文型辞典, which the website shows in its English edition (scripts/layout_hjgp.py)."""

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import FRONT_MATTER, SAME_BOOK, blocks_html, furigana_corrected, layouts, one_card_per_lesson, plain_text, with_website_sources  # noqa: E402
from bugd.standard_sections import NAMES  # noqa: E402

KANJI = re.compile("[㐀-鿿々]")
PAGES = {key: layout for key, layout in layouts().items() if key.startswith("hjgp_en:")}


def strings(value):
    return re.findall(r'"((?:[^"\\]|\\.)*)"', json.dumps(value, ensure_ascii=False))


def words(text):
    """The Japanese of a sentence, whose remarks are in the language of the edition."""
    return re.sub(r"[^぀-ヿ㐀-鿿々]", "", text)


def examples(version):
    return [item for block in version["blocks"] for item in block.get("examples", [])]


def test_the_entries_are_in_the_order_of_the_book():
    assert [layout["number"] for layout in PAGES.values()] == list(range(1, 1088))
    assert [layout["source"]["title"] for layout in PAGES.values()][412:416] == ["ちょっと", "つ…つ", "つい", "ついて"]
    assert not any(key.startswith("hjgp:") for key in layouts())   # the Japanese original has the same entries


def test_every_record_of_both_editions_is_in_one_entry():
    records = [record for layout in PAGES.values() for record in layout["records"]]
    assert len(records) == len(set(records))
    assert set(records) | FRONT_MATTER == {f"{source}:{number}" for source, last in (("hjgp", 1245), ("hjgp_en", 1049))
                                           for number in range(1, last + 1)}


def test_an_entry_without_grammar_only_points_to_others():
    for key, layout in PAGES.items():
        only_points = not any("p" in block or "examples" in block for block in layout["source"]["blocks"])
        assert only_points == (not layout["grammar"]), key
        assert not only_points or any("see" in block for block in layout["source"]["blocks"]), key


def test_the_spanish_has_everything_in_the_same_order():
    for key, layout in PAGES.items():
        ours, spanish = layout["source"], layout["es"]
        added = ({"h": name} for name in NAMES.values()), ({"sub": name} for name in NAMES.values())
        added = [block for level in added for block in level]   # the standard headings of the Spanish edition
        assert [next(iter(block)) for block in ours["blocks"]] == [next(iter(block)) for block in spanish["blocks"] if block not in added], key
        assert [words(item["ja"]) for item in examples(ours)] == [words(item["ja"]) for item in examples(spanish)], key
        assert all(item.get("tr", "").strip() for item in examples(spanish)), key
        assert all(re.search("[a-záéíóúñ]", re.sub(r"\{[^}]*\}", "", block["p"])) for block in spanish["blocks"] if "p" in block), key
    assert sum(len(examples(layout["source"])) for layout in PAGES.values()) == 9288


def test_every_kanji_has_its_reading():
    for key, layout in PAGES.items():
        for text in strings([layout["source"]["blocks"], layout["es"]["blocks"]]):
            if text in {"(誤)", "(正)", "(例)"} or re.fullmatch(r"\(例\d+\)", text):   # the number of an example, which is no text
                continue
            assert not KANJI.search(re.sub(r"\{[^{}|]+\|[ぁ-ヺー]+\}", "", text)), (key, text)


def test_references_open_the_entry_they_name():
    for key, layout in PAGES.items():
        for version in (layout["source"], layout["es"]):
            for title, number in re.findall(r"\[([^\]]*)\]\(lesson:(\d+)\)", " ".join(strings(version["blocks"]))):
                target = plain_text(PAGES[f"hjgp_en:post-{number}"]["source"]["title"])
                assert plain_text(title).startswith(target), (key, title, target)


def test_every_block_is_rendered():
    for key, layout in PAGES.items():
        for version, lang in ((layout["source"], layout["language"]), (layout["es"], "es")):
            page = blocks_html(version["blocks"], lang=lang)
            assert "**" not in page and not re.search(r"\{[^{}|]*\|", page), key


def test_the_file_is_up_to_date():
    import layout_hjgp
    assert furigana_corrected(layout_hjgp.build()) == PAGES


def test_the_users_guide_keeps_its_page_and_is_no_entry():
    """The front matter of the English edition was a record: its address still works and no list shows it."""
    from bugd.website import grouped_entries, main_entries, source_entries
    guide = {"source": "hjgp_en", "source_id": "1", "row_uid": "hjgp_en:1", "explanation": "How to use it", "examples": []}
    corpus = one_card_per_lesson({"entries": [{"expression": "使い方", "variants": [], "contributions": [guide]}]}, spanish=True)
    entry = next(entry for entry in corpus["entries"] if entry["expression"] == "使い方")
    assert entry["contributions"] == [guide] and entry["ownTitle"] == "使い方"
    groups = grouped_entries(corpus)
    rows = source_entries(groups, main_entries(groups), {"hjgp_en": "日本語文型辞典"})["hjgp_en"]
    assert "hjgp_en:1" not in [row["u"] for row in rows]


def test_the_records_of_the_japanese_edition_are_the_same_entry():
    """The site shows the book once: a page that only the Japanese edition had shows the entry of the other one."""
    record = {"source": "hjgp", "source_id": "7", "row_uid": "hjgp:8", "examples": [{"ja": "例"}], "explanation": "説明"}
    corpus = {"sourceLabels": {"hjgp": "日本語文型辞典", "hjgp_en": "日本語文型辞典 英語版"},
              "entries": [{"expression": form, "variants": [], "contributions": [record]} for form in ("あげく", "あげくのはて")]}
    website = with_website_sources(corpus)
    assert SAME_BOOK == {"hjgp": "hjgp_en"} and "hjgp" not in website["sourceLabels"] and corpus["entries"][0]["contributions"] == [record]
    for english in (False, True):
        entries = {entry["expression"]: entry["contributions"] for entry in one_card_per_lesson(website, spanish=not english, english=english)["entries"]}
        assert [point["row_uid"] for point in entries["あげく"] if point["source"].startswith("hjgp")] == ["hjgp_en:post-6"]
        assert [point["row_uid"] for point in entries["あげくのはて"]] == ["hjgp_en:post-6"]
