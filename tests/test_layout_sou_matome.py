"""The laid-out 日本語総まとめ 文法 (scripts/layout_sou_matome.py), which only the website shows."""

import collections
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import WEBSITE_ONLY, blocks_html, furigana_corrected, layouts, one_card_per_lesson, with_website_sources  # noqa: E402

KANJI = re.compile("[㐀-鿿々]")
PAGES = {key: layout for key, layout in layouts().items() if key.startswith("sou_matome:")}


def strings(value):
    return re.findall(r'"((?:[^"\\]|\\.)*)"', json.dumps(value, ensure_ascii=False))


def examples(version):
    return [item for block in version["blocks"] for item in block.get("examples", [])]


def test_the_books_go_from_the_easiest_to_the_hardest():
    assert [layout["number"] for layout in PAGES.values()] == list(range(1, 682))
    assert [layout["level"] for layout in PAGES.values()] == ["N5"] * 64 + ["N4"] * 87 + ["N3"] * 138 + ["N2"] * 199 + ["N1"] * 193
    assert not any(layout["url"] or "records" in layout for layout in PAGES.values())
    assert sum(not layout["grammar"] for layout in PAGES.values()) == 0


def test_the_spanish_has_everything_in_the_same_order():
    for key, layout in PAGES.items():
        source, spanish = layout["source"], layout["es"]
        assert len(source["tags"]) == len(spanish["tags"]) >= 1, key
        assert [(item.get("n"), item["ja"]) for item in examples(source)] == [(item.get("n"), item["ja"]) for item in examples(spanish)], key
        assert all(item["tr"].strip() for item in examples(spanish)), key
        for kind in ("forms", "table", "list", "examples"):
            assert [len(block[kind]) for block in source["blocks"] if kind in block] == [
                len(block[kind]) for block in spanish["blocks"] if kind in block], (key, kind)
    assert sum(len(examples(layout["es"])) for layout in PAGES.values()) == 1875


def test_every_kanji_has_its_reading():
    for key, layout in PAGES.items():
        for text in strings([layout["source"]["blocks"], layout["es"]["blocks"], layout["es"]["title"]]):
            if text == "例":   # the mark of an example, where a number goes
                continue
            assert not KANJI.search(re.sub(r"\{[^{}|]+\|[ぁ-ヺー/]+\}", "", text)), (key, text)


def test_references_open_an_entry_of_the_same_book_or_of_an_easier_one():
    for key, layout in PAGES.items():
        for number in re.findall(r"\]\(lesson:(\d+)\)", json.dumps(layout, ensure_ascii=False)):
            assert PAGES[f"sou_matome:post-{number}"]["level"] >= layout["level"], (key, number)


def test_every_block_is_rendered():
    for key, layout in PAGES.items():
        for version in (layout["source"], layout["es"]):
            page = blocks_html(version["blocks"], lang="en")
            assert "**" not in page and "~~" not in page and "{" not in page, key


def test_the_file_is_up_to_date():
    import layout_sou_matome
    assert furigana_corrected(layout_sou_matome.build()) == PAGES


def test_only_the_website_has_it():
    """The published corpus, which the dictionaries are made from, does not change; the site's one has every entry."""
    published = {"sourceLabels": {"somewhere": "Somewhere"}, "entries": [{"expression": "ことにする", "variants": [], "contributions": [
        {"source": "somewhere", "source_id": "1", "row_uid": "somewhere:1"}]}]}
    assert one_card_per_lesson(published) == published
    website = with_website_sources(published)
    assert published["sourceLabels"].keys() == {"somewhere"} and website["sourceLabels"].keys() == {"somewhere", *WEBSITE_ONLY}
    assert not PAGES.keys() & {point["row_uid"] for entry in one_card_per_lesson(website, english=True)["entries"]
                               for point in entry["contributions"]}   # it has no English
    found = collections.Counter(point["row_uid"] for entry in one_card_per_lesson(website, spanish=True)["entries"]
                                for point in entry["contributions"])
    own = {key for key, layout in PAGES.items() if not layout["grammar"]}
    assert own <= set(found) and "somewhere:1" in found


def test_spanish_references_use_the_spanish_title():
    """A reference to an entry whose title is translated is not left with the Japanese one."""
    for key, layout in PAGES.items():
        for block in layout["es"]["blocks"]:
            for text, number in re.findall(r"\[([^\]]*)\]\(lesson:(\d+)\)", " ".join(block.get("see", []))):
                target = PAGES[f"sou_matome:post-{number}"]
                assert text == target["es"]["title"] or text != target["source"]["title"], (key, text)
