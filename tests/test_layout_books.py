"""The laid-out textbooks: Quartet, とびら and みんなの日本語 (scripts/layout_books.py)."""

import collections
import importlib
import pathlib
import re
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import blocks_html, furigana_corrected, layouts, one_card_per_lesson, plain_text  # noqa: E402

BOOKS = {"quartet": ("layout_quartet", "Quartet", 135, 140), "tobira": ("layout_tobira", "Tobira", 247, 247),
         "minna_shokyu": ("layout_minna", "Shokyu", 253, 242), "minna_chukyu": ("layout_minna", "Chukyu", 226, 226)}
#: Words of the transcriptions that say what a part is: the layout says it with a block or a heading.
LABELS = re.compile(r"\*\*(?:Patterns?|Part|Notes?|Exercises|Keys?|答え|Ejemplos?|Significado|Estructura)[^*\n]*\*\*|\b(?:Pattern|Part|Ejemplos?|Significado|Estructura)\b|\| Form [^\n]*")
LETTERS = re.compile(r"[A-Za-zぁ-ヺー㐀-鿿①-⑳㉑-㊿]")


def book(source):
    module, name, *_ = BOOKS[source]
    return getattr(importlib.import_module(module), name)()


def texts(value):
    if isinstance(value, str):
        return [plain_text(value)]
    return [text for item in (value.values() if isinstance(value, dict) else value) for text in texts(item)]


def test_every_entry_of_the_books_is_there_and_numbered_in_their_order():
    for source, (_, _, entries, records) in BOOKS.items():
        pages = {key: layout for key, layout in layouts().items() if key.startswith(source + ":")}
        assert list(pages) == [f"{source}:post-{number}" for number in range(1, entries + 1)]
        assert [layout["number"] for layout in pages.values()] == list(range(1, entries + 1))
        old = [record for layout in pages.values() for record in layout["records"]]
        assert len(old) == len(set(old)) == records, source


@pytest.mark.parametrize("source", BOOKS)
def test_no_text_of_a_book_is_lost(source):
    """Every letter of an entry of the transcription is in its layout, or in a label that became a block."""
    if source in ("quartet", "minna_shokyu", "minna_chukyu"):
        allowed = {"quartet": 60, "minna_shokyu": 60, "minna_chukyu": 40}[source]   # the labels, that are blocks now
    else:
        allowed = 0
    for page in book(source).read():
        ours = layouts()[f"{source}:post-{page.number}"]["source"]
        raw = LABELS.sub("", "\n".join(page.lines)).replace("<br>", " ") + page.title
        missing = collections.Counter(LETTERS.findall(raw)) - collections.Counter(LETTERS.findall("".join(texts(ours))))
        japanese = "".join(letter for letter in missing.elements() if not re.match("[A-Za-z]", letter))
        assert not set(japanese) - set("答え"), (source, page.number, japanese)
        assert sum(missing.values()) <= allowed, (source, page.number, missing)


def test_the_spanish_of_the_books_says_the_same_in_the_same_order(monkeypatch):
    with monkeypatch.context() as patched:   # before the Spanish loses the exercises about drawings (`bugd.practice`)
        patched.setattr("layout_books.drop_undoable", lambda pages: pages)
        whole = furigana_corrected(book("quartet").build(partial=False)[0])
    examples = lambda version: [item for block in version["blocks"] for item in block.get("examples", [])]  # noqa: E731
    for source in BOOKS:
        for key, layout in ((key, layout) for key, layout in layouts().items() if key.startswith(source + ":")):
            ours, theirs = examples(layout["source"]), examples(whole.get(key, layout)["es"])
            assert [(item.get("n"), item.get("ja")) for item in ours] == [(item.get("n"), item.get("ja")) for item in theirs], key
            # Same blocks; the Spanish only adds headings.
            kinds = lambda version: [kind for block in version["blocks"] for kind in block if kind not in ("h", "sub")]  # noqa: E731
            assert kinds(layout["source"]) == kinds(whole.get(key, layout)["es"]), key
            if layout["language"] == "en":
                assert all(item.get("tr") for item in theirs), key
            else:   # a book in Spanish keeps its own translations
                assert ours == theirs, key
            for item in theirs:
                said = item.get("tr", "")
                assert not said or re.search("[a-záéíóúñ]{2}", re.sub(r"\{[^{}|]*\|[^{}]*\}", "", said)), (key, said)
                assert "____" not in said, (key, said)
            for version, lang in (("source", layout["language"]), ("es", "es")):
                blocks = layout[version]["blocks"]
                shown = blocks_html(blocks, lang, lambda target: f"post-{target}")
                assert not re.search(r"\*\*|~~|\{[^{}]*\||\]\((?:lesson|entry)", re.sub("<[^>]+>", " ", shown)), key
                for target in re.findall(r"\(lesson:(\d+)\)", str(blocks)):
                    assert f"{source}:post-{target}" in layouts() and int(target) != layout["number"], key


def test_an_old_record_finds_its_entry():
    record = {"source": "quartet", "source_id": "L1-5", "row_uid": "quartet:9", "explanation": "old", "examples": [], "provenance": {}}
    corpus = {"entries": [{"expression": "x", "contributions": [record]}]}
    found = {entry["expression"]: entry["contributions"] for entry in one_card_per_lesson(corpus, spanish=True)["entries"]}
    assert [point["row_uid"] for point in found["x"]] == ["quartet:post-5"]
    assert found["x"][0]["provenance"]["producerLinks"] == []   # a book has no address


def test_an_entry_without_grammar_has_a_page_of_its_own():
    """A greeting or a reading strategy is in the list of its source, and not in the library."""
    from bugd.site_links import grammar_slug
    from bugd.website import grouped_entries, lesson_href, main_entries, point_page, search_record, source_entries
    key = "minna_shokyu:post-66"   # アジアストアですか
    assert not layouts()[key]["grammar"]
    assert {k for k, layout in layouts().items() if not layout["grammar"] and not k.startswith(("dojg:", "all_about_particles:", "shin_kanzen:", "try_jlpt:", "sou_matome:", "genki:", "hjgp_en:", "donna_toki:",
                                                                                                       "tobira_beginning:"))} == {
        "quartet:post-85", "quartet:post-130", key}
    record = {"source": "minna_shokyu", "source_id": "L1-1", "row_uid": "minna_shokyu:1", "explanation": "old", "examples": [], "provenance": {}}
    groups = grouped_entries(one_card_per_lesson({"entries": [{"expression": "です", "contributions": [record]}]}, spanish=True))
    main_of = main_entries(groups)
    rows = source_entries(groups, main_of, {"minna_shokyu": "みんなの日本語 初級"})["minna_shokyu"]
    row = next(row for row in rows if row["u"] == key)
    assert row["g"] == [] and row["p"] == [key, grammar_slug(key), "アジアストアですか"] and row["n"] == 66
    assert search_record(groups[key], spanish=True)["title"] == "アジアストアですか"
    page = point_page(groups[key], {"minna_shokyu": "みんなの日本語 初級"}, groups[key], english=False, spanish=True, main=key)
    assert '<h1 lang="ja">アジアストアですか</h1>' in page and 'href="../../../es/sources/minna_shokyu/"' in page and 'data-study-expression="アジアストアですか"' in page
    assert key not in re.sub("<[^>]+>", "", page)
    assert lesson_href("minna_shokyu", 66, root="", english=False, spanish=True) == f"es/grammar/{grammar_slug(key)}/#row={key}"
