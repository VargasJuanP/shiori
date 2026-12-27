"""Headwords that only a removed source listed.

Dictionaries that people already installed link to their pages, so each stays as a
cross-reference to the entry that explains it now (`website/data/retired-headwords.json`).
Applied last, after the lookup catalogs, because some targets are entries those add.
"""

from __future__ import annotations

import json
import pathlib

from .merge import MergedEntry
from .model import GrammarPoint
from .pipeline import entry_to_json

CATALOG = pathlib.Path(__file__).resolve().parents[2] / "website/data/retired-headwords.json"


def load_catalog(path: pathlib.Path = CATALOG) -> dict[str, str]:
    return json.loads(path.read_text(encoding="utf-8"))["headwords"]


def keep_retired(corpus: dict, retired: dict[str, str]) -> dict:
    entries: dict[str, list[dict]] = {}
    for entry in corpus["entries"]:
        entries.setdefault(entry["expression"], []).extend(entry["contributions"])
    added = []
    for expression, target in retired.items():
        if expression in entries:
            raise ValueError(f"Not a retired headword: {expression}")
        sources = [point["source"] for point in entries.get(target, ())
                   if point["source"] in corpus["sourceLabels"] and not point.get("provenance", {}).get("aliasOf")]
        if not sources:
            raise ValueError(f"No entry explains the retired headword {expression}: {target}")
        added.append(entry_to_json(MergedEntry(expression=expression, variants=(), contributions=[GrammarPoint(
            source="declared", source_id=f"->{expression}", expression=expression,
            provenance={"entryShape": "alias-redirect", "aliasOf": target, "redirectBasis": "declared",
                        "sourceLabel": corpus["sourceLabels"][sources[0]]})])))
    return dict(corpus, entries=[*corpus["entries"], *added])
