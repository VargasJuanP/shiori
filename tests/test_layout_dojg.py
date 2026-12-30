"""The laid-out DOJG: A Dictionary of Basic, Intermediate and Advanced Japanese Grammar (scripts/layout_dojg.py)."""

import collections
import json
import pathlib
import re
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import blocks_html, furigana_corrected, inline_html, label_lines, layouts, plain_text  # noqa: E402

JAPANESE = re.compile("[ぁ-ヺー㐀-鿿]")
PAGES = {key: layout for key, layout in layouts().items() if key.startswith("dojg:")}


def texts(value):
    if isinstance(value, str):
        return [plain_text(value)]
    if isinstance(value, dict):
        return [text for key, item in value.items() if key != "parts" for text in texts(item)]
    return [text for item in value for text in texts(item)] if isinstance(value, list) else []


def examples(version):
    return [item for block in version["blocks"] for item in block.get("examples", [])]


def spoken(node):
    """The text of an entry of the producer's file, without its furigana."""
    if isinstance(node, str):
        return node
    if isinstance(node, list):
        return "".join(map(spoken, node))
    return "" if node.get("tag") == "rt" else spoken(node.get("content") or "")


def test_the_three_books_are_whole_and_numbered_in_their_order():
    assert list(PAGES) == [f"dojg:post-{number}" for number in range(1, 673)]
    assert [layout["number"] for layout in PAGES.values()] == list(range(1, 673))
    books = [layout["source"]["tags"][0].split(",")[0] for layout in PAGES.values()]
    assert books == sorted(books, key=["Basic", "Intermediate", "Advanced"].index)
    records = [record for layout in PAGES.values() for record in layout["records"]]
    assert len(records) == len(set(records))
    points = ROOT / "data" / "sources" / "dojg" / "points.jsonl"   # `make acquire` writes it, the repository does not hold it
    if points.is_file():
        assert len(records) == len(points.read_text(encoding="utf-8").splitlines())


# Letters of the producer's file that the pages of the books print otherwise (each looked up in the scans), or that it says twice.
PRINTED = {
    "Basic 190": "止勤勤", "Basic 223": "鐘", "Basic 269": "く", "Basic 431": "す", "Basic 438": "何",
    "Basic 445": "ルキカタユ光光", "Basic 536": "ス", "Basic 547": "ククベベトトヨヨ", "Basic 572": "いまし", "Basic 609": "聞",
    "Basic 669": "スイレナ", "Intermediate 109": "仕仕", "Intermediate 232": "訴え", "Intermediate 265": "は",
    "Intermediate 564": "や", "Advanced 82": "しま", "Advanced 272": "ぁ", "Advanced 341": "れ",
}


def test_no_japanese_of_an_entry_is_lost():
    """Every kana and kanji the producer's file prints for a page of the books is in its layout, references apart."""
    ours, theirs = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    seen = set()   # an entry with several spellings is there once for each
    for layout in PAGES.values():
        book, _, pages = layout["source"]["tags"][0].partition(", ")
        first = re.search(r"\d+", pages)
        ours[book, first and first[0]].update(JAPANESE.findall("".join(texts(layout["source"]))))
    with zipfile.ZipFile(ROOT / "data" / "sources" / "dojg" / "dojg_v2.zip") as archive:
        for name in archive.namelist():
            if re.fullmatch(r"term_bank_\d+\.json", name):
                for row in json.loads(archive.read(name)):
                    text = spoken(row[5])
                    if text not in seen and (match := re.search(r"(Basic|Intermediate|Advanced) pp?\. (\d+)", text)):
                        seen.add(text)
                        text = re.sub(r"[(（]?[⇒⇨](?:[^()（）]|[(（][^()（）]*[)）])*[)）]?|Related.*?(?=Key Sentence|Formation|$)", "", text)
                        theirs[match[1], match[2]].update(JAPANESE.findall(text))
    assert len(theirs) > 600
    lost = {page: "".join((count - ours[page]).elements()) for page, count in theirs.items() if count - ours[page]}
    assert {" ".join(page): letters for page, letters in lost.items()} == PRINTED


def test_the_spanish_says_the_same_in_the_same_order():
    def sentences(version):   # the names of the speakers and what brackets say are in the language of the edition
        return [(item.get("n"), JAPANESE.findall(plain_text(item.get("ja", "")))) for item in examples(version)]
    for key, layout in PAGES.items():
        source, spanish = layout["source"], layout["es"]
        assert [block for block in source["blocks"] if block.get("h") == "Significado"] == []   # what the Spanish edition adds
        kinds = [[kind for kind, text in (next(iter(block.items())) for block in version["blocks"])
                  if kind != "p" and not (kind in ("h", "sub") and text == "Significado")] for version in (source, spanish)]
        assert kinds[0] == kinds[1], key
        assert sentences(source) == sentences(spanish), key
        assert [bool(item.get("tr")) for item in examples(source)] == [bool(item.get("tr")) for item in examples(spanish)] or \
            sum("tr" in item for item in examples(spanish)) >= sum("tr" in item for item in examples(source)), key
        for item in examples(spanish):
            assert not re.search(r"\b(?:the|is|are|was|were|she|they|with|have)\b", re.sub(r"\[[^\]]*\]|[“”\"‘’'«][^“”\"‘’'»]*[“”\"‘’'»]", "", item.get("tr", ""))), (key, item["tr"])


def test_the_pieces_of_a_key_sentence_read_as_the_sentence():
    def said(parts):
        return "".join(said(text) if isinstance(text, list) else plain_text(text) for _, text in parts)
    named = 0
    for key, layout in PAGES.items():
        for item in examples(layout["source"]) + examples(layout["es"]):
            if "parts" in item:
                assert re.sub(r"\s", "", said(item["parts"])) == re.sub(r"\s", "", plain_text(item["ja"])), key
                named += 1
    assert named == 2960
    html = blocks_html([{"examples": [{"n": "(A)", "ja": "私は行く", "parts": [["Topic", "私"], ["", "**は**"], ["Clause", [["Verb", "行く"]]]]}]}], "en")
    assert ('<span class="example-parts"><span class="part" data-label="Topic"><span class="part-text">私</span></span><span class="part"><span class="part-text"><strong>は</strong></span></span>'
            '<span class="part is-group" data-label="Clause"><span class="part-group"><span class="part" data-label="Verb"><span class="part-text">行く</span></span></span></span></span>') in html


def test_references_have_a_page_and_an_example_may_have_only_a_tag():
    html = blocks_html([{"examples": [{"ja": "行く", "tag": "Vinf"}]}], "es", lambda target: "../x/")
    assert '<p class="example-english" lang="es"><span class="example-tag">Vinf</span></p>' in html

    def references(value):
        if isinstance(value, dict):
            return [link for key, item in value.items() for link in (item if key == "see" else references(item))]
        return [link for item in value for link in references(item)] if isinstance(value, list) else []
    links = [link for layout in PAGES.values() for link in references(layout["source"]) + references(layout["es"])]
    assert links and all("](" in link for link in links)


def test_every_diagram_stands_where_the_notes_print_it():
    placed = 0
    for key, layout in PAGES.items():
        for version in (layout["source"], layout["es"]):
            named = [block["figure"] for block in version["blocks"] if "figure" in block]
            assert named == sorted({figure["figure"] for figure in version.get("figures", ())}), key
            placed += len(named)
    assert placed == 28


def test_the_references_of_the_books_lead_to_pages_that_exist():
    for key, layout in PAGES.items():
        for number in re.findall(r"\]\(lesson:(\d+)\)", json.dumps(layout, ensure_ascii=False)):
            assert f"dojg:post-{number}" in PAGES, (key, number)


def test_only_the_front_and_back_sections_of_the_books_have_no_grammar():
    bare = [layout["number"] for layout in PAGES.values() if not layout["grammar"]]
    assert bare == [1, 2, 4, 9, 223, 224, 226, 229, 230, 231, 232, 233, 234, 435, 436, 437, 438, 441, 443, 444]


def test_the_file_is_up_to_date():
    import layout_dojg
    built, missing = layout_dojg.build()
    assert not missing
    assert furigana_corrected(json.loads(json.dumps(built, ensure_ascii=False))) == PAGES


def test_what_the_books_print_in_bold_or_underlined_is_marked():
    """The explanations point at it: “the words in bold type…”, “marked with double underlines”."""
    text = json.dumps(PAGES, ensure_ascii=False)
    assert "<u>" not in text and "</u>" not in text

    def japanese(number, block):
        return [[item["ja"] for item in PAGES[f"dojg:post-{number}"][version]["blocks"][block]["examples"]] for version in ("source", "es")]
    for number, blocks in {1: [12, 15, 18, 78], 230: [12, 15, 57, 60, 91, 116, 122, 135], 231: [4], 438: [3, 6, 43, 75, 125, 131, 140]}.items():
        for block in blocks:
            for sentences in japanese(number, block):
                assert all("**" in sentence for sentence in sentences), (number, block)
    for sentences in japanese(231, 46):
        assert [sentences[0].count(mark) for mark in ("==", "__")] == [18, 22]
    # Most of the examples of the notes mark what they are about.
    notes = [item["ja"] for layout in PAGES.values() for item in examples(layout["source"]) if "parts" not in item]
    assert sum("**" in sentence for sentence in notes) > 6000


def test_the_underlines_of_the_books_are_three():
    assert inline_html("==ある==と__いる__と::言える::", lang="ja") == '<u class="is-double">ある</u>と<u>いる</u>と<u class="is-dotted">言える</u>'
    assert plain_text("==ある==と::言える::") == "あると言える"


def test_a_long_name_of_a_piece_is_cut_where_its_sense_allows():
    assert label_lines("Tema (sujeto)") == "Tema (sujeto)"
    assert label_lines("Sustantivo (sonido, sabor, etc.)") == "Sustantivo\n(sonido, sabor, etc.)"
    assert label_lines("Objeto directo · Beneficiario") == "Objeto directo\nBeneficiario"


def test_words_under_a_number_are_one_group():
    """(a) and (b) name what the words below them share: each heads its group, and every word is a row alike."""
    for version, names in (("source", ["occurs only once", "can be repeated continuously"]), ("es", ["Ocurre una sola vez", "Puede repetirse continuamente"])):
        verbs = next(block for block in PAGES["dojg:post-1"][version]["blocks"] if block.get("examples") and block["examples"][0]["ja"] == "{始|はじ}まる")
        assert [item["group"] for item in verbs["examples"] if item.get("n")] == names
        html = blocks_html([verbs], "es", lambda target: "../x/")
        assert '<ul class="inline-examples word-examples word-groups">' in html
        assert f'<span class="example-number">(a) <span class="example-group">{names[0]}</span></span>' in html
    talk = [{"n": "(a)", "ja": "A: 行く？", "tr": "¿Vas?"}, {"ja": "B: うん。", "tr": "Sí."}]
    assert "word-groups" not in blocks_html([{"examples": talk}], "es", lambda target: "../x/")
