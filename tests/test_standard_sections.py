"""The headings the Spanish edition adds to the sources that print none (bugd.standard_sections)."""

from bugd.source_layout import layouts, standard_heading
from bugd.standard_sections import NAMES, with_lead, with_sections

FORM, TEXT, EXAMPLES = {"forms": ["V-て"]}, {"p": "text"}, {"examples": [{"ja": "例"}]}


def heads(blocks, **options):
    return [next(iter(block.values())) if {"h", "sub"} & block.keys() else next(iter(block)) for block in with_sections(blocks, **options)]


def test_each_part_gets_its_heading_and_nothing_moves():
    assert heads([FORM, EXAMPLES, TEXT]) == ["Cómo se forma", "forms", "Ejemplos", "examples", "Explicación", "p"]
    assert heads([TEXT, EXAMPLES, TEXT]) == ["Explicación", "p", "Ejemplos", "examples", "Notas", "p"]
    assert heads([TEXT, EXAMPLES], text="sense") == ["Significado", "p", "Ejemplos", "examples"]
    assert heads([{"examples": [{"ja": "例", "parts": [["N", "例"]]}]}, TEXT, EXAMPLES])[0] == "Cómo se forma"


def test_text_and_examples_in_turns_have_one_heading():
    assert heads([TEXT, EXAMPLES, TEXT, EXAMPLES, TEXT]) == ["Explicación", "p", "examples", "p", "examples", "p"]


def test_plain_prose_stays_as_it_is():
    assert with_sections([TEXT, TEXT]) == [TEXT, TEXT]
    assert with_sections([{"h": "A"}, TEXT]) == [{"h": "A"}, TEXT]


def test_what_opens_an_entry_is_named_unless_it_names_itself():
    rest = [{"h": "Ejemplos"}, EXAMPLES]
    assert with_lead([TEXT, *rest])[0] == {"h": "Significado"}
    line = {"p": "Formas derivadas: Aだに"}
    assert with_lead([line, *rest])[0] == line


def test_the_sources_made_of_points_have_standard_headings():
    bare = {}
    for key, layout in layouts().items():
        source = key.split(":")[0]
        blocks = layout["es"]["blocks"]
        kinds = {next(iter(block)) for block in blocks}
        if source in ("hjgp_en", "genki", "minna_shokyu", "tobira_beginning", "shin_kanzen") and {"p", "examples"} <= kinds and not (
                kinds & {"h", "sub"}):
            bare.setdefault(source, []).append(key)
        for before, after in zip(blocks, blocks[1:]):   # no heading repeats the one over it
            texts = [block.get("h") or block.get("sub") for block in (before, after)]
            assert not (texts[0] and texts[0] == texts[1] and standard_heading(texts[0])), key
    assert not bare
    assert set(NAMES.values()) <= {standard_heading(name) for name in NAMES.values()}
