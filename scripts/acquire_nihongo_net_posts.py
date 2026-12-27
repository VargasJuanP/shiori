"""Get the 日本語NET grammar posts with their sections in the order the site prints them.

The records of data/sources/nihongo_net keep a post's fields apart and lost some of what it
says: comparisons with other patterns, incorrect uses, whole dialogues and, in some posts,
every example. The site's WordPress API gives each post whole.

    python scripts/acquire_nihongo_net_posts.py [saved-answers.json]

Writes data/layouts/nihongo_net_posts.json: for each post its address, title and blocks
(the kinds of src/bugd/source_layout.py). Left out: textbook lists, shop links and the ads.
With a file, the answers of the API are kept there and used again.
"""

from __future__ import annotations

from html.parser import HTMLParser
import html
import json
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
POINTS = ROOT / "data" / "sources" / "nihongo_net" / "points.jsonl"
OUTPUT = ROOT / "data" / "layouts" / "nihongo_net_posts.json"
API = "https://nihongokyoshi-net.com/wp-json/wp/v2/posts?"

JAPANESE = re.compile("[\u3040-\u30ff\u3400-\u9fff]")
SECTIONS = "意味|英訳|接続|備考|JLPT レベル"

# --- The answers of the API


def ask(slugs: list[str]) -> list[dict] | None:
    query = urllib.parse.urlencode({"slug": ",".join(slugs), "per_page": 100, "_fields": "id,slug,link,title,content,modified"}, safe=",")
    request = urllib.request.Request(API + query, headers={"User-Agent": "Mozilla/5.0"})
    body = urllib.request.urlopen(request, timeout=60).read()
    start = body.find(b'[{"id"')   # PHP warnings are printed before the JSON
    try:
        return json.loads(body[max(start, 0):])
    except ValueError:
        return None


def download(slugs: list[str], found: dict[str, dict]) -> None:
    for _ in range(2):
        posts = ask(slugs)
        time.sleep(0.6)
        if posts is not None:
            found.update({post["slug"]: post for post in posts})
            return
    if len(slugs) > 1:   # one post breaks the answer of its group
        download(slugs[: len(slugs) // 2], found)
        download(slugs[len(slugs) // 2:], found)


# --- The page as a flat list of (kind, text)


class Node:
    def __init__(self, tag: str, attributes: dict, parent: Node | None):
        self.tag, self.attributes, self.parent, self.children = tag, attributes, parent, []

    @property
    def classes(self) -> str:
        return self.attributes.get("class") or ""


class Tree(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.root = self.node = Node("root", {}, None)

    def handle_starttag(self, tag, attributes):
        node = Node(tag, dict(attributes), self.node)
        self.node.children.append(node)
        if tag not in {"br", "img", "hr", "input", "meta", "link"}:
            self.node = node

    def handle_startendtag(self, tag, attributes):
        self.node.children.append(Node(tag, dict(attributes), self.node))

    def handle_endtag(self, tag):
        node = self.node
        while node and node.tag != tag:
            node = node.parent
        if node and node.parent:
            self.node = node.parent

    def handle_data(self, data):
        self.node.children.append(data)


def tidy(text: str) -> str:
    text = re.sub(r"[\x00-\x08\x0b-\x1f\u200b]", "", text)
    text = "\n".join(line.strip() for line in re.sub(r"[ \t\xa0]+", " ", text).split("\n"))
    text = re.sub(r"~~(\s*)~~", r"\1", re.sub(r"\*\*(\s*)\*\*", r"\1", text))
    return re.sub(r"\n+", "\n", text).strip()


def inline(node: Node | str) -> str:
    if isinstance(node, str):
        return re.sub(r"\s*\n\s*", " ", node).replace("*", "＊")
    if node.tag in ("script", "style", "ins", "img", "iframe", "rt", "rp"):
        return ""
    if node.tag == "br":
        return "\n"
    text = "".join(map(inline, node.children))
    if not text.strip():
        return text
    if node.tag in ("strong", "b"):
        return "\n".join(re.sub(r"^(\s*)(.*?)(\s*)$", r"\1**\2**\3", line) if line.strip() else line for line in text.split("\n"))
    if node.tag == "del":
        return f"~~{text.strip()}~~"
    if node.tag == "a":
        return f'[{text.strip()}]({node.attributes.get("href") or ""})'
    return text


def example(frame: Node) -> list[str]:
    parts: list[list[str]] = [[]]

    def walk(node: Node) -> None:
        for child in node.children:
            if not isinstance(child, str) and "border" in child.classes.split():
                parts.append([])
            elif not isinstance(child, str) and child.tag == "div":
                walk(child)
            else:
                parts[-1].append(inline(child) + ("\n" if not isinstance(child, str) and child.tag == "p" else ""))
    walk(frame)
    return [tidy("".join(part)) for part in parts]


def card(node: Node) -> list[str]:
    address, title = [], []

    def walk(part: Node | str) -> None:
        if isinstance(part, str):
            return
        if part.tag == "a":
            address.append(part.attributes.get("href"))
        if part.classes == "title":
            title.append(tidy(inline(part)))
        for child in part.children:
            walk(child)
    walk(node)
    return [address[0] if address else "", title[0] if title else ""]


def table(node: Node) -> list[list[str]]:
    rows: list[list[str]] = []

    def walk(part: Node | str) -> None:
        if isinstance(part, str):
            return
        if part.tag == "tr":
            rows.append([tidy(inline(cell)) for cell in part.children if not isinstance(cell, str)])
        else:
            for child in part.children:
                walk(child)
    walk(node)
    return rows


def pieces(node: Node, out: list[tuple]) -> list[tuple]:
    run: list[str] = []

    def flush() -> None:
        text = tidy("".join(run))
        run.clear()
        if text:
            out.append(("p", text))
    for child in node.children:
        if isinstance(child, str):
            run.append(inline(child))
            continue
        if any(name in child.classes for name in ("yyi-rinker", "amazonlink")) or child.tag in ("script", "style", "ins"):
            continue
        block = child.tag in ("p", "ul", "ol", "table", "div", "figure", "section", "h2", "h3", "h4", "h5")
        if "sentence-frame" in child.classes:
            flush()
            out.append(("example", example(child)))
        elif child.classes.startswith("sc_getpost"):
            flush()
            out.append(("card", card(child)))
        elif child.tag in ("h2", "h3", "h4", "h5"):
            flush()
            title = tidy(inline(child)).replace("**", "")
            if title:
                out.append((child.tag, title))
        elif child.tag == "p":
            flush()
            run.append(inline(child))
            flush()
        elif child.tag in ("ul", "ol"):
            flush()
            items = [tidy(inline(item)) for item in child.children if not isinstance(item, str) and item.tag == "li"]
            if any(items):
                out.append(("list", [item for item in items if item]))
        elif child.tag == "table":
            flush()
            out.append(("table", table(child)))
        elif block:
            flush()
            if "sc_frame_title" in child.classes:
                out.append(("frame", tidy(inline(child))))
            elif "sc_heading" in child.classes:
                out.append(("heading", tidy(inline(child))))
            else:
                pieces(child, out)
        elif any(not isinstance(part, str) and part.tag in ("div", "p") for part in child.children):
            flush()
            pieces(child, out)
        else:
            run.append(inline(child))
    flush()
    return out


# --- The pieces as the blocks of a layout

#: Slips of the page's markup, by record number.
SLIPS = {
    5: [(" →", "\n→"), ("。 ・", "。\n・"), ("かたわら N +", "かたわら\nN +")],
    279: [("**[意味**", "**[意味]**")],
    400: [("※ナA~~だ~~", "※ナA~~だ~~\n")],
    434: [("JL. PT", "JLPT")],
    470: [("※ナA~~だ~~", "※ナA~~だ~~\n")],
    498: [("JLPTレベル", "JLPT レベル")],
}
#: How the lines start that are example sentences without a translation, by record number.
SENTENCES = {
    5: ("テレビを", "ギターを"), 12: ("❌例",), 31: ("誤用例：明日",), 93: ("**・",), 141: ("このソフト",), 149: ("（例）私は",),
    158: ("❓",), 252: ("外国人を", "今度の", "言語を", "海外旅行を", "辞書は", "ノート"), 266: ("毎日、", "メールによって"),
    296: ("例：夫は",), 302: ("例：なんだ",), 304: ("今日って",), 365: ("× エベレスト",), 369: ("このアニメ",), 370: ("このアニメ",),
    387: ("（例. 住",), 389: ("(例) キム",), 413: ("**①", "②この靴は", "①今"), 429: ("例：もし",), 435: ("上司に",),
    454: ("比喩：", "例示："), 457: ("最近、運動不足",), 461: ("雨が降",), 468: ("兄がゲーム",), 471: ("テレビをつけ",),
    477: ("例：ぜひ", "例：明日は"), 486: ("教室",),
}
MARK = re.compile(r"^\**\s*(?:[A-ZＡ-Ｚ]：|部下：|課長：|⭕️?|❌|〇|○|◯|×|✕|△|✖️?)")


def is_english(line: str) -> bool:
    text = re.sub(r"\*|~", "", re.sub(r"[“\"「『（(][^”\"」』）)]*[”\"」』）)]", "", line))
    return len(re.findall("[A-Za-z]", text)) > 12 and len(JAPANESE.findall(text)) < len(re.findall("[A-Za-z]{2,}", text)) * 1.2


def clean_title(text: str) -> str:
    text = re.sub(r"[\x00-\x1f]", " ", text).replace("  ", " ")
    text = re.sub(r"^\s*【[^】]*】\s*", "", re.sub(r"^関連記事(?=【)", "", text))
    return re.sub(r"^(文法・例文|文型・例文|文法|例文)[:：]\s*", "", text).strip()


def section(line: str) -> tuple[str, str] | None:
    """`**[意味]** text` -> (意味, text)"""
    match = re.match(r"^\**[\[［]\s*(.+?)\s*[\]］]\**\s*(.*)$", line, re.S)
    if not match or match[2].startswith("("):
        return None
    name, rest = match[1].replace("**", ""), match[2]
    inside = re.match(r"^(意味|英訳|接続|備考)[:：](.*)$", name)
    if inside:
        name, rest = inside[1], (inside[2] + "\n" + rest).strip()
    return name, rest.strip()


def explains(line: str) -> bool:
    """Whether a line of 意味 is a sentence about the pattern, not another way to say it."""
    if re.search("使|表す|表現|文型|意味|述べ|言い方|言う|ことを|強調|構文|できない", line):
        return line.endswith("。") or not re.search("〜.*[/／]|・・・", line)
    return line.endswith("。") and not re.search("[〜～]|・・・", line)


def elsewhere(address: str) -> str:
    """The library entry for a post of the site that is not one of the records."""
    return "[〜づらい](entry:づらい)" if "durai" in address else "[〜うちに](entry:うちに)" if "uchini" in address else ""


class Layout:
    def __init__(self, posts: dict[int, dict]):
        self.by_slug = {post["slug"]: post["id"] for post in posts.values()}
        self.titles = {post["id"]: clean_title(html.unescape(post["title"]["rendered"])) for post in posts.values()}

    def link(self, address: str | None) -> int | None:
        return self.by_slug.get((address or "").rstrip("/").split("/")[-1])

    def cards(self, text: str) -> tuple[str, list[str]]:
        """A paragraph without its links to whole posts, and those links."""
        found = []

        def take(match: re.Match) -> str:
            if len(match[1]) <= 40 and not re.search(r"20\d\d\.\d", match[1]):
                return match[0]
            post = self.link(match[2])
            found.append(f"[{self.titles[post]}](lesson:{post})" if post else elsewhere(match[2]))
            return ""
        text = re.sub(r"\[((?:[^\[\]]|\[[^\[\]]*\])*)\]\((https?:[^)]*|/[^)]*)\)", take, text, flags=re.S).strip()
        return text, found

    def blocks(self, number: int, post: dict) -> list[dict]:
        tree = Tree()
        tree.feed(post["content"]["rendered"])
        title = self.titles[post["id"]]
        squeeze = lambda text: re.sub(r"[\s・…~〜～]", "", text)  # noqa: E731
        sentences = SENTENCES.get(number, ())
        out: list[dict] = []
        current = None
        skip = False

        def add(kind: str, value: list) -> None:
            if out and kind in out[-1]:
                out[-1][kind] += value
            else:
                out.append({kind: value})

        def aside(line: str) -> bool:
            if line.startswith("→") and out and "examples" in out[-1]:
                out[-1]["examples"][-1]["ja"] += "\n" + line
                return True
            return False

        def paragraph(text: str) -> None:
            nonlocal current
            named = section(text)
            if named:
                current, text = named
                main = current in SECTIONS.split("|") or "よく" in current or current == "類似表現" or "一緒" in current
                out.append({"h" if main else "sub": current})
                if not text:
                    return
            lines = text.split("\n")
            for line in lines:
                if current == "接続":
                    if number in (359, 383):
                        line = re.sub("^・", "", line)
                    if re.match(r"^[※●＊・◎]|^例", line) or not re.search("[+＋/／A-Za-z]", line):
                        out.append({"p": line})
                    else:
                        add("forms", [line])
                    continue
                if number == 93:
                    line = re.sub(r"^\*\*・(.*)\*\*$", r"**・\1**", line)
                item = re.match(r"^[・•]\s*(.*)$", line) if current != "意味" else None
                words = item[1] if item else line
                if aside(line):
                    continue
                if MARK.match(line) or sentences and words.startswith(sentences):
                    add("examples", [{"ja": words}])
                elif current == "意味":
                    if explains(line):
                        out.append({"p": line})
                    else:
                        add("sense", [line])
                elif item:
                    add("list", [words])
                elif out and "p" in out[-1] and line is not lines[0] and is_english(line) == is_english(out[-1]["p"]):
                    out[-1]["p"] += "\n" + line
                else:
                    out.append({"p": line})

        for kind, value in pieces(tree.root, []):
            if kind == "h2":
                skip, current = bool(re.search("教科書|関連商品|イラスト", value)), None
                if not skip and not (value.startswith("文型：") and squeeze(value[3:]) == squeeze(title)):
                    out.append({"h": value})
            elif kind in ("h3", "h4", "h5", "frame"):
                skip = skip or "教科書" in value
                if not skip:
                    current = None
                    out.append({"sub": value.replace("fa-lightbulb-o ", "")})
            elif kind == "example":
                pair = value if len(value) > 1 else value[0].split("\n", 1)
                add("examples", [dict(zip(("ja", "tr"), pair)) if len(pair) > 1 and pair[1] else {"ja": pair[0]}])
            elif skip:
                continue
            elif kind == "heading":
                current = None
                out.append({"sub": value})
            elif kind == "card":
                post_id = self.link(value[0])
                if post_id or elsewhere(value[0]):
                    add("list", [f"[{clean_title(value[1])}](lesson:{post_id})" if post_id else elsewhere(value[0])])
            elif kind == "list":
                if sentences and all(item.startswith(sentences) for item in value):
                    add("examples", [{"ja": item} for item in value])
                else:
                    add("list", value)
            elif kind == "table":
                out.append({"table": {"head": value[0], "rows": value[1:]}})
            else:
                for slip, right in SLIPS.get(number, []):
                    value = value.replace(slip, right)
                value = re.sub(rf"(?<=[^\n])\s*(\*\*\[(?:{SECTIONS})\]\*\*)", r"\n\1", value)
                for part in re.split(rf"\n(?=\*\*\[(?:{SECTIONS})\]\*\*)", value):
                    text, cards = self.cards(part)
                    if cards:
                        add("list", [one for one in cards if one])
                    if text:
                        paragraph(re.sub(r"\[([^\]]*)\]\((https?:[^)]*|/[^)]*)\)", lambda m: (
                            f"[{clean_title(m[1])}](lesson:{self.link(m[2])})" if self.link(m[2]) else m[1]), text))
        return without_empty(examples_together(balanced(out), number))


#: Records whose two unnumbered lines are one conversation.
CONVERSATIONS = {498: ("A", "B"), 471: ("部下", "課長")}


def examples_together(blocks: list[dict], number: int) -> list[dict]:
    """`（例）` as the heading that it is, the English over a sentence with that sentence, and a short conversation as one example."""
    out: list[dict] = []
    for block in blocks:
        (kind, value), = block.items()
        lines = [value] if kind == "p" else value if kind == "sense" else [""]
        if re.fullmatch(r"\**[(（]例[)）]\**", lines[0]):
            out.append({"sub": "例"})
            if not lines[1:]:
                continue
            block = {kind: lines[1:]}
        elif kind == "examples" and out and len(value) == 1 and "tr" not in value[0] and len(out[-1].get("sense", [])) == 1 and is_english(out[-1]["sense"][0]):
            block = {kind: [{**value[0], "tr": out.pop()["sense"][0]}]}
        elif kind == "examples" and number in CONVERSATIONS and [item["ja"].split("：")[0] for item in value] == list(CONVERSATIONS[number]):
            block = {kind: [{"ja": "\n".join(item["ja"] for item in value)}]}
        out.append(block)
    return out


def balanced(blocks: list[dict]) -> list[dict]:
    """Emphasis that starts in one line and ends in another is dropped."""
    def fix(text: str) -> str:
        return text.replace("**", "") if text.count("**") % 2 else text
    result = []
    for block in blocks:
        (kind, value), = block.items()
        if isinstance(value, str):
            value = fix(value)
        elif kind == "examples":
            value = [{key: fix(text) for key, text in item.items()} for item in value]
        elif kind != "table":
            value = [fix(item) for item in value]
        result.append({kind: value})
    return result


def without_empty(blocks: list[dict]) -> list[dict]:
    """The blocks without the headings that have nothing under them (what they announced was an ad)."""
    kept = []
    for number, block in enumerate(blocks):
        following = blocks[number + 1] if number + 1 < len(blocks) else {}
        if block.get("list") == [""]:   # a bullet with nothing after it
            continue
        if "h" in block or "sub" in block:
            pattern = "h" in block and re.match("文型|例文", block["h"])
            if not following or ("h" in following and not pattern):
                continue
        kept.append(block)
    return kept


def main() -> int:
    records = [json.loads(line) for line in POINTS.read_text(encoding="utf-8").splitlines()]
    numbers = {record["provenance"]["producerLinks"][0].rstrip("/").split("/")[-1]: int(record["row_uid"].split(":")[1]) for record in records}
    saved = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
    answers = json.loads(saved.read_text(encoding="utf-8")) if saved and saved.is_file() else {}
    wanted = [slug for slug in numbers if slug not in answers]
    for start in range(0, len(wanted), 10):
        download(wanted[start:start + 10], answers)
    if saved:
        saved.write_text(json.dumps(answers, ensure_ascii=False), encoding="utf-8")
    if missing := [slug for slug in numbers if slug not in answers]:
        raise SystemExit(f"Posts not downloaded: {missing}")
    posts = {numbers[slug]: answers[slug] for slug in numbers}
    layout = Layout(posts)
    result = {str(post["id"]): {"record": number, "url": post["link"], "title": layout.titles[post["id"]], "blocks": layout.blocks(number, post)}
              for number, post in posts.items()}
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=0) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(result)} posts")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
