"""Lay out every 絵でわかる日本語 post in the order the blog prints it.

Each headword of a post was a record of its own, and the page showed the record's fields
first and its examples last. Here a post is one layout: its lines in the blog's order, with
the Spanish that the reviewed translations already have for each line set beside it.

    python scripts/layout_edewakaru.py [--check | --partial]

Reads the locked source, the published records (website/data) and the reviewed files in
data/layouts: `edewakaru_es.txt` (Spanish for lines the records do not have), `edewakaru_examples_es.txt`
(sentences whose old translation came out in pieces), `edewakaru_items_es.txt` (whole examples that lost a piece), `edewakaru_titles_es.txt`,
`edewakaru_grammar.txt` (the library entries each post explains), `edewakaru_links.txt` (where some
cross-references go) and
`edewakaru_readings.json` (furigana). Writes src/bugd/source_layouts/edewakaru.json.
A line without its Spanish, or a post without its grammar, stops the script.
"""

from __future__ import annotations

import collections
import difflib
import difflib
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "src"), str(ROOT / "scripts")]

from bugd.source_layout import STANDARD_HEADINGS, standard_heading  # noqa: E402
from bugd.sources.edewakaru import EdewakaruExtractor, _strip_post_chrome, body_key  # noqa: E402

DATA = ROOT / "data" / "layouts"
OUTPUT = ROOT / "src" / "bugd" / "source_layouts" / "edewakaru.json"

NUMBER = re.compile(r"^[①-⑳❶-❿](?:[.．、]|\s)*")
MARK = re.compile(r"^(?:❌|⭕️?|⭕|✖️?|△|◎|〇(?=[ 　])|×)")
SPEAKER = re.compile(r"^[^\s：:「」。、]{1,8}[：:]")
HEADING = re.compile(r"^(?:[【［\[][^【】［］\[\]]*[】］\]])+$")
FIXED = {name: STANDARD_HEADINGS[name] for name in ("接続", "意味", "例文", "基本例文", "説明", "使う時", "注意", "例")}
#: Headings the blog repeats from post to post, which were translated in a different way each time.
REPEATED = {"よく一緒に使われる文型": "Estructuras que suelen usarse juntas", "よく使われる動詞": "Verbos de uso frecuente",
            "よく使われる単語": "Palabras de uso frecuente", "よく使われるもの": "Usos frecuentes",
            "類似文型": "Estructuras similares", "使役形シリーズ": "Serie de la forma causativa", "関連文型": "Estructuras relacionadas",
            "関連文法": "Gramática relacionada", "関連記事": "Artículos relacionados", "慣用表現": "Expresiones idiomáticas"}
SERIES = re.compile(r"(「[^」]+」)(シリーズ|がつく文型)")
GLUED = re.compile(r"(?<=.)(?=【(?:接続|意味|例文|説明)】)|(?<=【接続】)(?=.)|(?<=【意味】)(?=.)|(?<=【例文】)(?=.)|(?<=【説明】)(?=.)")
KANA = re.compile(r"[ぁ-んァ-ヶ㐀-鿿]")
#: Several forms the post prints on lines of their own, run together in the source file.
FORM = re.compile(r"(?<=[ぁ-んるだ])(?=(?:動詞|名詞|[いな]?形容詞)［)")
FORM_ES = re.compile(r"(?<=[ぁ-ん])(?=(?:Verbo|Sustantivo|Adjetivo)[^［]{0,3}［)")
MAIN = {"接続", "意味", "例文", "基本例文", "説明", "使う時", "注意"}
#: What tells a sentence of the blogger's explanation from an example.
PROSE = re.compile(r"[。😀-🙏😉😊😨😮]$|^「[^」]*」[はもがの]|「〜|ましょう|文型|という意味|^[（＊]")
#: Where another speaker starts in a dialogue translated on one line.
TURN = re.compile(r"(?<=[.!?…»)~〜😊\"”]) +(?=(?:[A-Z]|[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?: [a-záéíóúñA-Z]+){0,2}): )")
WIDE = str.maketrans("０１２３４５６７８９", "0123456789")
LISTED = re.compile(r"^(?:[①-⑳]?（.{1,6}）)?〜")
SENTENCE = re.compile(r"[。！？]|→|⭕|❌|＝")
#: A translation that leaves the grammar point in Japanese and glosses it (`…, とみえる — según parece`).
LEFTOVER = re.compile(r"[a-záéíóúñ,] ?[ぁ-ん]+ — [a-záéíóú]")
NOTE_REVIEW = re.compile(r"^[＊*]?(.+)（復習：(.+)）$")
REVIEW = re.compile(r"^[＊*]?（復習：(.+)）$")


def squash(text: str) -> str:
    return re.sub(r"[\s　\x02\x03]+", "", text)


def article_id(url: str) -> str:
    return re.search(r"/archives/(\d+)", url)[1]


def raw_lines(row) -> list[str]:
    """The post's lines after its title, with bold as \\x02…\\x03 and blank lines kept."""
    text = _strip_post_chrome(row.marked_text.replace("\r", ""))
    # A bold run over several lines is bold on each of them.
    text = re.sub(r"\x02([^\x03]*)\x03", lambda m: "\n".join(f"\x02{part}\x03" if part.strip() else part
                                                              for part in m[1].split("\n")), text)
    lines = text.split("\n")
    lines = [line for n, line in enumerate(lines) if not (n and squash(line) and squash(line) == squash(lines[n - 1]))]
    first = next(n for n, line in enumerate(lines) if squash(line))
    out = []
    for line in lines[first + 1:]:
        out += GLUED.split(line) if squash(line) else [""]
    return out


def title_of(row) -> str:
    line = next(line for line in row.text.split("\n") if line.strip())
    return re.split(r"[｜|]", line)[0].strip()


class Translations:
    """The Spanish of a post's lines, found by their Japanese in its translated records."""

    def __init__(self, pairs: list[tuple[dict, dict]]) -> None:
        self.runs: list[list[tuple[str, str]]] = []
        self.used: collections.Counter = collections.Counter()
        for original, spanish in pairs:
            for field in ("structure", "meaning", "explanation"):
                self._add(original.get(field), spanish.get(field))
            for mine, theirs in zip(original["examples"], spanish["examples"]):
                self._add(mine["japanese"], theirs.get("english"))

    def _add(self, japanese: str | None, spanish: str | None) -> None:
        ours = [line for line in (japanese or "").split("\n") if line.strip()]
        theirs = [line for line in (spanish or "").split("\n") if line.strip()]
        run = list(zip(map(squash, ours), theirs))
        if ours and len(ours) == len(theirs) and run not in self.runs:
            self.runs.append(run)

    def find(self, lines: list[str], start: int) -> tuple[int, str, str] | None:
        """(lines taken, their Japanese, its Spanish) for the text that begins at `start`."""
        best = None
        for number, run in enumerate(self.runs):
            for at in range(len(run)):
                for strip in (False, True):
                    taken = self._match(lines, start, run, at, strip)
                    if taken:
                        same = all(squash(theirs) == ours for ours, theirs in run[at:at + taken[1]])
                        clumsy = any(LEFTOVER.search(spanish) for _, spanish in run[at:at + taken[1]]) if len(run) > 3 or taken[1] == 1 else False
                        score = (same, clumsy, self.used[number, at], taken[0], -taken[1])
                        if best is None or score < best[0]:
                            best = (score, number, at, taken)
        if best is None:
            return None
        _, number, at, (count, length) = best
        for used in range(at, at + length):
            self.used[number, used] += 1
        run = self.runs[number][at:at + length]
        return count, "".join(part for part, _ in run), join([spanish for _, spanish in run])

    @staticmethod
    def _match(lines, start, run, at, strip) -> tuple[int, int] | None:
        ours, count = "", 0
        theirs, length = "", 0
        while True:
            if len(ours) <= len(theirs):
                while start + count < len(lines) and not squash(lines[start + count]):
                    if ours and len(ours) < len(theirs):
                        count += 1
                        continue
                    if not ours:
                        return None
                    break
                if start + count >= len(lines):
                    return None
                line = squash(lines[start + count])
                if count and line[1:-1] in FIXED and HEADING.match(line):
                    return None
                ours += NUMBER.sub("", line) if strip and not count else line
                count += 1
            else:
                if at + length >= len(run):
                    return None
                theirs += run[at + length][0]
                length += 1
            short = min(len(ours), len(theirs))
            if ours[:short] != theirs[:short]:
                return None
            if ours == theirs:
                return count, length


def join(parts: list[str]) -> str:
    out = ""
    for part in (part.strip() for part in parts):
        out += part if not out or out.endswith(("「", "【", "（", "(", "¿", "¡")) or re.match(r"[,.;:)」】）、。!?]", part) else " " + part
    return out


def bold(text: str) -> str:
    text = text.replace("*", "\\*").strip(" \u3000\t\xa0")
    text = re.sub(r"\x02([\s\u3000]*)(.*?)([\s\u3000]*)\x03", lambda m: m[1] + (f"**{m[2]}**" if m[2] else "") + m[3], text)
    return text.replace("****", "").strip(" \u3000\t\xa0")


def translation_only(japanese: str, spanish: str) -> tuple[str | None, bool]:
    """(the Spanish, whether it is an example): `<Japanese> — <Spanish>` is how an example line is translated."""
    plain = NUMBER.sub("", squash(japanese))
    spanish = NUMBER.sub("", spanish.strip())
    if squash(spanish) == plain:
        return None, True
    label = re.match(r"^(【[^】]+】)\s*(.+?) — (.+)$", spanish)
    if label and "—" not in label[3] and squash(label[2]) in plain:
        return f"{label[1]} {label[3]}", True
    for found in re.finditer(r"\s*—\s*", spanish):
        before = squash(spanish[:found.start()])
        kana = [c for c in plain if KANA.match(c)]
        shared = sum(c in before for c in kana)
        if before == plain or (len(before) > 5 and plain.startswith(before)) or (len(kana) > 3 and shared > 0.85 * len(kana)
                               and difflib.SequenceMatcher(None, before, plain, autojunk=False).ratio() > 0.7):
            speaker = re.match(r"^([A-ZÁÉÍÓÚÑa-záéíóúñ ]{1,20}): ?(?=.*[ぁ-ん])", spanish)
            after = spanish[found.end():].strip()
            return (f"{speaker[1]}: {after}" if speaker and not after.startswith(speaker[1]) else after), True
    return spanish, False


JAPANESE_WORD = re.compile(r"[ぁ-んァ-ヶ㐀-鿿]")


def broken(spanish: str | None, *, prose: bool = False) -> bool:
    """A translation made from a sentence cut at its bold words: Japanese pieces between the Spanish ones."""
    if not spanish:
        return False
    outside = re.sub(r"「[^」]*」|【[^】]*】|\(Repaso:.*|（[^）]*）|\([^()]*\)", "", spanish)
    if any(" — " in line and JAPANESE_WORD.search(line) for line in outside.split("\n")):
        return True
    return not prose and \
        len(re.findall(r"[ぁ-ん]", re.sub(r"〜\S*|[あ-ん]*[・／][あ-ん]*", "", outside))) > 3


def read_extra() -> dict[str, tuple[str, str | None]]:
    extra = {}
    for line in (DATA / "edewakaru_es.txt").read_text(encoding="utf-8").splitlines():
        if line and not line.startswith("#"):
            plain, spanish, *corrected = line.replace("\\n", "\n").split("\t")
            extra[plain] = (spanish, corrected[0] if corrected else None)
    return extra


def units(row, translations: Translations, extra: dict, problems: list[str], used: set[str],
          clean: dict[str, str], damaged: list) -> list[dict]:
    """The post as {ja, es, example, gap} units: one or more of its lines and their Spanish."""
    lines = raw_lines(row)
    title = squash(title_of(row))
    out, at, gap = [], 0, 0
    lines = list(lines)
    while at < len(lines):
        plain = squash(lines[at])
        if not plain:
            gap, at = gap + 1, at + 1
            continue
        unit = {"gap": gap, "ja": [bold(lines[at])], "es": None, "example": False}
        gap, count = 0, 1
        heading = HEADING.match(plain)
        review = REVIEW.match(plain)
        if heading and plain[1:-1] in FIXED:
            unit["es"] = FIXED[plain[1:-1]]
        elif plain in extra and not (heading and translations.find(lines, at)):
            spanish, corrected = extra[plain]
            used.add(plain)
            if spanish == "-":
                at += 1
                continue
            if corrected:
                unit["ja"] = [corrected]
            unit["example"] = spanish == "=" or spanish.startswith("* ")
            unit["es"] = None if spanish == "=" else spanish.removeprefix("* ")
        elif found := translations.find(lines, at):
            count, _, spanish = found
            taken = [line for line in lines[at:at + count] if squash(line)]
            unit["ja"] = [bold(line) for line in taken]
            unit["es"], unit["example"] = translation_only("".join(taken), spanish)
            unit["record"] = True
            if broken(unit["es"], prose=not unit["example"]):
                fixed = [clean.get(NUMBER.sub("", squash(line)).lstrip("→⇒")) for line in taken]
                if all(fixed):
                    unit["es"] = "\n".join(("→ " if squash(line)[0] in "→⇒" else "") + one for line, one in zip(taken, fixed))
                else:
                    damaged.append((title, [squash(line) for line in taken], unit["es"]))
        elif review:
            unit["es"] = f"(Repaso: {review[1]})"
        elif heading:
            if at < 6 and not out:   # the post repeats its title above the text
                at += 1
                continue
            unit["es"] = unit["ja"][0].replace("**", "")
        elif (note := NOTE_REVIEW.match(plain)) and len(note[1]) < 24:
            unit["es"] = f"* {note[1]} (Repaso: {note[2]})"
        else:
            problems.append(plain)
        if unit["es"] is None and not heading and len(unit["ja"]) == 1:
            one = clean.get(NUMBER.sub("", plain).lstrip("→⇒"))
            if one:
                unit["es"], unit["example"] = one, True
        unit["heading"] = bool(heading)
        out.append(unit)
        at += count
    return out


def clean_sentences(records: dict) -> dict[str, str]:
    """Every sentence with a sound translation in some record, for the records where it came out in pieces."""
    lines = (DATA / "edewakaru_examples_es.txt").read_text(encoding="utf-8").splitlines()
    clean = dict(line.split("\t") for line in lines if line and not line.startswith("#"))
    for pairs in records.values():
        for original, spanish in pairs.values():
            for mine, theirs in zip(original["examples"], spanish["examples"]):
                ours = [line for line in mine["japanese"].split("\n") if line.strip()]
                es = [line for line in (theirs.get("english") or "").split("\n") if line.strip()]
                if len(ours) == len(es):
                    for a, b in zip(ours, es):
                        if not broken(b) and squash(a) != squash(b) and re.search(r"[a-záéíóúñ]{2}", b):
                            clean.setdefault(NUMBER.sub("", squash(a)).lstrip("→⇒"), b.lstrip("→⇒ "))
    return clean


def blocks_of(found: list[dict], url: str) -> tuple[list[dict], list[dict]]:
    """The units as layout blocks, the same ones for the original and for the Spanish."""
    ours: list[dict] = []
    theirs: list[dict] = []
    section, item_open = "", False

    def add(kind: str, japanese, spanish, *, onto: bool = False) -> None:
        if onto and ours and kind in ours[-1]:
            if kind == "p":
                ours[-1][kind] += "\n" + japanese
                theirs[-1][kind] += "\n" + spanish
            else:
                ours[-1][kind].append(japanese)
                theirs[-1][kind].append(spanish)
        else:
            ours.append({kind: japanese if kind in ("p", "h", "sub") else [japanese]})
            theirs.append({kind: spanish if kind in ("p", "h", "sub") else [spanish]})

    for index, unit in enumerate(found):
        plain = squash(unit["ja"][0].replace("**", ""))
        following = found[index + 1] if index + 1 < len(found) else None
        japanese = "\n".join(unit["ja"])
        spanish = unit["es"]
        numbered = bool(NUMBER.match(plain))
        close = unit["gap"] == 0 and item_open
        if spanish:
            spanish = tidy(spanish, unit["ja"])
        if (not unit["example"] and not unit["heading"] and section not in ("接続", "意味") and not PROSE.search(plain)
                and (section == "例文" or (following and following["gap"] == 0 and following["ja"][0][0] in "→⇒"))):
            unit["example"] = True   # translated as a sentence, but it is one of the post's examples
        if unit["heading"] and not (close and plain[1:-1] not in FIXED):
            main = plain[1:-1] in MAIN
            section = {"例": "例文", "基本例文": "例文"}.get(plain[1:-1], plain[1:-1] if plain[1:-1] in FIXED else "")
            shown = plain[1:-1] if plain[1:-1] in FIXED else japanese.replace("**", "")
            if following is None or (following["heading"] and not main and plain[1:-1] not in FIXED and unit["gap"] and following["gap"] > 1):
                add("p", f"[{japanese.replace('**', '')}]({url})",   # the caption of a link of the post
                    f"[{(spanish or japanese).replace('**', '')}]({url})")
                item_open = False
                continue
            add("h" if main else "sub", shown, spanish if plain[1:-1] in FIXED else
                heading_in_spanish(japanese.replace("**", ""), (spanish or "").replace("**", "")))
            item_open = False
        elif section == "接続" and not unit["example"]:
            mine, its = FORM.split(japanese), FORM_ES.split(spanish or japanese)
            for one, two in zip(mine, its) if len(mine) == len(its) else [(japanese, spanish or japanese)]:
                add("forms", one, two, onto=True)
            item_open = False
        elif section == "意味":
            add("sense", japanese, spanish or japanese, onto=True)
            item_open = False
        elif ((not spanish and (plain[0] in "・〜＋" or LISTED.match(plain) or (ours and "list" in ours[-1])) and not SENTENCE.search(plain))
              or (plain[0] == "〜" and not unit["example"] and len(plain) < 30 and not SENTENCE.search(plain))):
            for line in unit["ja"]:
                add("list", line.lstrip("・ 　"), (spanish or line).lstrip("・ 　"), onto=unit["gap"] < 2)
            item_open = False
        elif unit["example"] or (section == "例文" and unit.get("record") and (numbered or close)) or (
                close and (plain[0] in "→⇒（＊" or SPEAKER.match(plain))):
            tr = NUMBER.sub("", spanish) if spanish else ""
            if plain[0] == "・":
                japanese, tr = japanese.lstrip("・ 　"), tr.lstrip("・ 　")
            if plain[0] == "＝" and tr and tr[0] not in "=＝":
                tr = "= " + tr
            if plain[0] in "→⇒" and tr:
                tr = "→ " + tr.lstrip("→⇒ ")
            one = MARK.match(plain) is not None
            if close and not numbered and not one and plain[0] != "・":
                ours[-1]["examples"][-1]["ja"] += "\n" + japanese
                theirs[-1]["examples"][-1]["ja"] += "\n" + japanese
                if tr:
                    last = theirs[-1]["examples"][-1]
                    last["tr"] = (last["tr"] + "\n" if last.get("tr") else "") + tr
            else:
                pieces, theirs_ = japanese.split("\n\n"), tr.split("\n\n")
                for one, two in zip(pieces, theirs_ if len(theirs_) == len(pieces) else [tr] * len(pieces)):
                    add("examples", {"ja": one}, {"ja": one, "tr": two} if two else {"ja": one}, onto=True)
            item_open = True
        elif plain[0] == "・":
            add("list", japanese.lstrip("・ 　"), (spanish or japanese).lstrip("・ 　"), onto=unit["gap"] < 2)
            item_open = False
        else:
            if japanese != plain and not spanish:
                spanish = japanese
            if plain[0] in "→⇒" and ours and "list" in ours[-1] and unit["gap"] < 2:
                ours[-1]["list"][-1] += "\n" + japanese
                theirs[-1]["list"][-1] += "\n→ " + (spanish or japanese).lstrip("→⇒ ")
                continue
            add("p", japanese, spanish or japanese, onto=unit["gap"] == 0 and not item_open)
            item_open = False
            if section == "例文" and "復習" not in plain:
                section = ""
    return ours, theirs


def tidy(spanish: str, japanese: list[str]) -> str:
    """The translation with each speaker on a line, as the post has them, and one style of notes."""
    spanish = re.sub(r"(?:(?<=^)|(?<=[.!?…»)~〜 \n]))((?:[A-Z]|[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?: [a-záéíóúñA-Z]+){0,2}))：\s*(?=[^ぁ-ん㐀-鿿]{4})", r" \1: ", spanish).strip()
    lines = [NUMBER.sub("", line.replace("**", "")) for line in japanese]
    labels = sum(line[0] in "［【" for line in lines[1:])
    if labels and "\n" not in spanish and len(re.findall(r" (?=[\[［【])", spanish)) == labels:
        spanish = re.sub(r" (?=[\[［【])", "\n", spanish)
    if len(japanese) > 1 and sum(bool(SPEAKER.match(NUMBER.sub("", line.replace("**", "")))) for line in japanese) > 1:
        spanish = TURN.sub("\n", spanish)
    spanish = re.sub(r"[（(](?:[Rr]epaso|復習)[:：]\s*(.+?)[）)](?=[\s.,。]*$|\s*\n)", r"(Repaso: \1)", spanish)
    spanish = re.sub(r"[（(](?:[Rr]epaso|復習)[:：]\s*", "(Repaso: ", spanish)
    spanish = re.sub(r"(?<=[^\s])(?=\(Repaso: )", " ", spanish)
    # Full-width digits and parentheses belong to the Japanese, not to the Spanish around it.
    spanish = re.sub(r"\s?（([^（）ぁ-んァ-ヶ㐀-鿿〜]+)）", r" (\1)", spanish)
    spanish = re.sub(r"(?<![ぁ-んァ-ヶ㐀-鿿「])[０-９]+(?![ぁ-んァ-ヶ㐀-鿿])", lambda m: m[0].translate(WIDE), spanish)
    return re.sub(r"(?<=[^\s])(?=[😀-🙏])", " ", spanish).strip()


REVIEWED = re.compile(r"（復習：((?:[^（）]|（(?:[^（）]|（[^（）]*）)*）)+)）")
REPASO = re.compile(r"\(Repaso: ((?:[^()（）]|\([^()]*\)|（(?:[^（）]|（[^（）]*）)*）)+)\)")


def title_key(title: str) -> str:
    title = squash(title.replace("**", "")).replace("(", "（").replace(")", "）")
    title = re.sub(r"^口語形|[「」①-⑳]|（口語形?）", "", title)
    return title


def forms_in(name: str) -> list[str]:
    """The grammar forms that a title of the blog names (`〜だらけvs〜まみれ` -> だらけ, まみれ)."""
    name = re.sub(r"（[^（）]*）|口語形|[「」【】①-⑳？！?!\s]", "", name)
    return [form for part in re.split("・|vs", name) if (form := part.replace("〜", ""))]


def even_brackets(text: str) -> str:
    """Spanish references closed with the other kind of bracket (`(Repaso: 〜って）`), closed with their own."""
    out = list(text)
    for match in re.finditer(r"\(Repaso:", text):
        depth = 0
        for at in range(match.start(), len(text)):
            depth += (text[at] in "(（") - (text[at] in ")）")
            if depth == 0:
                out[at] = ")"
                break
    return "".join(out)


def link_to(label: str, target: str) -> str:
    return f"[{label.replace('**', '').translate({91: '(', 93: ')'})}]({target})"


def finder(posts: dict[str, dict], library: set[str]):
    """The function that says where a reference to a title leads from a post (None: nowhere)."""
    exact: dict[str, str] = {}
    loose: dict[str, set[str]] = collections.defaultdict(set)
    for post, layout in posts.items():
        exact.setdefault(squash(layout["source"]["title"]), post)
        loose[title_key(layout["source"]["title"])].add(post)
    reviewed = {squash(name): target for name, target in read_table("edewakaru_links.txt", " = ").items()}

    def target_of(name: str, post: str) -> str | None:
        name = squash(name.replace("**", ""))
        alike = loose.get(title_key(name), set())
        found = reviewed.get(name) or exact.get(name) or (next(iter(alike)) if len(alike) == 1 else None)
        if found is None:
            found = next((form for form in forms_in(name) if form in library), None)
        if found is None or found == "-":
            return None
        if found in posts:
            return f"lesson:{found}" if found != post else None
        assert found in library, (name, found)
        return f"entry:{found}" if found not in posts[post]["grammar"] else None
    return target_of


def anchor_key(text: str) -> str:
    """A line of a post without its readings, emphasis and punctuation, to find it in the layout."""
    text = re.sub(r"^\[(【.*】)\]\(http\S+\)$", r"\1", text)   # a caption
    return re.sub(r"[\W_]+", "", re.sub(r"（[ぁ-んー・]+）", "", text).translate(WIDE))


def title_captions(layout: dict, cards: list) -> None:
    """Captions with no card under them in the blog are the title of what follows."""
    with_cards = {anchor_key(line) for line, _ in cards}
    for one, two in zip(layout["source"]["blocks"], layout["es"]["blocks"]):
        caption = re.fullmatch(r"\[(【.*】)\]\(" + re.escape(layout["url"]) + r"\)", one.get("p", ""))
        if caption and anchor_key(caption[1]) not in with_cards:
            name = re.fullmatch(r"\[(.*)\]\(.*\)", two["p"])[1]
            del one["p"], two["p"]
            one["sub"], two["sub"] = caption[1], heading_in_spanish(caption[1], name)


def place_cards(posts: dict[str, dict], library: set[str]) -> int:
    """Put back the cards for other posts that the blog embeds, which its dictionary lost.

    `edewakaru_cards.json` was read from the blog on 2026-12-26: for each post, the line above each
    group of cards and the id and title of the posts they open. A group under a caption
    (`【「なり」がつく文型】`) is a list; one under an example or a paragraph is a `see` line. As with
    the other references, only the ones that lead to a page of the library are shown.
    """
    target_of = finder(posts, library)
    count = 0
    every = json.loads((DATA / "edewakaru_cards.json").read_text(encoding="utf-8"))
    for post, layout in posts.items():
        title_captions(layout, every.get(post, []))
    for post, groups in every.items():
        ours, theirs = posts[post]["source"]["blocks"], posts[post]["es"]["blocks"]
        if not ours:
            continue   # the post's text is not in the dictionary, so its cards have nothing to stand by
        places = []   # (block, item or None) of every line, in order
        for block in ours:
            (kind, value), = block.items()
            for item in value if isinstance(value, list) else [value]:
                places.append((block, item if kind == "examples" else None, anchor_key(item["ja"] if kind == "examples" else item)))
        spanish = {id(one): two for one, two in zip(ours, theirs)}
        at, extra = 0, {}
        ending: list = []
        for line, cards in groups:
            links: dict[str, tuple[str, str]] = {}
            for card, title in cards:
                target = (f"lesson:{card}" if card != post else None) if card in posts else target_of(title, post)
                if target:
                    names = [posts[card][version]["title"] for version in ("source", "es")] if card in posts else [title, title]
                    links.setdefault(target, tuple(link_to(name, target) for name in names))
            key = anchor_key(line)
            order = [*range(at, len(places)), *range(at)]
            found = next((n for n in order if key == places[n][2]), None) if key else None
            if found is None and key:
                found = next((n for n in order if key in places[n][2]), None)
            if found is None and key:   # the blogger reworded the line later
                alike = difflib.get_close_matches(key, [place[2] for place in places], 1, 0.75)
                found = next((n for n in order if alike and places[n][2] == alike[0]), None)
            if found is None and key:
                if links and HEADING.fullmatch(line):   # or added the group later, at the end
                    ending.append((line, *zip(*links.values())))
                elif links:
                    raise SystemExit(f"Cards of {post} without a place: {line}")
                continue
            at = found or 0
            if not links:
                continue
            count += len(links)
            block, item, _ = places[at] if key else (None, None, "")
            mine, its = [one for one, _ in links.values()], [two for _, two in links.values()]
            if item is not None:
                other = spanish[id(block)]["examples"][next(n for n, one in enumerate(block["examples"]) if one is item)]
                item["see"] = item.get("see", []) + [one for one in mine if one not in item.get("see", [])]
                other["see"] = other.get("see", []) + [one for one in its if one not in other.get("see", [])]
            else:
                extra.setdefault(id(block), []).append((mine, its))
        if not extra and not ending:
            continue
        new_ours, new_theirs = [], []

        def put(kind: str, mine: list[str], its: list[str]) -> None:
            new_ours.append({kind: mine})
            new_theirs.append({kind: its})
        for mine, its in extra.get(id(None), []):
            put("see", mine, its)
        for one, two in zip(ours, theirs):
            new_ours.append(one)
            new_theirs.append(two)
            if id(one) not in extra:
                continue
            mine = list(dict.fromkeys(link for group, _ in extra[id(one)] for link in group))
            its = list(dict.fromkeys(link for _, group in extra[id(one)] for link in group))
            caption = re.fullmatch(r"\[(【.*】)\]\(" + re.escape(posts[post]["url"]) + r"\)", one.get("p", ""))
            if caption:
                name = re.fullmatch(r"\[(.*)\]\(.*\)", two["p"])[1]
                new_ours[-1], new_theirs[-1] = {"sub": caption[1]}, {"sub": heading_in_spanish(caption[1], name)}
            put("list" if caption or "sub" in one or "h" in one or len(mine) > 2 else "see", mine, its)
        for line, mine, its in ending:
            new_ours.append({"sub": line})
            new_theirs.append({"sub": heading_in_spanish(line, line)})
            put("list", list(mine), list(its))
        posts[post]["source"]["blocks"], posts[post]["es"]["blocks"] = new_ours, new_theirs
    return count


def see_once(blocks: list[dict]) -> list[dict]:
    """Drop from the `see` lines what the example or the paragraph above already links to."""
    kept: list[dict] = []
    for block in blocks:
        for item in block.get("examples", []):
            links = [one for one in item.pop("see", []) if one.rsplit("](", 1)[1] not in item["ja"] + item.get("tr", "")]
            if links:
                item["see"] = links
        if "see" in block:
            above = json.dumps(kept[-1], ensure_ascii=False) if kept else ""
            links = [one for one in block["see"] if one.rsplit("](", 1)[1] not in above]
            if not links:
                continue
            block = {"see": links}
        kept.append(block)
    return kept


def link_reviews(posts: dict[str, dict], library: set[str]) -> int:
    """Make every reference to another grammar a link, and drop the ones that lead nowhere from the Spanish.

    `（復習：…）` (go over …) and the lists of a series go to the post with that title or, without one,
    to the entry of the library for that form. The Spanish shows a reference once, in its translation;
    the original keeps all of its text.
    """
    target_of, link, count = finder(posts, library), link_to, 0

    def mark(ours: str, theirs: str | None, post: str) -> tuple[str, str, str | None]:
        """The original, the Japanese the Spanish edition shows, and the Spanish."""
        nonlocal count
        original, ours = ours, ours.replace("（復習：）", "\0")   # some lost their name in the source file
        theirs = theirs and re.sub(r"\(Repaso:\s*\)", "\0", even_brackets(theirs.replace("; repaso: ", ") (Repaso: ")))
        targets = [target_of(name, post) for name in REVIEWED.findall(ours)]
        if BARE.fullmatch(ours) and theirs:   # a list of things to go over, one per line
            names = [line.split("：", 1)[1] for line in ours.split("\n")]
            targets = [target_of(name, post) for name in names]
            count += sum(map(bool, targets))
            both = [[f"{line.split(sep, 1)[0]}{sep}{link(line.split(sep, 1)[1], target)}" if target else line
                     for line, target in zip(text.split("\n"), targets)] for text, sep in ((ours, "："), (theirs, ": "))]
            return "\n".join(both[0]), "\n".join(both[0]), "\n".join(both[1])
        if not targets:
            return original, without_gaps(ours), theirs and without_gaps(theirs)
        count += sum(map(bool, targets))
        rest = iter(targets)
        linked = REVIEWED.sub(lambda m: f"（復習：{link(m[1], target)}）" if (target := next(rest)) else m[0], original)
        told = bool(theirs) and len(REPASO.findall(theirs)) == len(targets)
        if told:
            again = iter(targets)
            theirs = REPASO.sub(lambda m: f"(Repaso: {link(m[1], target)})" if (target := next(again)) else "\0", theirs)
        theirs = theirs and without_gaps(theirs)
        rest = iter(targets)
        shown = without_gaps(REVIEWED.sub(lambda m: f"（復習：{link(m[1], target)}）" if (target := next(rest)) and not told else "\0", ours))
        return linked, shown, theirs
    for post, layout in posts.items():
        before: dict = {}
        blocks = []
        for mine, its in zip(layout["source"]["blocks"], layout["es"]["blocks"]):
            (kind, value), = mine.items()
            if kind == "examples":
                for one, two in zip(value, its[kind]):
                    one["ja"], two["ja"], translated = mark(one["ja"], two.get("tr"), post)
                    if translated:
                        two["tr"] = translated
                    else:
                        two.pop("tr", None)
            elif kind == "p":
                card = re.fullmatch(r"\[【(.*)】\]\(" + re.escape(layout["url"]) + r"\)", value)
                target = target_of(card[1], post) if card and not re.search("リスト|がつく|用法|文型|＝", card[1]) else None
                if target:
                    mine[kind] = value.replace(layout["url"], target)
                    its[kind] = its[kind].replace(layout["url"], target)
                else:
                    mine[kind], _, its[kind] = mark(value, its[kind], post)
            elif kind in ("list", "sense", "forms"):
                series = kind == "list" and SERIES.fullmatch(plain_heading(before.get("sub", "")))
                for number, item in enumerate(value):
                    target = target_of(item, post) if series and "](" not in item and "復習" not in item else None
                    if target:
                        value[number], its[kind][number] = link(item, target), link(its[kind][number], target)
                        count += 1
                    else:
                        value[number], _, its[kind][number] = mark(item, its[kind][number], post)
            before = mine
            if its.get(kind):
                blocks.append(its)
        layout["es"]["blocks"] = blocks
    return count


BARE = re.compile(r"復習：.+(?:\n復習：.+)+")
#: A note that only named what to go over (`* 「オール」`).
ORPHAN = re.compile(r"\s*(?:\\?[*＊]\s*「[^「」]*」|[*＊・.])?\s*")


def without_gaps(text: str) -> str:
    """Text whose dropped references (\\0) leave no blank line, space or bare note behind."""
    lines = []
    for line in text.split("\n"):
        kept = re.sub(r"\s*\0", "", re.sub(r"(?<=[a-záéíóúñ])\s*\0(?=[a-záéíóúñ])", " ", line))
        if kept == line or not ORPHAN.fullmatch(kept):
            lines.append(kept)
    text = "\n".join(lines).strip()
    return "" if ORPHAN.fullmatch(text) else text


_KINDS = r"(?:estructuras|patrones|formas gramaticales|construcciones|gramática)"
#: Sentences that only announce the link under them (`Hay otros patrones con 「なり」, así que vamos a repasarlos`).
ANNOUNCES = re.compile(
    rf"(?:Además, |En japonés )?(?:también )?hay (?:muchas|muchos|varias|varios|otras|otros|algunas|unas) {_KINDS}\b.*"
    rf"|hay {_KINDS} parecid[oa]s\b.*"
    rf"|(?:Vamos a repasar|Repasemos|Aprendamos(?: también| juntas)?) (?:los|las|la) {_KINDS}\b.*"
    r"|Creo que conviene aprenderlos distinguiéndolos.*", re.I | re.S)
#: What makes such a sentence worth keeping: advice on how to use or remember the grammar.
ADVICE = re.compile(r"no se puede usar|recordarla como|número 1|juntos 「|parecidas, 「")


def drop_dead_links(layout: dict) -> None:
    """The post's cards for other articles: their address is lost and they would open the post itself.

    The original keeps their caption as text; the Spanish drops it, and the sentence that only announced it.
    """
    card = re.compile(r"\[(.*)\]\(" + re.escape(layout["url"]) + r"\)", re.S)
    for block in layout["source"]["blocks"]:
        if "p" in block and (match := card.fullmatch(block["p"])):
            block["p"] = match[1]
    kept: list[dict] = []
    for block in layout["es"]["blocks"]:
        match = card.fullmatch(block["p"]) if "p" in block else None
        if not match or "＝" in match[1]:   # a card with an equivalence says something by itself
            kept.append({"p": match[1]} if match else block)
            continue
        if kept and "p" in kept[-1]:
            sentences = re.split(r"(?<=[.😀-🙏])\s+(?=[^\s😀-🙏])", kept[-1]["p"])
            rest = [one for one in sentences if ADVICE.search(one) or not ANNOUNCES.fullmatch(one)]
            if rest:
                kept[-1] = {"p": " ".join(rest) if len(rest) < len(sentences) else kept[-1]["p"]}
            else:
                kept.pop()
        if kept and "sub" in kept[-1]:
            kept.pop()   # a heading with nothing left under it
    layout["es"]["blocks"] = kept


def heading_in_spanish(japanese: str, spanish: str) -> str:
    """One Spanish name for each heading that the blog repeats; the translated one for the rest."""
    name = plain_heading(japanese)
    series = SERIES.fullmatch(name)
    if series:
        return ("Serie de " if series[2] == "シリーズ" else "Estructuras con ") + series[1]
    spanish = plain_heading(spanish or japanese)
    return standard_heading(japanese) or REPEATED.get(name) or spanish[:1].upper() + spanish[1:]


def plain_heading(text: str) -> str:
    text = text.strip()
    return text[1:-1] if re.fullmatch(r"[【［\[][^【】［］\[\]]*[】］\]]", text) else text


def load_posts():
    from build_site import snapshot_editions
    from bugd.spanish import load_cache, spanish_corpus
    corpus = snapshot_editions(ROOT / "website" / "data")["corpus"]
    corpus = dict(corpus, entries=[dict(entry, contributions=[p for p in entry["contributions"] if p["source"] == "edewakaru"])
                                   for entry in corpus["entries"]])
    spanish = spanish_corpus(corpus, load_cache(), partial=True)
    records: dict[str, dict] = collections.defaultdict(dict)
    filed: dict[str, list[str]] = collections.defaultdict(list)
    for ours, theirs in zip(corpus["entries"], spanish["entries"]):
        for p, q in zip(ours["contributions"], theirs["contributions"]):
            post = article_id(p["provenance"]["producerLinks"][0])
            records[post].setdefault(p["row_uid"], (p, q))
            if ours["expression"] not in filed[post]:
                filed[post].append(ours["expression"])
    rows: dict[str, list] = collections.defaultdict(list)
    for row in EdewakaruExtractor(ROOT / "data/sources/edewakaru").read_rows()[0]:
        rows[article_id(row.links[0])].append(row)
    return records, filed, rows, {entry["expression"] for entry in corpus["entries"]}


def title_in_spanish(title: str, labels: dict[str, str]) -> str:
    """The post's title, with what it says about the use (`〜ところ②（お詫び・感謝）`) in Spanish."""
    for note, spanish in labels.items():
        title = title.replace(f"（{note}）", f" ({spanish})").replace(f"［{note}］", f" ({spanish})")
    return title.replace(") (", ", ").strip()


def read_table(name: str, separator: str = "\t") -> dict[str, str]:
    lines = (DATA / name).read_text(encoding="utf-8").splitlines()
    return dict(line.split(separator, 1) for line in lines if line and not line.startswith("#"))


#: Kanji whose reading the post itself gives right after it: `文型（ぶんけい）`.
GIVEN = re.compile(r"[㐀-鿿々]+[ぁ-ん]*(?=\*{0,2}（[ぁ-んァ-ヶー]+）)")
RUBY = re.compile(r"\{([^{}|]+)\|([^{}|]+)\}")
KANJI = re.compile(r"[㐀-鿿々]")
RUN = re.compile(r"(?:\*\*|[぀-ヿ㐀-鿿々〆])(?:\*\*|[぀-ヿ㐀-鿿々〆〜～、。！？・「」（）…ＡＢＮＶ０-９0-9])*")
LINK = re.compile(r"\[[^\]]*\]\([^)]*\)")


def with_readings(text: str, readings: dict[str, str], missing: set[str], *, whole: bool, given: re.Pattern = GIVEN) -> str:
    """`text` with the reviewed furigana; `whole` when it is all Japanese, otherwise its Japanese runs."""
    def annotate(piece: str) -> str:
        plain = piece.replace("**", "").replace("\\*", "*").strip()
        if not KANJI.search(plain):
            return piece
        if plain not in readings:
            missing.add(plain)
            return piece
        skip = {n for match in given.finditer(plain) for n in range(*match.span())}
        out, at, position = "", 0, 0   # `at` in the piece, `position` in the plain text
        at = len(piece) - len(piece.lstrip())
        out = piece[:at]
        for unit in re.findall(r"\{[^{}|]+\|[^{}|]+\}|.", readings[plain], re.S):
            ruby = RUBY.fullmatch(unit)
            surface = ruby[1] if ruby else unit
            taken = ""
            for char in surface:
                while piece.startswith("**", at):
                    if taken:
                        taken += "**"
                    else:
                        out += "**"
                    at += 2
                if piece.startswith("\\*", at):
                    taken, at = taken + "\\*", at + 2
                    continue
                assert piece[at] == char, (piece, readings[plain])
                taken, at = taken + char, at + 1
            # Emphasis that starts or ends inside a word leaves that word without furigana.
            out += f"{{{surface}|{ruby[2]}}}" if ruby and "**" not in taken and position not in skip else taken
            position += len(surface)
        return out + piece[at:]
    if whole:
        parts = re.split(f"({LINK.pattern}|\n)", text)
        return "".join(annotate(part) if n % 2 == 0 else part for n, part in enumerate(parts))
    return re.sub(f"{LINK.pattern}|{RUN.pattern}", lambda m: m[0] if m[0][0] == "[" else annotate(m[0]), text)


RUBY_PAIR = re.compile(r"\{([^{}|]+)\|([^{}]+)\}")


def as_printed(spanish, original, *, by_place: bool = True):
    """A translation whose words are read as the same text of the page reads them.

    A page explains a kanji with a reading of its own (`{得|え}る`, `{以|い}`), which the
    general list cannot know. With the word as many times in both, each takes the
    reading of its place (`by_place`: the translation keeps the order of the words);
    else, the only one the original has."""
    if isinstance(spanish, list) and isinstance(original, list) and len(spanish) == len(original):
        return [as_printed(*pair, by_place=by_place) for pair in zip(spanish, original)]
    if isinstance(spanish, dict) and isinstance(original, dict) and spanish.keys() == original.keys():
        return {key: value if key == "examples" else as_printed(value, original[key], by_place=by_place) for key, value in spanish.items()}
    if not isinstance(spanish, str) or not isinstance(original, str):
        return spanish
    printed: dict[str, list[str]] = {}
    for word, reading in RUBY_PAIR.findall(original):
        printed.setdefault(word, []).append(reading)
    # A kanji named by itself (`el kanji 直`), which the page prints with its reading
    spanish = re.sub(r"(?<=kanji )([\u4e00-\u9fff])(?![\u3040-\u9fff|])",
                     lambda match: f"{{{match[1]}|{printed[match[1]][0]}}}" if match[1] in printed else match[0], spanish)
    count: dict[str, int] = {}
    for word, _ in RUBY_PAIR.findall(spanish):
        count[word] = count.get(word, 0) + 1
    seen: dict[str, int] = {}

    def read(match: re.Match) -> str:
        word = match[1]
        place = seen[word] = seen.get(word, -1) + 1
        readings = printed.get(word, [])
        if by_place and len(readings) == count[word]:
            return f"{{{word}|{readings[place]}}}"
        return f"{{{word}|{readings[0]}}}" if len(set(readings)) == 1 else match[0]
    return RUBY_PAIR.sub(read, spanish)


#: Words that these posts read in a way of their own: `〜中に` as じゅう, `如何` as いかん.
OWN_READINGS = {"13837404": [("〜{中|なか}に", "〜{中|じゅう}に"), ("クラス{中|ちゅう}", "クラス{中|じゅう}"), ("{国|くに}{中|ちゅう}", "{国|くに}{中|じゅう}")],
                "8130146": [(f"{n}{{月|つき}}", f"{n}{{月|がつ}}") for n in "２３４５"],
                "15230833": [("〜{如何|いか}に", "〜{如何|いかん}に")],
                "15335287": [("{如何|いか}", "{如何|いかん}"), ("{如何|いかが}", "{如何|いかん}")]}


def read_blocks(blocks: list[dict], readings: dict[str, str], missing: set[str], *, japanese: bool) -> list[dict]:
    fix = lambda text: with_readings(text, readings, missing, whole=japanese)  # noqa: E731
    result = []
    for block in blocks:
        (kind, value), = block.items()
        if kind == "examples":
            value = [{key: text if key == "see" else with_readings(text, readings, missing, whole=True) if key == "ja" else fix(text)
                      for key, text in item.items()} for item in value]
        else:
            value = [fix(item) for item in value] if isinstance(value, list) else fix(value)
        result.append({kind: value})
    return result


def patterns_apart(ours: list[dict], theirs: list[dict]) -> tuple[list[dict], list[dict]]:
    """Lines set as examples that no edition translates are patterns or word lists, not sentences.

    They become part of the list or the forms they stand in, or a line of text of their own.
    """
    def items(block: dict) -> list[str]:
        lines = []
        for item in block["examples"]:
            note = item.get("tr", "")
            japanese = re.sub(r"\n?（復習：.*", "", item["ja"], flags=re.S) if note.startswith("(Repaso") else item["ja"]
            if note and not note.startswith("(Repaso"):
                lines.append(note)
            else:
                mine = re.sub(r"\n(?=（復習)", "", japanese).split("\n")
                lines += mine[:-1] + [f"{mine[-1]} {note}".strip()]
        return lines

    def pattern(item: dict) -> bool:
        """Whether its translation says nothing: none, a cross-reference, or the same Japanese again."""
        said = item.get("tr", "")
        return not said or said.startswith("(Repaso") or bool(re.fullmatch(r"〜[ぁ-ん]+, etc\.", said))

    def join(blocks: list[dict], kind: str, lines: list[str]) -> None:
        if blocks and kind in blocks[-1] and kind != "p":
            blocks[-1][kind] = blocks[-1][kind] + lines
        else:
            blocks.append({kind: lines[0] if kind == "p" else lines})
    mine: list[dict] = []
    its: list[dict] = []
    after_patterns = False
    for index, (one, two) in enumerate(zip(ours, theirs)):
        if "examples" in one and all(map(pattern, two["examples"])):
            lines = items(one)
            following = ours[index + 1] if index + 1 < len(ours) else {}
            if mine and (mine[-1].get("h") == "接続" or "forms" in mine[-1]):
                kind = "forms"
            elif "list" in following or len(lines) > 1 or (mine and "list" in mine[-1]):
                kind = "list"
            else:
                kind = "p"
            join(mine, kind, lines)
            join(its, kind, items(two))
            after_patterns = kind == "list"
            continue
        last = "p" in one and "p" in two and re.search(r"など[…。]*$", one["p"]) and len(one["p"]) < 20
        if after_patterns and ("list" in one or last):
            join(mine, "list", one.get("list") or [one["p"]])
            join(its, "list", two.get("list") or [two["p"]])
        else:
            mine.append(one)
            its.append(two)
        after_patterns = False
    return mine, its


def build(*, partial: bool = False) -> tuple[dict, set[str]]:
    records, _, rows, library = load_posts()
    extra, clean, labels = read_extra(), clean_sentences(records), read_table("edewakaru_titles_es.txt")
    grammar = {post: [form.strip() for form in re.split(r"\s{2,}#", rest)[0].split(",")]
               for post, rest in read_table("edewakaru_grammar.txt", ":").items()}
    readings = json.loads((DATA / "edewakaru_readings.json").read_text(encoding="utf-8")) if (DATA / "edewakaru_readings.json").is_file() else {}
    posts: dict[str, dict] = {}
    problems: list[str] = []
    damaged: list = []
    used: set[str] = set()
    for number, (post, versions) in enumerate(rows.items(), 1):
        row = max(versions, key=lambda version: len(body_key(version)))   # several texts differ in their title only
        layout = {"number": number, "url": next(link for link in row.links if f"/archives/{post}" in link),
                  "grammar": grammar[post], "language": "ja"}
        layout["illustration"] = next(image for version in versions for image in version.images)
        if body_key(row):
            title = title_of(row)
            ours, theirs = blocks_of(units(row, Translations(list(records[post].values())), extra, problems, used, clean, damaged),
                                     layout["url"])
        else:
            ours, theirs = [], []
            forms = [version.expression for version in versions if KANJI.search(version.expression)] or [v.expression for v in versions]
            label = next((version.definition_tags.strip() for version in versions if version.definition_tags.strip()), "")
            forms = [form for n, form in enumerate(dict.fromkeys(forms))]
            note = label if re.match(r"[①-⑳（]", label) else ""
            title = "・".join(forms) + note
        ours, theirs = patterns_apart(ours, theirs)
        layout["source"] = {"title": title, "blocks": ours}
        layout["es"] = {"title": title_in_spanish(title, labels), "blocks": theirs}
        posts[post] = layout
    unused = set(extra) - used
    if (problems or damaged or unused) and not partial:
        raise SystemExit(f"Lines without Spanish: {problems}\nBroken translations: {damaged}\nUnused lines: {unused}")
    whole = {tuple(key.split(" ", 1)): text for key, text in read_table("edewakaru_items_es.txt").items()}
    for post, layout in posts.items():
        for mine, its in zip(layout["source"]["blocks"], layout["es"]["blocks"]):
            for one, two in zip(mine.get("examples", []), its.get("examples", [])):
                if "\n" not in one["ja"] and one["ja"][0] != "（":
                    continue   # the same sentence on its own
                spanish = whole.pop((post, squash(one["ja"].split("\n")[0].replace("**", ""))), None)
                if spanish:
                    two["tr"] = spanish.replace(" / ", "\n")
    if whole:
        raise SystemExit(f"Unused examples: {list(whole)}")
    place_cards(posts, library)
    link_reviews(posts, library)
    for layout in posts.values():
        drop_dead_links(layout)
        for version in ("source", "es"):
            layout[version]["blocks"] = see_once(layout[version]["blocks"])
    missing: set[str] = set()
    for post, layout in posts.items():
        for name in ("source", "es"):
            blocks = read_blocks(layout[name]["blocks"], readings, missing, japanese=name == "source")
            text = json.dumps(blocks, ensure_ascii=False)
            for old, new in OWN_READINGS.get(post, ()):
                text = text.replace(old, new)
            layout[name]["blocks"] = json.loads(text)
        layout["es"]["blocks"] = as_printed(layout["es"]["blocks"], layout["source"]["blocks"], by_place=False)
    return {f"edewakaru:post-{post}": layout for post, layout in posts.items()}, missing


def main() -> int:
    partial = "--partial" in sys.argv
    layouts, missing = build(partial=partial)
    if missing and not partial:
        raise SystemExit(f"{len(missing)} texts without a reviewed reading: " + ", ".join(sorted(missing)[:20]))
    text = json.dumps(layouts, ensure_ascii=False, indent=0) + "\n"
    if "--check" in sys.argv:
        if OUTPUT.read_text(encoding="utf-8") != text:
            raise SystemExit(f"{OUTPUT.name} is not up to date")
        return 0
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{len(layouts)} posts, {len(missing)} texts without a reading")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
