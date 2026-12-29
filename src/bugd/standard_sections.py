"""Standard section headings for the entries of a source that prints none.

A book made of points (HJGP, GENKI, みんなの日本語 初級, Tobira: Beginning Japanese) shows how a pattern is formed,
explains it and gives examples without a word over each part, and next to the other sources its pages looked bare.
Here each part gets the heading that part has everywhere else (`bugd.source_layout.STANDARD_HEADINGS`). Only the
Spanish edition has them: the original stays as its source prints it. Nothing is moved: a heading only goes where
the kind of block changes. Where text and examples take turns, one heading covers them all, so that no entry becomes
a list of headings.
"""

from __future__ import annotations

import re

from .source_layout import standard_heading

NAMES = {"form": "Cómo se forma", "sense": "Significado", "text": "Explicación", "examples": "Ejemplos", "notes": "Notas",
         "model": "Ejemplos básicos"}
#: A line that already says what it is.
_LABELLED = re.compile(r"[*_]*(?:Formas derivadas|Componentes)\b")
_TEXT = {"p", "list", "table"}


def _kind(block: dict) -> str:
    kind = next(iter(block))
    if kind == "forms" or kind == "examples" and any("parts" in item for item in block["examples"]):
        return "form"   # an example cut in its parts is the pattern itself
    return "text" if kind in _TEXT else kind   # a note or a review line belongs to the part it follows


def _plan(blocks: list[dict], *, divided: bool, least: int) -> dict[int, str]:
    """The headings of a stretch without any: the index of a block -> what starts there."""
    runs: list[tuple[int, str]] = []
    for index, block in enumerate(blocks):
        kind = _kind(block)
        if kind in ("see", "note"):
            if runs or kind == "see":
                continue
            kind = "text"
        if kind == "form" and any(run[1] in ("text", "examples") for run in runs) and (
                "examples" in block or any(run[1] == "form" for run in runs)):
            kind = "examples" if "examples" in block else "text"   # a further pattern, in the middle of the explanation
        if not runs or runs[-1][1] != kind:
            runs.append((index, kind))
    head = [run for run in runs if run[1] in ("form", "sense")]
    rest = [run for run in runs if run[1] not in ("form", "sense")]
    rest = [run for number, run in enumerate(rest) if not number or run[1] != rest[number - 1][1]]
    kinds = [kind for _, kind in rest]
    if divided:   # the parts that follow have names of their own
        rest = rest[:1] if kinds[:1] == ["text"] and head else []
    elif kinds == ["text", "examples", "text"]:
        rest[2] = (rest[2][0], "notes")
    elif kinds[:1] == ["examples"]:
        rest = rest[:2]
    elif len(kinds) > 3:
        rest = rest[:1]
    found = dict(sorted(head + rest))
    return found if len(found) >= least else {}


def with_sections(blocks: list[dict], text: str = "text") -> list[dict]:
    if not any("h" in block for block in blocks):
        first = next((index for index, block in enumerate(blocks) if "sub" in block), len(blocks))
        stretches = [(0, first, "h", first < len(blocks))]
    else:
        starts = [index for index, block in enumerate(blocks) if "h" in block]
        stretches = [(0, starts[0], "h", True)]
        for start, end in zip(starts, starts[1:] + [len(blocks)]):
            if not standard_heading(blocks[start]["h"]) and not any("sub" in block for block in blocks[start:end]):
                stretches.append((start + 1, end, "sub", False))
    headings: dict[int, dict] = {}
    for start, end, level, divided in stretches:
        for index, name in _plan(blocks[start:end], divided=divided, least=2 if level == "sub" or divided else 1).items():
            headings[start + index] = {level: NAMES[text if name == "text" else name]}
    if [*headings.values()] == [{"h": NAMES[text]}] and len({_kind(block) for block in blocks} - {"see", "note"}) == 1:
        return blocks   # plain prose
    return [part for index, block in enumerate(blocks) for part in ([headings[index]] if index in headings else []) + [block]]


def with_lead(blocks: list[dict], lead: str = "sense") -> list[dict]:
    """The blocks with a heading over what stands before the first standard section: a meaning, or a model sentence."""
    out: list[dict] = []
    for index, block in enumerate(blocks):
        opens = index == 0 or ("h" in blocks[index - 1] and not standard_heading(blocks[index - 1]["h"]))
        if opens and next(iter(block)) in (("p", "sense") if lead == "sense" else ("examples",)) and not _LABELLED.match(str(block.get("p", ""))):
            following = next((other for other in blocks[index:] if "h" in other or "sub" in other), {})
            for level, text in following.items():
                if standard_heading(text):
                    out.append({level: NAMES["sense" if lead == "sense" else "model"]})
        out.append(block)
    return out


def standardised(layouts: dict[str, dict], *, only_bare: bool = False, lead: str = "",
                 text: str = "text", prose: bool = False) -> dict[str, dict]:
    """The layouts of a source with headings in Spanish. `only_bare` leaves
    alone the entries whose source has standard sections, `lead` names what those have before the first one, `text` is
    "sense" where the text of an entry is its meaning, and `prose`
    says that the entries without any are chapters whose author divided them in another way."""
    for layout in layouts.values():
        version = layout["es"]
        has = any(standard_heading(block[kind]) for block in version["blocks"] for kind in ("h", "sub") if kind in block)
        if prose and not has:
            continue
        if not (only_bare and has):
            version["blocks"] = with_sections(version["blocks"], text)
        elif lead:
            version["blocks"] = with_lead(version["blocks"], lead)
    return layouts
