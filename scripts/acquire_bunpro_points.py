"""Fetch Bunpro's grammar points as its pages print them (`data/layouts/bunpro_points.json.gz`).

    python scripts/acquire_bunpro_points.py <folder>    # keeps every answer in <folder>; run it again to resume

The dictionary package behind this project holds the same points under the same numbers, but
without their addresses, their notes on similar grammar and the place of each example in the
text. Every page of the site carries its data as JSON, and that is what is read here, a few
pages at a time. The result, by Bunpro's number:

    {"title", "slug", "level", "blocks": [...], "japanese": [...], "terms": {...}}

`blocks` is the page in its own order in the format of `src/bugd/source_layout.py`, with
Bunpro's own furigana; `japanese` is its explanation in Japanese, where there is one.
"""

from __future__ import annotations

import gzip
import html
from html.parser import HTMLParser
import json
import pathlib
import re
import sys
import threading
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "layouts" / "bunpro_points.json.gz"
SITE = "https://bunpro.jp"
AGENT = {"User-Agent": "grammar-reader/1.0"}
#: Addresses that the site map still gives under an old name.
RENAMED = {"の-noun-ommission": "の-noun-omission"}

#: `漢字（かんじ）`
FURIGANA = re.compile(r"([一-龥㐀-䶿々〆ヶ０-９0-9Ａ-Ｚ]+)（([ぁ-ゖァ-ヺー]+)）")

#: Marks for the reader below: where emphasis opens and closes, and raised numbers.
OPEN, CLOSE, RAISED, LEVEL = "\ue001", "\ue002", "\ue003", "\ue004"


def furigana(text: str) -> str:
    return FURIGANA.sub(r"{\1|\2}", text)


class Markup(HTMLParser):
    """The HTML of a field as the lines of a layout: emphasis stays, the pop-ups of the site do not."""

    MARKS = {"strong": "**", "b": "**", "em": "*", "i": "*", "del": "~~", "s": "~~", "strike": "~~"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.blocks: list[dict] = []
        self.text = ""
        self.heading = False
        self.open: list[str] = []   # the site writes some emphasis inside the same emphasis

    def flush(self) -> None:
        text = tidy(self.text + "".join(mark + CLOSE for mark in dict.fromkeys(self.open)))
        self.text = "".join(OPEN + mark for mark in dict.fromkeys(self.open))
        if text:
            self.blocks.append({"sub" if self.heading else "p": text})

    def handle_starttag(self, tag: str, attrs: list) -> None:
        values = dict(attrs)
        if tag in self.MARKS:
            if self.MARKS[tag] not in self.open and not (self.MARKS[tag] == "*" and "**" in self.open):
                self.text += OPEN + self.MARKS[tag]
            self.open.append(self.MARKS[tag])
        elif tag == "br":
            self.text += "\n"
        elif tag == "sup":
            self.text += RAISED
        elif tag == "li" and "data-study-question" in values:
            self.flush()
            self.blocks.append({"question": int(values["data-study-question"])})
        elif tag in ("p", "ul", "ol", "li", "section", "h4", "div"):
            self.flush()
            self.heading = tag == "h4"

    def handle_endtag(self, tag: str) -> None:
        if tag in self.MARKS:
            if self.MARKS[tag] in self.open:
                self.open.remove(self.MARKS[tag])
                if self.MARKS[tag] not in self.open and not (self.MARKS[tag] == "*" and "**" in self.open):
                    self.text += self.MARKS[tag] + CLOSE
        elif tag == "sup":
            self.text += LEVEL
        elif tag in ("p", "ul", "ol", "li", "section", "h4", "div"):
            self.flush()
            self.heading = False

    def handle_data(self, data: str) -> None:
        self.text += re.sub(r"\s+", " ", data).replace("*", "\\*")


def tidy(text: str) -> str:
    text = re.sub(f"{RAISED}\\s*[(（]?(\\d)[)）]?\\s*{LEVEL}", lambda m: "⁰¹²³⁴⁵⁶⁷⁸⁹"[int(m[1])], text)
    text = re.sub(f"[{RAISED}{LEVEL}\u200b\ufeff]", "", text).replace("\xa0", " ")
    for mark in ("**", "~~", "*"):   # emphasis without text, and spaces inside it
        start, end = OPEN + re.escape(mark), re.escape(mark) + CLOSE
        text = re.sub(f"{start}(\\s*){end}", r"\1", text)
        text = re.sub(f"{start}(\\s+)", lambda m: m[1] + OPEN + mark, text)
        text = re.sub(f"(\\s+){end}", lambda m: mark + CLOSE + m[1], text)
        text = text.replace(f"{mark}{CLOSE}{OPEN}{mark}", "")
    text = re.sub(f"[{OPEN}{CLOSE}]", "", text)
    text = re.sub(r"(?<!\\)\*{3,}", "**", text)   # bold is enough where the site also slants it
    text = "\n".join(re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n"))
    return furigana(re.sub(r"\n{2,}", "\n", text).strip())


def markup(text: str | None) -> list[dict]:
    parser = Markup()
    parser.feed(text or "")
    parser.close()
    parser.flush()
    return parser.blocks


def line(text: str | None) -> str:
    return "\n".join(value for block in markup(text) for value in block.values() if isinstance(value, str))


def sentence(question: dict) -> dict:
    """One example, with what it practises in bold."""
    answer = question["kanji_answer"] or question["answer"] or ""
    japanese = question["content"] or ""
    # The hint of the exercise and the blank are the site's; the sentence is what the reader needs.
    japanese = re.sub("_{2,}", lambda _: f"<strong>{answer}</strong>", japanese)
    japanese = re.sub(r"\[\[|\]\]", " ", japanese)   # around the same sentence in another register
    item = {"ja": line(japanese), "tr": line(question["translation"])}
    return {key: value for key, value in item.items() if value}


def forms(structure: str | None) -> list[dict]:
    """How it attaches: one form per line, and the numbered alternatives under them."""
    lines = [text for text in line(structure).split("\n") if text]
    notes = [text for text in lines if re.match(r"[¹²³⁴⁵⁶⁷⁸⁹]|\(\\\*", text)]
    rest = [text for text in lines if text not in notes]
    return ([{"forms": rest}] if rest else []) + ([{"note": "\n".join(re.sub(r"^([¹²³⁴⁵⁶⁷⁸⁹])\s*", r"\1 ", text) for text in notes)}] if notes else [])


def grouped(blocks: list[dict], questions: dict[int, dict]) -> list[dict]:
    """The blocks with their examples in place, the ones in a row together."""
    out: list[dict] = []
    for block in blocks:
        if "question" in block:
            item = sentence(questions[block["question"]])
            if out and "examples" in out[-1]:
                out[-1]["examples"].append(item)
            else:
                out.append({"examples": [item]})
        else:
            out.append(block)
    return out


def layout(page: dict) -> dict:
    point, more = page["reviewable"], page["included"]
    questions = {question["id"]: question for question in more["studyQuestions"]}
    writeups = [block for text in more["writeups"] for block in markup(text["body"])]
    used = {block["question"] for block in writeups if "question" in block}
    blocks: list[dict] = [{"sense": [line(point["meaning"])]}]
    if nuance := line(point["nuance_translation"]):
        blocks.append({"p": nuance})
    standard, polite = forms(point["casual_structure"]), forms(point["polite_structure"])
    if standard or polite:
        blocks.append({"h": "Structure"})
        if standard and polite:
            blocks += [{"sub": "Standard"}, *standard, {"sub": "Polite"}, *polite]
        else:
            blocks += standard or polite
    if caution := line(point["caution"]):
        blocks.append({"note": caution})
    details = [[name, f"{japanese} — {english}" if japanese and english and japanese != english else english or japanese]
               for name, english, japanese in (
                   ("Part of Speech", point["part_of_speech_translation"], point["part_of_speech"]),
                   ("Word Type", point["word_type_translation"], point["word_type"]),
                   ("Register", point["register_translation"], point["register"]),
                   ("Rare Kanji", None, line(point["rare_kanji_warning"]))) if english or japanese]
    if details:
        blocks += [{"h": "Details"}, {"table": {"head": [], "rows": details}}]
    if writeups:
        blocks += [{"h": "About"}, *grouped(writeups, questions)]
    for name, kind in (("Synonyms", "synonym"), ("Antonyms", "antonym"), ("Related", "related"), ("Miscellaneous", "misc")):
        items = []
        for item in more["relatedContents"]:
            first, second = item["first_relatable"], item["second_relatable"]
            other = second if first["id"] == point["id"] else first
            if item["relationship_type"] == kind:
                items.append(f'**[{other["title"].strip()}](lesson:{other["id"]})**: {line(other["meaning"])}\n{line(item["body"])}'.strip())
        if items:
            blocks += [{"h": name}, {"list": items}]
    rest = [sentence(question) for question in more["studyQuestions"] if question["id"] not in used and question["question_type"] == "cloze"]
    if rest:
        blocks += [{"h": "Examples"}, {"examples": rest}]
    result = {"title": point["title"].strip(), "slug": point["slug"], "level": point["level"], "blocks": blocks}
    japanese = [block for text in more["writeups"] for block in markup(text["body_ja"]) if "question" not in block]
    if japanese or line(point["nuance"]):
        result["japanese"] = ([{"p": line(point["nuance"])}] if line(point["nuance"]) else []) + japanese
    return result


def fetch(folder: pathlib.Path) -> None:
    """Every page of the site map, a few at a time; the ones already in the folder are not asked for again."""
    def get(address: str) -> str:
        return urllib.request.urlopen(urllib.request.Request(address, headers=AGENT), timeout=60).read().decode("utf-8")
    folder.mkdir(parents=True, exist_ok=True)
    slugs = list(dict.fromkeys(RENAMED.get(slug, slug) for slug in re.findall(r"<loc>https://bunpro\.jp/grammar_points/([^<]+)", get(f"{SITE}/sitemap.xml"))))
    waiting = [(number, urllib.parse.unquote(html.unescape(slug))) for number, slug in enumerate(slugs)
               if not (folder / f"{number:04}.json.gz").is_file()]

    def work() -> None:
        while waiting:
            number, slug = waiting.pop()
            text = get(f"{SITE}/grammar_points/{urllib.parse.quote(slug)}")
            page = json.loads(re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', text, re.S)[1])["props"]["pageProps"]
            with gzip.open(folder / f"{number:04}.json.gz", "wt", encoding="utf-8") as file:
                json.dump({"reviewable": page["reviewable"], "included": page["included"]}, file, ensure_ascii=False)
            time.sleep(0.5)
    threads = [threading.Thread(target=work) for _ in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()


def main() -> int:
    folder = pathlib.Path(sys.argv[1])
    if "--saved" not in sys.argv:
        fetch(folder)
    pages = [json.loads(gzip.decompress(path.read_bytes())) for path in sorted(folder.glob("*.json.gz"))]
    points = {str(page["reviewable"]["id"]): layout(page) for page in sorted(pages, key=lambda page: page["reviewable"]["grammar_order"])}
    data = json.dumps(points, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    OUTPUT.write_bytes(gzip.compress(data, mtime=0))
    print(f"{len(points)} points")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
