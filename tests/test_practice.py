"""The exercises the Spanish leaves out because they need something that is not here (bugd.practice)."""

import pytest

from bugd.practice import READING, SENTENCES, SITUATIONS, doable, drop_undoable
from bugd.source_layout import layouts, plain_text

TEXT = {"p": "text"}


def test_only_the_exercises_about_a_drawing_or_a_reading_go():
    blocks = [TEXT, {"h": "Ejercicios"}, {"p": "¿Qué dice? (Lectura 1)"}, {"examples": []}, {"h": "Notas"}, TEXT]
    assert doable(READING, blocks) == [TEXT, {"h": "Notas"}, TEXT]
    assert doable("quartet:post-84", blocks) == blocks
    page = drop_undoable({READING: {"source": {"blocks": list(blocks)}, "es": {"blocks": list(blocks)}}})[READING]
    assert page["source"]["blocks"] == blocks and page["es"]["blocks"] != blocks


def test_a_lesson_that_changed_is_noticed():
    for key in (READING, SITUATIONS, SENTENCES):
        with pytest.raises(ValueError):
            doable(key, [TEXT, TEXT])


def test_the_lessons_of_the_site():
    pages = {key: tuple(plain_text(str(layouts()[key][version]["blocks"])) for version in ("source", "es")) for key in (READING, SITUATIONS, SENTENCES)}
    assert not any("Mira los dibujos" in str(layout["es"]["blocks"]) for layout in layouts().values())
    assert "Ejercicios" not in pages[READING][1] and "Exercises" in pages[READING][0]
    assert "(5)幸" in pages[SITUATIONS][1] and "(6)a." not in pages[SITUATIONS][1] and "(6)a." in pages[SITUATIONS][0]
    assert "Más ejemplos" in pages[SENTENCES][1] and pages[SENTENCES][1].count("'Ejercicios'") == 2 and "(10)b" in pages[SENTENCES][1]
