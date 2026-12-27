"""The pages of 毎日のんびり日本語教師 as blocks, in the order the site prints them.

data/layouts/nihongo_no_sensei_posts.json holds each page as the site has it today
(scripts/acquire_nihongo_no_sensei_posts.py), its lines as the page prints them: 接続, 意味,
解説, 例文 and 備考. A page the site took down comes from the packaged term banks
(data/sources/nihongo_no_sensei), which have the pages of 2023 in the same lines.

The page repeats in Chinese what it says in Japanese. The Chinese of an example is left out here;
`meanings()` and `chinese()` tell the lines that say something only in Chinese, which
data/layouts/nihongo_no_sensei_ja.json gives in Japanese.
"""

from __future__ import annotations

import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
POSTS = ROOT / "data" / "layouts" / "nihongo_no_sensei_posts.json"
#: Pages that the site replaced with another one on the same grammar.
REPLACED = {"3500": "13910", "3650": "13921"}
BANKS = ROOT / "data" / "sources" / "nihongo_no_sensei"

KANA = re.compile("[\u3040-\u30ff]")
SECTIONS = ("接続", "意味", "解説", "例文", "備考")
NUMBERED = re.compile(r"^[（(]\s*([0-9０-９]+)\s*[）)]\s*(.+)$")
REFERENCE = re.compile(r"^(関連文法|関連|似ている文法|似ている文型|似ている語|参考)\s*[:：]?\s*「?((?:【[^】]*】)?[～〜（(].*?|【[^】]*】.+?)」?$")
GROUPS = ("尊敬語", "謙譲語", "丁寧語", "美化語")
TITLE = re.compile(r"^【Ｎ([０-５])文法】\s*(.*?)(?:20\d\d年.*)?$")
#: The title of a use, with its meaning in Chinese: `（１）移動時の状態（…着去／…去）`, `【手段】の用法（通过…）`.
USE = re.compile(r"^((?:（[０-９]）[^*。（]+|【[^】]+】の用法)(?:（[^（）]*[ぁ-ん][^（）]*）)?)(?:（((?:[^（）]|（[^（）]*）)*)）)?$")
MARKS = re.compile(r"^(?:（例）)?(?:〇|○|◯|×|✕|✖)\s*")
#: Titles of lists of grammar points that a page prints as one more line.
LISTS = re.compile(r"^(?:.*シリーズ|関連文法|.*する文法|.*系の文法|似ている文法の比較|似ている文法|似ている文型|《?参考文献》?)$")


#: Tables whose cells span several rows or lose their line breaks in the packaged text,
#: by their first line: the head and the rows, cells apart by `|`.
TABLES = {
    "意向形": """|意向形|まい形
一段動詞／不規則動詞|食べよう\\nしよう\\n来よう|食べまい\\nするまい／しまい\\n来るまい／来まい
五段動詞|行こう／書こう|行くまい／書くまい""",
    "～まる": """|～まる|～める
自他|自動詞|他動詞
グループ|五段活用|一段動詞""",
    "他動詞": """|他動詞|自動詞
普通の表現|～をきっかけに\\n～をきっかけにして\\n～のをきっかけに\\n～のをきっかけにして|～がきっかけで\\n～がきっかけになって\\n～のがきっかけで\\n～のがきっかけになって
やや硬い表現|～をきっかけとして\\n～のをきっかけとして|～がきっかけとなって\\n～のがきっかけとなって""",
    "授受動詞": """授受動詞|内外関係|主語
私は彼に{あげる}|内→外（遠心的）|主語が与え手
彼は私に{くれる}|外→内（求心的）|主語が与え手
私は彼に{もらう}|内←外（求心的）|主語が受け手""",
    "常体": """|常体|敬体
です／ます|～ていらっしゃる\\n～ておいでになる|～ていらっしゃいます\\n～ておいでになります
ですか／ますか|～ていらっしゃるか\\n～ておいでになるか|～ていらっしゃいますか\\n～ておいでになりますか
でした／ました|～ていらっしゃった\\n～ておいでになった|～ていらっしゃいました\\n～ておいでになりました
でしたか／ましたか|～ていらっしゃったか\\n～ておいでになったか|～ていらっしゃいましたか\\n～ておいでになりましたか""",
    "丁寧体": """|丁寧体|普通体
肯定形|～は～です|～は～だ\\n～は～
否定形|～は～ではありません\\n～は～じゃありません|～は～ではない（です）\\n～は～じゃない（です）
過去形|～は～でした|～は～だった
過去否定形|～は～ではありませんでした\\n～は～じゃありませんでした|～は～ではなかった（です）\\n～は～じゃなかった（です）""",
    "似ている語": """似ている語|用法|例文
うんち|形容詞、形容動詞的に用いる|かなりうんち、うんち過ぎる、マジうんち…
|一部の語の接頭辞として|うんち野郎…
うんこ|形容詞、形容動詞的に用いる|ホントうんこ、うんこにもほどがある、性能うんこ…
|一部の語の接頭辞として|うんこ野郎…
糞（くそ）|形容詞、形容動詞的に用いる|ガチでクソ、死ぬほどクソ、クソどころの話じゃない…
|一部の語の接頭辞として|糞野郎、クソババア、クソ真面目…
|一部の語の接尾辞として|やけくそ、下手くそ、ぼろくそ…""",
    "物事に対する評価": """物事に対する評価|意味
有り寄りの有り（ありよりのあり）|良い
無し寄りの有り（なしよりのあり）|悪いところもあるけど良い
有り寄りの無し（ありよりのなし）|良いところもあるけどダメ
無し寄りの無し（なしよりのなし）|ダメ""",
}
#: Meanings whose two lines the packaged text runs together.
BREAKS = {"動作の継続発見と制止": "動作の継続／発見と制止", "状態の継続状況が一変": "状態の継続／状況が一変", "頑張っても無駄その瞬間": "頑張っても無駄／その瞬間",
          "物事の本質を述べる感情を強調する": "物事の本質を述べる／感情を強調する", "事実とは異なる状態自分の認識": "事実とは異なる状態／自分の認識",
          "そういう場合ではない事態はそれ以上": "そういう場合ではない／事態はそれ以上",
          "相手に対する勧誘、提案が中心的な用法独り言には使えない": "相手に対する勧誘、提案が中心的な用法／独り言には使えない"}
#: References that name their page in another way.
ALIASES = {"～通す": "3673", "～ひきかえ": "13974", "ただ～あるのみだ": "18268", "～としては": "20812", "～嫌いがある（きらいがある）": "5620",
           "～に従って／に従い": "18595", "～ばかりでなくて／ばかりじゃなくて": "13152", "～ばかりでなく": "13152", "～だけでなく": "13150",
           "～とどまらず": "13145", "～ず": "7096", "～得ない（えない）": "9936", "～関わる（かかわる）": "9447", "～に関わる（かかわる）": "9447",
           "～にもかかわらず（にもかかわらず）": "19900", "～ても宜しいですか／ても宜しいでしょうか": "20389",
           "～ないかな／てくれないかな／ないかしら／てくれないかしら（願望）": "21533"}


def use(line: str) -> re.Match | None:
    match = USE.match(line)
    return match if match and (line[0] == "【" or re.search("…|逐渐|消失不见", match[2] or "")) else None


def plain(text: str) -> str:
    return text.replace("**", "")


def squeezed(title: str) -> str:
    """A title without what the pages write in several ways, to find the page of a reference."""
    return re.sub(r"[\s～〜（）()「」。、]", "", re.sub(r"【[^】]*】", "", title)).translate(str.maketrans("ＯＫ", "OK"))


def titled(title: str) -> dict[str, str]:
    level, name = TITLE.match(title).groups()
    return {"title": name.strip(), "level": "N" + str("０１２３４５".index(level))}


def pages() -> dict[str, dict]:
    """`4097` -> its title, level, address, lines and links: the pages of today, the ones of 2023 first"""
    posts = json.loads(POSTS.read_text(encoding="utf-8"))
    before = packaged()
    order = [number for number in before if number not in REPLACED] + [number for number in posts if number not in before]
    return {number: {**titled(posts[number]["title"]), **{name: posts[number][name] for name in ("url", "lines", "links")}}
            if number in posts else {**before[number], "url": "", "links": []} for number in order}


def packaged() -> dict[str, dict]:
    """The pages of 2023."""
    found: dict[str, dict] = {}
    for bank in range(1, 6):
        for row in json.loads((BANKS / f"term_bank_{bank}.json").read_text(encoding="utf-8")):
            text, address = "", ""
            for node in row[5][0]["content"]:
                if isinstance(node, str):
                    text += node
                elif node["tag"] == "a":
                    address = node["href"]
                else:
                    text += f'**{node["content"]}**'
            number = address.split("p=")[1]
            found.setdefault(number, {"text": text.split("---END---")[0]})
    for page in found.values():
        first, *page["lines"] = page.pop("text").replace("****", "").split("\n")
        page.update(titled(plain(first)))
    return found


class Page:
    def __init__(self, number: str, page: dict, find) -> None:
        self.number, self.page, self.find = number, page, find
        self.out: list[dict] = []
        self.section = ""
        self.usage = False   # whether each usage has its own 接続, 意味…

    def add(self, kind: str, value) -> None:
        last = self.out[-1] if self.out else {}
        if kind in last and isinstance(value, list):
            last[kind] += value
        else:
            self.out.append({kind: value})

    def refer(self, label: str, name: str) -> None:
        name = name.strip("「」 　")
        target = self.find(name, self.number)
        item = f"[{TITLE.sub(r'\2', name)}](lesson:{target})" if target else TITLE.sub(r"\2", name)
        titled = len(self.out) > 1 and self.out[-2].get("sub") == label and "list" in self.out[-1]
        if titled:
            if item not in self.out[-1]["list"]:
                self.out[-1]["list"].append(item)
        else:
            self.out += [{"sub": label}, {"list": [item]}]

    def line(self, line: str) -> None:
        text = line.strip("　 \t")
        if text.startswith("## ") and squeezed(text[3:]) == squeezed(self.page["title"]):
            return
        if match := use(text):
            self.section = "用法"
            self.out.append({"h": match[1]})
            if match[2]:
                self.out.append({"sense": [match[2]]})
            return
        if text.startswith("## "):
            text = line = text[3:]
            if re.match("[①-⑨]", text) and self.section in ("", "備考"):
                self.section, self.usage = "", True
                self.out.append({"h": plain(text)})
                return
            if not re.match("[①-⑨]|用法", text):
                self.out.append({"sub": plain(text)})
                return
        bare = plain(text)
        if bare in SECTIONS:
            self.section = bare
            last = self.out[-1] if self.out else {}
            if not self.usage and "sub" in last and bare == "接続":   # ①…: its own 接続, 意味…
                self.usage = True
                last["h"] = last.pop("sub")
            self.out.append({"h" if bare == "備考" or not self.usage else "sub": bare})
        elif self.usage and re.match("^[①-⑨]", bare) and not line.startswith("　") and len(bare) < 22 and self.section != "備考":
            self.section = ""
            self.out.append({"h": bare})
        elif re.match(r"^用法[①-⑨０-９]", bare):
            self.section, self.usage = "", True
            self.out.append({"h": bare.rstrip("・")})
        elif self.section != "接続" and re.match(r"^\*\*　?[①-⑨][^*]*\*\*$", text):
            self.out.append({"sub": bare.strip("　")})
        elif re.match("^[①-⑨]", bare) and self.section == "意味" and "…" in bare:
            self.add("sense", [bare])
        elif self.section != "意味" and re.match(r"^[①-⑨]\*\*[^*]*。\*\*$", text):
            self.out.append({"examples": [{"ja": text}]})
        elif bare == "備考②":
            self.out.append({"sub": bare})
        elif re.match("^[０-９]+.{1,6}(おきに|ごとに)：", bare):
            self.add("list", [text])
        elif re.match("^（[^（）]*[的为这过][^）]*）$", bare) and self.out and "examples" in self.out[-1]:
            pass   # a note in Chinese on the translation above it
        elif self.section != "接続" and re.match(r"^[①-⑨]", bare) and (text.startswith("**") or re.match(r"^[①-⑨]\*\*[^*]*\*\*(（[^（）]*）)?$", text) or not self.section or not line.startswith("　")) and "。" not in bare and len(bare) < 22:
            if not self.out or self.out[-1].get("sub") != bare:
                self.out.append({"sub": re.sub(r"（[^（）ぁ-んァ-ヶ]*）$", "", bare)})
        elif self.section == "接続" and re.match(r"^\*\*[①-⑨]", text):
            self.out.append({"sub": bare})
        elif match := re.match(r"^[（(]\s*[0-9０-９]+\s*[）)](?!は物理|ではまず|の「)", bare) and NUMBERED.match(text):
            self.add("examples", [{"ja": f"（{match[1]}）{match[2]}"}])
        elif self.out and "examples" in self.out[-1] and not KANA.search(bare) and re.search("[\u4e00-\u9fff]", bare) and not re.search("様", bare):
            pass   # the same sentence in Chinese
        elif re.match("^[ＢＣ]：", bare) and self.section == "例文" and self.out and "examples" in self.out[-1]:   # the answer
            self.out[-1]["examples"][-1]["ja"] += "\n" + text
        elif MARKS.match(bare) and self.section != "接続":
            self.add("examples", [{"ja": text}])
        elif (match := REFERENCE.match(bare)) and not re.search("」(?!$)|違い$", bare):
            self.refer(match[1], match[2])
        elif self.section == "備考" and LISTS.match(bare):
            self.out.append({"sub": bare})
        elif self.section == "備考" and re.match(r"^・?【Ｎ.文法】", bare):
            label = self.out[-1].get("sub") or self.out[-2].get("sub") or "関連文法"
            if "sub" in self.out[-1]:
                self.out.pop()
            self.refer(label, bare.lstrip("・"))
        elif self.section == "備考" and text.startswith("**") and text.endswith("**") and text.count("**") == 2 and len(bare) < 24 and "。" not in bare:
            self.out.append({"sub": bare})
        elif self.section == "意味":
            self.add("sense", [bare])
        elif self.section == "接続" and not re.match("^(※|[（(](?!.*＋))", bare) or not self.section and re.search("＋", bare) and "。" not in bare:
            self.add("p" if "。" in bare and "＋" not in bare else "forms", text if "。" in bare and "＋" not in bare else [text])
        elif bare not in ("目次", "–", "－", "例文", "参考"):
            self.add("p", text) if text else None

    def table(self, rows: list[list[str]]) -> None:
        first = rows[0][0]
        if any(NUMBERED.match(cell) for row in rows for cell in row[:2]):   # examples of each use
            for cell in (cell for row in rows for cell in row if cell):
                if match := NUMBERED.match(cell):
                    self.add("examples", [{"ja": f"（{match[1]}）{match[2]}"}])
                else:
                    self.out.append({"sub": cell.removeprefix("## ")})
            return
        if first in TABLES:
            given = TABLES[first]
            if first == "授受動詞":
                verbs = {"あげる": "～てあげる", "くれる": "～てくれる", "もらう": "～てもらう"} if "～て" in rows[1][0] else {}
                given = re.sub(r"\{(.*?)\}", lambda verb: verbs.get(verb[1], verb[1]), given)
            head, *body = [[cell.replace("\\n", "\n") for cell in row.split("|")] for row in given.split("\n")]
            self.out.append({"table": {"head": head, "rows": body}})
        elif first == "基本形" and len(rows[0]) == 3:   # 五段 書く 書けばいい 書きゃいい …: the kind of verb spans several rows
            good, bad = rows[0][1:]
            body, kind = [], ""
            for row in rows[2:]:
                kind = row.pop(0) if len(row) == 6 else ""
                body.append([kind, *row])
            self.out.append({"table": {"head": ["", first, f"{good}\n普通形", f"{good}\n口語形", f"{bad}\n普通形", f"{bad}\n口語形"], "rows": body}})
        elif first in ("格助詞", "文法") and len(rows[0]) == 3:
            kind = ""
            body = []
            for row in rows:
                if len(row) == 3:
                    kind = row.pop(0)
                    body.append([kind, *row])
                else:
                    body.append(["", *row])
            self.out.append({"table": {"head": [], "rows": body}})
        elif first in ("尊敬語", "物の移動") or re.search("意味|特徴", " ".join(rows[0][1:2])) or self.out and self.out[-1].get("sub") == "似ている文法の比較":
            self.series(rows)
        else:
            head = rows.pop(0) if first in ("種類", "例外", "～ぶり", "イ形容詞") or first == "基本形" else []
            if first == "～ぶり":
                rows = [["".join(rows[0][:1]), "".join(rows[0][1:])]]
            self.out.append({"table": {"head": head, "rows": [[BREAKS.get(cell, cell) for cell in row] for row in rows]}})

    def series(self, rows: list[list[str]]) -> None:
        """`「うち」シリーズ, 意味`; `【Ｎ４文法】～の内／のうち, 範囲…`: grammar points with their meanings."""
        title = self.out.pop()["sub"] if self.out and "sub" in self.out[-1] else ""
        items: list[dict] = []
        for row in rows:
            if row[1:2] in (["意味"], ["特徴"]):
                if items:
                    self.out.append({"series": {"title": title, "items": items}})
                title, items = row[0], []
                continue
            if row[0] in (*GROUPS, "物の移動", "行為の方向"):
                items.append({"group": row.pop(0)})
            name, meaning, example = (*row, "", "")[:3]
            item = {"name": TITLE.sub(r"\2", name)}
            if match := TITLE.match(name):
                item["level"] = "N" + str("０１２３４５".index(match[1]))
            meaning = meaning.strip()
            if meaning and meaning not in "–-":
                item["meaning"] = re.sub("(?<=[^　])(?=[②-⑨])", "　", BREAKS.get(meaning, meaning))
            if example:
                item["example"] = example
            if target := self.find(name, self.number, meaning):
                item["lesson"] = target
            items.append(item)
        self.out.append({"series": {"title": title, "items": items}})

    def blocks(self) -> list[dict]:
        lines = [line if line.strip("　 \t") or not line else "　" for line in self.page["lines"] if "nihongo sensei link" not in line]
        at = 0
        while at < len(lines):
            end = at
            while end < len(lines) and (not lines[end] or lines[end][0] not in "　 ") and not (
                    lines[end] in SECTIONS and (end == at or not lines[end - 1] or lines[end - 1][0] in "　 " or re.match("用法[①-⑨０-９]|[①-⑨]", lines[end - 1]))):
                end += 1
            group = "\n".join(lines[at:end])
            rows = [row.split("\n") for row in re.split(r"\n{3,}", group.strip("\n")) if row]
            if any(use(line) for row in rows for line in row):
                self.lines([line for row in rows for line in row if line])
                at = end
            elif len(rows) > 1 and re.search("Edna|うんち野郎|^①大便|^目次", group) is None or rows and rows[0][0] == "似ている語":
                if rows[0][0].startswith("「これはお土産"):
                    self.line(rows.pop(0)[0])
                if rows[0][0] == "でしたか／ましたか":   # already in the table before it
                    rows.pop(0)
                while rows and len(rows[0]) == 1 and not rows[0][0].startswith("【") and len(rows) > 1:
                    self.line(rows.pop(0)[0])
                title = rows.pop()[0] if len(rows) > 1 and len(rows[-1]) == 1 and rows[-1][0].startswith("## ") else ""
                if len(rows) > 1:
                    self.table(rows)
                else:
                    self.lines(rows[0])
                if title:   # of what comes after the table
                    self.line(title)
                at = end
            elif rows:
                for row in rows:
                    self.lines([line for line in row if line])
                at = end
            else:
                at = max(end, at)
                if at < len(lines) and lines[at].strip("　 \t"):
                    self.line(lines[at])
                at += 1
        # A 備考 with only a video has nothing here.
        return [block for block, after in zip(self.out, [*self.out[1:], {"h": ""}]) if not (block.get("h") == "備考" and "h" in after)]

    def lines(self, lines: list[str]) -> None:
        """Lines out of the margin: ways to say the grammar point, or sentences to compare."""
        if any(map(use, lines)):
            for line in lines:
                self.line(line if use(line) or line.startswith("## ") else "　" + line)
            return
        if len(lines) > 1 and self.section == "意味" and not self.usage or len(lines) > 1 and not re.match("[①-⑨]|（例）", lines[0]) and any(line.startswith("## ") or NUMBERED.match(line) or "。" in line and "＋" not in line and len(line) > 30 for line in lines):
            for line in lines:
                self.line("　" + line if not line.startswith("## ") else line)
            return
        if lines[0] == "基本的な用法と解説":
            self.section = "解説"
            self.out.append({"h": lines.pop(0)})
        if len(lines) > 1 and re.match("[①-⑨]", lines[0]) and "「" not in lines[0][:2] and "＋" in " ".join(lines):
            self.out.append({"sub": lines[0]})
            self.out.append({"forms": lines[1:]})
        elif len(lines) > 1 and re.match("[①-⑨]", lines[0]):
            self.add("examples", [{"ja": line} for line in lines])
        elif len(lines) > 1 and lines[0] not in SECTIONS and lines[0] != "目次":
            self.out.append({"forms": lines})
        elif len(lines) == 1 and re.match("（[０-９]）[^。]*$", lines[0]) and not re.search(r"\*\*|Ａ：", lines[0]):   # the title of a usage
            self.section = "用法"
            self.out.append({"h": lines[0]})
        elif len(lines) == 1 and re.fullmatch("「便.*」と「糞.*」", lines[0]):
            self.out.append({"sub": lines[0]})
        elif lines and lines[0] != "目次":
            for line in lines:
                self.line(line)


def finder(found: dict[str, dict]):
    """The page a reference names; several share a title, and what it says there tells them apart."""
    exact: dict[str, list[str]] = {}
    parts: dict[str, list[str]] = {}
    same_title: dict[str, list[str]] = {}
    for number, page in found.items():
        same_title.setdefault(re.sub(r"\s", "", page["title"]), []).append(number)
        exact.setdefault(squeezed(page["title"]), []).append(number)
        for part in re.split("[／/]", page["title"]):
            parts.setdefault(squeezed(part), []).append(number)

    turns: dict[tuple[str, str], int] = {}

    def find(name: str, here: str, meaning: str = "") -> str | None:
        linked = [target for label, target in found[here]["links"] if squeezed(label) == squeezed(name) and target in found]
        if linked:   # several pages with one title: the links are in the order of the page
            turn = turns[here, name] = turns.get((here, name), -1) + 1
            return linked[min(turn, len(linked) - 1)]
        if target := ALIASES.get(TITLE.sub(r"\2", name).strip()):
            return target
        level, whole = TITLE.match(name), name
        name = squeezed(name)
        for numbers in (same_title.get(re.sub(r"【[^】]*】|\s", "", whole), []), exact.get(name, []), parts.get(name, []), parts.get(squeezed(name.split("／")[0]), [])):
            if level:
                same = [number for number in numbers if found[number]["level"][1] == str("０１２３４５".index(level[1]))]
                numbers = same or numbers
            if len(numbers) == 1:
                return numbers[0]
            if numbers:
                unclear.append((name, here, meaning, numbers))
                return numbers[0]
        unknown.append((name, here))
        return None
    unclear: list[tuple] = []
    unknown: list[tuple] = []
    find.unclear, find.unknown = unclear, unknown
    return find


def read() -> dict[str, dict]:
    found = pages()
    find = finder(found)
    for number, page in found.items():
        page["blocks"] = Page(number, page, find).blocks()
        del page["lines"]
    read.unclear, read.unknown = find.unclear, find.unknown
    return found
