"""One entry per grammar point that brings together what all its sources say, for the Spanish edition.

`data/synthesis/<name>.md`, a head and a text:

    gramática: うちに
    niveles: N3 N2                    the ones the card shows, instead of the ones of its sources
    también: ないうちに · ているうちに      the spellings the card shows
    párrafo: Mientras dura un estado…   the text of the card, up to LIMIT characters
    quitar: imabi:post-541 > ったら     lessons that are not about this grammar point, and the one they are about (` · ` between them) …
    añadir: genki:post-3              … and lessons that are and were not here
    ---
    ## heading      ### smaller heading      > note      + a form      * item of a list      | a | b |
    - 日本語 = español      - × 日本語 = español      a paragraph

A line that starts with `% ` is only for a build that asks for it (`local`): it comes from a source that is not published.
"""

import pathlib
import re

FOLDER = pathlib.Path(__file__).resolve().parents[2] / "data" / "synthesis"
#: The card cuts a longer text.
LIMIT = 140
_KEYS = {"gramática": "grammar", "niveles": "levels", "también": "forms", "párrafo": "summary", "quitar": "remove", "añadir": "add"}
_MARK = re.compile(r"(\([a-z0-9]+\)|[○×△①-⑳]) ")


def blocks_of(text: str) -> list[dict]:
    """The text as the blocks that `source_layout.blocks_html` shows."""
    blocks: list[dict] = []

    def gather(kind: str, item) -> None:
        if blocks and kind in blocks[-1]:
            blocks[-1][kind].append(item)
        else:
            blocks.append({kind: [item]})
    for number, line in enumerate(text.splitlines(), 1):
        line = line.rstrip()
        if not line:
            blocks.append({})   # a blank line closes a list
        elif line.startswith("### "):
            blocks.append({"sub": line[4:]})
        elif line.startswith("## "):
            blocks.append({"h": line[3:]})
        elif line.startswith("> "):
            blocks.append({"note": line[2:]})
        elif line.startswith("+ "):
            gather("forms", line[2:])
        elif line.startswith("* "):
            gather("list", line[2:])
        elif line.startswith("- "):
            japanese, equals, spanish = line[2:].partition(" = ")
            if not equals:
                raise ValueError(f"line {number}: an example without its Spanish: {line}")
            mark = _MARK.match(japanese)
            item = {"n": mark[1]} if mark else {}
            gather("examples", {**item, "ja": japanese[mark.end() if mark else 0:].replace(" // ", "\n"),
                                "tr": spanish.replace(" // ", "\n")})
        elif line.startswith("|"):
            cells = [cell.strip() for cell in line.strip("|").split("|")] if "{" not in line else _cells(line)
            if blocks and "table" in blocks[-1]:
                blocks[-1]["table"]["rows"].append(cells)
            else:
                blocks.append({"table": {"head": cells, "rows": []}})
        else:
            blocks.append({"p": line})
    return [block for block in blocks if block]


def _cells(line: str) -> list[str]:
    """The cells of a row whose furigana has bars of its own."""
    return [cell.strip() for cell in re.findall(r"((?:\{[^{}]*\}|[^|{])+)\|", line[1:])]


def parse(text: str, *, local: bool = False) -> dict:
    head, _, body = text.partition("\n---\n")
    entry: dict = {}
    for line in head.splitlines():
        key, _, value = line.partition(":")
        entry[_KEYS[key.strip()]] = value.strip()
    entry["levels"] = entry.get("levels", "").split()
    entry["forms"] = [form.strip() for form in entry.get("forms", "").split("·") if form.strip()]
    entry["add"] = entry.get("add", "").split()
    entry["remove"] = {key.strip(): to.strip() for key, _, to in
                       (item.partition(">") for item in entry.get("remove", "").split("·")) if key.strip()}
    lines = [line[2:] if line.startswith("% ") else line for line in body.splitlines() if local or not line.startswith("% ")]
    entry["blocks"] = blocks_of("\n".join(lines))
    if len(entry["summary"]) > LIMIT:
        raise ValueError(f'{entry["grammar"]}: the text of the card has {len(entry["summary"])} characters, more than {LIMIT}')
    return entry


def entries(*, local: bool = False, folder: pathlib.Path = FOLDER) -> dict[str, dict]:
    """The entries by grammar point."""
    found = {}
    for path in sorted(folder.glob("*.md")):
        try:
            entry = parse(path.read_text(encoding="utf-8"), local=local)
        except (KeyError, ValueError) as error:
            raise ValueError(f"{path.name}: {error}") from error
        found[entry["grammar"]] = entry
    return found


def refile(layouts: dict[str, dict], found: dict[str, dict]) -> None:
    """Take from each grammar point the lessons that are not about it, and give it the ones that are.

    A lesson of a source that is not here is passed over."""
    for name, entry in found.items():
        moves = [(key, name, to) for key, to in entry["remove"].items()] + [(key, "", name) for key in entry["add"]]
        for key, away, to in moves:
            if key in layouts:
                forms = [form for form in layouts[key]["grammar"] if form != away]
                layouts[key]["grammar"] = forms + [to] * (bool(to) and to not in forms)


def attach(groups: dict[str, dict], main_of: dict[str, str], found: dict[str, dict]) -> list[str]:
    """Give each library entry its text. Returns the names that are not in the library."""
    for name, entry in found.items():
        if name not in main_of:
            continue
        main = main_of[name]
        if "synthesis" in groups[main]:
            raise ValueError(f"data/synthesis: {main} has two entries ({name})")
        groups[main]["synthesis"] = entry
    return [name for name in found if name not in main_of]
