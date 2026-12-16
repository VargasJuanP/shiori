"""Which lookup forms share one library entry (and so one set of marks, notes and questions)."""
import json
import pathlib

from bugd.site_links import grammar_slug
from bugd.website import grouped_entries, main_entries

ASSETS = pathlib.Path(__file__).resolve().parents[1] / "website" / "assets"


def point(source, uid, **provenance):
    return {"source": source, "row_uid": uid, "provenance": provenance}


def mains(entries):
    corpus = {"entries": [{"expression": e, "variants": [], "contributions": c} for e, c in entries]}
    return main_entries(grouped_entries(corpus))


def test_a_redirect_with_nothing_of_its_own_is_a_spelling():
    m = mains([("ながら", [point("hjgp", "hjgp:1"), point("imabi", "imabi:2")]),
               ("ながらにして", [point("declared", "", aliasOf="ながら"), point("imabi", "imabi:2")])])
    assert m == {"ながら": "ながら", "ながらにして": "ながら"}


def test_a_redirect_with_an_explanation_of_its_own_stays_an_entry():
    m = mains([("ながら", [point("hjgp", "hjgp:1")]),
               ("ながらに", [point("declared", "", aliasOf="ながら"), point("bunpro", "bunpro:9")])])
    assert m == {"ながら": "ながら", "ながらに": "ながらに"}


def test_forms_pointing_at_each_other_are_one_entry_under_the_plainest():
    m = mains([("姿", [point("a", "a:1"), point("declared", "", aliasOf="(の)姿")]),
               ("(の)姿", [point("declared", "", aliasOf="姿"), point("a", "a:1")])])
    assert m == {"姿": "姿", "(の)姿": "姿"}


def test_a_notation_headword_gives_way_to_a_plain_spelling_it_absorbs():
    notation = "て しかた（が）ない・〜て しようが ない"
    m = mains([(notation, [point("a", "a:1")]),
               ("てしようがない", [point("declared", "", aliasOf=notation), point("a", "a:1")]),
               ("〜てしようがない", [point("declared", "", aliasOf="てしようがない")])])
    assert set(m.values()) == {"てしようがない"}


def test_moved_keys_point_from_old_slugs_to_new_ones():
    moved = json.loads((ASSETS / "moved-keys.json").read_text(encoding="utf-8"))
    assert moved["v"] == 1 and moved["keys"]
    for old, to in moved["keys"].items():
        assert old == grammar_slug(to["was"]) and to["key"] == grammar_slug(to["expression"]) and old != to["key"]
    assert moved["keys"][grammar_slug("ながらにして")]["expression"] == "ながら"
