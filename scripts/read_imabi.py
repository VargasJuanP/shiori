#!/usr/bin/env python3
"""Read an IMABI page as blocks, keeping track of the plain lines the extractor made of it.

`parse(html)` gives (blocks, lines). A block is {"kind": "h", "level", "body"}, {"kind": "p", "body"},
{"kind": "list", "ordered", "items": [{"depth", "body"}]}, {"kind": "table", "rows": [[{"head", "span", "body"}]]}
or {"kind": "notes", "items"} (footnotes). A body is a list of fragments: a stretch of text with
its marks and no line break. `lines` is the text of `bugd.sources.imabi.strip_html`, line by
line, each one the fragments it is made of (the cells of a row are one line there), so a
translation made line by line finds its place on the page.
"""

from __future__ import annotations

from html import unescape
import re

_TOKEN = re.compile(r"<!--.*?-->|<[^>]+>|[^<]+", re.S)
_ENDS_LINE = {"p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "tr", "div", "figcaption", "blockquote"}
_MARKS = {"strong": "b", "b": "b", "em": "i", "i": "i", "cite": "i", "u": "u", "s": "s", "sup": "sup", "sub": "sub"}


class Fragment:
    """Text without a line break. `marks`: [(start, end, mark, value)] over `text`; ruby is written base+reading."""

    def __init__(self) -> None:
        self.text = ""
        self.marks: list[tuple[int, int, str, str]] = []

    def __repr__(self) -> str:
        return f"<{self.text!r} {self.marks}>"

    def stripped(self) -> str:
        return self.text.strip()


def parse(markup: str) -> tuple[list[dict], list[list[Fragment]]]:
    blocks: list[dict] = []
    lines: list[list[Fragment]] = [[]]
    body: list[Fragment] | None = None
    opened: list[tuple[str, int, Fragment | None, str]] = []   # open marks: (mark, start, fragment, value)
    ruby: list | None = None
    lists: list[dict] = []
    table: dict | None = None
    notes = False

    def start(kind: dict | None = None) -> list[Fragment]:
        nonlocal body
        body = []
        if kind is not None:
            kind["body"] = body
        return body

    def fragment() -> Fragment:
        nonlocal body
        if body is None:
            block = {"kind": "p"}
            blocks.append(block)
            start(block)
        if not body or getattr(body[-1], "closed", False):
            body.append(Fragment())
            for number, (mark, _, _, value) in enumerate(opened):
                opened[number] = (mark, 0, body[-1], value)
        if not lines[-1] or lines[-1][-1] is not body[-1]:
            lines[-1].append(body[-1])
        return body[-1]

    def flush(mark: tuple) -> None:
        name, begin, piece, value = mark
        if piece is not None and len(piece.text) > begin:
            piece.marks.append((begin, len(piece.text), name, value))

    def newline(close: bool = True) -> None:
        """The extractor's line ends; the fragment does too."""
        if body and close:
            for mark in opened:
                flush(mark)
            for number, (mark, _, _, value) in enumerate(opened):
                opened[number] = (mark, 0, None, value)
            body[-1].closed = True
        if lines[-1]:
            lines.append([])

    def text(value: str) -> None:
        piece = fragment()
        for number, (mark, begin, owner, extra) in enumerate(opened):
            if owner is None:
                opened[number] = (mark, len(piece.text), piece, extra)
        piece.text += value

    for token in _TOKEN.findall(markup):
        if token.startswith("<!--"):
            continue
        if not token.startswith("<"):
            value = unescape(token)
            pieces = value.split("\n")
            for number, piece in enumerate(pieces):
                if number:
                    # A line break in the HTML is a space on the page; the extractor cut there.
                    if body and body[-1].text.strip() and not getattr(body[-1], "closed", False) and any(p.strip() for p in pieces[number:]):
                        text(" ")
                        lines.append([])
                    elif lines[-1]:
                        lines.append([])
                if piece.strip() or (piece and body and not getattr(body[-1], "closed", True) if body and hasattr(body[-1], "closed") else piece and body and body[-1].text):
                    if ruby is not None and ruby[1] is not None:
                        ruby[1] = len(fragment().text) if ruby[1] < 0 else ruby[1]
                    text(piece)
            continue
        name = re.match(r"</?\s*([a-zA-Z0-9]+)", token)
        if not name:
            continue
        name, closing = name[1].lower(), token.startswith("</")
        if name == "br":
            newline()
        elif name in ("h1", "h2", "h3", "h4", "h5", "h6"):
            if closing:
                newline(); body = None
            else:
                block = {"kind": "h", "level": int(name[1])}
                blocks.append(block); start(block)
        elif name == "p":
            if closing:
                newline()
                if table is None and not lists:
                    body = None
            elif table is None and not lists:
                block = {"kind": "p", "quote": bool(getattr(parse, "_quote", False))}
                blocks.append(block); start(block)
        elif name in ("ul", "ol"):
            if closing:
                if lists:
                    lists.pop()
                body = None
            else:
                note = "wp-block-footnotes" in token
                if lists:
                    lists.append(dict(lists[-1], depth=lists[-1]["depth"] + 1))
                else:
                    block = {"kind": "notes" if note else "list", "ordered": name == "ol", "items": []}
                    blocks.append(block)
                    lists.append({"block": block, "depth": 0})
        elif name == "li":
            if closing:
                newline(); body = None
            elif lists:
                item = {"depth": lists[-1]["depth"], "body": []}
                lists[-1]["block"]["items"].append(item)
                if body:
                    body[-1].closed = True
                body = item["body"]
        elif name == "table":
            if closing:
                table = None; body = None
            else:
                table = {"kind": "table", "rows": [], "head": False}
                blocks.append(table)
        elif name == "thead" and table is not None:
            table["head"] = table["head"] or not closing
        elif name == "tr" and table is not None:
            if closing:
                newline(); body = None
            else:
                table["rows"].append([])
        elif name in ("td", "th") and table is not None:
            if closing:
                if body:
                    for mark in opened:
                        flush(mark)
                    opened.clear()
                    body[-1].closed = True
                body = None
            else:
                spans = {key: int(value) for key, value in re.findall(r'(colspan|rowspan)="(\d+)"', token)}
                cell = {"head": name == "th", "colspan": spans.get("colspan", 1), "rowspan": spans.get("rowspan", 1), "body": []}
                table["rows"][-1].append(cell)
                body = cell["body"]
        elif name in ("div", "figcaption", "blockquote"):
            if closing:
                newline()
                if table is None and not lists:
                    body = None
        elif name == "hr":
            blocks.append({"kind": "rule"})
            body = None if table is None and not lists else body
        elif name == "img":
            source = re.search(r'\ssrc="([^"]*)"', token)
            if source:
                piece = fragment()
                width = re.search(r'\swidth="(\d+)"', token)
                piece.marks.append((len(piece.text), len(piece.text), "img", (width[1] if width else "") + " " + unescape(source[1])))
        elif name == "ruby":
            if closing:
                ruby = None
            else:
                piece = fragment()
                ruby = [len(piece.text), None]
        elif name == "rt":
            if closing:
                if ruby and ruby[1] is not None:
                    piece = fragment()
                    begin = len(piece.text) if ruby[1] < 0 else ruby[1]
                    if begin > ruby[0] and len(piece.text) > begin:
                        piece.marks.append((ruby[0], len(piece.text), "ruby", str(begin)))
                    ruby = [len(piece.text), None]
            elif ruby is not None:
                ruby[1] = len(fragment().text)
        elif name == "a" or name in _MARKS or name == "span" and ("underline" in token or closing):
            mark = "a" if name == "a" else "u" if name == "span" else _MARKS[name]
            if closing:
                for number in range(len(opened) - 1, -1, -1):
                    if opened[number][0] == mark:
                        flush(opened.pop(number))
                        break
            else:
                value = ""
                if mark == "a":
                    href = re.search(r'href="([^"]*)"', token)
                    value = unescape(href[1]) if href else ""
                elif mark == "sup" and "fn" in token:
                    value = "fn"
                piece = body[-1] if body and not getattr(body[-1], "closed", False) else None
                opened.append((mark, len(piece.text) if piece else 0, piece, value))
    return blocks, [line for line in lines if "".join(piece.text for piece in line).strip()]
