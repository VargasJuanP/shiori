"""Content-addressed Spanish translations of every English text, and the Spanish corpus.

The Spanish edition replaces English with Spanish and nothing else: explanations
the sources wrote in Japanese stay in Japanese, and the Japanese inside an English
explanation (grammar forms, quoted words, example sentences) is kept exactly.

Every translation goes through two gates before the edition may show it:

1. `problems`: deterministic checks that the Spanish keeps every HTML tag, every
   Japanese segment, every number and every ○/× judgement of its source, leaves no
   English prose behind and is of a plausible length.
2. A screen by a cheap model (`TRIAGE`) that flags any possible error, then a
   review by a stronger model (`REVIEWER`) of every flagged translation, every
   very long one and a fixed audit sample of the rest. The reviewer compares it
   with the English source for fidelity and returns a corrected translation when
   it finds an error; a correction passes the same deterministic checks. Each
   page credits the models that actually checked its texts.

The original corpus is never rewritten; `spanish_corpus` returns a translated copy.
"""

from __future__ import annotations

import collections
import copy
import hashlib
import json
import pathlib
import re
import unicodedata
from collections.abc import Iterator

from .english import (FIELDS, MONOLINGUAL_SOURCES, SPANISH_SOURCES, _ninjal_entry_fields, needs_translation,
                      same_markup)

#: The model that translates, the model that screens every translation, and the
#: model that reviews the translations the screen flags (plus long texts and an
#: audit sample of the rest).
TRANSLATOR = "claude-sonnet-5-6"
TRIAGE = "claude-haiku-5-5"
REVIEWER = "claude-opus-5-6"
#: Sonnet and Opus 5.5 did this work until 2026-12-25; the cache records each text's models.
#: A verdict with no recorded model is from that time.
LEGACY_REVIEWER = "claude-opus-5-5"
#: Examples a source prints in Japanese only are translated from the Japanese (kind
#: JA_SENTENCE), by this model, with the English edition's translation as a reference.
JA_SENTENCE = "ja-sentence"
JA_TRANSLATOR = "claude-haiku-5-5"
#: Explanations a source writes in Japanese only, translated from the Japanese by `TRANSLATOR`
#: (they are long and nuanced). Pages show the Spanish and keep the Japanese in a disclosure.
JA_DEFINITION = "ja-definition"
#: Kinds whose source is Japanese. Optional: without a translation the text stays in Japanese.
JAPANESE_KINDS = frozenset({JA_SENTENCE, JA_DEFINITION})
MODEL_NAMES = {"claude-sonnet-5-6": "Claude Sonnet 5.6", "claude-opus-5-6": "Claude Opus 5.6",
               "claude-sonnet-5-5": "Claude Sonnet 5.5", "claude-opus-5-5": "Claude Opus 5.5",
               "claude-haiku-5-5": "Claude Haiku 5.5"}
#: Part of every cache key, so a new prompt retranslates everything.
PROMPT_VERSION = 1
#: Reviewer verdicts that let a translation into the edition.
ACCEPTED = {"ok", "fixed"}
#: Definitions this long always go to the reviewer: the screen was not calibrated on them.
ALWAYS_REVIEW_CHARS = 4000
#: Percentage of screened-ok translations the reviewer still checks, to measure what the screen misses.
AUDIT_PERCENT = 3


def needs_review(request: dict, entry: dict) -> bool:
    """True when the reviewer (Opus) must check this translation."""
    if entry.get("review"):
        return False
    triage = entry.get("triage") or {}
    return (len(request["text"]) > ALWAYS_REVIEW_CHARS or triage.get("verdict") == "flag"
            or int(request["id"][:8], 16) % 100 < AUDIT_PERCENT)


def reviewed_by(entry: dict | None) -> str | None:
    """The model whose verdict lets this translation in, or None when none does yet."""
    if not entry:
        return None
    review = entry.get("review") or {}
    if review.get("verdict") in ACCEPTED:
        return review.get("model", LEGACY_REVIEWER)
    triage = entry.get("triage") or {}
    if not review and triage.get("verdict") == "ok" and triage.get("textHash") == text_hash(entry.get("text")):
        return triage.get("model", TRIAGE)
    return None


def text_hash(text: object) -> str:
    """Ties a screening verdict to the exact Spanish it screened."""
    return hashlib.sha256(str(text).encode("utf-8")).hexdigest()[:16]

CACHE_PATH = pathlib.Path("data/translations/es.json")

_TAG = re.compile(r"<[^>]+>")
_LATIN_WORD = re.compile(r"[A-Za-z]{3,}")
_LATIN = re.compile(r"[A-Za-z]")
_KANA = re.compile(r"[ぁ-ゖァ-ヺ]")
_CJK = re.compile(r"[぀-ヿ㐀-鿿]")
#: A Japanese segment: kana, kanji and the marks written inside Japanese text.
_JAPANESE = re.compile(r"[぀-ヿ㐀-鿿々〆〜～ー]+")
_NUMBER = re.compile(r"\d+")
#: Romanized grammar terms (te-form, na-adjective…) the translation may write in kana.
_ROMAJI_KANA = {"te": "て", "de": "で", "ta": "た", "na": "な", "i": "い", "no": "の", "nai": "ない", "masu": "ます"}
_ROMAJI_TERM = re.compile(r"\b(te|de|ta|na|i|no|nai|masu)[- ](?:forms?|adjectives?|stems?|verbs?)\b", re.I)
_MARKS = "○×◯✕①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳"
_QUOTED = re.compile(r"「([^「」]+)」|『([^『』]+)』|[（(]([^（）()]+)[）)]")
_NO_MARKS = {ord(mark): " " for mark in _MARKS}  # NFKC would turn ① into a digit
_LINE = re.compile(r"\n|<br\s*/?>|</(?:div|p|li|tr|td)>", re.I)
#: English function words. Spanish prose has almost none of them, so several left
#: in a translation mean untranslated English.
_ENGLISH_WORDS = frozenset("""the and of is are was were be been to with which that this these those for
    from it its as by an or not can will would should when what there their they you your
    used means meaning sentence form verb noun""".split())
_WORD = re.compile(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+")


def _english_line(line: str) -> bool:
    line = _TAG.sub(" ", line)
    return len(_LATIN_WORD.findall(line)) >= 2 and len(_LATIN.findall(line)) >= len(_CJK.findall(line))


def _prose_line(line: str) -> bool:
    """A line with English prose: two or more English function words (so not romaji), and Latin
    letters at least half as many as kana and kanji (a gloss after a Japanese sentence counts)."""
    plain = _TAG.sub(" ", line)
    words = [w.lower() for w in _WORD.findall(plain)]
    return (sum(w in _ENGLISH_WORDS for w in words) >= 2
            and 2 * len(_LATIN.findall(plain)) >= len(_CJK.findall(plain)))


def english_lines(text: object) -> list[tuple[str, str]]:
    """(line, context) for each English line inside a Japanese text; context is the line before it."""
    if not isinstance(text, str):
        return []
    result, previous = [], ""
    for raw in _LINE.split(text):
        line = raw.strip()
        if line and _prose_line(line):
            result.append((line, _TAG.sub("", previous)))
        elif line:
            previous = line
    return result


#: Japanese fields that interleave English lines (Bunpro writes the English of each example under it).
MIXED_FIELDS = ("explanation_ja", "nuance_ja")


def has_english(text: object, source: str) -> bool:
    """True when a source text contains English to translate.

    Sources that write in English (Bunpro, DOJG, IMABI…) are translated whenever a
    text has English words, so structure labels (`Verb［て］+ Phrase`) are too.
    Japanese sources are translated only where a line is mostly English; a
    Japanese explanation that mentions `Hello` or `NHK` is left as it is.
    """
    if not isinstance(text, str) or not _LATIN_WORD.search(_TAG.sub(" ", text)):
        return False
    if source not in MONOLINGUAL_SOURCES:
        return True
    return any(_english_line(line) for line in _LINE.split(text))


def request_key(kind: str, text: str, context: str = "") -> str:
    return hashlib.sha256(f"es:{PROMPT_VERSION}:{kind}:{context}\x00{text}".encode("utf-8")).hexdigest()


def is_japanese_sentence(text: str) -> bool:
    """An example with no translation of its own that a Spanish reader needs one for: anything with kana,
    a sentence in kanji only (以下同文。) or words in English. Lone kanji and the man'yōgana originals of
    poems stay as they are, and `english_lines` are translated in place as `example-ja`."""
    return not english_lines(text) and bool(
        _KANA.search(text) or text.rstrip().endswith("。") or _LATIN_WORD.search(text))


def point_requests(point: dict) -> Iterator[tuple[str, str, str, str]]:
    """(field, kind, text, context) for each English text of one source record.

    Definitions are translated on their own. An example's English translation is
    translated with its Japanese sentence as context, which keeps the Spanish
    faithful to both. A source written in Spanish is shown as it is.
    """
    if point["source"] in SPANISH_SOURCES:
        return
    for field in FIELDS:
        text = point.get(field)
        if has_english(text, point["source"]):
            yield field, "definition", text, ""
    provenance = point.get("provenance") or {}
    # Page text that lives in provenance: IMABI lesson titles and figure captions.
    if has_english(provenance.get("lessonTitle"), point["source"]):
        yield "lessonTitle", "definition", provenance["lessonTitle"], ""
    for index, item in enumerate(provenance.get("illustrations") or ()):
        for name in ("alt", "caption"):
            if isinstance(item, dict) and has_english(item.get(name), point["source"]):
                yield f"illustration:{index}:{name}", "definition", item[name], ""
    # An entry named in English (IMABI lesson titles, Bunpro patterns): shown translated, URL unchanged.
    name = point.get("expression")
    if isinstance(name, str) and _LATIN_WORD.search(name) and (len(_LATIN.findall(name)) >= len(_CJK.findall(name))
                                                              or len(re.findall(r"[A-Za-z]{2,}", name)) >= 2):
        yield "title", "definition", name, ""
    # English lines inside Japanese explanations, each with the Japanese line it translates.
    for field in MIXED_FIELDS:
        for line, context in english_lines(point.get(field)):
            yield f"{field}:line", "sentence", line, context
    for index, example in enumerate(point.get("examples", [])):
        # Notes and exercises the source parser stored as example "Japanese" (IMABI), or an
        # English gloss written after the Japanese sentence.
        japanese = example.get("japanese")
        if japanese and not example.get("ai_generated") and english_lines(japanese):
            # The page shows japanese_html when there is one, so that is what gets translated.
            yield f"example-ja:{index}", "definition", example.get("japanese_html") or japanese, ""
    for index, example in enumerate(point.get("examples", [])):
        english = example.get("english")
        if english and not example.get("ai_generated") and re.search(r"[A-Za-z]{2,}", english):
            yield f"example:{index}", "sentence", english, example.get("japanese", "")
    # Examples the source gives in Japanese only: translated from the Japanese.
    for index, example in enumerate(point.get("examples", [])):
        japanese = example.get("japanese")
        if (not example.get("english") and not example.get("ai_generated") and isinstance(japanese, str)
                and is_japanese_sentence(japanese)):
            yield f"example:{index}", JA_SENTENCE, japanese, ""


    # Explanations, formulas and NINJAL's structured fields written in Japanese only.
    monolingual = point["source"] in MONOLINGUAL_SOURCES
    for field in FIELDS:
        text = point.get(field)
        if needs_translation(text, monolingual=monolingual) and not has_english(text, point["source"]):
            yield field, JA_DEFINITION, text, ""
    for field, _, text, *_ in _ninjal_entry_fields(point):
        if not has_english(text, point["source"]):
            yield field, JA_DEFINITION, text, ""


def collect_requests(points: list[dict]) -> dict[str, dict]:
    result = {}
    for point in points:
        for field, kind, text, context in point_requests(point):
            key = request_key(kind, text, context)
            result.setdefault(key, {"id": key, "kind": kind, "text": text, "context": context,
                                    "source": point["source"], "grammar": point["expression"],
                                    "field": field})
    return result


def _english_share(text: str) -> tuple[int, int]:
    words = [w.lower() for w in _WORD.findall(_TAG.sub(" ", text))]
    return sum(w in _ENGLISH_WORDS for w in words), len(words)


def ja_problems(source: str, spanish: str) -> list[str]:
    """Deterministic reasons a Spanish translation of a Japanese sentence cannot be published."""
    found = []
    # Words the source quotes or puts in brackets (「いただきます」といいます) may stay in Japanese.
    rest = spanish
    for quoted in sorted({q for groups in _QUOTED.findall(source) for q in groups if q}, key=len, reverse=True):
        for piece in _JAPANESE.findall(quoted):
            if len(piece) > 1:
                rest = rest.replace(piece, "")
    source_kana, left_kana = len(_KANA.findall(source)), len(_KANA.findall(rest))
    if left_kana > max(3, 0.3 * source_kana):  # a quoted word may stay in Japanese, the sentence may not
        found.append("Japanese left untranslated")
    if source.count("\n") != spanish.count("\n"):
        found.append("line count differs from the source (one line per speaker or sentence)")
    for mark in _MARKS:
        if source.count(mark) != spanish.count(mark):
            found.append(f"count of {mark} differs from the source")
            break
    if len(source) > 15 and not 0.7 <= len(spanish) / len(source) <= 8:
        found.append(f"length is {len(spanish) / len(source):.2f}× the source")
    return found


#: Lines that quote a Japanese sentence and judge it: the Japanese must stay beside its Spanish.
_JUDGED_LINE = re.compile(r"^[○◯×✕△⭕❌]\ufe0f?\s*(.+)$")


def ja_definition_problems(source: str, spanish: object) -> list[str]:
    """Deterministic reasons a Spanish translation of a Japanese explanation cannot be published."""
    if not isinstance(spanish, str) or not spanish.strip():
        return ["empty translation"]
    found = []
    if not same_markup(source, spanish):
        found.append("HTML tags differ from the source")
    lines, translated = source.strip().split("\n"), spanish.strip().split("\n")
    if len(lines) != len(translated):
        found.append(f"line count differs from the source ({len(translated)} instead of {len(lines)})")
    else:
        for line, answer in zip(lines, translated):
            judged = _JUDGED_LINE.match(line.strip())
            if judged and _KANA.search(line) and "".join(judged[1].split()) not in "".join(answer.split()):
                found.append(f"judged Japanese sentence missing or changed: {line.strip()[:40]}")
                break
            if _KANA.search(line) and line.rstrip().endswith("。") and not _LATIN.search(_TAG.sub("", answer)):
                found.append(f"Japanese sentence left untranslated: {line.strip()[:40]}")
                break
    digits = lambda text: collections.Counter(  # noqa: E731
        _NUMBER.findall(unicodedata.normalize("NFKC", _TAG.sub("", text).translate(_NO_MARKS))))
    numbers, written = digits(source), digits(spanish)
    if set(numbers) - set(written):
        found.append(f"numbers missing: {', '.join(sorted(set(numbers) - set(written))[:5])}")
    for mark in _MARKS:
        if source.count(mark) != spanish.count(mark):
            found.append(f"count of {mark} differs from the source")
            break
    if len(source) > 40 and not 0.8 <= len(spanish) / len(source) <= 7:
        found.append(f"length is {len(spanish) / len(source):.2f}× the source")
    return found


def problems(source: str, spanish: object, kind: str = "") -> list[str]:
    """Deterministic reasons a Spanish translation of `source` cannot be published."""
    if kind == JA_DEFINITION:
        return ja_definition_problems(source, spanish)
    if kind == JA_SENTENCE and isinstance(spanish, str) and spanish.strip():
        return ja_problems(source, spanish)
    if not isinstance(spanish, str) or not spanish.strip():
        return ["empty translation"]
    if not _LATIN.search(source) and _KANA.search(source):  # a Japanese sentence (kind JA_SENTENCE)
        return ja_problems(source, spanish)
    found = []
    if not same_markup(source, spanish):
        found.append("HTML tags differ from the source")
    japanese = collections.Counter(_JAPANESE.findall(source))
    kept = collections.Counter(_JAPANESE.findall(spanish))
    if japanese - kept:
        missing = "、".join(sorted(japanese - kept)[:5])
        found.append(f"Japanese text missing or changed: {missing}")
    # The glossary writes romanized terms in kana (te-form → forma て), which adds that kana.
    allowed = collections.Counter()
    for plain in (_TAG.sub(" ", source), _TAG.sub("", source)):  # "<i>Na</i>-adjective" needs the tags removed
        allowed |= collections.Counter(_ROMAJI_KANA[m.group(1).lower()] for m in _ROMAJI_TERM.finditer(plain))
    if kept - japanese - allowed:
        added = "、".join(sorted(kept - japanese - allowed)[:5])
        found.append(f"Japanese text added that the source does not have: {added}")
    numbers = collections.Counter(_NUMBER.findall(source))
    written = collections.Counter(_NUMBER.findall(spanish))
    if numbers != written:
        lost = ", ".join(sorted(numbers - written)[:5]) or "none"
        extra = ", ".join(sorted(written - numbers)[:5]) or "none"
        found.append(f"numbers differ from the source (missing: {lost}; added: {extra})")
    for mark in _MARKS:
        if source.count(mark) != spanish.count(mark):
            found.append(f"count of {mark} differs from the source")
            break
    source_english, _ = _english_share(source)
    left, words = _english_share(spanish)
    if left >= 3 and left > 0.04 * words and left > 0.15 * max(source_english, 1):
        found.append("English prose left untranslated")
    if len(source) > 60:
        ratio = len(spanish) / len(source)
        if not 0.6 <= ratio <= 2.2:
            found.append(f"length is {ratio:.2f}× the source")
    return found


# --- cache ---------------------------------------------------------------------------

def empty_cache() -> dict:
    return {"promptVersion": PROMPT_VERSION, "entries": {}}


def load_cache(path: pathlib.Path = CACHE_PATH) -> dict:
    if not path.is_file():
        return empty_cache()
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("promptVersion") != PROMPT_VERSION:
        raise ValueError(f"{path} has a different prompt version")
    return data


def save_cache(cache: dict, path: pathlib.Path = CACHE_PATH) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(cache, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n",
                         encoding="utf-8")
    temporary.replace(path)


def accepted(entry: dict | None, source: str, kind: str = "") -> str | None:
    """The publishable Spanish of a cache entry: accepted by the reviewer or the screen, passing the checks."""
    if reviewed_by(entry) is None:
        return None
    text = entry.get("text")
    return text if not entry_problems(source, entry, kind) else None


def entry_problems(source: str, entry: dict, kind: str = "") -> list[str]:
    """`problems` minus the failures a person read and accepted for this entry (known false positives)."""
    allowed = (entry.get("review") or {}).get("allowedChecks") or ()
    return [found for found in problems(source, entry.get("text"), kind) if not any(a in found for a in allowed)]


def credit(models: list[str] | tuple[str, ...]) -> str:
    return " y ".join(MODEL_NAMES.get(model, model) for model in models)


# --- the Spanish corpus ----------------------------------------------------------------

def spanish_corpus(corpus: dict, cache: dict, *, partial: bool = False) -> dict:
    """A copy of `corpus` with every English text in its reviewed Spanish translation.

    With `partial`, a text with no accepted translation keeps its English (for a
    preview while translation is running); otherwise it fails the build.
    """
    entries = cache.get("entries", {})
    result = copy.deepcopy(corpus)
    missing = 0
    for grammar in result["entries"]:
        for point in grammar["contributions"]:
            originals, translated_examples, reviewers = {}, 0, set()
            translators = set()
            japanese_fields = []  # fields whose Japanese the page keeps in a disclosure
            ninjal_targets = {field: (target, attr, html_attr)
                              for field, _, _, target, attr, html_attr in _ninjal_entry_fields(point)}
            for field, kind, text, context in list(point_requests(point)):
                entry = entries.get(request_key(kind, text, context))
                spanish = accepted(entry, text, kind)
                if spanish is not None:
                    reviewers.add(reviewed_by(entry))
                    translators.add(entry.get("translator", "claude-sonnet-5-5"))
                if spanish is None and kind in JAPANESE_KINDS:
                    continue  # Optional: the text stays in Japanese until it is translated.
                if spanish is None:
                    missing += 1
                    if partial:
                        continue
                    raise ValueError(f"Missing reviewed Spanish translation: {point['source']} "
                                     f"{point['expression']} {field}")
                if kind == JA_DEFINITION and spanish.strip() == text.strip():
                    continue  # A bare formula: nothing was translated.
                if kind == JA_DEFINITION:
                    japanese_fields.append(field)
                if field in ninjal_targets:
                    target, attr, html_attr = ninjal_targets[field]
                    originals[field] = text
                    target[attr] = spanish
                    target.pop(html_attr, None)
                    continue
                if field == "title":
                    if point["expression"] == grammar["expression"]:
                        grammar.setdefault("spanishTitle", spanish)
                    continue
                if field.endswith(":line"):
                    name = field.split(":", 1)[0]
                    point[name] = point[name].replace(text, spanish)
                    continue
                if field.startswith("example-ja:"):
                    example = point["examples"][int(field.split(":", 1)[1])]
                    example["japanese_html" if example.get("japanese_html") else "japanese"] = spanish
                    translated_examples += 1
                    continue
                if field.startswith("example:"):
                    point["examples"][int(field.split(":", 1)[1])]["english"] = spanish
                    translated_examples += 1
                elif field == "lessonTitle":
                    point["provenance"]["lessonTitle"] = spanish
                elif field.startswith("illustration:"):
                    _, index, name = field.split(":")
                    point["provenance"]["illustrations"][int(index)][name] = spanish
                else:
                    originals[field] = text
                    point[field] = spanish
            if originals or translated_examples:
                point.setdefault("provenance", {})["spanishTranslation"] = {
                    "models": sorted(translators), "reviewers": sorted(reviewers),
                    "original": originals, "examples": translated_examples,
                    "japaneseFields": japanese_fields}
    result["spanishModels"] = list(MODEL_NAMES)
    result["spanishMissing"] = missing
    return result
