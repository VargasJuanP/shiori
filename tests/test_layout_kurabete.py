"""The laid-out くらべてわかる books (scripts/layout_kurabete.py, scripts/layout_kurabete_joshi.py)."""

import json
import pathlib
import re
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import blocks_html, furigana_corrected, layouts, plain_text  # noqa: E402

KANJI = re.compile("[㐀-鿿々]")
BOOKS = {source: {key: layout for key, layout in layouts().items() if key.startswith(source + ":")}
         for source in ("kurabete", "kurabete_joshi")}
ENTRIES = {**BOOKS["kurabete"], **BOOKS["kurabete_joshi"]}


def strings(value):
    return re.findall(r'"((?:[^"\\]|\\.)*)"', json.dumps(value, ensure_ascii=False))


def words(text):
    """The Japanese of a sentence, whose remarks are in the language of the edition."""
    return re.sub(r"[^぀-ヿ㐀-鿿々]", "", re.sub(r"（[^（）]*）|〔[^〔〕]*〕", "", re.sub(r"\{([^{}|]+)\|[^{}|]+\}", r"\1", text)))


def examples(version):
    return [item for block in version["blocks"] for item in block.get("examples", [])]


@pytest.mark.parametrize("source, entries, count", [("kurabete", 510, 6048), ("kurabete_joshi", 112, 3327)])
def test_the_entries_are_in_the_order_of_the_books(source, entries, count):
    assert [layout["number"] for layout in BOOKS[source].values()] == list(range(1, entries + 1))
    assert all(layout["grammar"] for layout in BOOKS[source].values())
    assert sum(len(examples(layout["source"])) for layout in BOOKS[source].values()) == count


@pytest.mark.parametrize("source, count", [("kurabete", 363), ("kurabete_joshi", 112)])
def test_every_record_is_in_one_entry(source, count):
    records = [record for layout in BOOKS[source].values() for record in layout["records"]]
    assert sorted(records) == sorted(f"{source}:{number}" for number in range(1, count + 1))


def test_the_spanish_has_everything_in_the_same_order():
    for key, layout in ENTRIES.items():
        ours, spanish = examples(layout["source"]), examples(layout["es"])
        assert [words(item["ja"]) for item in ours] == [words(item["ja"]) for item in spanish], key
        assert all(item.get("tr", "").strip() for item in spanish), key


def test_every_kanji_has_its_reading():
    for key, layout in ENTRIES.items():
        for text in strings([layout["source"]["blocks"], layout["es"]["blocks"]]):
            assert not KANJI.search(re.sub(r"\{[^{}|]+\|[ぁ-ヺー]+\}", "", text)), (key, text)


def test_references_open_the_entry_they_name():
    for key, layout in ENTRIES.items():
        for version in ("source", "es"):
            for title, number in re.findall(r"\[([^\]]*)\]\(lesson:(\d+)\)", "\n".join(strings(layout[version]["blocks"]))):
                target = ENTRIES[f"{key.split(':')[0]}:post-{number}"][version]["title"]
                assert plain_text(title) == plain_text(target), (key, title)


def test_every_block_is_rendered():
    for key, layout in ENTRIES.items():
        for version, lang in ((layout["source"], layout["language"]), (layout["es"], "es")):
            page = blocks_html(version["blocks"], lang=lang)
            assert "**" not in page and not re.search(r"\{[^{}|]*\|", page), key


def test_the_files_are_up_to_date():
    import layout_kurabete
    import layout_kurabete_joshi
    assert furigana_corrected(layout_kurabete.build()) == BOOKS["kurabete"] and furigana_corrected(layout_kurabete_joshi.build()) == BOOKS["kurabete_joshi"]
