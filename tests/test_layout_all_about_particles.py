"""The laid-out All About Particles, by Naoko Chino (scripts/layout_all_about_particles.py)."""

import collections
import json
import pathlib
import re
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from bugd.source_layout import blocks_html, furigana_corrected, layouts, plain_text  # noqa: E402

JAPANESE = re.compile("[ぁ-ヺー㐀-鿿]")
KANJI = re.compile("[㐀-鿿々]")
PAGES = {key: layout for key, layout in layouts().items() if key.startswith("all_about_particles:")}


def texts(value):
    if isinstance(value, str):
        return [plain_text(value)]
    if isinstance(value, dict):
        return [text for item in value.values() for text in texts(item)]
    return [text for item in value for text in texts(item)] if isinstance(value, list) else []


def examples(version):
    return [item for block in version["blocks"] for item in block.get("examples", [])]


def spoken(node):
    """The text of an entry of the producer's file."""
    if isinstance(node, str):
        return node
    if isinstance(node, list):
        return " ".join(map(spoken, node)) if any(isinstance(part, dict) and part.get("tag") == "li" for part in node) else "".join(map(spoken, node))
    return "\n" if node.get("tag") == "br" else "" if node.get("tag") == "summary" else spoken(node.get("content") or "")


def bodies():
    """The text of every particle in the producer's file, which repeats it under each of its forms."""
    with zipfile.ZipFile(ROOT / "data" / "sources" / "all_about_particles" / "all_about_particles.zip") as archive:
        rows = json.loads(archive.read("term_bank_1.json"))
    return set(spoken(row[5]) for row in rows if row[0] != "!parti")


def test_the_particles_keep_the_numbers_of_the_book_and_its_two_texts_follow():
    assert list(PAGES) == [f"all_about_particles:post-{number}" for number in range(1, 72)]
    assert [layout["number"] for layout in PAGES.values()] == list(range(1, 72))
    assert [layout["records"] for layout in PAGES.values()] == [[f"all_about_particles:{n}"] for n in range(1, 70)] + [[], []]
    assert [layout["number"] for layout in PAGES.values() if not layout["grammar"]] == [70, 71]
    for number, layout in enumerate(list(PAGES.values())[:69], 1):
        assert layout["source"]["title"].startswith(f"{number}. ") and layout["source"]["title"].endswith(layout["es"]["title"])
    anchors = [int(re.fullmatch(r"https://ixrec\.neocities\.org/all-about-particles#(\d+)", layout["url"])[1]) for layout in PAGES.values()]
    assert anchors[:69] == sorted(set(anchors[:69])) and anchors[69:] == [7, 151]


def test_nothing_of_the_book_is_lost():
    """Every letter the producer's file has, except where its slips are corrected after the book."""
    lost = collections.Counter()
    matched = []
    sources = {number: collections.Counter(JAPANESE.findall("".join(texts(layout["source"]["blocks"]))))
               for number, layout in enumerate(PAGES.values(), 1)}
    words = {number: collections.Counter(re.findall(r"[a-zA-Zāēīōū]+", " ".join(texts(layout["source"]["blocks"]))))
             for number, layout in enumerate(PAGES.values(), 1)}
    for body in bodies():
        letters, terms = collections.Counter(JAPANESE.findall(body)), collections.Counter(re.findall(r"[a-zA-Zāēīōū]+", body))
        number = min(sources, key=lambda n: sum((letters - sources[n]).values()) + sum((sources[n] - letters).values()))
        matched.append(number)
        assert sum((letters - sources[number]).values()) <= 1, number
        lost.update((number, word) for word in (terms - words[number]).elements())
    assert sorted(matched) == list(range(1, 70))
    # 7: its second use is worded as the book prints it; 25: `Yama-moto`; 65: `Used by woman`; 33: `b) indicating`.
    assert {number for number, _ in lost} <= {7, 25, 33, 61, 65}, lost


def test_the_spanish_says_the_same_in_the_same_order():
    for key, layout in PAGES.items():
        source, spanish = examples(layout["source"]), examples(layout["es"])
        assert [item["ja"] for item in source] == [item["ja"] for item in spanish], key
        assert all(item["tr"].strip() for item in source + spanish), key
        assert [item["tr"].count("\n") for item in source] == [item["tr"].count("\n") for item in spanish], key
        numbers = [[text.split()[0].strip("*\\") for block in version["blocks"] if (text := block.get("p", "")) and re.match(r"\*\*(\\\*)?(\d+\.|\w\))", text)]
                   for version in (layout["source"], layout["es"])]
        assert numbers[0] == numbers[1], key
        assert len([1 for block in layout["source"]["blocks"] if "h" in block]) in (0, len([1 for block in layout["es"]["blocks"] if "h" in block])), key
    assert sum(len(examples(layout["es"])) for layout in PAGES.values()) == 634


def test_every_kanji_has_its_reading():
    for key, layout in PAGES.items():
        for text in re.findall(r'"((?:[^"\\]|\\.)*)"', json.dumps(layout["es"]["blocks"], ensure_ascii=False)):
            assert not KANJI.search(re.sub(r"\{[^{}|]+\|[ぁ-ヺー]+\}", "", text)), (key, text)


def test_the_spanish_names_the_particles_in_kana_and_links_them():
    for key, layout in PAGES.items():
        prose = json.dumps([block for block in layout["es"]["blocks"] if "examples" not in block], ensure_ascii=False)
        assert not re.search(r"#\d|[āēīōū]|“|”|apartado", prose), key
        for number in re.findall(r"\]\(lesson:(\d+)\)", json.dumps(layout, ensure_ascii=False)):
            assert f"all_about_particles:post-{number}" in PAGES and int(number) != layout["number"], (key, number)


def test_every_block_is_rendered():
    for key, layout in PAGES.items():
        for version in (layout["source"], layout["es"]):
            page = blocks_html(version["blocks"], lang="en")
            assert "**" not in page and "{" not in page, key


def test_the_file_is_up_to_date():
    import layout_all_about_particles
    assert furigana_corrected(layout_all_about_particles.build()) == PAGES
