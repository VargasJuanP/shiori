"""Static, searchable grammar library, generated from the complete corpus.

Pages read GrammarPoint fields directly, never the popup's bounded renderer.
All source senses and examples are rendered; unsafe source markup is converted
through the same allowlisted rich-text converter used by the dictionary.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Callable, Iterable
import html
import hashlib
import json
import pathlib
import re
import shutil
import unicodedata
from urllib.parse import urlsplit

from .english import MONOLINGUAL_SOURCES, credit, english_corpus, translation_models
from .repeats import fold
from .illustrations import (
    DIRECTORY as ILLUSTRATIONS_DIR, figure_caption, figure_groups, is_illustration_only,
)
from .richtext import html_to_content
from . import ninjal_entries
from .source_layout import FRONT_MATTER, SAME_BOOK, WEBSITE_ONLY, blocks_html, layout_for, layout_html, layout_key, layouts, one_card_per_lesson
from .site_links import SITE_URL, edition_prefix, grammar_path, grammar_slug
from .spanish import credit as spanish_credit
from . import source_layout, synthesis

REPO_URL = "https://github.com/VargasJuanP/shiori"
#: Whether the site offers the English edition (user's choice, 2026-12-26: only the original and the
#: Spanish ones). Its pages are still built at the same addresses, because installed English
#: dictionaries link to them; nothing on the site or in the sitemap leads there. True brings back
#: its links, and "L" then switches between Spanish and English again.
ENGLISH_LISTED = False

#: The Spanish edition's interface. Keys are the English interface text, so the
#: original and English editions render exactly as before.
SPANISH_UI = {
    "Meaning": "Significado", "How to use it": "Cómo se forma", "Nuance": "Matiz",
    "Explanation": "Explicación", "Notes": "Notas", "Nuance · 日本語": "Matiz · 日本語",
    "Explanation · 日本語": "Explicación · 日本語",
    "Used mainly in written language": "Se usa sobre todo en la lengua escrita",
    "Used mainly in spoken language": "Se usa sobre todo en la lengua hablada",
    "Explained in pictures by 絵でわかる日本語.": "Explicado con ilustraciones por 絵でわかる日本語.",
    "Explore the source explanations for this grammar point.": "Explora las explicaciones de las fuentes sobre este punto gramatical.",
    "Explore Japanese grammar with all explanations in one place.": "Explora la gramática japonesa con todas las explicaciones en un solo lugar.",
    "Skip to content": "Saltar al contenido", "grammar dictionary": "diccionario de gramática",
    "Main navigation": "Navegación principal", "The library": "La biblioteca", "← All sources": "← Todas las fuentes", "Enable JavaScript to browse this source.": "Activa JavaScript para explorar esta fuente.",
    "Original sources": "Fuentes originales", "English edition": "Edición en inglés",
    "Edición en español": "Edición en español", "Get the dictionary": "Obtén el diccionario",
    "Japanese grammar": "gramática japonesa",
    "GitHub ↗": "GitHub ↗",
    "Explanations belong to their credited sources.": "Las explicaciones pertenecen a las fuentes citadas.",
    "Also": "También", "source": "fuente", "sources": "fuentes", "Read explanations": "Leer explicaciones",
    "In context": "Ejemplos", "examples": "ejemplos",
    "Read that entry ↗": "Ver esa entrada ↗", "Illustration from": "Ilustración de",
    "← Back to the library": "← Volver a la biblioteca", "A CLOSER LOOK": "UNA MIRADA DE CERCA",
    "source perspectives": "perspectivas de las fuentes", "source perspective": "perspectiva de la fuente", "Also found as": "También aparece como",
    "IN THIS ENTRY": "EN ESTA ENTRADA",
    "One grammar point, different perspectives. Each explanation keeps its own source.":
        "Un punto gramatical, distintas perspectivas. Cada explicación conserva su fuente.",
    "Hide furigana": "Ocultar furigana", "Usage": "Uso", "Read this IMABI lesson ↗": "Leer esta lección de IMABI ↗",
    "Read this source entry ↗": "Ver esta entrada en la fuente ↗", "Visit source ↗": "Visitar la fuente ↗",
    "Download page of the database ↗": "Base de datos original (descarga) ↗",
    "This source lists the form without an explanation.": "Esta fuente registra la forma sin explicación.",
    "Read the original source text": "Leer el texto original de la fuente",
    "About": "Acerca de", "Practice": "Práctica",
    "Your question banks, formats and timed exams.":
        "Tus bancos de preguntas, formatos y exámenes con tiempo.",
    "Filters": "Filtros", "Contents": "Contenido", "Enable JavaScript to use your filters.": "Activa JavaScript para usar tus filtros.",
    "Filters you name once and use wherever they fit. A bank that uses one follows its changes.":
        "Filtros que nombras una vez y usas donde encajan. Un banco que usa uno sigue sus cambios.",
    "Enable JavaScript to practise.": "Activa JavaScript para practicar.", "Help": "Ayuda", "Dark mode": "Modo oscuro", "Shortcuts and settings": "Atajos y ajustes", "YOUR STUDY": "TU ESTUDIO",
    "Your notes and study marks stay in this browser. Export them to keep a copy or to move them to another device.":
        "Tus notas y marcas de estudio se guardan en este navegador. Expórtalas para tener una copia o para llevarlas a otro dispositivo.",
    "Enable JavaScript to see your notes.": "Activa JavaScript para ver tus notas.",
    "Show or hide this source": "Mostrar u ocultar esta fuente",
    "Show or hide this source (double-click: only this one)": "Mostrar u ocultar esta fuente (doble clic: solo esta)", "Show only": "Mostrar solo",
    "Show only this source (or double-click it)": "Mostrar solo esta fuente (o haz doble clic sobre ella)",
    "Sources in this entry": "Fuentes de esta entrada", "SOURCES IN THIS ENTRY": "FUENTES DE ESTA ENTRADA",
    "Showing {shown} of {total} sources · your choice is remembered on every entry":
        "Mostrando {shown} de {total} fuentes · tu elección se recuerda en todas las entradas",
    "All {total} sources · hide any to remember it on every entry":
        "Las {total} fuentes · oculta las que quieras y se recordará en todas las entradas",
    "Keep at least one source visible": "Deja al menos una fuente visible",
    "Every source here was hidden, so all are shown": "Habías ocultado todas las fuentes de esta entrada, así que se muestran todas",
    "All": "Todas", "Sources": "Fuentes", "Level": "Nivel",
    "Filter explanations by JLPT level": "Filtrar las explicaciones por nivel del JLPT",
    "Your choice is remembered on every entry": "Tu elección se recuerda en todas las entradas", "Only in Japanese": "Solo en japonés", "Only translated": "Solo traducidas",
}


def tr(text: str, spanish: bool) -> str:
    """Interface text in the edition's language."""
    return SPANISH_UI.get(text, text) if spanish else text
ASSETS_DIR = pathlib.Path(__file__).resolve().parents[2] / "website" / "assets"


def asset(root: str, name: str) -> str:
    """An asset URL that changes with the file's content, so browsers never keep a stale copy."""
    digest = hashlib.sha256((ASSETS_DIR / name).read_bytes()).hexdigest()[:10]
    return f"{root}assets/{name}?v={digest}"
FIELD_LABELS = {"meaning": "Meaning", "structure": "How to use it", "nuance": "Nuance",
                "explanation": "Explanation", "notes": "Notes", "nuance_ja": "Nuance · 日本語",
                "explanation_ja": "Explanation · 日本語"}
TAGS = {"div", "span", "br", "ruby", "rt", "rp", "table", "thead", "tbody", "tfoot",
        "tr", "td", "th", "ul", "ol", "li", "details", "summary"}
ROLE_CLASS = {"examples": "inline-examples", "ja": "example-japanese", "en": "example-english", "hl": "emphasis"}
_HAS_HTML = re.compile(r"<(?:ruby|rt|rp|span|div|p|br|strong|b|em|i|table|ul|ol|li|del|s)\b", re.I)
_HAS_BLOCK_HTML = re.compile(r"<(?:div|p|br|table|ul|ol|li|details|summary|h[1-6])\b", re.I)


def escape(value: object) -> str:
    return html.escape(str(value), quote=True)


def safe_url(value: object) -> str:
    if isinstance(value, str) and urlsplit(value).scheme in {"http", "https"} and urlsplit(value).netloc:
        return value
    return ""


def rich_html(node: object) -> str:
    if isinstance(node, str):
        return escape(node)
    if isinstance(node, (list, tuple)):
        return "".join(rich_html(child) for child in node)
    if not isinstance(node, dict):
        return ""
    body = rich_html(node.get("content", ""))
    tag = node.get("tag")
    if tag not in TAGS:
        return body
    if tag == "br":
        return "<br>"
    style = node.get("style") or {}
    classes = []
    if style.get("fontWeight") == "bold":
        classes.append("emphasis")
    if style.get("fontStyle") == "italic":
        classes.append("italic")
    if style.get("textDecorationLine") == "line-through":
        classes.append("omitted")
    # Examples a source keeps inside its prose look like the page's own.
    classes.extend(ROLE_CLASS[role] for role in node.get("data") or {} if role in ROLE_CLASS)
    attribute = f' class="{" ".join(classes)}"' if classes else ""
    if node.get("lang"):
        attribute += f' lang="{escape(node["lang"])}"'
    if tag == "details":
        # Folded in the popup; the article is the full text, so it starts open.
        attribute += " open"
    return f"<{tag}{attribute}>{body}</{tag}>"


def prose(text: str | None) -> str:
    if not text:
        return ""
    if _HAS_HTML.search(text):
        if not _HAS_BLOCK_HTML.search(text):
            return "".join(
                "<p>" + "<br>".join(
                    rich_html(html_to_content(line))
                    for line in paragraph.split("\n")
                    if line.strip()
                ) + "</p>"
                for paragraph in re.split(r"\n\s*\n", text)
                if paragraph.strip()
            )
        return rich_html(html_to_content(text))
    return "".join(f"<p>{escape(paragraph).replace(chr(10), '<br>')}</p>"
                   for paragraph in re.split(r"\n\s*\n", text) if paragraph.strip())


def grouped_entries(corpus: dict) -> dict[str, dict]:
    groups = {}
    for entry in corpus["entries"]:
        group = groups.setdefault(entry["expression"], {"expression": entry["expression"],
                                                        "variants": [], "contributions": []})
        group["variants"] = list(dict.fromkeys([*group["variants"], *entry.get("variants", [])]))
        group["contributions"].extend(entry["contributions"])
        for title in ("spanishTitle", "ownTitle"):
            if entry.get(title):
                group.setdefault(title, entry[title])
    # A dictionary alias should open the full explanation in one click, too.
    # Expand its already-resolved targets while keeping the requested spelling
    # as the page heading and address. The source corpus stays untouched.
    def resolve(expression: str, seen: frozenset[str]) -> dict:
        group = groups[expression]
        points = group["contributions"]
        expanded, variants, identities, targets = [], list(group["variants"]), set(), []
        has_alias = False
        from_targets, own = set(), set()
        for point in points:
            target = point.get("provenance", {}).get("aliasOf")
            if target and target in groups and target not in seen | {expression}:
                resolved = resolve(target, seen | {expression})
                candidates = resolved["contributions"]
                variants.extend([target, *resolved["variants"]])
                targets.append(target)
                has_alias = True
                from_targets |= {_identity(c) for c in candidates}
            else:
                candidates = [point]
                if not point.get("provenance", {}).get("aliasOf"):
                    own.add(_identity(point))
            for candidate in candidates:
                identity = _identity(candidate)
                if identity not in identities:
                    expanded.append(candidate)
                    identities.add(identity)
        # A form that points at another and has nothing the other lacks (ながらにして: a
        # redirect plus an IMABI lesson ながら already shows) is a spelling of it, too:
        # one grammar point, one set of marks, notes, questions and edits.
        alias = has_alias and own <= from_targets
        # How many sources the form reaches, its redirects included: what decides which
        # form of a merged grammar point the library lists it under.
        reach = sorted({p["source"] for p in expanded})
        extra = {}
        if has_alias and not alias:
            # Its own explanations, for when the other form turns out to be another grammar
            # point (see keep_own_explanations).
            mine = list({_identity(p): p for p in points}.values())
            extra = {"ownPoints": mine, "ownVariants": list(group["variants"]), "redirects": targets}
        return dict(group, alias=alias, reach=reach, aliasOf=targets if alias else [], absorbed=bool(alias and own),
                    contributions=expanded, variants=list(dict.fromkeys(variants)), **extra)
    return {expression: resolve(expression, frozenset()) for expression in groups}


_NOTATION = re.compile(r"[\s・/／〜～~（）()]")


GRAMMAR_FILED_UNDER = pathlib.Path(__file__).with_name("grammar_filed_under.json")


def keep_own_explanations(groups: dict[str, dict], main_of: dict[str, str],
                          forms: Iterable[str] | None = None, wrong: Iterable[str] = ()) -> None:
    """Pages of grammar points that a source files under a different grammar point.

    の話では has an explanation of its own (AIUEO), and 毎日のんびり日本語教師 files it
    under によると: によると's twelve explanations are not about の話では. For the forms
    in `forms` (default: the reviewed list in grammar_filed_under.json), the page keeps
    only its own explanations and the redirect shows as a link to the other point. Most
    redirects name the same grammar in another form (に基づく -> にもとづいて); those
    pages keep showing everything. Spellings of a trimmed page show what it shows.
    A redirect listed in `wrong` points somewhere unrelated by mistake and is left out.
    """
    if forms is None:
        reviewed = json.loads(GRAMMAR_FILED_UNDER.read_text(encoding="utf-8"))
        forms, wrong = reviewed["forms"], reviewed.get("wrongRedirects", {})
    wrong = set(wrong or ())
    forms = set(forms) | wrong
    trimmed = set()
    for form, group in list(groups.items()):
        if form not in forms or "ownPoints" not in group or main_of[form] != form:
            continue
        if any(main_of.get(target) == form for target in group["redirects"]):
            continue
        own = [p for p in group["ownPoints"] if form not in wrong or not p.get("provenance", {}).get("aliasOf")]
        groups[form] = dict(group, contributions=own, variants=group["ownVariants"])
        trimmed.add(form)
    for form, group in list(groups.items()):
        if form not in trimmed and main_of[form] in trimmed and group.get("alias"):
            groups[form] = dict(group, contributions=groups[main_of[form]]["contributions"])


def _identity(point: dict) -> tuple:
    """One source explanation, however many entries list it."""
    return (point["source"], point.get("row_uid") or json.dumps(point, sort_keys=True))


def main_entries(groups: dict[str, dict]) -> dict[str, str]:
    """Map every lookup form to the library entry that lists it.

    A form whose every contribution only points at another form (`に限り` ->
    `にかぎり`) is a spelling of that entry, not an entry of its own. Its page
    stays at its published address, but the library lists it once, under the
    form whose explanations it shows. Chains are followed to the first form
    with explanations of its own. Forms that point at each other (`姿` and `(の)姿`)
    are one entry, listed under the plainest of them.
    """
    def main(expression: str) -> str:
        path = [expression]
        current = expression
        while groups[current].get("alias"):
            target = next((t for t in groups[current]["aliasOf"] if t in groups), None)
            if target is None:
                return current
            if target in path:
                return min(path[path.index(target):], key=_form_order)
            path.append(target)
            current = target
        return current
    main_of = {expression: main(expression) for expression in groups}
    # A form absorbed that way shows exactly what its main form shows. When the main
    # form is written as notation (`て しかた（が）ない・〜て しようが ない`) and an absorbed
    # one is a plain spelling (`てしようがない`), the library lists them under the latter.
    absorbed = defaultdict(list)
    for expression, current in main_of.items():
        if groups[expression].get("absorbed") and current != expression:
            absorbed[current].append(expression)
    for current, forms in absorbed.items():
        plain = [form for form in forms if not _NOTATION.search(form)]
        if not _NOTATION.search(current) or not plain:
            continue
        plainest = min(plain, key=_form_order)
        if plainest != current:
            for expression, form in main_of.items():
                if form == current:
                    main_of[expression] = plainest
    return main_of


GRAMMAR_MERGES = pathlib.Path(__file__).with_name("grammar_merges.json")


def merge_grammar(groups: dict[str, dict], main_of: dict[str, str],
                  merges: list[list[str]] | None = None) -> dict[str, str]:
    """Join library entries that are one grammar point (`とたん`, `途端に`, `たとたん`...).

    `merges` (default: the reviewed list in grammar_merges.json) names forms that are
    the same grammar. Of each group, the entry with the most sources (then the shortest
    form) becomes the main one, unless the list prefers another (`main`: にかけて over にかけ): its page gains every other form's explanations, and the
    library lists it once with the other forms as spellings. Every form keeps its own
    page at its published address. Returns the updated `main_of`; `groups` is updated.
    """
    preferred: set[str] = set()
    if merges is None:
        reviewed = json.loads(GRAMMAR_MERGES.read_text(encoding="utf-8"))
        merges, preferred = reviewed["groups"], set(reviewed.get("main", ()))
    main_of = dict(main_of)
    for members in merges:
        mains = list(dict.fromkeys(main_of[form] for form in members if form in groups))
        if len(mains) < 2:
            continue
        main = min(mains, key=lambda form: (form not in preferred, -len(groups[form].get("reach") or {p["source"] for p in groups[form]["contributions"]}),
                                            len(form), form))
        target = groups[main] = dict(groups[main])
        contributions = list(target["contributions"])
        seen = {(p["source"], p.get("row_uid") or json.dumps(p, sort_keys=True)) for p in contributions}
        variants = list(target["variants"])
        for other in mains:
            if other == main:
                continue
            for point in groups[other]["contributions"]:
                identity = (point["source"], point.get("row_uid") or json.dumps(point, sort_keys=True))
                if identity not in seen:
                    seen.add(identity)
                    contributions.append(point)
            variants.extend([other, *groups[other]["variants"]])
            for form, current in main_of.items():
                if current == other:
                    main_of[form] = main
        target["contributions"] = contributions
        target["variants"] = [form for form in dict.fromkeys(variants) if form != main]
    return main_of


def _form_order(form: str) -> tuple:
    """Plain spellings before notation (`に限り` before `〜に限り`), then shorter first."""
    return (form.startswith(("〜", "~", "～")), len(form), form)


def source_label(point: dict, labels: dict) -> str:
    return str(point.get("provenance", {}).get("sourceLabel") or labels.get(point["source"]) or point["source"])


def summary(entry: dict, *, spanish: bool = False) -> str:
    meanings = [p.get("meaning") or p.get("explanation") for p in entry["contributions"]]
    candidates = [text for text in meanings if text]
    if not candidates and any(is_illustration_only(p) for p in entry["contributions"]):
        return tr("Explained in pictures by 絵でわかる日本語.", spanish)
    text = next((t for t in candidates if len(re.findall(r"[A-Za-z]{3,}", t)) >= 3), candidates[0] if candidates else "")
    text = re.sub(r"<[^>]+>", "", text)
    text = " ".join(html.unescape(text).split())
    if len(text) > 145:
        text = text[:142].rsplit(" ", 1)[0] + "…"
    return text or tr("Explore the source explanations for this grammar point.", spanish)


def search_record(entry: dict, *, english: bool = False, spellings: list[str] = (),
                  spanish: bool = False) -> dict:
    """One library card. `spellings` are the other lookup forms grouped under this entry."""
    points = entry["contributions"]
    sources = list(dict.fromkeys(p["source"] for p in points if p["source"] not in {"redirect", "declared", "folded", "reading"}))
    levels = sorted({p["jlpt"] for p in points if p.get("jlpt")}, reverse=True)
    readings = list(dict.fromkeys(p["reading"] for p in points if p.get("reading")))
    others = sorted({*entry["variants"], *spellings} - {entry["expression"]}, key=_form_order)
    forms = [entry["expression"], *others]
    terms = [*forms, *readings]
    terms.extend(p.get("meaning") or "" for p in points)
    title = entry.get("ownTitle") or (entry.get("spanishTitle") if spanish else None)
    if title:
        terms.append(title)
    written = entry.get("synthesis")
    if written:   # the search still finds the other forms by `terms`
        levels, forms = written["levels"], [entry["expression"], *written["forms"]]
        terms.extend(written["forms"])
    return {"expression": entry["expression"], **({"title": title} if title else {}),
            "forms": forms, "summary": written["summary"] if written and spanish else summary(entry, spanish=spanish),
            "levels": levels, "sources": sources, "reading": " · ".join(readings), "terms": " ".join(terms),
            "path": grammar_path(entry["expression"], english=english, spanish=spanish)}


BEE = ('<svg class="bee" viewBox="0 0 40 40" aria-hidden="true"><path d="M12 3.5h16v32l-8-6.5-8 6.5z" fill="currentColor"/>'
       '<path d="M16 11h8M16 16h5" stroke="var(--paper)" stroke-width="2" stroke-linecap="round"/></svg>')  # 栞, a bookmark


def shell(title: str, body: str, *, root: str, path: str, english: bool, translators: str = "",
          alternate: str, description: str = "Explore Japanese grammar with all explanations in one place.",
          canonical: str | None = None, spanish: bool = False, spanish_page: str | None = None) -> str:
    """One page. `alternate` is the other of the original and English editions (the
    original, from the Spanish edition); `spanish_page` is this page's Spanish version."""
    home = root + edition_prefix(english=english, spanish=spanish)
    t = lambda text: tr(text, spanish)  # noqa: E731
    description = t(description)
    edition = ('Original sources' if english or spanish else 'English edition')
    # The original edition has no "English edition" link (user's choice, 2026-12-15).
    edition_link = (f'<a class="edition-link" href="{alternate}">{t(edition)} <span aria-hidden="true">↗</span></a>'
                    if english or spanish else '')
    # The Spanish edition also links its English twin (the same page under en/), so the
    # editions can be switched without the L key (on a phone, say).
    english_twin = None if not ENGLISH_LISTED else ("en/" + path[3:]) if spanish and path.startswith("es/") else "en/" if spanish and path in ("es", "es/") else None
    if english_twin == "en/sources/":
        english_twin = "sources/"
    english_link = (f'<a class="edition-link" href="{root}{english_twin}" hreflang="en">English edition <span aria-hidden="true">↗</span></a>'
                    if english_twin else '')
    spanish_link = (f'<a class="edition-link" href="{spanish_page}" hreflang="es">Edición en español <span aria-hidden="true">↗</span></a>'
                    if spanish_page and not spanish else '')
    # No model names on the site: the translation credits live in the README (user's choice).
    credit = ('Traducción al español; el japonés original siempre a mano.' if spanish
              else 'English translations; originals included for reference.' if english
              else 'Original source text, brought together with care.')
    return f'''<!doctype html>
<html lang="{'es' if spanish else 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} · Shiori</title><meta name="description" content="{escape(description)}">
<meta name="theme-color" content="#faf8f3"><link rel="canonical" href="{SITE_URL}/{canonical or path}">{'<meta name="robots" content="noindex">' if english and not ENGLISH_LISTED else ''}
<meta property="og:title" content="{escape(title)} · Shiori"><meta property="og:description" content="{escape(description)}">
<link rel="icon" href="{root}assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="{asset(root, 'site.css')}">
<script>try{{var d=localStorage.getItem("bees-dark");if(d==="1"||(d===null&&matchMedia("(prefers-color-scheme: dark)").matches)){{document.documentElement.classList.add("dark");document.querySelector('meta[name="theme-color"]').content="#17181a"}}if(localStorage.getItem("bees-notes-open")&&(localStorage.getItem("bees-notes-full")||sessionStorage.getItem("bees-notes-full-once"))){{document.documentElement.classList.add("notes-boot");setTimeout(function(){{document.documentElement.classList.remove("notes-boot")}},3000)}}}}catch(e){{}}</script>
<script src="{asset(root, 'site.js')}" defer></script><script src="{asset(root, 'quiz.js')}" defer></script><script src="{asset(root, 'blocks.js')}" defer></script><script src="{asset(root, 'edit.js')}" defer></script></head>
<body data-root="{root}" data-english="{'true' if english else 'false'}"{' data-edition="es"' if spanish else ''}{' data-english-listed="true"' if ENGLISH_LISTED else ''}><a class="skip" href="#main">{t('Skip to content')}</a>
<header class="site-header"><div class="header-inner"><a class="brand" href="{home}">{BEE}<span>shiori<span class="brand-sub"><span lang="ja">栞</span> · {t('Japanese grammar')}</span></span></a>
<nav aria-label="{t('Main navigation')}"><a href="{home}#library">{t('The library')}</a><a class="notes-nav" href="{home}notes/">{t('Notes')}</a><a class="practice-nav" href="{home}practice/">{t('Practice')}</a>
<a class="sources-nav" href="{home if spanish else root}sources/">{t('Sources')}</a><a class="filters-nav" href="{home}filters/">{t('Filters')}</a><a class="help-nav" href="{home}help/">{t('Help')}</a>
<button type="button" class="theme-toggle" aria-pressed="false" aria-label="{t('Dark mode')}">☾</button>
<a class="download-nav" href="{home}about/#download">{t('Get the dictionary')} <span aria-hidden="true">↓</span></a></nav></div></header>
<main id="main">{body}</main>
<footer class="site-footer"><div class="footer-inner"><a class="brand" href="{home}">{BEE}<span>shiori<span class="brand-sub"><span lang="ja">栞</span> · {t('Japanese grammar')}</span></span></a>
<a href="{REPO_URL}">{t('GitHub ↗')}</a></div>
<div class="footer-links">{english_link}{edition_link}{spanish_link}<a href="{home}help/">{t('Shortcuts and settings')}</a></div>
<div class="footer-credit">{t('Explanations belong to their credited sources.')} {credit}</div></footer></body></html>'''


def card(record: dict, *, root: str = "", spanish: bool = False) -> str:
    badges = "".join(f'<span class="level {level.lower()}">{level}</span>' for level in record["levels"])
    count = len(record["sources"])
    others = record.get("forms", [])[1:]
    forms = f'<p class="card-forms">{tr("Also", spanish)} <span lang="ja">{escape(" · ".join(others))}</span></p>' if others else ''
    return f'''<a class="grammar-card" href="{root}{record['path']}"><div class="card-top">{badges}<span class="card-arrow" aria-hidden="true">↗</span></div>
<h3 lang="{'es' if record.get('title') else 'ja'}">{escape(record.get('title') or record['expression'])}</h3><p class="card-reading" lang="ja">{escape(record['reading'])}</p>{forms}
<p class="card-meaning">{escape(record['summary'])}</p><div class="card-footer"><span>{count} {tr('sources' if count != 1 else 'source', spanish)}</span><span>{tr('Read explanations', spanish)} <span aria-hidden="true">→</span></span></div></a>'''


def spanish_homepage(records: list[dict], labels: dict, example_count: int, *, translators: str,
                     about: bool = False) -> str:
    """The Spanish edition's home: the same library, search and filters, in Spanish.

    With `about`, the page below the library instead: introduction, figures and download."""
    root = "../../" if about else "../"
    options = "".join(f'<option value="{escape(name)}">{escape(label)}</option>' for name, label in sorted(labels.items(), key=lambda x: x[1]))
    initial = "".join(card(record, root=root, spanish=True) for record in records[:36])
    count = f"{len(records):,}"
    hero = f'''<section class="hero hero-plain wrap"><div class="hero-copy"><h2>Acerca de Shiori</h2>
<p class="hero-description">Shiori reúne en una página, para cada punto gramatical, las explicaciones y los ejemplos de {len(labels)} fuentes de gramática japonesa. En esta edición el texto de las fuentes está traducido al español; las explicaciones escritas en japonés se mantienen en japonés y el original sigue a mano.</p>
<p class="hero-credit">Basado en Bee’s Ultimate Grammar Dictionary, de bee-san. Cada explicación pertenece a la fuente que la acompaña. La guía de gramática japonesa de Tae Kim (<a href="https://guidetojapanese.org/learn/grammar">guidetojapanese.org</a>) se comparte con licencia <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/us/">CC BY-NC-SA 3.0 US</a>; aquí lleva furigana y traducción al español, con la misma licencia.</p>
<a class="primary" href="../#library">Ir a la biblioteca <span aria-hidden="true">→</span></a>
<div class="hero-stats"><div><strong>{count}</strong><span>entradas gramaticales</span></div><div><strong>{len(labels)}</strong><span>fuentes</span></div><div><strong>{example_count:,}</strong><span>ejemplos</span></div></div></div></section>'''
    body = f'''<section class="library wrap" id="library"><div class="section-heading"><h1>Biblioteca de gramática</h1><p>Busca por forma, lectura o significado. Para filtrar por nivel, fuente o estudio, usa ★ Mis filtros.</p></div>
<form class="search-form" role="search"><label class="sr-only" for="grammar-search">Busca gramática, significado o lectura</label><span class="search-icon" aria-hidden="true">⌕</span>
<input id="grammar-search" name="q" type="search" placeholder="Busca gramática, significado o lectura…" autocomplete="off"><kbd aria-hidden="true">/</kbd></form>
<div class="filters"><label class="source-filter" hidden>Fuente <select id="source-filter"><option value="">Todas las fuentes</option>{options}</select></label></div>
<div class="results-heading"><p id="result-count" role="status" aria-live="polite">{count} entradas gramaticales</p></div>
<div class="grammar-grid" id="grammar-results">{initial}</div><div id="search-empty" class="empty-state" hidden><span>✳</span><h3>No se encontraron puntos gramaticales</h3><p>Prueba con una forma más corta, un significado en español o un filtro distinto.</p><button type="button" id="clear-filters">Borrar búsqueda y filtros</button></div>
<p id="search-error" class="search-error" role="alert" hidden>No se pudo cargar la búsqueda. <button type="button" id="retry-search">Intentar de nuevo</button></p>
<button class="load-more" type="button" id="load-more" hidden>Mostrar más <span aria-hidden="true">↓</span></button><noscript><p>Activa JavaScript para buscar y filtrar toda la biblioteca.</p></noscript></section>'''
    about_body = f'''{hero}
<section class="download wrap" id="download"><div><h2>Diccionario para Yomitan</h2><p>Importa el diccionario en Yomitan para ver las explicaciones mientras lees; cada entrada enlaza a su página aquí.</p></div>
<div class="download-options"><a class="primary" href="{root}downloads/bees-ultimate-grammar-dictionary.zip">Descargar el diccionario original <span aria-hidden="true">↓</span></a><p>Ajustes de Yomitan → Diccionarios → Importar</p></div></section>'''
    if about:
        return shell("Acerca de la biblioteca", about_body, root=root, translators=translators, path="es/about/",
                     english=False, spanish=True, alternate=root + "about/")
    return shell("Biblioteca de gramática japonesa", body, root=root, translators=translators, path="es/",
                 english=False, spanish=True, alternate=root)


def homepage(records: list[dict], labels: dict, example_count: int, *, english: bool, translators: str = "",
             spanish_page: str | None = None, about: bool = False) -> str:
    """The library home. With `about`, the page below the library instead: introduction, figures and download."""
    root = ("../" if english else "") + ("../" if about else "")
    options = "".join(f'<option value="{escape(name)}">{escape(label)}</option>' for name, label in sorted(labels.items(), key=lambda x: x[1]))
    initial = "".join(card(record, root=root) for record in records[:36])
    intro = (f"Shiori brings together, for each grammar point, the explanations and examples of {len(labels)} Japanese grammar sources on one page."
             + (" In this edition the sources’ text is translated into English, with the original kept alongside." if english else ""))
    hero = f'''<section class="hero hero-plain wrap"><div class="hero-copy"><h2>About Shiori</h2>
<p class="hero-description">{intro}</p>
<p class="hero-credit">Based on Bee’s Ultimate Grammar Dictionary, by bee-san. Every explanation belongs to the source shown with it.</p>
<a class="primary" href="../#library">Go to the library <span aria-hidden="true">→</span></a>
<div class="hero-stats"><div><strong>{len(records):,}</strong><span>grammar entries</span></div><div><strong>{len(labels)}</strong><span>sources</span></div><div><strong>{example_count:,}</strong><span>examples</span></div></div></div></section>'''
    body = f'''<section class="library wrap" id="library"><div class="section-heading"><h1>Grammar library</h1><p>Search by form, reading or meaning. To filter by level, source or study, use ★ My filters.</p></div>
<form class="search-form" role="search"><label class="sr-only" for="grammar-search">Search grammar, meaning or reading</label><span class="search-icon" aria-hidden="true">⌕</span>
<input id="grammar-search" name="q" type="search" placeholder="Search grammar, meaning or reading…" autocomplete="off"><kbd aria-hidden="true">/</kbd></form>
<div class="filters"><label class="source-filter" hidden>Source <select id="source-filter"><option value="">All sources</option>{options}</select></label></div>
<div class="results-heading"><p id="result-count" role="status" aria-live="polite">{len(records):,} grammar entries</p></div>
<div class="grammar-grid" id="grammar-results">{initial}</div><div id="search-empty" class="empty-state" hidden><span>✳</span><h3>No grammar points found</h3><p>Try a shorter form, an English meaning, or a different filter.</p><button type="button" id="clear-filters">Clear search &amp; filters</button></div>
<p id="search-error" class="search-error" role="alert" hidden>Search could not load. <button type="button" id="retry-search">Try again</button></p>
<button class="load-more" type="button" id="load-more" hidden>Show more <span aria-hidden="true">↓</span></button><noscript><p>Enable JavaScript to search and filter the complete library.</p></noscript></section>'''
    about_body = f'''{hero}
<section class="download wrap" id="download"><div><h2>Dictionary for Yomitan</h2><p>Import the dictionary into Yomitan to see the explanations as you read; every entry links to its page here.</p></div>
<div class="download-options"><a class="primary" href="{root}downloads/bees-ultimate-grammar-dictionary{'-en' if english else ''}.zip">Download {'English ' if english else ''}dictionary <span aria-hidden="true">↓</span></a><p>Yomitan settings → Dictionaries → Import</p></div></section>'''
    if about:
        return shell("About the library", about_body, root=root, translators=translators,
                     path="en/about/" if english else "about/", english=english,
                     alternate=root + ("about/" if english else "en/about/"),
                     spanish_page=root + "es/about/" if spanish_page else None)
    return shell("English Grammar Library" if english else "Japanese Grammar Library", body, root=root, translators=translators,
                 path="en/" if english else "", english=english, alternate=root if english else "en/",
                 spanish_page=spanish_page)


_NINJAL_LABELS_JA = {
    "usageNotes": "使うときの注意",
    "commonlyUsedWords": "よく一緒に使う言葉",
    "orthography": "表記",
    "alternativeForm": "別の形",
    "similarExpressions": "似ている表現",
    "contrastingExpression": "対比表現",
    "connectionType": "接続型",
}
_NINJAL_LABELS_EN = {
    "usageNotes": "Usage notes",
    "commonlyUsedWords": "Commonly used with",
    "orthography": "Orthography",
    "alternativeForm": "Alternative forms",
    "similarExpressions": "Similar expressions",
    "contrastingExpression": "Contrasting expressions",
    "connectionType": "Connection",
}
_NINJAL_LABELS_ES = {
    "usageNotes": "Atención",
    "commonlyUsedWords": "Se usa a menudo con",
    "orthography": "Cómo se escribe",
    "alternativeForm": "Otras formas",
    "similarExpressions": "Expresiones parecidas",
    "contrastingExpression": "Expresiones que contrastan",
    "connectionType": "Cómo se forma",
}
_NINJAL_INLINE_FIELDS = (
    ("commonlyUsedWords", False),
    ("orthography", False),
    ("alternativeForm", False),
    ("similarExpressions", True),
    ("contrastingExpression", True),
)


def _ninjal_fragment(container: dict, attr: str, latin: str = "en") -> tuple[str, str]:
    html_val = container.get(f"{attr}Html")
    if isinstance(html_val, str) and html_val.strip():
        rendered = rich_html(html_to_content(ninjal_entries.fixed(html_val))).replace("\n", "<br>")
        return rendered, "ja"
    plain_val = container.get(attr)
    if isinstance(plain_val, str) and plain_val.strip():
        lang = latin if re.search(r"[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}", plain_val) else "ja"
        rendered = rich_html(html_to_content(ninjal_entries.fixed(plain_val))).replace("\n", "<br>")
        return rendered, lang
    return "", "ja"


def _ninjal_places(markup: str, uid: str, href: Callable[[str, str], str] | None) -> str:
    """The expressions a sense names, each one a link to the library entry that explains it."""
    if href is None:
        return markup

    def linked(text: str) -> str | None:
        found = ninjal_entries.place(html.unescape(re.sub(r"<rt>.*?</rt>|<[^>]+>", "", text)))
        return f'<a href="{escape(href(*found))}">{text}</a>' if found and found[1] != uid else None

    parts = []
    for piece in re.split(r"([、，]|<br>)", markup):
        parts.append(linked(piece) or "".join(linked(part) or part for part in re.split(r"(・)", piece)))
    return "".join(parts)


def ninjal_html(point: dict, *, english: bool = False, spanish: bool = False, original: dict | None = None,
                href: Callable[[str, str], str] | None = None) -> str:
    """NINJAL's own structure (senses, how each one attaches, examples) with the site's look and section names.

    The title is the explanation's heading. `original` is the untranslated record, whose
    classification names the Spanish one; `href` gives the address of another entry."""
    entry = point.get("provenance", {}).get("ninjalEntry")
    if not isinstance(entry, dict):
        return ""
    is_en = english and bool(point.get("provenance", {}).get("englishTranslation"))
    is_es = spanish and bool(point.get("provenance", {}).get("spanishTranslation"))
    labels = _NINJAL_LABELS_ES if is_es else _NINJAL_LABELS_EN if is_en else _NINJAL_LABELS_JA
    label_lang = "es" if is_es else "en" if is_en else "ja"
    latin = "es" if is_es else "en"
    uid = str(point.get("row_uid") or "")
    examples = point.get("examples") or []
    senses = [sense for sense in entry.get("senses") or () if isinstance(sense, dict)]
    originals = ((original or {}).get("provenance", {}).get("ninjalEntry") or {}).get("senses") or []

    def label(name: str) -> str:
        return f'<h4 class="ninjal-label" lang="{label_lang}">{escape(labels[name])}</h4>'

    parts: list[str] = ['<div class="ninjal-entry">']
    for number, sense in enumerate(senses):
        parts.append('<div class="ninjal-sense">')
        head: list[str] = []
        if isinstance(sense.get("number"), int) and len(senses) > 1:
            head.append(f'<span class="ninjal-sense-num">{sense["number"]}</span>')
        kind, kind_lang = _ninjal_fragment(sense, "category", latin)
        if kind and is_es and number < len(originals):
            kind, kind_lang = escape(ninjal_entries.category(sense["category"], originals[number].get("category") or "")), "es"
        if kind:
            head.append(f'<span class="ninjal-category" lang="{kind_lang}">{kind}</span>')
        style, style_lang = _ninjal_fragment(sense, "style", latin)
        if style:
            head.append(f'<span class="ninjal-style" lang="{style_lang}">{style}</span>')
        level = sense.get("level")
        if isinstance(level, int) and 1 <= level <= 5:
            name, scale = (("Nivel NINJAL", "Escala propia de NINJAL: 5 es lo más básico y 1, lo más avanzado. No es el nivel del JLPT.") if spanish
                           else ("NINJAL level", "NINJAL's own scale: 5 is the most basic and 1 the most advanced. It is not a JLPT level."))
            head.append(f'<span class="ninjal-level" title="{escape(scale)}">{name} {level} <small>/ 5</small></span>')
        if head:
            parts.append(f'<div class="ninjal-sense-head">{"".join(head)}</div>')

        usage, usage_lang = _ninjal_fragment(sense, "usage", latin)
        if usage:
            parts.append(f'<div class="ninjal-usage" lang="{usage_lang}">{usage}</div>')
        notes, notes_lang = _ninjal_fragment(sense, "usageNotes", latin)
        if notes:
            parts.append(f'{label("usageNotes")}<div class="ninjal-notes" lang="{notes_lang}">{notes}</div>')
        facts = ""
        for attr, is_xref in _NINJAL_INLINE_FIELDS:
            value, value_lang = _ninjal_fragment(sense, attr, latin)
            if value:
                value = _ninjal_places(value, uid, href) if is_xref else value
                facts += (f'<div><dt lang="{label_lang}">{escape(labels[attr])}</dt>'
                          f'<dd{" class=ninjal-xref" if is_xref else ""} lang="{value_lang}">{value}</dd></div>')
        if facts:
            parts.append(f'<dl class="ninjal-facts">{facts}</dl>')

        formed, key, kinds = False, 0, set()
        for conn in sense.get("connections") or ():
            if not isinstance(conn, dict):
                continue
            form, form_lang = _ninjal_fragment(conn, "connectionType", latin)
            if form:
                if not formed:
                    key = len(parts)
                    parts.append("")
                    formed = True
                form, used = ninjal_entries.form_html(form, label_lang)
                kinds |= used
                parts.append(f'<h5 class="ninjal-form" lang="{form_lang}">{form}</h5>')
            items: list[str] = []
            for meta in conn.get("examples") or ():
                index = meta.get("index") if isinstance(meta, dict) else None
                if not isinstance(index, int) or not 0 <= index < len(examples):
                    continue
                example = examples[index]
                bits: list[str] = []
                scene, scene_lang = _ninjal_fragment(meta, "sceneDescription", latin)
                if scene:
                    bits.append(f'<div class="ninjal-scene" lang="{scene_lang}">{scene}</div>')
                japanese = ninjal_entries.fixed(example.get("japanese_html") or example.get("japanese") or "")
                japanese = rich_html(html_to_content(japanese)).replace("\n", "<br>")
                bits.append(f'<div class="ninjal-ex-ja example-japanese" lang="ja">{japanese}</div>')
                if example.get("english"):
                    bits.append(f'<p class="example-english" lang="{latin}">{escape(ninjal_entries.fixed(example["english"]))}</p>')
                note, note_lang = _ninjal_fragment(meta, "exampleNote", latin)
                if note:
                    bits.append(f'<div class="ninjal-ex-note" lang="{note_lang}">{note}</div>')
                items.append(f'<li class="ninjal-example">{"".join(bits)}</li>')
            if items:
                parts.append(f'<ul class="inline-examples ninjal-examples">{"".join(items)}</ul>')
        if formed:
            parts[key] = f'<div class="ninjal-forms-head">{label("connectionType")}{ninjal_entries.key_html(kinds, label_lang)}</div>'
        parts.append("</div>")
    parts.append("</div>")
    return "".join(parts)


def fields_html(point: dict, *, spanish: bool = False) -> str:
    sections = []
    seen = set()
    translated = (point.get("provenance") or {}).get("spanishTranslation", {}).get("original", {}) if spanish else {}
    for field, label in FIELD_LABELS.items():
        text = point.get(field)
        if not text or text in seen:
            continue
        seen.add(text)
        lang = ('es' if field in translated else 'ja' if field.endswith('_ja') or not re.search(r'[A-Za-z]{3,}', text)
                else 'en')
        sections.append(f'<div class="definition-field"><h4>{tr(label, spanish)}</h4><div class="source-prose" lang="{lang}">{prose(text)}</div></div>')
    return "".join(sections)


_IMABI_RUBY: dict | None = None
_IMABI_PATTERNS: dict[str, re.Pattern | None] = {}


def restore_imabi_ruby(markup: str, page_id: object) -> str:
    """Put back the furigana IMABI's extractor flattened ("人種差別主義じんしゅさべつしゅぎ").

    The map (scripts/build_imabi_ruby.py) holds, for each lesson page, the words that
    page itself wrote with ruby, so a lesson only gets its own readings. Translations
    keep these Japanese strings unchanged, so the Spanish edition gets them back too.
    """
    global _IMABI_RUBY
    if _IMABI_RUBY is None:
        path = ASSETS_DIR.parent / "data" / "imabi-ruby.json"
        _IMABI_RUBY = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    key = str(page_id)
    pairs = _IMABI_RUBY.get(key)
    if not pairs:
        return markup
    if key not in _IMABI_PATTERNS:
        _IMABI_PATTERNS[key] = re.compile("|".join(map(re.escape, sorted(pairs, key=len, reverse=True))))
    pattern = _IMABI_PATTERNS[key]
    # Only in text between tags, never inside a tag or an existing <ruby>.
    parts = re.split(r"(<ruby\b.*?</ruby>|<[^>]+>)", markup, flags=re.S)
    return "".join(part if index % 2 else pattern.sub(lambda m: f"<ruby>{pairs[m.group(0)]}</ruby>", part)
                   for index, part in enumerate(parts))


_TEXT_FIELDS = ("meaning", "structure", "nuance", "explanation", "notes", "nuance_ja", "explanation_ja")


def _plain(text: object) -> str:
    """Text without furigana, tags or spaces, to compare an example with an explanation."""
    text = re.sub(r"<rt>.*?</rt>|<[^>]+>", "", str(text or ""))
    return re.sub(r"[\s\u3000]+", "", html.unescape(text))


def repeated_examples(point: dict) -> set[int]:
    """Indexes of examples whose text the same source already prints in its explanation.

    IMABI's lessons, for instance, contain every example sentence (and their notes and
    exercises), and the parser also listed them as examples; showing both repeats the
    lesson. Pass the original (untranslated) point so every edition hides the same ones.
    """
    text = "".join(_plain(point.get(field)) for field in _TEXT_FIELDS)
    return {index for index, example in enumerate(point.get("examples") or [])
            if len(sentence := _plain(example.get("japanese"))) >= 6 and sentence in text}


def examples_html(examples: list[dict], *, spanish: bool = False, translated: bool = False) -> str:
    human = [example for example in examples if not example.get("ai_generated")]
    if not human:
        return ""
    items = []
    language = "es" if translated else "en"
    for example in human:
        japanese = prose(example.get("japanese_html") or example["japanese"])
        translation = f'<p class="example-english" lang="{language}">{escape(example["english"])}</p>' if example.get("english") else ""
        items.append(f'<li><div class="example-japanese" lang="ja">{japanese}</div>{translation}</li>')
    count = str(len(items)) if spanish else f"{len(items)} examples"
    return (f'<div class="examples"><h4>{tr("In context", spanish)} <span>{count}'
            + '</span></h4><ol>' + "".join(items) + '</ol></div>')


def _img_html(item: dict, root: str, alt: str) -> str:
    return (f'<img src="{root}{ILLUSTRATIONS_DIR}/{escape(item["website"]["file"])}" '
            f'width="{item["width"]}" height="{item["height"]}" loading="lazy" decoding="async" '
            f'alt="{escape(alt)}">')


def _numbered_figure(point: dict, number: int, items: list[dict], figures: dict, root: str,
                     spanish: bool = False) -> str:
    """One numbered figure of a record's listed `illustrations`, with its caption."""
    images = "".join(_img_html(figures[key], root, str(item.get("alt") or ""))
                     for item in items if (key := f"{point['source']}:{item['path']}") in figures)
    if not images:
        return ""
    caption = figure_caption(number, items)
    if spanish:
        caption = "Figura" + caption[len("Figure"):]
    lang = ("es" if spanish else "en") if re.search(r"[A-Za-z]{3,}", caption) else "ja"
    return f'<figure class="illustration diagram">{images}<figcaption lang="{lang}">{escape(caption)}</figcaption></figure>'


#: The line a source's notes print where a numbered figure stood (`[Figure 2: …]`,
#: `[Figura 2: …]` in the Spanish edition).
_FIGURE_LINE = re.compile(r"<div>\[Figur[ea] (\d+)\b(?:(?!</div>).)*\]</div>")


def inline_figures(explanation: str, point: dict, figures: dict, root: str,
                   spanish: bool = False) -> tuple[str, set[int]]:
    """Show each numbered figure where the record's notes print its `[Figure n: …]` line."""
    groups = dict(figure_groups(point))
    placed: set[int] = set()

    def figure(match: re.Match) -> str:
        number = int(match.group(1))
        rendered = _numbered_figure(point, number, groups[number], figures, root, spanish) if number in groups else ""
        if not rendered or number in placed:
            return match.group(0)
        placed.add(number)
        return rendered

    return _FIGURE_LINE.sub(figure, explanation), placed


def figure_html(point: dict, figures: dict, root: str, labels: dict, placed: set[int] = frozenset(),
                spanish: bool = False) -> str:
    """The source's pictures for this record not already shown in place, lazily loaded at their true size."""
    blocks = []
    item = figures.get(f"{point['source']}:{point.get('provenance', {}).get('illustration')}")
    if item:
        label = point.get("provenance", {}).get("illustrationLabel")
        caption = f'<figcaption lang="ja">{escape(label)}</figcaption>' if label else ""
        alt = f"{tr('Illustration from', spanish)} {source_label(point, labels)}"
        blocks.append(f'<figure class="illustration">{_img_html(item, root, alt)}{caption}</figure>')
    for number, items in figure_groups(point):
        if number not in placed:
            blocks.append(_numbered_figure(point, number, items, figures, root, spanish))
    return "".join(blocks)


def also_filed(repeat: dict, shown: dict, spanish: bool = False) -> str:
    """The line that stands for a section this source repeats (see `bugd.repeats`)."""
    source_id = str(repeat.get("source_id") or "")
    spelling = repeat["expression"] if not source_id or source_id.isdigit() else source_id
    links = [safe_url(url) for url in repeat.get("provenance", {}).get("producerLinks", [])]
    shown_links = {safe_url(url) for url in shown.get("provenance", {}).get("producerLinks", [])}
    link = next((url for url in links if url and url not in shown_links), "")
    upstream = f' <a class="upstream-link" href="{escape(link)}" rel="noreferrer">{tr("Read that entry ↗", spanish)}</a>' if link else ''
    sentence = ('Esta fuente también registra este texto bajo' if spanish
                else 'This source also files this text under')
    return (f'<p class="also-filed" data-source-row="{escape(repeat.get("row_uid") or repeat["source_id"])}">'
            f'{sentence} <span lang="ja">{escape(spelling)}</span>.{upstream}</p>')


def point_page(entry: dict, labels: dict, original: dict, *, english: bool, figures: dict | None = None,
               translators: str = "", main: str | None = None, spanish: bool = False,
               spanish_page: bool = False) -> str:
    """The article for one lookup form. When `main` names another form, this form is a
    spelling of that library entry: its page keeps every explanation (installed
    dictionaries link here) and points readers and search engines to the main entry.
    `spanish` renders the Spanish edition; `spanish_page` links the other editions to it."""
    root = "../../../" if english or spanish else "../../"
    main = main if main and main != entry["expression"] else None
    home = root + edition_prefix(english=english, spanish=spanish)
    t = lambda text: tr(text, spanish)  # noqa: E731
    points_by_source = defaultdict(list)
    for point in entry["contributions"]:
        points_by_source[point["source"]].append(point)
    original_points = {p.get("row_uid") or p["source_id"]: p for p in original["contributions"]}
    toc, sections = [], []
    for source, points in points_by_source.items():
        label = source_label(points[0], labels)
        language = "ja" if source in MONOLINGUAL_SOURCES else "en"
        name = escape(label)
        toc.append(f'<span class="source-chip" data-source="{escape(source)}" data-lang="{language}">'
                   f'<button type="button" class="chip-toggle" aria-pressed="true" title="{t("Show or hide this source (double-click: only this one)")}">'
                   f'<span class="chip-check" aria-hidden="true"></span>{name}</button></span>')
        senses = []
        groups = fold(points)
        for index, (point, folded) in enumerate(groups, 1):
            provenance_ = point.get("provenance", {})
            translation = provenance_.get("spanishTranslation") if spanish else provenance_.get("englishTranslation")
            # No per-section model credit in either edition (user's choice).
            # A source written in English may have had only its untranslated examples translated:
            # then the explanation is the original, and only the examples are labelled.
            text_translated = bool(translation and (spanish or translation.get("original")))
            translation_badge = ('' if spanish or not translation else
                                 '<span class="translation-badge">English translation</span>' if text_translated else
                                 '<span class="translation-badge">Examples translated</span>')
            level = f'<span class="level {point["jlpt"].lower()}">{point["jlpt"]}</span>' if point.get("jlpt") else ''
            register = provenance_.get("register")
            if isinstance(register, str) and register.strip():
                level += f'<span class="register">{escape(t(register.strip()))}</span>'
            has_ninjal = source == "ninjal_bunkei" and isinstance(provenance_.get("ninjalEntry"), dict)
            # Records laid out in their source's own order keep their examples where it prints them.
            layout = layout_for(point)
            if layout:
                layout_title, explanation = layout_html(layout, spanish=spanish, lesson=lambda number, source=source: lesson_href(
                    source, number, root=root, english=english, spanish=spanish))
                explanation, placed = inline_figures(explanation, point, figures or {}, root, spanish)
            elif has_ninjal:
                explanation, placed = ninjal_html(
                    point, english=english, spanish=spanish,
                    original=original_points.get(point.get("row_uid") or point["source_id"], point),
                    href=lambda form, uid: (f"{root}{grammar_path(form, english=english, spanish=spanish)}"
                                            + (f"#row={uid}" if uid else ""))), set()
            else:
                explanation, placed = inline_figures(fields_html(point, spanish=spanish), point, figures or {}, root, spanish)
            figure = figure_html(point, figures or {}, root, labels, placed, spanish)
            alias = provenance_.get("aliasOf")
            if not explanation and alias:
                target = f'<a href="{root}{grammar_path(str(alias), english=english, spanish=spanish)}" lang="ja">{escape(alias)}</a>'
                explanation = (f'<p>Esta fuente trata esta forma dentro de {target}: consulta allí sus explicaciones.</p>' if spanish
                               else f'<p>This source covers this form under {target}; see its explanations there.</p>')
            if not explanation and not point.get("examples") and not figure:
                explanation = f'<p>{t("This source lists the form without an explanation.")}</p>'
            original_point = original_points.get(point.get("row_uid") or point["source_id"], point)
            examples_translated = bool(spanish and translation and translation.get("examples"))
            original_examples = (examples_html(original_point.get("examples", []), spanish=spanish)
                                 if examples_translated else '')
            original_body = (ninjal_html(original_point, english=False) if has_ninjal
                             else fields_html(original_point, spanish=spanish))
            # The Spanish edition omits it (user's choice): the original edition is one key (L) away.
            original_disclosure = (f'<details class="original"><summary>{t("Read the original source text")}</summary>'
                                   f'{original_body}{original_examples}</details>'
                                   ) if text_translated and not spanish else ''
            lesson_title = provenance_.get("lessonTitle") if source == "imabi" else None
            title = lesson_title or provenance_.get("sectionTitle") or (layout_title if layout else None) or (
                point["provenance"]["ninjalEntry"].get("title") if has_ninjal else None)
            heading = (f'<h3 class="sense-heading">{escape(title)}</h3>' if title else
                       f'<h3 class="sense-heading">{t("Usage")} {index}</h3>' if len(groups) > 1 else '')
            lesson_url = safe_url(provenance_.get("lessonUrl")) if lesson_title else ''
            if lesson_url:
                heading += f'<a class="upstream-link" href="{escape(lesson_url)}" rel="noreferrer">{t("Read this IMABI lesson ↗")}</a>'
            else:
                page_url = next((safe_url(url) for url in provenance_.get("producerLinks", [])
                                 if safe_url(url)), '')
                if page_url:
                    heading += f'<a class="upstream-link" href="{escape(page_url)}" rel="noreferrer">{t("Read this source entry ↗")}</a>'
            row_id = escape(point.get("row_uid") or point["source_id"])
            also = "".join(also_filed(repeat, point, spanish) for repeat in folded)
            repeated = repeated_examples(original_point)
            examples = '' if has_ninjal or layout else examples_html([example for number, example in enumerate(point.get("examples", []))
                                      if number not in repeated], spanish=spanish, translated=examples_translated)
            level_attr = f' data-level="{escape(point["jlpt"])}"' if point.get("jlpt") else ''
            # The entry's name, for questions tied to it (the same name the source's list shows).
            level_attr += f' data-heading="{escape(str(title or point.get("expression") or entry["expression"]))}"'
            sense = f'<div class="sense" data-source-row="{row_id}"{level_attr}>{heading}<div class="sense-meta">{level}{translation_badge}</div>{figure}{explanation}{examples}{also}{original_disclosure}</div>'
            senses.append(restore_imabi_ruby(sense, provenance_.get("pageId")) if source == "imabi" else sense)
        provenance = points[0].get("provenance", {})
        links = [provenance.get("url"), provenance.get("lessonUrl"), provenance.get("pageUrl"), *provenance.get("producerLinks", [])]
        upstream = next((safe_url(link) for link in links if safe_url(link)), '')
        if source == ninjal_entries.SOURCE:
            upstream = ninjal_entries.DATABASE_URL
        # Each explanation links to its own page; the source's address would only repeat one of them.
        linked = any('class="upstream-link"' in sense for sense in senses)
        link = f'<a class="upstream-link" href="{escape(upstream)}" rel="noreferrer">{t("Download page of the database ↗") if source == ninjal_entries.SOURCE else t("Visit source ↗")}</a>' if upstream and not linked else ''
        sections.append(f'<section class="source-section" id="source-{escape(source)}" data-source="{escape(source)}"><div class="source-heading"><div><span class="source-number">{len(sections)+1:02}</span><h2>{escape(label)}</h2></div>{link}</div>{"".join(senses)}</section>')
    record = search_record(entry, english=english, spanish=spanish)
    badges = "".join(f'<span class="level {level.lower()}">{level}</span>' for level in record["levels"])
    # Filter this entry's explanations by JLPT level: one, several or all. Only the
    # levels some explanation here has are offered; with none, there is no filter.
    entry_levels = [level for level in ("N5", "N4", "N3", "N2", "N1") if any(point.get("jlpt") == level for point in entry["contributions"])]
    level_picker = (f'<div class="level-picker" role="group" aria-label="{t("Filter explanations by JLPT level")}">'
                    f'<span class="picker-label">{t("Level")}</span>'
                    f'<button type="button" class="level-pick" data-entry-level="" aria-pressed="true" title="{"Mostrar todos los niveles y todas las fuentes" if spanish else "Show every level and every source"}">{"Ver todo" if spanish else "Show all"}</button>'
                    + "".join(f'<button type="button" class="level-pick level-chip {level.lower()}" data-entry-level="{level}" aria-pressed="false" title="{"Doble clic: solo este nivel" if spanish else "Double-click: only this level"}">{level}</button>'
                              for level in entry_levels)
                    + f'<span class="level-note" hidden></span></div>') if entry_levels else ''
    written = entry.get("synthesis")
    variants = ' · '.join(written["forms"]) if written else ', '.join(entry['variants'])
    synthesis_section = tabs = panel = panel_end = ''
    if written and spanish:
        text = blocks_html(written["blocks"], "es", lambda form: f"{root}{grammar_path(str(form), spanish=True)}")
        synthesis_section = (f'<section class="synthesis" id="explicacion" aria-label="Explicación"><div class="definition-field"><div class="source-prose" lang="es">'
                             f'<div class="source-layout">{text}</div></div></div></section>')
        # Two views of the grammar point, one at a time (site.js); a link to a source's explanation opens the second.
        tabs = (f'<div class="entry-tabs" role="group" aria-label="Vista"><button type="button" data-view="general" aria-pressed="true">Explicación</button>'
                f'<button type="button" data-view="sources" aria-pressed="false">Fuentes <span>{len(points_by_source)}</span></button></div>'
                '<noscript><style>.entry-tabs{display:none}.sources-panel{display:block!important}</style></noscript>')
        panel, panel_end = '<div class="sources-panel">', '</div>'
    main_path = grammar_path(main, english=english, spanish=spanish) if main else None
    if main and spanish:
        main_note = (f'<p class="main-entry">Una forma de escribir <a href="{root}{main_path}" lang="ja">{escape(main)}</a>, '
                     f'que es donde la biblioteca registra este punto gramatical.</p>')
    elif main:
        main_note = (f'<p class="main-entry">A spelling of <a href="{root}{main_path}" lang="ja">{escape(main)}</a>, '
                     f'where the library lists this grammar point.</p>')
    else:
        main_note = ''
    edition_badge = ''  # no edition badge in any edition (user's choice, 2026-12-15)
    # Notes and "studied" marks are stored in the browser under the library entry's slug,
    # the same in every edition; the page's spelling may be another form of that entry.
    study = main or entry['expression']
    # An entry that explains no grammar point is not in the library: its page belongs to its source.
    own_source = next(iter(points_by_source)) if entry.get("ownTitle") else ''
    back = (f'<a class="back-link" href="{home}sources/{own_source}/">← {escape(source_label(entry["contributions"][0], labels))}</a>' if own_source else
            f'<a class="back-link" href="{home}#library">{t("← Back to the library")}</a>')
    title_language = 'es' if spanish and re.search('[A-Za-z]{3}', record.get('title') or '') else 'ja'
    body = f'''<div class="entry-wrap wrap"{' data-view="general"' if written and spanish else ''} data-study-key="{grammar_slug(study)}" data-study-expression="{escape(entry.get('ownTitle') or study)}">{back}<div class="entry-intro">
<h1 lang="{title_language}">{escape(record.get('title') or entry['expression'])}</h1>{main_note}{f'<p class="entry-reading" lang="ja">{escape(record["reading"])}</p>' if record['reading'] else ''}
<p class="entry-meaning">{escape(record['summary'])}</p><div class="entry-meta">{badges}<span>{len(points_by_source)} {t('source perspective') if len(points_by_source) == 1 else t('source perspectives')}</span>{edition_badge}<button type="button" id="furigana-toggle" aria-pressed="false">{t('Hide furigana')}</button></div>
{f'<p class="variants">{t("Also found as")} <span lang="ja">{escape(variants)}</span></p>' if variants else ''}</div>{tabs}{synthesis_section}{panel}
<div class="source-picker" role="group" aria-label="{t('Sources in this entry')}"
 data-last="{t('Keep at least one source visible')}"
 data-fallback="{t('Every source here was hidden, so all are shown')}">
<div class="picker-bar"><span class="picker-label" title="{t('Your choice is remembered on every entry')}">{t('Sources')} <span class="picker-count"></span></span>
</div>
<div class="picker-chips">{''.join(toc)}</div>{level_picker}
<span class="picker-status sr-only" aria-live="polite"></span></div>
<div class="entry-layout"><article class="entry-content">{''.join(sections)}</article></div>{panel_end}</div>'''
    expression = entry['expression']
    alternate = root + (grammar_path(expression) if spanish else grammar_path(expression, english=not english))
    return shell(record.get('title') or expression, body, root=root,
                 path=grammar_path(expression, english=english, spanish=spanish),
                 translators=translators, english=english, alternate=alternate, description=record['summary'],
                 canonical=main_path, spanish=spanish,
                 spanish_page=root + grammar_path(expression, spanish=True) if spanish_page else None)


def lesson_href(source: str, number: int | str, *, root: str, english: bool, spanish: bool) -> str:
    """Another lesson of a laid-out source, on the first grammar point that shows it; for a text, that entry of the library."""
    if isinstance(number, str):
        return f"{root}{grammar_path(number, english=english, spanish=spanish)}"
    key = layout_key(source, number)
    form = (layouts()[key]["grammar"] or [key])[0]
    return f"{root}{grammar_path(form, english=english, spanish=spanish)}#row={key}"


def _snippet(text: object, limit: int = 140) -> str:
    """A short plain-text line: no furigana, tags or repeated spaces."""
    text = re.sub(r"<rt>.*?</rt>|<[^>]+>", " ", str(text or ""))
    text = " ".join(html.unescape(text).split())
    return text if len(text) <= limit else text[:limit - 1].rsplit(" ", 1)[0] + "…"


def _row_order(point: dict) -> tuple:
    """A source's own order: its lesson or row number, else its id."""
    lesson = point.get("provenance", {}).get("lessonNumber")
    if lesson is not None:
        return (0, lesson, "")
    uid = str(point.get("row_uid") or "")
    number = uid.rsplit(":", 1)[-1]
    return (0, int(number), "") if number.isdigit() else (1, 0, str(point.get("source_id") or uid))


def source_entries(groups: dict[str, dict], main_of: dict[str, str], labels: dict) -> dict[str, list[dict]]:
    """Every explanation of every source, in the source's order, with the library entries
    whose pages show it (one explanation may be filed under several grammar points)."""
    found: dict[str, dict[str, dict]] = defaultdict(dict)

    def reviewed_forms(uid: str) -> list[str]:
        """The library entries of a card: a form joined to another (`ばあいは`) counts as its main one."""
        if uid in ninjal_entries.entries():
            return [main_of.get(ninjal_entries.entries()[uid][2], ninjal_entries.entries()[uid][2])]
        return list(dict.fromkeys(main_of.get(form, form) for form in layouts()[uid]["grammar"])) if uid in layouts() else []
    for form, group in groups.items():
        if main_of[form] != form:
            continue
        for point in group["contributions"]:
            uid = point.get("row_uid")
            if not uid or uid in FRONT_MATTER or point["source"] not in labels:
                continue
            reviewed = reviewed_forms(uid)
            if reviewed and form not in reviewed:
                continue  # shown there through a redirect (け of っけ), not explained for it
            row = found[point["source"]].get(uid)
            if row is None:
                heading = (uid in ninjal_entries.entries() and point["provenance"].get("sectionTitle")) or point.get("expression") or form
                meaning = (point.get("meaning") or point.get("explanation") or point.get("structure")
                           or point.get("explanation_ja") or "")
                row = found[point["source"]][uid] = {
                    "u": uid, "h": _snippet(heading, 80), "l": point.get("jlpt") or "", "m": _snippet(meaning),
                    "g": [], "_order": _row_order(point)}
                if "lessonNumber" in point.get("provenance", {}):
                    row["n"] = point["provenance"]["lessonNumber"]
            if form not in [g[0] for g in row["g"]]:
                if group.get("ownTitle"):   # it explains no grammar point: the page is its own
                    row["p"] = [form, grammar_slug(form), group["ownTitle"]]
                    continue
                # The name the library shows, when it is not the form itself (`い-Adjectives`).
                row["g"].append([form, grammar_slug(form), *([group["spanishTitle"]] if group.get("spanishTitle") else [])])
    result = {}
    for source, rows in found.items():
        for uid, row in rows.items():
            if reviewed := reviewed_forms(uid):
                row["g"].sort(key=lambda place: reviewed.index(place[0]))
        ordered = sorted(rows.values(), key=lambda r: r.pop("_order"))
        for number, row in enumerate(ordered, 1):
            row.setdefault("n", number)
        result[source] = ordered
    return result


def source_page(source: str, label: str, rows: list[dict], *, spanish: bool, root: str, path: str) -> str:
    """One source's explanations, filtered and managed by sources.js."""
    t = lambda text: tr(text, spanish)  # noqa: E731
    data = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    lead = (f'{len(rows):,} explicaciones, en el orden de la fuente. Pulsa una para leerla a pantalla completa, editarla o escribir tu nota; márcalas como estudiadas, '
            f'cambia en qué gramáticas aparecen o escribe preguntas sobre ellas; los cambios se guardan en este navegador.' if spanish else
            f'{len(rows):,} explanations, in the source’s order. Click one to read it full screen, edit it or write your note; mark them studied, change which grammar '
            f'points they appear on or write questions about them; changes are kept in this browser.')
    body = (f'<section class="source-browser wrap" id="source-browser" data-source="{escape(source)}" data-label="{escape(label)}">'
            f'<a class="back-link" href="../">{t("← All sources")}</a><h1>{escape(label)}</h1>'
            f'<p class="notes-lead">{lead}</p><noscript><p>{t("Enable JavaScript to browse this source.")}</p></noscript>'
            f'<script type="application/json" id="source-entries">{data}</script>'
            f'<script src="{asset(root, "sources.js")}" defer></script></section>')
    return shell(f'{label} — {t("Sources")}', body, root=root, path=path, english=False, spanish=spanish,
                 alternate=root + f"sources/{source}/", spanish_page=None if spanish else root + f"es/sources/{source}/")


def notes_page(*, root: str, english: bool, spanish: bool, spanish_page: bool) -> str:
    """"My notes": filled in by site.js from the notes stored in this browser."""
    t = lambda text: tr(text, spanish)  # noqa: E731
    path = edition_prefix(english=english, spanish=spanish) + "notes/"
    body = (f'<section class="notes-page wrap" id="my-notes">'
            f'<h1>{t("Notes")}</h1><p class="notes-lead">{t("Your notes and study marks stay in this browser. Export them to keep a copy or to move them to another device.")}</p>'
            f'<noscript><p>{t("Enable JavaScript to see your notes.")}</p></noscript></section>')
    alternate = root + ("notes/" if spanish or english else "en/notes/")
    return shell(t("Notes"), body, root=root, path=path, english=english, alternate=alternate, spanish=spanish,
                 spanish_page=root + "es/notes/" if spanish_page and not spanish else None)


def practice_page(*, root: str, english: bool, spanish: bool, spanish_page: bool) -> str:
    """"Practice": your question banks, exams and their history, filled in by quiz.js."""
    t = lambda text: tr(text, spanish)  # noqa: E731
    path = edition_prefix(english=english, spanish=spanish) + "practice/"
    body = (f'<section class="practice-page wrap" id="practice">'
            f'<h1>{t("Practice")}</h1><p class="notes-lead">{t("Your question banks, formats and timed exams.")}</p>'
            f'<noscript><p>{t("Enable JavaScript to practise.")}</p></noscript></section>')
    alternate = root + ("practice/" if spanish or english else "en/practice/")
    return shell(t("Practice"), body, root=root, path=path, english=english, alternate=alternate, spanish=spanish,
                 spanish_page=root + "es/practice/" if spanish_page and not spanish else None)


def filters_page(*, root: str, english: bool, spanish: bool, spanish_page: bool) -> str:
    """"Filters": the filters you saved (questions, grammar points, source sets), filled in by quiz.js."""
    t = lambda text: tr(text, spanish)  # noqa: E731
    path = edition_prefix(english=english, spanish=spanish) + "filters/"
    body = (f'<section class="filters-page wrap" id="filters-page">'
            f'<h1>{t("Filters")}</h1><p class="notes-lead">{t("Filters you name once and use wherever they fit. A bank that uses one follows its changes.")}</p>'
            f'<noscript><p>{t("Enable JavaScript to use your filters.")}</p></noscript></section>')
    alternate = root + ("filters/" if spanish or english else "en/filters/")
    return shell(t("Filters"), body, root=root, path=path, english=english, alternate=alternate, spanish=spanish,
                 spanish_page=root + "es/filters/" if spanish_page and not spanish else None)


def help_page(*, root: str, english: bool, spanish: bool, spanish_page: bool) -> str:
    """Shortcuts, mouse gestures and a reset for the remembered filters and preferences."""
    t = lambda text: tr(text, spanish)  # noqa: E731
    path = edition_prefix(english=english, spanish=spanish) + "help/"
    def key(k: str, what: str) -> str:
        return f'<li><kbd>{k}</kbd><span>{what}</span></li>'
    def wipe(name: str, label: str, what: str) -> str:
        return (f'<li><button type="button" class="help-reset help-wipe" data-wipe="{name}">{label}</button>'
                f'<span>{what} <em class="help-count" data-count="{name}"></em></span></li>')
    def reset(name: str, label: str, what: str) -> str:
        return (f'<li><button type="button" class="help-reset" data-reset="{name}">{label}</button>'
                f'<span>{what}</span></li>')
    if spanish:
        switch = f'Cambiar entre español {"e inglés" if ENGLISH_LISTED else "y las fuentes originales"} sin perder el punto de lectura'
    else:
        switch = f'Switch between {"English" if ENGLISH_LISTED else "the original sources"} and Spanish, keeping your place'
    editions = (f'<a href="{root}es/help/" hreflang="es">Español</a>'
                + (f' · <a href="{root}en/help/">English</a>' if ENGLISH_LISTED else '') +
                f' · <a href="{root}help/">{"Fuentes originales" if spanish else "Original sources"}</a>')
    if spanish:
        body = f'''<p class="help-lead">Todo lo que la página recuerda se guarda en este navegador. Aquí están los atajos y la forma de volver a empezar.</p>
<h2>Teclado</h2><ul class="help-keys">{key("L", switch)}{key("E", "Abrir o cerrar el modo estudio en una gramática")}{key("Q", "Abrir o cerrar el modo preguntas en una gramática")}{key("M", "Entrar o salir del modo edición en una gramática")}{key("J / K", "Ir a la fuente siguiente o anterior de una gramática; en la biblioteca, a la tarjeta siguiente o anterior")}{key("Mayús + J / K", "Ir a la gramática siguiente o anterior de la lista de la que vienes: tu búsqueda, la biblioteca con sus filtros o tus notas (abajo de la página se ve cuál y en qué posición estás)")}{key("Ctrl + K", "Buscar en todo desde cualquier página: gramáticas, tus notas, bancos, preguntas y secciones (también con ⌕ arriba)")}{key("/", "Ir al buscador de la biblioteca")}{key("Esc", "Salir de la pantalla completa del modo estudio, cerrar un modo o un diálogo")}{key("D", "Activar o desactivar el modo oscuro (también con ☾ arriba)")}{key("?", "Abrir esta página")}</ul>
<h3 class="help-sub">Al responder preguntas</h3><ul class="help-keys">{key("Enter", "Comprobar la respuesta o pasar a la siguiente")}{key("1–9", "Elegir una opción; en las tarjetas, 1 = no lo sabía y 2 = lo sabía")}{key("Espacio", "Mostrar la respuesta de una tarjeta")}{key("← / →", "En un examen, pregunta anterior o siguiente")}{key("F", "En un examen, marcar la pregunta para revisarla antes de entregar")}</ul>
<h3 class="help-sub">Al leer entradas a pantalla completa</h3><ul class="help-keys">{key("← / →", "Entrada anterior o siguiente, en el orden y con los filtros de la lista de la fuente; también al ver preguntas una por una (👁 o su enunciado)")}{key("Esc", "Volver a la lista; si estás editando la entrada, Esc cierra primero el editor")}</ul>
<p class="help-note">Los atajos no actúan mientras escribes en un campo o en una nota.</p>
<h2>Con el ratón</h2><ul class="help-keys">{key("Doble clic", "En una fuente de una gramática: mostrar solo esa fuente")}{key("Doble clic", "En un nivel (N5…N1) de una gramática: mostrar solo ese nivel")}{key("Ver todo", "Mostrar de nuevo todos los niveles y todas las fuentes")}</ul>
<h2>Modo estudio</h2><ul class="help-list"><li>En el <strong>Resumen</strong> marcas la gramática como <em>Estudiada</em> o <em>Repasar luego</em>, y escribes tu resumen; debajo tienes tus notas por entrada, cada una con ↥ para ir a ella, ⧉ para copiarla y Editar.</li><li>Cada <strong>entrada</strong> de una fuente tiene su nota (✎), la misma en todas las gramáticas donde aparece, y cada fuente su marca de <em>Fuente estudiada</em>. El candado 🔓/🔒 bloquea una nota para que no se edite por accidente.</li><li><strong>Mostrar</strong> elige qué entradas ves en las pestañas: las que están en pantalla, las que dejan los filtros, o según tu estudio.</li><li><strong>⤢</strong> abre el modo estudio a pantalla completa, con la entrada a un lado y tu nota al otro.</li><li>En <a href="{root}es/notes/">Notas</a>, <strong>Notas por entrada</strong> reúne todas tus notas (el título abre la entrada a pantalla completa, con la nota debajo) y <strong>Resúmenes y marcas por gramática</strong>, lo demás; ahí <strong>Abrir →</strong> lleva a la gramática con el modo estudio abierto a pantalla completa; Esc o cerrarlo te devuelve a Notas, y la gramática siguiente (Mayús + J) es la siguiente de tu lista de notas.</li></ul>
<h2>Preguntas, bancos y exámenes</h2><ul class="help-list"><li>En una gramática, <strong>? Preguntas</strong> (Q) abre el modo preguntas: crea preguntas de opción múltiple, verdadero o falso, completar huecos, respuesta corta, ordenar, relacionar o tarjetas. Junto a cada ejemplo aparece <strong>＋?</strong> para crear una pregunta con él, y al seleccionar texto de una fuente puedes crear una pregunta con la selección.</li><li>Una pregunta puede asociarse a una <strong>fuente</strong> y, dentro de ella, a una <strong>entrada</strong> concreta (opcional: también puede ser general, de toda la gramática). Las preguntas creadas desde un ejemplo o una selección quedan asociadas a su entrada. En el modo preguntas, cada entrada muestra <strong>◇</strong> con sus preguntas, y en <a href="{root}es/sources/">la lista de entradas de cada fuente</a> puedes verlas, crear otras (＋ Pregunta) y practicarlas.</li><li>Cada pregunta puede llevar <strong>imágenes, audio y vídeo</strong> (🔗 por enlace, también de YouTube), en el enunciado, las opciones, las parejas, la explicación o la pista; y furigana escrito así: <code>{{漢字|かんじ}}</code>. En <strong>⚙ Más opciones</strong> eliges una pista (💡 o H), etiquetas, los puntos que vale en un examen, un tiempo para responderla, el tamaño del texto, si el furigana se ve, se oculta o aparece al pasar el ratón, cuántas veces se puede reproducir el audio (como en el JLPT) y si empieza solo. En respuesta corta y huecos eliges también cómo se comparan las respuestas: normal, flexible o exacta.</li><li><strong>Formatos</strong>: en <strong>Práctica › Formatos</strong> están los del JLPT (lectura y escritura de kanji, contexto, paráfrasis, uso, forma gramatical, <strong>★ ordenar con estrella</strong>, gramática del texto, lectura, información y las cinco tareas de escucha, con su instrucción en japonés) y otros para medios (vídeo con preguntas, escucha y elige, dictado, shadowing, imagen, traducción, conjugación), para el <strong>acento tonal</strong> (tipo de acento de una palabra, su acento o acentos, qué palabras tienen un tipo, número de acento, escucha y elige, pares mínimos) y ejercicios de gramática (encontrar el error, partículas, transformar, lectura, ordenar, respuesta adecuada, keigo, significado). Un formato reúne el tipo de pregunta, una instrucción que se muestra encima y ajustes como reproducciones, tiempo, puntos o barajar. Puedes crear los tuyos, editar, duplicar o eliminar cualquiera (los predeterminados se recuperan). Una pregunta hecha con un formato queda <strong>vinculada</strong>: si cambias el formato, cambian todas sus preguntas; con <strong>Desligar</strong> la pregunta conserva todo y vuelve a ser editable entera. En una opción múltiple, el formato puede <strong>fijar las opciones de respuesta</strong> (por ejemplo, los tipos de acento o 1 · 2 · 3 · 4): todas sus preguntas las tienen y en cada una solo marcas la correcta. El acento tonal se escribe <code>{{はし:2}}</code> (kana y número de acento: 0 平板, 1 頭高…) y se dibuja sobre la palabra. Escribe <code>++palabra++</code> para subrayar.</li><li><strong>📄 Materiales compartidos</strong>: un texto, una imagen, un audio o un vídeo del que dependen varias preguntas, como en la comprensión lectora y auditiva del JLPT. Se crean en <strong>Práctica › Materiales</strong> o desde una pregunta (📄 Material compartido, que también convierte un texto escrito en la pregunta en material y le liga las que tienen el mismo texto). Para cada material eliges cómo se muestra: <strong>con cada pregunta</strong>, <strong>antes de sus preguntas pudiendo volver</strong> (📄 Volver al material) o <strong>solo antes, sin volver</strong>; cuántas veces se puede reproducir su audio o vídeo <strong>en todo el conjunto</strong> (no en cada pregunta) y si empieza solo. Sus preguntas van siempre juntas y en orden, y al exportarlas el material va con ellas. Si una pregunta tiene su propio audio, convive con el del material, cada uno con sus reglas; si los dos empiezan solos, el de la pregunta espera a que termine el del material. Si eliminas un material, sus preguntas conservan el texto, y los bancos que lo incluían conservan sus preguntas.</li><li>Los <strong>bancos</strong> son tuyos: en <a href="{root}es/practice/">Práctica</a> los creas con nombre, descripción y color, y los llenas con <strong>＋ Añadir</strong>: preguntas una a una (en el orden que quieras) o grupos enteros que se mantienen al día solos: otros bancos, un <strong>▣ grupo de bancos</strong>, las preguntas de una gramática, de un formato o de un material compartido, o un <strong>🔎 filtro</strong> que las busca por nivel, etiqueta, tipo, formato, material compartido, gramática, banco, fuente, palabras, cómo te fue (sin responder, fallada la última vez…), tu porcentaje de acierto o el tiempo sin responderlas (p. ej. «N3 con menos del 80 % de acierto»). Un filtro cambia con cada respuesta: si aciertas una pregunta lo bastante, sale sola del banco. Cada pregunta cuenta una vez. Si un grupo gana o pierde preguntas, el banco también; si eliminas un banco, sale de los bancos que lo incluían, y sus preguntas con él salvo que lleguen por otro camino. Con ⊖ sacas una pregunta aunque la traiga un grupo. En la lista del banco, las preguntas aparecen bajo un encabezado con el grupo que las trae (y «también en…» si llegan por más de uno). Una pregunta puede estar en varios bancos, y la lista de bancos tiene buscador, orden y ★ filtros de bancos. Los bancos se pueden reunir en <strong>▣ grupos</strong> (▣ Nuevo grupo): eliges bancos uno a uno y/o filtros de bancos (por nombre, color, tamaño, de qué están hechos o cuándo cambiaron), y los bancos que los cumplen entran y salen solos. Un grupo se practica, se usa en un examen o se incluye en otro banco; si lo eliminas, sus bancos se quedan. Un banco se practica en orden o barajado, y se exporta en JSON (para compartir o importar), CSV o texto para Anki.</li><li>Los <strong>exámenes</strong> toman preguntas de uno o varios bancos o grupos de bancos (y, si quieres, de tus ★ filtros), con reloj y nota para aprobar; puedes guardarlos como plantilla y compartirlos (🔗) con un enlace o un archivo que lleva sus preguntas; quien lo abre puede añadirlo como banco y examen propios. Al terminar una práctica o un examen, <strong>⤴ Compartir o guardar</strong> copia un resumen para pegarlo donde quieras, guarda una imagen PNG o el detalle en Markdown (cada pregunta con tu respuesta y la correcta), o lo envía desde el móvil. Las sesiones no se guardan: cada pregunta recuerda si la acertaste la última vez y la tarjeta de cada plantilla muestra tu último resultado.</li><li><strong>▶ Practicar</strong> (en una gramática, Notas, un banco, un formato o una explicación) te deja escribir cuántas preguntas quieres (o todas) y elegirlas con tus <strong>★ filtros</strong> (por ejemplo «Falladas la última vez» o «Sin responder»); si hay más de las que pides, van primero las falladas, luego las nuevas y luego las de menor acierto, o al azar si lo marcas, y repartidas entre las gramáticas. Para eso se guarda qué respondiste bien o mal en cada pregunta: cada una muestra su <strong>porcentaje de acierto</strong> (pasa el ratón para ver cuántas veces y las últimas respuestas), y las listas se pueden ordenar por menor acierto. Si eliges preguntas a mano, la práctica empieza directamente. Arriba de Práctica, <strong>▶ Practicar</strong> abre esto con todas tus preguntas, y al lado están tus últimos exámenes, para empezarlos con un clic.</li><li><strong>★ Mis filtros</strong>: filtros con nombre que guardas una vez y usas donde encajan; son la forma de filtrar en todo el sitio (la biblioteca, Notas, Todas las preguntas, cada banco, ▶ Practicar y los exámenes), y ya vienen unos <strong>de base</strong> (cada nivel del JLPT, sin estudiar, en progreso, estudiadas, para repasar, con notas o preguntas; para preguntas, cada nivel, sin responder, falladas, por porcentaje de acierto, sin banco y sin gramática; y para bancos, con filtros, con materiales, vacíos y cambiados esta semana), que puedes cambiar, eliminar o recuperar como los formatos. Puedes <strong>marcar varios a la vez</strong>: los que miran lo mismo se suman (N4 + N3: de cualquiera de los dos niveles) y los que miran cosas distintas se cumplen todos (N4 + Estudiadas: de N4 y estudiadas). Hay cuatro clases: de <strong>preguntas</strong> (en Todas las preguntas, ▶ Practicar, los bancos con ＋ Añadir › ★ Uno de mis filtros, y los exámenes), de <strong>gramáticas</strong> (nivel, fuente, tu estudio, con notas o preguntas, palabras; en la biblioteca y en Notas), de <strong>bancos</strong> (en la lista de bancos y en los grupos) y <strong>conjuntos de fuentes</strong> (cuáles se ven y en qué orden; en Orden y visibilidad, en Fuentes y en cada gramática). El menú ★ de cada sitio aplica uno o guarda lo que tienes en pantalla, y todos están en la página <a href="{root}es/filters/">Filtros</a> (arriba, en el menú), donde los creas, cambias, duplicas, eliminas o usas. Un banco que usa uno queda ligado: si cambias el filtro, el banco lo sigue; si lo eliminas, el banco conserva una copia.</li></ul>
<h2>Modo edición</h2><ul class="help-list"><li><strong>✐ Editar</strong> (M) te deja rehacer las fuentes de una gramática a tu manera: cada explicación se abre en un editor con título, nivel, registro, y bloques que puedes mover, añadir (＋) o quitar: texto (negrita, listas, furigana, enlaces), título, cómo se forma, significado, ejemplos con su traducción, lista, tabla, nota, repaso, serie e imagen.</li><li><strong>＋ Repaso</strong> (en un ejemplo, en un elemento de una lista o como bloque) y <strong>Serie</strong> enlazan a otras gramáticas: escribe parte de su nombre y elígela; × la quita. Con <strong>📖</strong> enlazas una palabra del texto.</li><li>Puedes añadir explicaciones tuyas, quitar o reordenar las existentes y crear <strong>fuentes propias</strong>. Todo se guarda solo en este navegador y en esta edición.</li><li>El editor muestra a su lado una <strong>👁 vista previa</strong> que se actualiza mientras escribes (se puede ocultar).</li><li><strong>✎ Encabezado</strong> cambia la descripción bajo el título (la del sitio, tu resumen, la primera explicación de una fuente o un texto tuyo; solo en esa gramática o por defecto en todas) y las formas de <em>También aparece como</em>.</li><li>Una explicación editada lleva una marca azul y un botón para ver el original; en el modo edición puedes restaurarla, recuperar las quitadas o deshacer todos los cambios de la página.</li><li>En <a href="{root}es/sources/#mine">Fuentes</a> puedes <strong>ocultar</strong> una fuente (aparece plegada) o <strong>quitarla</strong> de todas las gramáticas, y gestionar <strong>tus fuentes</strong>: crearlas, renombrarlas, ver dónde las usaste, añadirles explicaciones o eliminarlas.</li><li>En <strong>Fuentes</strong>, cada fuente lista todas sus explicaciones en su orden, con filtros. Al pulsar una se abre <strong>a pantalla completa</strong>, como en su gramática, y ahí mismo la lees, la editas y escribes tu <strong>📝 nota</strong> (la misma del modo estudio); ← → pasan a las demás y <strong>Listado</strong> (o <strong>▤ Ver las entradas completas</strong>, en la lista) las muestra una debajo de otra. También puedes marcarlas como estudiadas y cambiar en qué gramáticas aparecen (añadirlas a otra, moverlas o quitarlas).</li><li><strong>⇅ Orden y visibilidad</strong>: en <a href="{root}es/sources/">Fuentes</a> eliges qué fuentes se ven y en qué orden en todas las gramáticas; en una gramática, el mismo botón (y ocultar o mostrar sus fuentes) vale solo para ella. Esa gramática queda con <em>ajuste propio</em>, que puedes deshacer allí (↺) o convertir en el de todas.</li></ul>
<h2>Tus datos</h2><ul class="help-list"><li>Notas, preguntas, bancos, exámenes, ediciones y ajustes se guardan solo en este navegador (no hay cuenta ni servidor), y se le pide que no los borre por su cuenta. En <a href="{root}es/notes/">Notas</a>, el menú <strong>⇅ Datos</strong> exporta una copia completa (con imágenes) y la importa en otro dispositivo (cada página tiene el suyo, para lo que muestra): sirve de respaldo por si borras los datos del navegador, y para pasar todo a otro navegador. Allí ves la fecha de tu última copia, y el sitio te lo recuerda si hace tiempo que no la haces.</li><li>Si el almacenamiento del navegador se llena, verás un aviso en lugar de perder lo escrito. Las imágenes que ya no usa ninguna nota ni pregunta se borran solas una semana después.</li><li>Sin una elección tuya, el modo claro u oscuro sigue al de tu sistema.</li></ul>
<h2>Personalización</h2><div class="help-personal"></div>
<h2>Ediciones</h2><p class="help-editions">{editions}</p>
<h2>Restablecer</h2><p class="help-note">No borra tus notas ni tus marcas de estudio; para eso está <a href="{root}es/notes/">Notas</a>.</p>
<ul class="help-resets">{reset("library", "Filtros de la biblioteca", "El orden y el filtro elegidos en la biblioteca, en Notas y en las listas de cada fuente")}{reset("entry", "Filtros de las gramáticas", "Fuentes ocultas, su orden, el ajuste propio de cada gramática y niveles elegidos")}{reset("study", "Modo estudio", "Qué fuentes mostrar, ir a la fuente, pantalla completa y panel abierto")}{reset("view", "Vista", "Volver a mostrar la furigana y seguir el tema del sistema")}{reset("practice", "Práctica", "Último tipo de pregunta, formulario de examen y paneles abiertos (no borra preguntas, bancos ni exámenes)")}{reset("all", "Todo lo anterior", "Dejar la página como recién abierta")}</ul>
<p class="help-status" aria-live="polite"></p>
<h2>Borrar tus datos</h2><p class="help-note">Esto sí borra lo tuyo de este navegador y no se puede deshacer. Antes de borrar te ofrece exportar una copia completa, que luego puedes volver a importar en <a href="{root}es/notes/">Notas</a>.</p>
<ul class="help-resets help-wipes">{wipe("notes", "Notas y marcas", "Resúmenes, notas por entrada y marcas de estudiada, en progreso y repasar")}{wipe("questions", "Preguntas y bancos", "Todas tus preguntas, tus bancos y qué preguntas acertaste o fallaste")}{wipe("exams", "Exámenes", "Plantillas de examen, su último resultado y el examen en curso")}{wipe("edits", "Ediciones", "Tus cambios en las explicaciones, en las tres ediciones")}{wipe("files", "Archivos guardados", "Imágenes, audio y vídeo subidos antes al navegador; donde se usen se verá «no encontrada»")}{wipe("all", "Todo", "Todo lo anterior y todas las preferencias: el sitio queda como la primera vez")}</ul>
<p class="help-status help-wipe-status" aria-live="polite"></p>'''
    else:
        body = f'''<p class="help-lead">Everything the site remembers is kept in this browser. Here are the shortcuts and how to start over.</p>
<h2>Keyboard</h2><ul class="help-keys">{key("L", switch)}{key("E", "Open or close study mode on a grammar point")}{key("Q", "Open or close questions mode on a grammar point")}{key("M", "Enter or leave edit mode on a grammar point")}{key("J / K", "Next or previous source of a grammar point; in the library, next or previous card")}{key("Shift + J / K", "Next or previous grammar point of the list you came from: your search, the library with its filters or your notes (the end of the page shows which, and where you are in it)")}{key("Ctrl + K", "Search everything from any page: grammar points, your notes, banks, questions and sections (also ⌕ at the top)")}{key("/", "Go to the library search")}{key("Esc", "Leave full-screen study mode, close a mode or a dialog")}{key("D", "Turn dark mode on or off (also ☾ at the top)")}{key("?", "Open this page")}</ul>
<h3 class="help-sub">While answering questions</h3><ul class="help-keys">{key("Enter", "Check the answer or go to the next question")}{key("1–9", "Choose an option; on flashcards 1 = I did not know, 2 = I knew it")}{key("Space", "Show the answer of a flashcard")}{key("← / →", "In an exam, previous or next question")}{key("F", "In an exam, flag the question to check it before handing in")}</ul>
<h3 class="help-sub">Reading entries full screen</h3><ul class="help-keys">{key("← / →", "Previous or next entry, in the order and with the filters of the source's list; also when looking through questions one by one (👁 or their prompt)")}{key("Esc", "Back to the list; if you are editing the entry, Esc closes the editor first")}</ul>
<p class="help-note">Shortcuts do nothing while you type in a field or a note.</p>
<h2>Mouse</h2><ul class="help-keys">{key("Double-click", "On a source in a grammar point: show only that source")}{key("Double-click", "On a level (N5…N1) in a grammar point: show only that level")}{key("Show all", "Show every level and every source again")}</ul>
<h2>Study mode</h2><ul class="help-list"><li>In the <strong>Summary</strong> you mark the grammar point <em>Studied</em> or <em>Review later</em>, and write your summary; below it are your notes by entry, each with ↥ to go to it, ⧉ to copy it and Edit.</li><li>Each <strong>entry</strong> of a source has its note (✎), the same on every grammar point where it appears, and each source its <em>Source studied</em> mark. The padlock 🔓/🔒 locks a note so it is not edited by accident.</li><li><strong>Show</strong> picks the entries listed in the tabs: those on screen, those the filters leave, or by your study.</li><li><strong>⤢</strong> opens study mode full screen, with the source on one side and your note on the other.</li><li>In <a href="{root}{edition_prefix(english=english, spanish=spanish)}notes/">Notes</a>, <strong>Notes by entry</strong> gathers all your notes (the title opens the entry full screen, with the note below it) and <strong>Summaries and marks by grammar point</strong> the rest; there <strong>Open →</strong> takes you to the grammar point with study mode open full screen; Esc or closing it brings you back to Notes, and the next grammar point (Shift + J) is the next one of your list of notes.</li></ul>
<h2>Questions, banks and exams</h2><ul class="help-list"><li>On a grammar point, <strong>? Questions</strong> (Q) opens questions mode: multiple choice, true or false, fill in the blanks, short answer, put in order, match pairs and flashcards. Each example gets a <strong>＋?</strong> button to make a question from it, and selected source text can become a question too.</li><li>A question can be tied to a <strong>source</strong> and, inside it, to one <strong>entry</strong> (optional: it can also be general, about the whole grammar point). Questions made from an example or a selection are tied to its entry. In questions mode each entry shows <strong>◇</strong> with its questions, and in <a href="{root}sources/">each source’s list of entries</a> you can see them, write more (＋ Question) and practise them.</li><li>Each question can hold <strong>pictures, audio and video</strong> (🔗 by link, YouTube too), in the prompt, the options, the pairs, the explanation or the hint; and furigana written as <code>{{漢字|かんじ}}</code>. Under <strong>⚙ More options</strong> you choose a hint (💡 or H), tags, the points it is worth in an exam, a time to answer it, the text size, whether furigana shows, hides or appears on hover, how many times its audio can be played (as in the JLPT) and whether it starts on its own. Short answers and blanks also let you choose how answers are compared: normal, lenient or exact.</li><li><strong>Formats</strong>: <strong>Practice › Formats</strong> has the JLPT ones (kanji reading and writing, context, paraphrase, usage, grammar form, <strong>★ star ordering</strong>, text grammar, reading, information and the five listening tasks, with their Japanese instruction) and others for media (video with questions, listen and choose, dictation, shadowing, picture, translation, conjugation), for <strong>pitch accent</strong> (a word’s accent type, its accent or accents, which words have a type, accent number, listen and choose, minimal pairs) and grammar drills (find the mistake, particles, transform, reading, put in order, the right reply, keigo, meaning). A format gathers the question type, an instruction shown above it and settings such as plays, time, points or shuffling. You can make your own, and edit, duplicate or delete any (the ready-made ones can be brought back). A question made with a format stays <strong>linked</strong>: change the format and all its questions change; <strong>Unlink</strong> keeps everything and makes the question fully editable again. In multiple choice, a format can <strong>fix the answer options</strong> (say, the accent types or 1 · 2 · 3 · 4): all its questions have them, and in each one you only mark the right one. Pitch accent is written <code>{{はし:2}}</code> (kana and accent number: 0 heiban, 1 atamadaka…) and drawn over the word. Write <code>++word++</code> to underline.</li><li><strong>📄 Shared materials</strong>: a text, picture, audio or video several questions depend on, as in JLPT reading and listening. Make them in <strong>Practice › Materials</strong> or from a question (📄 Shared material, which also turns a text written in the question into a material and links the questions with the same text). For each material you choose how it shows: <strong>with each question</strong>, <strong>before its questions, with a way back</strong> (📄 Back to the material) or <strong>only before them</strong>; how many times its audio or video can play <strong>in the whole set</strong> (not per question) and whether it starts on its own. Its questions always go together and in order, and the material goes with them when exported. If a question has audio of its own, it lives alongside the material’s, each with its own rules; when both start on their own, the question’s waits for the material’s to end. Deleting a material leaves its text in its questions, and the banks that included it keep its questions.</li><li><strong>Banks</strong> are yours: on <a href="{root}{edition_prefix(english=english, spanish=spanish)}practice/">Practice</a> you create them with a name, a description and a colour, and fill them with <strong>＋ Add</strong>: questions one by one (in the order you like) or whole groups that keep up to date by themselves: other banks, a <strong>▣ group of banks</strong>, or the questions of a grammar point, a format or a shared material, or a <strong>🔎 filter</strong> that finds them by level, tag, type, format, shared material, grammar point, bank, source, words, how you did (never answered, missed last time…), your success rate or how long since you answered them (say “N3 under 80 % right”). A filter changes with every answer: get a question right often enough and it leaves the bank by itself. Each question counts once. When a group gains or loses questions, so does the bank; deleting a bank takes it out of the banks that included it, and its questions with it unless they come another way. ⊖ takes a question out even if a group brings it. In a bank’s list, questions show under a heading with the group that brings them (and “also in…” when more than one does). A question can be in several banks, and the list of banks can be searched, sorted and narrowed with ★ bank filters. Banks can be gathered in <strong>▣ groups</strong> (▣ New group): you choose banks one by one and/or bank filters (by name, colour, size, what they are made of or when they changed), and the banks that pass them come and go by themselves. A group can be practised, used in an exam or included in another bank; deleting it leaves its banks alone. A bank is practised in order or shuffled, and exports as JSON (to share or import), CSV or text for Anki.</li><li><strong>Exams</strong> draw questions from one or several banks or groups of banks (and, if you like, through your ★ filters), with a clock and a pass mark; you can keep them as templates and share them (🔗) as a link or a file that carries their questions; whoever opens it can add it as their own bank and exam. When a practice or an exam ends, <strong>⤴ Share or save</strong> copies a summary to paste anywhere, saves a PNG picture or the detail in Markdown (each question with your answer and the right one), or sends it from your phone. Sessions are not kept: each question remembers whether you got it right last time, and each template’s card shows your last result.</li><li><strong>▶ Practise</strong> (on a grammar point, Notes, a bank, a format or an explanation) lets you type how many questions you want (or all of them) and pick them with your <strong>★ filters</strong> (say “Missed last time” or “Never answered”); when there are more than you ask for, missed ones come first, then new ones, then the lowest success rate, or at random if you tick it, spread over the grammar points. For that, whether you got each question right or wrong is kept: each one shows its <strong>success rate</strong> (hover it to see how many times and your last answers), and lists can be sorted by lowest success. If you pick questions by hand, the practice starts at once. At the top of Practice, <strong>▶ Practise</strong> opens this with all your questions, and next to it are your latest exams, to start them in one click.</li><li><strong>★ My filters</strong>: named filters you save once and use wherever they fit; they are how you filter all over the site (the library, Notes, All questions, each bank, ▶ Practise and exams), and some come <strong>ready-made</strong> (each JLPT level, not studied, in progress, studied, review later, with notes or questions; for questions, each level, never answered, missed, by success rate, not in any bank and without grammar; and for banks, with filters, with materials, empty and changed this week), which you can change, delete or bring back like the formats. You can <strong>tick several at once</strong>: those about the same thing add up (N4 + N3: either level) and those about different things must all hold (N4 + Studied: N4 and studied). There are four kinds: <strong>question</strong> filters (in All questions, ▶ Practise, banks with ＋ Add › ★ One of my filters, and exams), <strong>grammar</strong> filters (level, source, your study, with notes or questions, words; in the library and Notes), <strong>bank</strong> filters (in the list of banks and in groups) and <strong>source sets</strong> (which sources show and in what order; in Order and visibility, on Sources and on each grammar point). Each place’s ★ menu applies one or saves what you have on screen, and all of them are on the <a href="{root}{edition_prefix(english=english, spanish=spanish)}filters/">Filters</a> page (in the menu at the top), where you make, change, duplicate, delete or use them. A bank that uses one stays linked: change the filter and the bank follows; delete it and the bank keeps a copy.</li></ul>
<h2>Edit mode</h2><ul class="help-list"><li><strong>✐ Edit</strong> (M) lets you rework a grammar point's sources your way: each explanation opens in an editor with its title, level, register and blocks that you can move, add (＋) or remove: text (bold, lists, furigana, links), heading, how it is formed, meaning, examples with their translation, list, table, note, see also, series and picture.</li><li><strong>＋ See also</strong> (in an example, in an item of a list or as a block) and <strong>Series</strong> link to other grammar points: type part of a name and choose it; × removes it. <strong>📖</strong> links a word of the text.</li><li>You can add explanations of your own, remove or reorder the existing ones and create <strong>sources of your own</strong>. Everything stays in this browser and this edition.</li><li>The editor shows a <strong>👁 preview</strong> beside it that follows what you write (it can be hidden).</li><li><strong>✎ Heading</strong> changes the description under the title (the site's, your summary, the first explanation of a source or a text of yours; on that grammar point only or by default on all) and the <em>Also found as</em> forms.</li><li>An edited explanation has a blue mark and a button to see the original; in edit mode you can restore it, bring back removed ones or undo every change on the page.</li><li>In <a href="{root}{edition_prefix(english=english, spanish=spanish)}sources/#mine">Sources</a> you can <strong>hide</strong> a source (it starts folded) or <strong>take it away</strong> from every grammar point, and manage <strong>your sources</strong>: create, rename, see where you used them, add explanations or delete them.</li><li>In <strong>Sources</strong>, each source lists all its explanations in its order, with filters. From there you can open them, mark them studied, see or write your <strong>📝 note</strong> on each one (the same as in study mode), edit them, and change which grammar points they appear on (add them to another, move them or take them out).</li><li><strong>⇅ Order and visibility</strong>: in <a href="{root}{edition_prefix(english=english, spanish=spanish)}sources/">Sources</a> you choose which sources show, and in what order, on every grammar point; on a grammar point, the same button (and hiding or showing its sources) is for that one only. It then has its <em>own setup</em>, which you can undo there (↺) or make the default for all.</li></ul>
<h2>Your data</h2><ul class="help-list"><li>Notes, questions, banks, exams, edits and settings are kept only in this browser (there is no account or server), and the browser is asked not to clear them on its own. On <a href="{root}{edition_prefix(english=english, spanish=spanish)}notes/">Notes</a>, the <strong>⇅ Data</strong> menu exports a full copy (pictures included) and imports it on another device (every page has its own, for what it shows): a backup in case the browser's data is cleared, and the way to move everything to another browser. It shows the date of your last copy, and the site reminds you when it is old.</li><li>If the browser's storage fills up you get a warning instead of losing what you wrote. Pictures no note or question uses any more are deleted a week later.</li><li>Until you choose, light or dark mode follows your system.</li></ul>
<h2>Personalisation</h2><div class="help-personal"></div>
<h2>Editions</h2><p class="help-editions">{editions}</p>
<h2>Reset</h2><p class="help-note">Your notes and study marks are kept; <a href="{root}{edition_prefix(english=english, spanish=spanish)}notes/">Notes</a> manages those.</p>
<ul class="help-resets">{reset("library", "Library filters", "The order and the filter chosen in the library, in Notes and in each source's list")}{reset("entry", "Grammar page filters", "Hidden sources, their order, each grammar point's own setup and chosen levels")}{reset("study", "Study mode", "Which sources to show, go to the source, full screen and open panel")}{reset("view", "View", "Show furigana again and follow the system's theme")}{reset("practice", "Practice", "Last question type, the exam form and open panels (questions, banks and exams are kept)")}{reset("all", "All of the above", "Leave the site as if freshly opened")}</ul>
<p class="help-status" aria-live="polite"></p>
<h2>Delete your data</h2><p class="help-note">This does delete what is yours in this browser, and cannot be undone. Before deleting you are offered a full copy to export, which you can import again in <a href="{root}{edition_prefix(english=english, spanish=spanish)}notes/">Notes</a>.</p>
<ul class="help-resets help-wipes">{wipe("notes", "Notes and marks", "Summaries, notes by entry and the studied, in progress and review marks")}{wipe("questions", "Questions and banks", "All your questions, your banks and which ones you got right or wrong")}{wipe("exams", "Exams", "Exam templates, their last result and the exam in progress")}{wipe("edits", "Edits", "Your changes to the explanations, in all three editions")}{wipe("files", "Stored files", "Pictures, audio and video uploaded to the browser before; where they are used they will show as not found")}{wipe("all", "Everything", "All of the above and every preference: the site is as on the first visit")}</ul>
<p class="help-status help-wipe-status" aria-live="polite"></p>'''
    # A table of contents: every <h2> gets an id and a link at the top.
    heads = re.findall(r'<h2>(.*?)</h2>', body)
    slug = lambda text: re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode().lower()).strip('-')  # noqa: E731
    for head in heads:
        body = body.replace(f'<h2>{head}</h2>', f'<h2 id="{slug(head)}">{head}</h2>', 1)
    toc = '<nav class="help-toc" aria-label="' + t("Contents") + '">' + ''.join(f'<a href="#{slug(head)}">{head}</a>' for head in heads) + '</nav>'
    body = (f'<section class="help-page wrap" id="help">'
            f'<h1>{t("Shortcuts and settings")}</h1>{body.replace("</p>", "</p>" + toc, 1)}</section>')
    alternate = root + ("help/" if spanish or english else "en/help/")
    return shell(t("Shortcuts and settings"), body, root=root, path=path, english=english, alternate=alternate,
                 spanish=spanish, spanish_page=root + "es/help/" if spanish_page and not spanish else None)


def build_site(corpus: dict, output: pathlib.Path, *, translations: dict | None = None,
               illustrations: dict | None = None, illustrations_dir: pathlib.Path | None = None,
               spanish: dict | None = None, spanish_partial: bool = False) -> dict:
    """Write every edition. `illustrations` is a verified catalog whose files are in `illustrations_dir`;
    articles show each picture's `website` rendition. `spanish` is the reviewed Spanish
    translation cache (`bugd.spanish`); with it the Spanish edition is written under `es/`.
    `spanish_partial` lets texts not translated yet keep their English (a preview)."""
    if not corpus.get("entries"):
        raise ValueError("Refusing to publish an empty grammar library")
    output.mkdir(parents=True, exist_ok=True)
    shutil.copytree(ASSETS_DIR, output / "assets", dirs_exist_ok=True)
    figures = (illustrations or {}).get("images", {})
    for item in figures.values():
        target = output / ILLUSTRATIONS_DIR / item["website"]["file"]
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(illustrations_dir / item["website"]["file"], target)
    labels = corpus.get("sourceLabels", {})
    # What only Maggie Sensei says is shown where that source is: on this computer.
    written = synthesis.entries(local="maggie_sensei" in WEBSITE_ONLY) if spanish is not None else {}
    synthesis.refile(layouts(), written)
    # A word that the sources had under another grammar point gets its own (時に, "by the way", out of ときに).
    named = {entry["expression"] for entry in corpus["entries"]}
    source_layout.NEW_GRAMMAR += tuple(name for name in written if name not in named and name not in source_layout.NEW_GRAMMAR)
    original = grouped_entries(one_card_per_lesson(corpus))
    ninjal_entries.file_entries(original, merge_grammar(original, main_entries(original)))
    editions = [(False, False, corpus)]
    if translations is not None:
        editions.append((True, False, english_corpus(corpus, translations)))
    spanish_missing = None
    if spanish is not None:
        from .spanish import spanish_corpus
        translated = spanish_corpus(corpus, spanish, partial=spanish_partial)
        spanish_missing = translated["spanishMissing"]
        editions.append((False, True, translated))
    has_spanish = spanish is not None
    pages = []
    entry_count = 0
    listed: dict[bool, dict[str, int]] = {}
    for english, in_spanish, edition in editions:
        # A source that only the website has is in the original and Spanish editions.
        shown = {source: label for source, label in labels.items() if not english or source not in WEBSITE_ONLY}
        groups = grouped_entries(one_card_per_lesson(edition, spanish=in_spanish, english=english))
        firsts = main_entries(groups)
        keep_own_explanations(groups, merge_grammar(dict(groups), firsts))
        main_of = merge_grammar(groups, firsts)
        ninjal_entries.file_entries(groups, main_of)
        if not english:
            missing = synthesis.attach(groups, main_of, written)
        spellings = defaultdict(list)
        for expression, main in main_of.items():
            if main != expression:
                spellings[main].append(expression)
        records = [search_record(entry, english=english, spellings=spellings[expression], spanish=in_spanish)
                   for expression, entry in groups.items() if main_of[expression] == expression and not entry.get("ownTitle")]
        records.sort(key=lambda r: (-len(r['sources']), r['expression']))
        entry_count = len(records)
        prefix = edition_prefix(english=english, spanish=in_spanish)
        base = output / prefix
        base.mkdir(parents=True, exist_ok=True)
        (base / "search.json").write_text(json.dumps(records, ensure_ascii=False, separators=(",", ":")))
        example_count = sum(sum(not ex.get("ai_generated") for ex in p.get("examples", []))
                            for entry in edition["entries"] for p in entry["contributions"])
        example_count += sum(len(block.get("examples", ())) for key, layout in layouts().items()
                             if key.split(":", 1)[0] in WEBSITE_ONLY.keys() & shown.keys() for block in layout["source"]["blocks"])
        if in_spanish:
            translators = "Claude (Sonnet 5.5, Haiku 5.5 y Opus 5.5)"
            (base / "index.html").write_text(spanish_homepage(records, shown, example_count, translators=translators))
            (base / "about").mkdir(exist_ok=True)
            (base / "about" / "index.html").write_text(spanish_homepage(records, shown, example_count,
                                                                        translators=translators, about=True))
        else:
            translators = credit(edition.get("translationModels", ())) if english else ""
            (base / "index.html").write_text(homepage(records, shown, example_count, english=english,
                                                      translators=translators,
                                                      spanish_page=("../" if english else "") + "es/" if has_spanish else None))
            (base / "about").mkdir(exist_ok=True)
            (base / "about" / "index.html").write_text(homepage(records, shown, example_count, english=english,
                                                                translators=translators, about=True,
                                                                spanish_page="es/" if has_spanish else None))
        (base / "notes").mkdir(exist_ok=True)
        (base / "notes" / "index.html").write_text(notes_page(root="../" * (prefix.count("/") + 1),
                                                              english=english, spanish=in_spanish,
                                                              spanish_page=has_spanish))
        (base / "practice").mkdir(exist_ok=True)
        (base / "practice" / "index.html").write_text(practice_page(root="../" * (prefix.count("/") + 1),
                                                                    english=english, spanish=in_spanish,
                                                                    spanish_page=has_spanish))
        (base / "filters").mkdir(exist_ok=True)
        (base / "filters" / "index.html").write_text(filters_page(root="../" * (prefix.count("/") + 1),
                                                                  english=english, spanish=in_spanish,
                                                                  spanish_page=has_spanish))
        (base / "help").mkdir(exist_ok=True)
        (base / "help" / "index.html").write_text(help_page(root="../" * (prefix.count("/") + 1),
                                                            english=english, spanish=in_spanish,
                                                            spanish_page=has_spanish))
        pages += [prefix, prefix + "about/"]
        for expression, entry in groups.items():
            path = grammar_path(expression, english=english, spanish=in_spanish)
            directory = output / path
            directory.mkdir(parents=True, exist_ok=True)
            (directory / "index.html").write_text(point_page(entry, labels, original[expression], english=english,
                                                             figures=figures, translators=translators,
                                                             main=main_of[expression], spanish=in_spanish,
                                                             spanish_page=has_spanish))
            if main_of[expression] == expression:
                pages.append(path)
        if not english:
            # Each source's explanations, in its order (the original and Spanish editions).
            entries = source_entries(groups, main_of, labels)
            listed[in_spanish] = {source: len(rows) for source, rows in entries.items()}
            for source, rows in entries.items():
                page_path = f"{prefix}sources/{source}/"
                (output / page_path).mkdir(parents=True, exist_ok=True)
                (output / page_path / "index.html").write_text(source_page(
                    source, labels.get(source, source), rows, spanish=in_spanish,
                    root="../" * (page_path.count("/")), path=page_path))
                pages.append(page_path)
            for old, source in SAME_BOOK.items():   # the list of the edition no longer shown keeps its address
                if source in entries:
                    (output / f"{prefix}sources/{old}").mkdir(parents=True, exist_ok=True)
                    (output / f"{prefix}sources/{old}" / "index.html").write_text(
                        f'<!doctype html><meta charset="utf-8"><title>{escape(labels[source])}</title><link rel="canonical" href="../{source}/">'
                        f'<meta http-equiv="refresh" content="0; url=../{source}/"><a href="../{source}/">{escape(labels[source])}</a>')
    def source_card(source: str, label: str, spanish: bool) -> str:
        count = listed.get(spanish, {}).get(source, 0)
        text = (f'{count:,} explicaciones · ver todas →' if spanish else f'{count:,} explanations · see them all →')
        inner = f'<h2>{escape(label)}</h2><p>{text if count else ""}</p>'
        return (f'<li data-source="{escape(source)}"><a href="{source}/">{inner}</a></li>' if count
                else f'<li data-source="{escape(source)}">{inner}</li>')
    sources = ''.join(source_card(source, label, False) for source, label in sorted(labels.items()))
    (output / "sources").mkdir(exist_ok=True)
    (output / "sources" / "index.html").write_text(shell('Sources', f'<section class="sources-page wrap"><h1>Sources</h1><p>Every explanation and example keeps the source it came from. Different sources may describe different senses or assign different JLPT levels; those distinctions remain visible.</p><ul class="sources-list">{sources}</ul></section>', root='../', path='sources/', english=False, alternate='../en/',
                                                         spanish_page='../es/sources/' if has_spanish else None))
    if has_spanish:
        fuentes = ''.join(source_card(source, label, True) for source, label in sorted(labels.items()))
        (output / "es" / "sources").mkdir(parents=True, exist_ok=True)
        (output / "es" / "sources" / "index.html").write_text(shell('Fuentes', f'<section class="sources-page wrap"><h1>Fuentes</h1><p>Cada explicación y cada ejemplo conservan su fuente: si dos fuentes difieren en el sentido o en el nivel del JLPT, se ve. El inglés de las fuentes está traducido al español; lo escrito en japonés sigue en japonés.</p><ul class="sources-list">{fuentes}</ul></section>', root='../../', path='es/sources/', english=False, spanish=True, alternate='../../sources/'))
        pages.append('es/sources/')
    # GitHub Pages serves 404.html at any depth, so its links start from the site's own path.
    base = urlsplit(SITE_URL).path.rstrip('/') + '/'
    (output / '404.html').write_text(shell('Page not found', f'<section class="sources-page wrap"><h1>Page not found</h1><p>This page could not be found. / No se encontró esta página.</p><a class="primary" href="{base}#library">Go to the library →</a> <a class="text-link" href="{base}es/#library">Ir a la biblioteca en español →</a></section>', root=base, path='404.html', english=False, alternate=f'{base}en/'))
    listed_pages = [path for path in [*pages, 'sources/'] if ENGLISH_LISTED or not path.startswith('en/')]
    sitemap = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ''.join(f'<url><loc>{SITE_URL}/{path}</loc></url>' for path in listed_pages) + '</urlset>'
    (output / 'sitemap.xml').write_text(sitemap)
    (output / 'robots.txt').write_text(f'User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n')
    (output / '.nojekyll').touch()
    return {'synthesis': len(written), 'synthesisWithoutEntry': ' '.join(missing), 'grammarForms': len(original), 'grammarEntries': entry_count, 'editions': len(editions),
            'pages': len(pages), 'sources': len(labels),
            'illustrations': len(figures), 'spanishUntranslated': spanish_missing}
