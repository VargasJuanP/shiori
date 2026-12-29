"""Which lookup forms share one library entry (and so one set of marks, notes and questions)."""
import json
import pathlib
import re

from bugd.site_links import grammar_slug
from bugd.website import grouped_entries, keep_own_explanations, main_entries, merge_grammar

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
    assert moved["v"] == 16 and moved["keys"]
    for old, to in moved["keys"].items():
        assert old == grammar_slug(to["was"]) and to["key"] == grammar_slug(to["expression"]) and old != to["key"]
    assert moved["keys"][grammar_slug("ながらにして")]["expression"] == "ながら"
    # Every repeated Yokubi row goes to the lesson that replaced it.
    from bugd.source_layout import OWN_PAGE_OF, SAME_BOOK, layouts, plain_text
    for was, now in OWN_PAGE_OF.items():
        if grammar_slug(was) in moved["keys"]:
            assert moved["keys"][grammar_slug(was)]["expression"] == now
        else:   # with more sources it became the form the library lists
            assert moved["keys"][grammar_slug(now)]["expression"] == was
    assert list(moved["rows"])[:132] == [f"yokubi:{n}" for n in range(1, 133)]
    rest = list(moved["rows"])[132:]   # not every number was published
    assert len(rest) == 1346 + 505 + 964 + 733 + 495 + 761 + 140 + 247 + 242 + 226 + 750 + 69 + 375 + 924 + 931 + 660 + 363 + 112
    assert all(row.startswith("edewakaru:") for row in rest[:1346]) and all(row.startswith("nihongo_net:") for row in rest[1346:1851])
    assert all(row.startswith("bunpro:") and not row.startswith("bunpro:post-") for row in rest[1851:2815])
    assert all(row.startswith("nihongo_no_sensei:") and not row.startswith("nihongo_no_sensei:post-") for row in rest[2815:3548])
    assert all(re.fullmatch(r"imabi:\d+", row) for row in rest[3548:4043]) and all(re.fullmatch(r"aiueo:\d+", row) for row in rest[4043:4804])
    assert all(re.fullmatch(r"(quartet|tobira|minna_shokyu|minna_chukyu|dojg|all_about_particles|nihongo_no_mori|hjgp|hjgp_en|donna_toki|kurabete|kurabete_joshi):\d+", row) for row in rest[4804:])
    assert moved["sources"] == SAME_BOOK
    assert set(moved["rows"].values()) <= set(moved["lessons"]) == set(layouts())
    for key, lesson in moved["lessons"].items():
        assert lesson["now"] == [[grammar_slug(form), form] for form in layouts()[key]["grammar"]]
        assert lesson["title"] == [plain_text(layouts()[key][version]["title"]) for version in ("source", "es")]


def pages(entries):
    groups = grouped_entries({"entries": [{"expression": e, "variants": [], "contributions": c} for e, c in entries]})
    firsts = main_entries(groups)
    keep_own_explanations(groups, merge_grammar(dict(groups), firsts, merges=[]), forms=[e for e, _ in entries])
    return groups, merge_grammar(groups, firsts, merges=[])


def test_a_point_of_its_own_keeps_its_page_and_links_to_where_a_source_files_it():
    groups, main_of = pages([("によると", [point("hjgp", "hjgp:1"), point("dojg", "dojg:2")]),
                             ("の話では", [point("declared", "", aliasOf="によると"), point("aiueo", "aiueo:3")])])
    assert [p["source"] for p in groups["の話では"]["contributions"]] == ["declared", "aiueo"]
    assert "によると" not in groups["の話では"]["variants"]
    assert main_of["の話では"] == "の話では"
    assert [p["source"] for p in groups["によると"]["contributions"]] == ["hjgp", "dojg"]


def test_a_redirect_within_one_merged_entry_keeps_showing_everything():
    groups, main_of = pages([("くらい", [point("hjgp", "hjgp:1"), point("dojg", "dojg:2")]),
                             ("ぐらい", [point("declared", "", aliasOf="くらい"), point("aiueo", "aiueo:3")])])
    # Not merged: ぐらい is its own entry, so it is trimmed like の話では.
    assert [p["source"] for p in groups["ぐらい"]["contributions"]] == ["declared", "aiueo"]
    groups = grouped_entries({"entries": [{"expression": e, "variants": [], "contributions": c} for e, c in [
        ("くらい", [point("hjgp", "hjgp:1"), point("dojg", "dojg:2")]),
        ("ぐらい", [point("declared", "", aliasOf="くらい"), point("aiueo", "aiueo:3")])]]})
    firsts = main_entries(groups)
    keep_own_explanations(groups, merge_grammar(dict(groups), firsts, merges=[["くらい", "ぐらい"]]), forms=["ぐらい"])
    main_of = merge_grammar(groups, firsts, merges=[["くらい", "ぐらい"]])
    assert main_of["ぐらい"] == main_of["くらい"]
    assert {p["source"] for p in groups["ぐらい"]["contributions"]} == {"hjgp", "dojg", "aiueo"}


def test_only_reviewed_forms_lose_their_redirected_explanations():
    listed = json.loads((ASSETS.parents[1] / "src" / "bugd" / "grammar_filed_under.json").read_text(encoding="utf-8"))["forms"]
    assert "の話では" in listed and "に基づく" not in listed
    groups = grouped_entries({"entries": [{"expression": e, "variants": [], "contributions": c} for e, c in [
        ("にもとづいて", [point("hjgp", "hjgp:1")]),
        ("に基づく", [point("declared", "", aliasOf="にもとづいて"), point("aiueo", "aiueo:3")])]]})
    firsts = main_entries(groups)
    keep_own_explanations(groups, merge_grammar(dict(groups), firsts, merges=[]))
    assert {p["source"] for p in groups["に基づく"]["contributions"]} == {"hjgp", "aiueo"}
