"""The laid-out GENKI I and II (scripts/layout_genki.py), which only the website shows."""

import collections
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import WEBSITE_ONLY, blocks_html, furigana_corrected, layouts, one_card_per_lesson, with_website_sources  # noqa: E402

KANJI = re.compile("[㐀-鿿々]")
PAGES = {key: layout for key, layout in layouts().items() if key.startswith("genki:")}


def strings(value):
    return re.findall(r'"((?:[^"\\]|\\.)*)"', json.dumps(value, ensure_ascii=False))


def words(text):
    """The Japanese of an example, whose speakers and remarks are in the language of the edition."""
    return re.sub(r"[^぀-ヿ㐀-鿿々]", "", text)


def examples(version):
    return [item for block in version["blocks"] for item in block.get("examples", [])]


def test_the_lessons_are_in_the_order_of_the_books():
    assert [layout["number"] for layout in PAGES.values()] == list(range(1, 205))
    assert [layout["level"] for layout in PAGES.values()] == ["N5"] * 123 + ["N4"] * 81
    assert not any(layout["url"] or "records" in layout for layout in PAGES.values())
    assert sum(not layout["grammar"] for layout in PAGES.values()) == 11


def test_the_spanish_has_everything_in_the_same_order():
    for key, layout in PAGES.items():
        source, spanish = layout["source"], layout["es"]
        assert len(source["tags"]) == len(spanish["tags"]) >= 1, key
        assert "{" not in "".join(source["tags"] + spanish["tags"]), key   # a tag is plain text
        assert [words(item["ja"]) for item in examples(source)] == [words(item["ja"]) for item in examples(spanish)], key
        assert all(item.get("tr", "").strip() or item["ja"].startswith("×") for item in examples(spanish)), key
        for kind in ("forms", "table", "list", "examples"):
            assert [len(block[kind]) for block in source["blocks"] if kind in block] == [
                len(block[kind]) for block in spanish["blocks"] if kind in block], (key, kind)
    assert sum(len(examples(layout["es"])) for layout in PAGES.values()) == 648


def test_every_kanji_has_its_reading():
    for key, layout in PAGES.items():
        for text in strings([layout["source"]["blocks"], layout["es"]["blocks"], layout["es"]["title"]]):
            assert not KANJI.search(re.sub(r"\{[^{}|]+\|[ぁ-ヺー/]+\}", "", text)), (key, text)


def test_references_open_an_entry_of_the_books():
    for key, layout in PAGES.items():
        for number in re.findall(r"\]\(lesson:(\d+)\)", json.dumps(layout, ensure_ascii=False)):
            assert f"genki:post-{number}" in PAGES, (key, number)


def test_every_block_is_rendered():
    for key, layout in PAGES.items():
        for version in (layout["source"], layout["es"]):
            page = blocks_html(version["blocks"], lang="en")
            assert "**" not in page and "~~" not in page and not re.search(r"\{[^{}|]*\|", page), key


def test_the_file_is_up_to_date():
    import layout_genki
    assert furigana_corrected(layout_genki.build()) == PAGES


def test_only_the_website_has_it():
    """The published corpus, which the dictionaries are made from, does not change; the site's one has every entry."""
    published = {"sourceLabels": {"somewhere": "Somewhere"}, "entries": [{"expression": "ことにする", "variants": [], "contributions": [
        {"source": "somewhere", "source_id": "1", "row_uid": "somewhere:1"}]}]}
    assert one_card_per_lesson(published) == published
    website = with_website_sources(published)
    assert published["sourceLabels"].keys() == {"somewhere"} and website["sourceLabels"].keys() == {"somewhere", *WEBSITE_ONLY}
    assert one_card_per_lesson(website, english=True) != website   # the only one of them in English
    found = collections.Counter(point["row_uid"] for entry in one_card_per_lesson(website, spanish=True)["entries"]
                                for point in entry["contributions"])
    own = {key for key, layout in PAGES.items() if not layout["grammar"]}
    assert own <= set(found) and "somewhere:1" in found


def test_spanish_references_use_the_spanish_title():
    """A reference to an entry whose title is translated is not left with the Japanese one."""
    for key, layout in PAGES.items():
        for block in layout["es"]["blocks"]:
            for text, number in re.findall(r"\[([^\]]*)\]\(lesson:(\d+)\)", " ".join(block.get("see", []))):
                target = PAGES[f"genki:post-{number}"]
                assert text == target["es"]["title"] or text != target["source"]["title"], (key, text)


def test_the_tags_of_a_card_are_plain_text():
    """The label beside the level is not laid out: furigana marks would show as they are written."""
    corpus = with_website_sources({"sourceLabels": {}, "entries": [{"expression": form, "contributions": []} for form in ("とき", "ば")]})
    points = [point for entry in one_card_per_lesson(corpus)["entries"] for point in entry["contributions"]]
    assert {"shin_kanzen", "genki"} <= {point["source"] for point in points}
    assert not any("{" in point["provenance"].get("register", "") for point in points)
