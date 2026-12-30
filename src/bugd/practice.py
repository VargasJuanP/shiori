"""Exercises left out of the Spanish because they cannot be done here.

They ask about a drawing or a reading of the book that the site does not have. Every other exercise stays, and the
original version of a lesson always stays whole.
"""

from __future__ import annotations

HEADINGS = ("h", "sub")
READING = "quartet:post-85"    # its questions are about Reading 1 of the book
SITUATIONS = "quartet:post-130"   # (6) and (7) describe two drawings
SENTENCES = "quartet:post-133"   # whole sentences next to drawings: they read as examples


def _section(key: str, blocks: list[dict], instruction: str) -> tuple[int, int]:
    """Where the exercises with this instruction start and end, from their heading."""
    found = [index for index, block in enumerate(blocks) if instruction in str(block.get("p", ""))]
    if len(found) != 1 or "Ejercicios" not in blocks[found[0] - 1].values():
        raise ValueError(f"{key}: the exercise is not where it was: {instruction}")
    end = next((index for index in range(found[0], len(blocks)) if any(name in blocks[index] for name in HEADINGS)), len(blocks))
    return found[0] - 1, end


def doable(key: str, blocks: list[dict]) -> list[dict]:
    """The Spanish blocks of a lesson, without the exercises that need something that is not here."""
    if key == READING:
        start, end = _section(key, blocks, "(Lectura 1)")
        return blocks[:start] + blocks[end:]
    if key == SITUATIONS:
        start, end = _section(key, blocks, "Mira los dibujos")
        rest = blocks[:start] + blocks[end:]
        answers = rest[-1]["p"]
        if "\n(6)" not in answers:
            raise ValueError(f"{key}: the answers changed")
        return [*rest[:-1], {"p": answers[:answers.index("\n(6)")]}]
    if key == SENTENCES:
        start, _ = _section(key, blocks, "Mira los dibujos")
        return [*blocks[:start], {next(iter(blocks[start])): "Más ejemplos"}, *blocks[start + 2:]]
    return blocks


def drop_undoable(layouts: dict[str, dict]) -> dict[str, dict]:
    """Leave those exercises out of the Spanish of a source; the original is not touched."""
    for key, layout in layouts.items():
        layout["es"]["blocks"] = doable(key, layout["es"]["blocks"])
    return layouts
