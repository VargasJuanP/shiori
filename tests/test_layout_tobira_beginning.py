"""The laid-out Tobira: Beginning Japanese (scripts/layout_tobira_beginning.py), which only the website shows."""

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import WEBSITE_ONLY, blocks_html, layouts, one_card_per_lesson, with_website_sources  # noqa: E402

KANJI = re.compile("[㐀-鿿々]")
PAGES = {key: layout for key, layout in layouts().items() if key.startswith("tobira_beginning:")}


def strings(value):
    return re.findall(r'"((?:[^"\\]|\\.)*)"', json.dumps(value, ensure_ascii=False))


def words(text):
    """The Japanese of an example, whose remarks are in the language of the edition."""
    return re.sub(r"[^぀-ヿ㐀-鿿々]", "", text)


def examples(version):
    return [item for block in version["blocks"] for item in block.get("examples", [])]


def test_the_entries_are_in_the_order_of_the_books():
    assert [layout["number"] for layout in PAGES.values()] == list(range(1, 149))
    assert [layout["level"] for layout in PAGES.values()] == ["N5"] * 76 + ["N4"] * 72
    lessons = [int(layout["source"]["tags"][0].removeprefix("Lesson ")) for layout in PAGES.values()]
    assert lessons == sorted(lessons) and set(lessons) == set(range(1, 21))
    assert sum(not layout["grammar"] for layout in PAGES.values()) == 1
    assert all(not layout["url"] and "records" not in layout for layout in PAGES.values())


def test_the_spanish_has_everything_in_the_same_order():
    for key, layout in PAGES.items():
        source, spanish = layout["source"], layout["es"]
        assert len(source["tags"]) == len(spanish["tags"]) >= 1, key
        assert [words(item["ja"]) for item in examples(source)] == [words(item["ja"]) for item in examples(spanish)], key
        assert [bool(item.get("tr")) for item in examples(source)] == [bool(item.get("tr")) for item in examples(spanish)], key
        for kind in ("h", "sub", "note", "table", "list", "examples"):
            assert [len(block[kind]) if isinstance(block[kind], (list, dict)) else 1 for block in source["blocks"] if kind in block] == [
                len(block[kind]) if isinstance(block[kind], (list, dict)) else 1 for block in spanish["blocks"] if kind in block], (key, kind)
    assert sum(len(examples(layout["es"])) for layout in PAGES.values()) == 1122


def test_every_kanji_has_its_reading():
    for key, layout in PAGES.items():
        for text in strings([layout["source"]["title"], layout["source"]["blocks"], layout["es"]["blocks"], layout["es"]["title"]]):
            assert not KANJI.search(re.sub(r"\{[^{}|]+\|[ぁ-ヺー/]+\}", "", text)), (key, text)


def test_references_open_an_entry_of_the_books():
    found = [number for layout in PAGES.values() for number in re.findall(r"\]\(lesson:(\d+)\)", json.dumps(layout, ensure_ascii=False))]
    assert found and all(f"tobira_beginning:post-{number}" in PAGES for number in found)


def test_every_block_is_rendered():
    for key, layout in PAGES.items():
        for version in (layout["source"], layout["es"]):
            page = blocks_html(version["blocks"], lang="en")
            assert "](lesson:" not in page and "**" not in page and "~~" not in page and "__" not in page and not re.search(r"\{[^{}|]*\|", page), key


def test_the_file_is_up_to_date():
    import layout_tobira_beginning
    assert layout_tobira_beginning.build() == PAGES


def test_only_the_website_has_it():
    assert "tobira_beginning" in WEBSITE_ONLY
    corpus = {"sourceLabels": {}, "entries": [{"expression": "ながら", "variants": [], "contributions": []}]}
    assert one_card_per_lesson(corpus) == corpus
    points = one_card_per_lesson(with_website_sources(corpus), spanish=True)["entries"][0]["contributions"]
    assert "tobira_beginning:post-93" in {point["row_uid"] for point in points}
