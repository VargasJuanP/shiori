"""The pages of a removed source keep working, as cross-references."""

import json
import pathlib

import pytest

from bugd.retired_headwords import keep_retired, load_catalog
from bugd.sources import source_names

ROOT = pathlib.Path(__file__).resolve().parents[1]


def corpus(*entries):
    return {"sourceLabels": {"hjgp": "日本語文型辞典"}, "entries": [
        {"expression": form, "variants": [], "contributions": [{"source": "hjgp", "source_id": form}]} for form in entries]}


def test_a_retired_headword_leads_to_the_entry_that_explains_it():
    kept = keep_retired(corpus("ないで"), {"AないでB": "ないで"})
    assert [entry["expression"] for entry in kept["entries"]] == ["ないで", "AないでB"]
    (point,) = kept["entries"][1]["contributions"]
    assert point["provenance"]["aliasOf"] == "ないで" and point["provenance"]["sourceLabel"] == "日本語文型辞典"


@pytest.mark.parametrize("retired", [{"ないで": "ないで"}, {"AないでB": "より"}, {"A": "B", "B": "ないで"}])
def test_a_wrong_catalog_is_refused(retired):
    with pytest.raises(ValueError):
        keep_retired(corpus("ないで"), retired)


def test_the_removed_deck_is_gone_and_its_published_headwords_are_not():
    import sys
    sys.path.insert(0, str(ROOT / "scripts"))
    from build_site import snapshot_editions
    published = snapshot_editions(ROOT / "website/data")["corpus"]
    assert "bunpou" not in source_names() and "bunpou" not in published["sourceLabels"]
    assert not any(point["source"] == "bunpou" for entry in published["entries"] for point in entry["contributions"])
    forms = {entry["expression"] for entry in published["entries"]}
    assert len(load_catalog()) == 374 and set(load_catalog()) <= forms
    assert set(json.loads((ROOT / "website/data/published-headwords.json").read_text(encoding="utf-8"))["expressions"]) <= forms
