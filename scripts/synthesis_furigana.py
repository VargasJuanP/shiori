"""Add furigana to an entry of data/synthesis, taken from the lessons: a word is read as they read it in the same surroundings.

    python scripts/synthesis_furigana.py うちに たら …      (without names, all)      --check only lists

It lists the words that no lesson reads, or that they read in several ways, to be written by hand as {漢字|かんじ}.
"""
import collections
import pathlib
import pickle
import re
import sys
import tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))
from bugd.source_layout import FURIGANA, MORE_LAYOUTS, layouts  # noqa: E402
from bugd.synthesis import FOLDER  # noqa: E402

RUBY = re.compile(r"\{([^{}|]+)\|([^{}|]+)\}")
KANJI = re.compile(r"[㐀-鿿々]")
MARKS = re.compile(r"\*\*|__|==|~~")
SKIP = re.compile(r"\{[^{}]*\}|\]\([^)]*\)")


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, (dict, list)):
        for item in value.values() if isinstance(value, dict) else value:
            yield from strings(item)


def index() -> dict:
    newest = max(path.stat().st_mtime for path in [FURIGANA, *MORE_LAYOUTS.glob("*.json")])
    cache = pathlib.Path(tempfile.gettempdir()) / "shiori-readings.pkl"
    if cache.is_file() and cache.stat().st_mtime > newest:
        return pickle.loads(cache.read_bytes())
    found = collections.defaultdict(collections.Counter)
    for layout in layouts().values():
        for text in set(strings([layout["source"], layout.get("es")])):
            text = MARKS.sub("", text)
            plain, words, end = "", [], 0
            for match in RUBY.finditer(text):
                plain += text[end:match.start()]
                words.append((len(plain), match[1], match[2]))
                plain += match[1]
                end = match.end()
            plain += text[end:]
            for start, word, reading in words:
                if KANJI.search(word):
                    stop = start + len(word)
                    before, after = plain[max(0, start - 2):start], plain[stop:stop + 3]
                    for context in {(b, a) for b in ("", before[-1:], before) for a in ("", after[:1], after[:2], after)}:
                        found[word, *context][reading] += 1
    found = {key: dict(value.most_common(3)) for key, value in found.items()}
    cache.write_bytes(pickle.dumps(found))
    return found


CONTEXTS = [(b, a) for a in (3, 2, 1, 0) for b in (2, 1, 0)]


def read(plain: str, start: int, known: dict) -> tuple[str, str, bool] | None:
    """(word, reading, sure) of the longest word that the lessons read here."""
    longest = start
    while longest < len(plain) and KANJI.match(plain[longest]):
        longest += 1
    for stop in range(min(longest, start + 6), start, -1):
        word = plain[start:stop]
        for b, a in sorted(CONTEXTS, key=lambda c: -(c[0] + c[1] * 1.5)):
            readings = known.get((word, plain[max(0, start - b):start] if b else "", plain[stop:stop + a]))
            if readings:
                (reading, times), *others = readings.items()
                total = times + sum(n for _, n in others)
                if times / total > .8 or (b, a) == (0, 0):
                    return word, reading, times / total > .8
    return None


def add(text: str, known: dict) -> tuple[str, list[str]]:
    doubts = []
    head, separator, body = text.partition("\n---\n")
    out = []
    for line in body.split("\n"):
        marks = {m.start(): m.end() for m in SKIP.finditer(line)}
        plain, where = "", []   # the line without marks nor furigana, to look at the surroundings
        i = 0
        while i < len(line):
            ruby = RUBY.match(line, i)
            if ruby:
                plain += ruby[1]; where += [i] * len(ruby[1]); i = ruby.end()
            elif MARKS.match(line, i):
                i += 2
            else:
                plain += line[i]; where.append(i); i += 1
        new, at, i = "", {}, 0
        k = 0
        while k < len(plain):
            position = where[k]
            free = not any(s <= position < e for s, e in marks.items())
            if free and KANJI.match(plain[k]):
                found = read(plain, k, known)
                word = found[0] if found else plain[k]
                near = plain[max(0, k - 5):k] + "[" + word + "]" + plain[k + len(word):k + len(word) + 5]
                joined = line[position:position + len(word)] == word
                if found and joined:
                    at[position] = (len(word), found[1])
                    if not found[2]:
                        doubts.append(f"{near} {found[1]}?")
                else:
                    doubts.append(f"{near} ---")
                k += len(word)
            else:
                k += 1
        while i < len(line):
            if i in at:
                length, reading = at[i]
                new += "{" + line[i:i + length] + "|" + reading + "}"; i += length
            else:
                new += line[i]; i += 1
        out.append(new)
    return head + separator + "\n".join(out), doubts


if __name__ == "__main__":
    names = [name for name in sys.argv[1:] if name != "--check"]
    known = index()
    for path in sorted(FOLDER.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        if names and re.match(r"gramática: (.*)", text)[1] not in names:
            continue
        new, doubts = add(text, known)
        if "--check" not in sys.argv:
            path.write_text(new, encoding="utf-8", newline="\n")
        print(path.stem, len(RUBY.findall(new)), "words;", len(doubts), "to look at", *doubts, sep="\n  " if doubts else " ")
