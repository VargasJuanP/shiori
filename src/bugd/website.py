"""Static, searchable grammar library, generated from the complete corpus.

Pages read GrammarPoint fields directly, never the popup's bounded renderer.
All source senses and examples are rendered; unsafe source markup is converted
through the same allowlisted rich-text converter used by the dictionary.
"""

from __future__ import annotations

from collections import defaultdict
import html
import hashlib
import json
import pathlib
import re
import shutil
from urllib.parse import urlsplit

from .english import MONOLINGUAL_SOURCES, credit, english_corpus, translation_models
from .repeats import fold
from .illustrations import (
    DIRECTORY as ILLUSTRATIONS_DIR, figure_caption, figure_groups, is_illustration_only,
)
from .richtext import html_to_content
from .site_links import SITE_URL, edition_prefix, grammar_path, grammar_slug
from .spanish import credit as spanish_credit

REPO_URL = "https://github.com/VargasJuanP/bees-diccionario-gramatica-es"

#: The Spanish edition's interface. Keys are the English interface text, so the
#: original and English editions render exactly as before.
SPANISH_UI = {
    "Meaning": "Significado", "How to use it": "Cómo se usa", "Nuance": "Matiz",
    "Explanation": "Explicación", "Notes": "Notas", "Nuance · 日本語": "Matiz · 日本語",
    "Explanation · 日本語": "Explicación · 日本語",
    "Used mainly in written language": "Se usa sobre todo en la lengua escrita",
    "Used mainly in spoken language": "Se usa sobre todo en la lengua hablada",
    "Explained in pictures by 絵でわかる日本語.": "Explicado con ilustraciones por 絵でわかる日本語.",
    "Explore the source explanations for this grammar point.": "Explora las explicaciones de las fuentes sobre este punto gramatical.",
    "Explore Japanese grammar with all explanations in one place.": "Explora la gramática japonesa con todas las explicaciones en un solo lugar.",
    "Skip to content": "Saltar al contenido", "grammar dictionary": "diccionario de gramática",
    "Main navigation": "Navegación principal", "The library": "La biblioteca", "Our sources": "Nuestras fuentes",
    "Original sources": "Fuentes originales", "English edition": "Edición en inglés",
    "Edición en español": "Edición en español", "Get the dictionary": "Obtén el diccionario",
    "made for the curious": "hecho para curiosos",
    "A little more understanding, one grammar point at a time.": "Un poco más de comprensión, un punto gramatical a la vez.",
    "GitHub ↗": "GitHub ↗",
    "Explanations belong to their credited sources.": "Las explicaciones pertenecen a las fuentes citadas.",
    "Also": "También", "source": "fuente", "sources": "fuentes", "Read explanations": "Leer explicaciones",
    "In context": "En contexto", "examples": "ejemplos",
    "Read that entry ↗": "Ver esa entrada ↗", "Illustration from": "Ilustración de",
    "← Back to the library": "← Volver a la biblioteca", "A CLOSER LOOK": "UNA MIRADA DE CERCA",
    "source perspectives": "perspectivas de las fuentes", "source perspective": "perspectiva de la fuente", "Also found as": "También aparece como",
    "IN THIS ENTRY": "EN ESTA ENTRADA",
    "One grammar point, different perspectives. Each explanation keeps its own source.":
        "Un punto gramatical, distintas perspectivas. Cada explicación conserva su fuente.",
    "Hide furigana": "Ocultar furigana", "Usage": "Uso", "Read this IMABI lesson ↗": "Leer esta lección de IMABI ↗",
    "Read this source entry ↗": "Ver esta entrada en la fuente ↗", "Visit source ↗": "Visitar la fuente ↗",
    "This source lists the form without an explanation.": "Esta fuente registra la forma sin explicación.",
    "Read the original source text": "Leer el texto original de la fuente",
    "About": "Acerca de",
    "Show or hide this source": "Mostrar u ocultar esta fuente", "Show only": "Mostrar solo",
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
        if entry.get("spanishTitle"):
            group.setdefault("spanishTitle", entry["spanishTitle"])
    # A dictionary alias should open the full explanation in one click, too.
    # Expand its already-resolved targets while keeping the requested spelling
    # as the page heading and address. The source corpus stays untouched.
    def resolve(expression: str, seen: frozenset[str]) -> dict:
        group = groups[expression]
        points = group["contributions"]
        expanded, variants, identities, targets = [], list(group["variants"]), set(), []
        has_alias = False
        for point in points:
            target = point.get("provenance", {}).get("aliasOf")
            if target and target in groups and target not in seen | {expression}:
                resolved = resolve(target, seen | {expression})
                candidates = resolved["contributions"]
                variants.extend([target, *resolved["variants"]])
                targets.append(target)
                has_alias = True
            else:
                candidates = [point]
            for candidate in candidates:
                identity = (candidate["source"], candidate.get("row_uid") or json.dumps(candidate, sort_keys=True))
                if identity not in identities:
                    expanded.append(candidate)
                    identities.add(identity)
        alias = has_alias and all(p.get("provenance", {}).get("aliasOf") for p in points)
        return dict(group, alias=alias, aliasOf=targets if alias else [],
                    contributions=expanded, variants=list(dict.fromkeys(variants)))
    return {expression: resolve(expression, frozenset()) for expression in groups}


def main_entries(groups: dict[str, dict]) -> dict[str, str]:
    """Map every lookup form to the library entry that lists it.

    A form whose every contribution only points at another form (`に限り` ->
    `にかぎり`) is a spelling of that entry, not an entry of its own. Its page
    stays at its published address, but the library lists it once, under the
    form whose explanations it shows. Chains are followed to the first form
    with explanations of its own; a form that never reaches one is its own entry.
    """
    def main(expression: str) -> str:
        seen = {expression}
        current = expression
        while groups[current].get("alias"):
            target = next((t for t in groups[current]["aliasOf"] if t in groups and t not in seen), None)
            if target is None:
                return expression
            seen.add(target)
            current = target
        return current
    return {expression: main(expression) for expression in groups}


GRAMMAR_MERGES = pathlib.Path(__file__).with_name("grammar_merges.json")


def merge_grammar(groups: dict[str, dict], main_of: dict[str, str],
                  merges: list[list[str]] | None = None) -> dict[str, str]:
    """Join library entries that are one grammar point (`とたん`, `途端に`, `たとたん`...).

    `merges` (default: the reviewed list in grammar_merges.json) names forms that are
    the same grammar. Of each group, the entry with the most sources (then the shortest
    form) becomes the main one: its page gains every other form's explanations, and the
    library lists it once with the other forms as spellings. Every form keeps its own
    page at its published address. Returns the updated `main_of`; `groups` is updated.
    """
    if merges is None:
        merges = json.loads(GRAMMAR_MERGES.read_text(encoding="utf-8"))["groups"]
    main_of = dict(main_of)
    for members in merges:
        mains = list(dict.fromkeys(main_of[form] for form in members if form in groups))
        if len(mains) < 2:
            continue
        main = min(mains, key=lambda form: (-len({p["source"] for p in groups[form]["contributions"]}),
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
    title = entry.get("spanishTitle") if spanish else None
    if title:
        terms.append(title)
    return {"expression": entry["expression"], **({"title": title} if title else {}),
            "forms": forms, "summary": summary(entry, spanish=spanish),
            "levels": levels, "sources": sources, "reading": " · ".join(readings), "terms": " ".join(terms),
            "path": grammar_path(entry["expression"], english=english, spanish=spanish)}


BEE = '<svg class="bee" viewBox="0 0 40 40" aria-hidden="true"><path d="M17 14c-9-14-17 0-6 6M23 14c9-14 17 0 6 6" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="20" cy="24" rx="10" ry="11" fill="currentColor"/><path d="M12 20h16M11 26h18" stroke="var(--paper)" stroke-width="3"/><path d="M16 13l-3-5m11 5 3-5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'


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
    spanish_link = (f'<a class="edition-link" href="{spanish_page}" hreflang="es">Edición en español <span aria-hidden="true">↗</span></a>'
                    if spanish_page and not spanish else '')
    # No model names on the site: the translation credits live in the README (user's choice).
    credit = ('Traducción al español; el japonés original siempre a mano.' if spanish
              else 'English translations; originals included for reference.' if english
              else 'Original source text, brought together with care.')
    return f'''<!doctype html>
<html lang="{'es' if spanish else 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} · Bee’s Grammar</title><meta name="description" content="{escape(description)}">
<meta name="theme-color" content="#f7f5ef"><link rel="canonical" href="{SITE_URL}/{canonical or path}">
<meta property="og:title" content="{escape(title)} · Bee’s Grammar"><meta property="og:description" content="{escape(description)}">
<link rel="icon" href="{root}assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="{asset(root, 'site.css')}">
<script src="{asset(root, 'site.js')}" defer></script></head>
<body data-root="{root}" data-english="{'true' if english else 'false'}"{' data-edition="es"' if spanish else ''}><a class="skip" href="#main">{t('Skip to content')}</a>
<header class="site-header"><div class="header-inner"><a class="brand" href="{home}">{BEE}<span>bee’s<span class="brand-sub">{t('grammar dictionary')}</span></span></a>
<nav aria-label="{t('Main navigation')}"><a href="{home}#library">{t('The library')}</a><a class="sources-nav" href="{home if spanish else root}sources/">{t('Our sources')}</a>
{edition_link}{spanish_link}
<a href="{home}about/">{t('About')}</a>
<a class="download-nav" href="{home}about/#download">{t('Get the dictionary')} <span aria-hidden="true">↓</span></a></nav></div></header>
<main id="main">{body}</main>
<footer class="site-footer"><div class="footer-inner"><a class="brand" href="{home}">{BEE}<span>bee’s<span class="brand-sub">{t('made for the curious')}</span></span></a>
<p>{t('A little more understanding, one grammar point at a time.')}</p><a href="{REPO_URL}">{t('GitHub ↗')}</a></div>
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
    hero = f'''<section class="hero wrap"><div class="hero-copy"><div class="eyebrow"><span class="small-dot"></span> UNA GUÍA DE CAMPO DEL JAPONÉS</div>
<h2>Gramática,<br><em>en español.</em></h2><p class="hero-description">Todas las fuentes. Todas las explicaciones. Ahora en español, con el japonés original siempre a mano.</p>
<p class="translation-note">Edición en español. Las explicaciones escritas en japonés se mantienen en japonés.</p>
<a class="primary" href="../#library">Busca un punto gramatical <span aria-hidden="true">↗</span></a>
<div class="hero-stats"><div><strong>{count}</strong><span>entradas gramaticales</span></div><div><strong>{len(labels)}</strong><span>fuentes de gramática</span></div><div><strong>{example_count:,}</strong><span>ejemplos para explorar</span></div></div></div>
<div class="hero-art" aria-hidden="true"><div class="art-grid"></div><span class="art-note">una pequeña partícula, todo un nuevo significado</span>
<div class="paper-back"><span lang="ja">日本語の、<br>なるほど。</span></div><div class="paper-front"><div class="paper-meta"><span>NOTAS DE GRAMÁTICA</span><span class="level n4">N4</span></div>
<div class="paper-word" lang="ja">ながら<span>nagara</span></div><div class="paper-line"></div><p>mientras; al mismo tiempo</p>
<div class="paper-example" lang="ja">音楽を聞き<span>ながら</span><br>日本語を勉強する。</div><p class="paper-translation">Estudio japonés mientras escucho música.</p>
<div class="paper-bottom"><span>Un punto. Muchas perspectivas.</span><span>↗</span></div></div><span class="art-star">✳</span></div></section>'''
    body = f'''<section class="library wrap" id="library"><div class="section-heading"><div class="eyebrow">LA BIBLIOTECA DE GRAMÁTICA</div><h1>Encuentra tu próximo <em>“¡ajá!”.</em></h1><p>Busca una partícula, explora un patrón o descubre qué te funciona.</p></div>
<form class="search-form" role="search"><label class="sr-only" for="grammar-search">Busca gramática, significado o lectura</label><span class="search-icon" aria-hidden="true">⌕</span>
<input id="grammar-search" name="q" type="search" placeholder="Busca gramática, significado o lectura…" autocomplete="off"><kbd aria-hidden="true">/</kbd></form>
<div class="filters"><div class="level-filters" role="group" aria-label="Filtrar por nivel del JLPT"><button type="button" class="active" data-level="" aria-pressed="true">Todos los niveles</button>
{''.join(f'<button type="button" data-level="{level}" aria-pressed="false">{level}</button>' for level in ('N5','N4','N3','N2','N1'))}</div>
<label class="source-filter">Fuente <select id="source-filter"><option value="">Todas las fuentes</option>{options}</select></label></div>
<div class="results-heading"><p id="result-count" role="status" aria-live="polite">{count} entradas gramaticales</p><span>Algo nuevo que entender.</span></div>
<div class="grammar-grid" id="grammar-results">{initial}</div><div id="search-empty" class="empty-state" hidden><span>✳</span><h3>No se encontraron puntos gramaticales</h3><p>Prueba con una forma más corta, un significado en español o un filtro distinto.</p><button type="button" id="clear-filters">Borrar búsqueda y filtros</button></div>
<p id="search-error" class="search-error" role="alert" hidden>No se pudo cargar la búsqueda. <button type="button" id="retry-search">Intentar de nuevo</button></p>
<button class="load-more" type="button" id="load-more" hidden>Explorar más gramática <span aria-hidden="true">↓</span></button><noscript><p>Activa JavaScript para buscar y filtrar toda la biblioteca.</p></noscript></section>'''
    about_body = f'''<div class="library-band"><span>UNA BÚSQUEDA. TODAS LAS EXPLICACIONES.</span><span lang="ja">文法がわかると、日本語がもっと楽しくなる。</span><span class="band-flower">✳</span></div>
{hero}
<section class="download wrap" id="download"><div><div class="eyebrow">LLEVA LA BIBLIOTECA CONTIGO</div><h2>Un poco de gramática,<br><em>dondequiera que leas.</em></h2><p>Importa Bee’s en Yomitan para tener explicaciones rápidas mientras lees. El diccionario está disponible en su edición original y en inglés; cada entrada enlaza a esta biblioteca para ver todo el detalle.</p></div>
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
    title = "Grammar, in<br><em>plain English.</em>" if english else "Small particles.<br><em>Big possibilities.</em>"
    intro = ("Every source. Every explanation. Now in English, with the original Japanese close at hand."
             if english else "The Japanese grammar library you’ll keep coming back to. All your favourite explanations, together in one thoughtful place.")
    notice = '<p class="translation-note">English translations. Original text included.</p>' if english else ''
    hero = f'''<section class="hero wrap"><div class="hero-copy"><div class="eyebrow"><span class="small-dot"></span> A FIELD GUIDE TO JAPANESE</div>
<h2>{title}</h2><p class="hero-description">{intro}</p>{notice}<a class="primary" href="../#library">Find a grammar point <span aria-hidden="true">↗</span></a>
<div class="hero-stats"><div><strong>{len(records):,}</strong><span>grammar entries</span></div><div><strong>{len(labels)}</strong><span>grammar sources</span></div><div><strong>{example_count:,}</strong><span>examples to explore</span></div></div></div>
<div class="hero-art" aria-hidden="true"><div class="art-grid"></div><span class="art-note">a little particle, a whole new meaning</span>
<div class="paper-back"><span lang="ja">日本語の、<br>なるほど。</span></div><div class="paper-front"><div class="paper-meta"><span>GRAMMAR FIELD NOTES</span><span class="level n4">N4</span></div>
<div class="paper-word" lang="ja">ながら<span>nagara</span></div><div class="paper-line"></div><p>while; at the same time</p>
<div class="paper-example" lang="ja">音楽を聞き<span>ながら</span><br>日本語を勉強する。</div><p class="paper-translation">Studying Japanese while listening to music.</p>
<div class="paper-bottom"><span>One point. Many perspectives.</span><span>↗</span></div></div><span class="art-star">✳</span></div></section>'''
    body = f'''<section class="library wrap" id="library"><div class="section-heading"><div class="eyebrow">THE GRAMMAR LIBRARY</div><h1>Find your next <em>“aha”.</em></h1><p>Look up a particle, explore a pattern, or see what clicks.</p></div>
<form class="search-form" role="search"><label class="sr-only" for="grammar-search">Search grammar, meaning or reading</label><span class="search-icon" aria-hidden="true">⌕</span>
<input id="grammar-search" name="q" type="search" placeholder="Search grammar, meaning or reading…" autocomplete="off"><kbd aria-hidden="true">/</kbd></form>
<div class="filters"><div class="level-filters" role="group" aria-label="Filter by JLPT level"><button type="button" class="active" data-level="" aria-pressed="true">All levels</button>
{''.join(f'<button type="button" data-level="{level}" aria-pressed="false">{level}</button>' for level in ('N5','N4','N3','N2','N1'))}</div>
<label class="source-filter">Source <select id="source-filter"><option value="">All sources</option>{options}</select></label></div>
<div class="results-heading"><p id="result-count" role="status" aria-live="polite">{len(records):,} grammar entries</p><span>Something new to understand.</span></div>
<div class="grammar-grid" id="grammar-results">{initial}</div><div id="search-empty" class="empty-state" hidden><span>✳</span><h3>No grammar points found</h3><p>Try a shorter form, an English meaning, or a different filter.</p><button type="button" id="clear-filters">Clear search &amp; filters</button></div>
<p id="search-error" class="search-error" role="alert" hidden>Search could not load. <button type="button" id="retry-search">Try again</button></p>
<button class="load-more" type="button" id="load-more" hidden>Explore more grammar <span aria-hidden="true">↓</span></button><noscript><p>Enable JavaScript to search and filter the complete library.</p></noscript></section>'''
    about_body = f'''<div class="library-band"><span>ONE LOOKUP. ALL THE EXPLANATIONS.</span><span lang="ja">文法がわかると、日本語がもっと楽しくなる。</span><span class="band-flower">✳</span></div>
{hero}
<section class="download wrap" id="download"><div><div class="eyebrow">TAKE THE LIBRARY WITH YOU</div><h2>A little grammar,<br><em>wherever you read.</em></h2><p>Import Bee’s into Yomitan for quick explanations as you read. Every entry links back here for the full picture.</p></div>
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
    "style": "文体",
    "usageNotes": "使うときの注意",
    "commonlyUsedWords": "よく一緒に使う言葉",
    "orthography": "表記",
    "alternativeForm": "別の形",
    "similarExpressions": "似ている表現",
    "contrastingExpression": "対比表現",
    "connectionType": "接続型",
}
_NINJAL_LABELS_EN = {
    "style": "Style",
    "usageNotes": "Usage notes",
    "commonlyUsedWords": "Commonly used with",
    "orthography": "Orthography",
    "alternativeForm": "Alternative forms",
    "similarExpressions": "Similar expressions",
    "contrastingExpression": "Contrasting expressions",
    "connectionType": "Connection",
}
_NINJAL_INLINE_FIELDS = (
    ("commonlyUsedWords", False),
    ("orthography", False),
    ("alternativeForm", False),
    ("similarExpressions", True),
    ("contrastingExpression", True),
)


def _ninjal_fragment(container: dict, attr: str) -> tuple[str, str]:
    html_val = container.get(f"{attr}Html")
    if isinstance(html_val, str) and html_val.strip():
        rendered = rich_html(html_to_content(html_val)).replace("\n", "<br>")
        return rendered, "ja"
    plain_val = container.get(attr)
    if isinstance(plain_val, str) and plain_val.strip():
        lang = "en" if re.search(r"[A-Za-z]{3,}", plain_val) else "ja"
        rendered = rich_html(html_to_content(plain_val)).replace("\n", "<br>")
        return rendered, lang
    return "", "ja"


def ninjal_html(point: dict, *, english: bool = False) -> str:
    """Render NINJAL's structured v2 layout for an article page (without repeating flat fields)."""
    entry = point.get("provenance", {}).get("ninjalEntry")
    if not isinstance(entry, dict):
        return ""
    is_en = english and bool(point.get("provenance", {}).get("englishTranslation"))
    labels = _NINJAL_LABELS_EN if is_en else _NINJAL_LABELS_JA
    label_lang = "en" if is_en else "ja"
    examples = point.get("examples") or []

    parts: list[str] = ['<div class="ninjal-entry">']
    title_html, _ = _ninjal_fragment(entry, "title")
    reading = entry.get("reading")
    reading_html = f'<span class="ninjal-reading">（{escape(reading)}）</span>' if reading else ""
    if title_html:
        parts.append(f'<div class="ninjal-header" lang="ja">{title_html}{reading_html}</div>')

    for sense in entry.get("senses") or ():
        if not isinstance(sense, dict):
            continue
        parts.append('<div class="ninjal-sense">')
        head_bits: list[str] = []
        if isinstance(sense.get("number"), int):
            head_bits.append(f'<span class="ninjal-sense-num">{sense["number"]}</span>')
        cat_html, cat_lang = _ninjal_fragment(sense, "category")
        if cat_html:
            head_bits.append(f'<span class="ninjal-category" lang="{cat_lang}">{cat_html}</span>')
        level = sense.get("level")
        if isinstance(level, int) and 1 <= level <= 5:
            head_bits.append(f'<span class="ninjal-stars" aria-label="NINJAL level {level} of 5">{"★" * level}</span>')
        if head_bits:
            parts.append(f'<div class="ninjal-sense-head">{"".join(head_bits)}</div>')

        box_bits: list[str] = []
        style_html, style_lang = _ninjal_fragment(sense, "style")
        if style_html:
            box_bits.append(
                f'<div class="ninjal-row"><span class="ninjal-label" lang="{label_lang}">{escape(labels["style"])}</span>'
                f'<span class="ninjal-value" lang="{style_lang}">{style_html}</span></div>'
            )
        usage_html, usage_lang = _ninjal_fragment(sense, "usage")
        if usage_html:
            box_bits.append(f'<div class="ninjal-usage" lang="{usage_lang}">{usage_html}</div>')
        notes_html, notes_lang = _ninjal_fragment(sense, "usageNotes")
        if notes_html:
            box_bits.append(
                f'<div class="ninjal-notes"><div class="ninjal-notes-head">'
                f'<span class="ninjal-label" lang="{label_lang}">{escape(labels["usageNotes"])}</span></div>'
                f'<div class="ninjal-notes-body" lang="{notes_lang}">{notes_html}</div></div>'
            )
        for attr, is_xref in _NINJAL_INLINE_FIELDS:
            val_html, val_lang = _ninjal_fragment(sense, attr)
            if not val_html:
                continue
            cls = "ninjal-xref" if is_xref else "ninjal-value"
            box_bits.append(
                f'<div class="ninjal-row"><span class="ninjal-label" lang="{label_lang}">{escape(labels[attr])}</span>'
                f'<span class="{cls}" lang="{val_lang}">{val_html}</span></div>'
            )
        if box_bits:
            parts.append(f'<div class="ninjal-box">{"".join(box_bits)}</div>')

        for conn in sense.get("connections") or ():
            if not isinstance(conn, dict):
                continue
            conn_bits: list[str] = []
            ct_html, ct_lang = _ninjal_fragment(conn, "connectionType")
            if ct_html:
                conn_bits.append(
                    f'<div class="ninjal-conn-head">'
                    f'<span class="ninjal-conn-badge" lang="{label_lang}">{escape(labels["connectionType"])}</span>'
                    f'<span class="ninjal-conn-type" lang="{ct_lang}">{ct_html}</span></div>'
                )
            ex_bits: list[str] = []
            for ex_meta in conn.get("examples") or ():
                if not isinstance(ex_meta, dict):
                    continue
                idx = ex_meta.get("index")
                if not isinstance(idx, int) or not (0 <= idx < len(examples)):
                    continue
                ex = examples[idx]
                item_bits: list[str] = []
                scene_html, scene_lang = _ninjal_fragment(ex_meta, "sceneDescription")
                if scene_html:
                    item_bits.append(f'<div class="ninjal-scene" lang="{scene_lang}">{scene_html}</div>')
                ja_src = ex.get("japanese_html") or ex.get("japanese") or ""
                ja_rendered = rich_html(html_to_content(ja_src)).replace("\n", "<br>")
                item_bits.append(
                    f'<div class="ninjal-ex-ja example-japanese" lang="ja">'
                    f'<span class="ninjal-bullet" aria-hidden="true">●</span>{ja_rendered}</div>'
                )
                if ex.get("english"):
                    item_bits.append(f'<p class="example-english" lang="en">{escape(ex["english"])}</p>')
                ex_note_html, ex_note_lang = _ninjal_fragment(ex_meta, "exampleNote")
                if ex_note_html:
                    item_bits.append(f'<div class="ninjal-ex-note" lang="{ex_note_lang}">{ex_note_html}</div>')
                ex_bits.append(f'<li class="ninjal-example">{"".join(item_bits)}</li>')
            if ex_bits:
                conn_bits.append(f'<ul class="ninjal-examples">{"".join(ex_bits)}</ul>')
            if conn_bits:
                parts.append(f'<div class="ninjal-conn">{"".join(conn_bits)}</div>')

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
    return (f'<div class="examples"><h4>{tr("In context", spanish)} <span>' + str(len(items))
            + f' {tr("examples", spanish)}</span></h4><ol>' + "".join(items) + '</ol></div>')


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
                   f'<button type="button" class="chip-toggle" aria-pressed="true" title="{t("Show or hide this source")}">'
                   f'<span class="chip-check" aria-hidden="true"></span>{name}</button>'
                   f'<button type="button" class="chip-solo" aria-label="{t("Show only")} {name}" '
                   f'title="{t("Show only this source (or double-click it)")}">◎</button></span>')
        senses = []
        groups = fold(points)
        for index, (point, folded) in enumerate(groups, 1):
            provenance_ = point.get("provenance", {})
            translation = provenance_.get("spanishTranslation") if spanish else provenance_.get("englishTranslation")
            # No per-section model credit in either edition (user's choice).
            translation_badge = '<span class="translation-badge">English translation</span>' if translation and not spanish else ''
            level = f'<span class="level {point["jlpt"].lower()}">{point["jlpt"]}</span>' if point.get("jlpt") else ''
            register = provenance_.get("register")
            if isinstance(register, str) and register.strip():
                level += f'<span class="register">{escape(t(register.strip()))}</span>'
            has_ninjal = source == "ninjal_bunkei" and isinstance(provenance_.get("ninjalEntry"), dict)
            if has_ninjal:
                explanation, placed = ninjal_html(point, english=english), set()
            else:
                explanation, placed = inline_figures(fields_html(point, spanish=spanish), point, figures or {}, root, spanish)
            figure = figure_html(point, figures or {}, root, labels, placed, spanish)
            alias = provenance_.get("aliasOf")
            if not explanation and alias:
                target = f'<a href="{root}{grammar_path(str(alias), english=english, spanish=spanish)}" lang="ja">{escape(alias)}</a>'
                explanation = (f'<p>Consulta {target} para ver las explicaciones de esta forma.</p>' if spanish
                               else f'<p>See {target} for this form’s explanations.</p>')
            if not explanation and not point.get("examples") and not figure:
                explanation = f'<p>{t("This source lists the form without an explanation.")}</p>'
            original_point = original_points.get(point.get("row_uid") or point["source_id"], point)
            examples_translated = bool(spanish and translation and translation.get("examples"))
            original_examples = (examples_html(original_point.get("examples", []), spanish=spanish)
                                 if examples_translated else '')
            original_body = (ninjal_html(original_point, english=False) if has_ninjal
                             else fields_html(original_point, spanish=spanish))
            original_disclosure = (f'<details class="original"><summary>{t("Read the original source text")}</summary>'
                                   f'{original_body}{original_examples}</details>'
                                   ) if translation and not spanish else ''  # the Spanish edition omits it (user's choice)
            lesson_title = provenance_.get("lessonTitle") if source == "imabi" else None
            title = lesson_title or provenance_.get("sectionTitle")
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
            examples = '' if has_ninjal else examples_html([example for number, example in enumerate(point.get("examples", []))
                                      if number not in repeated], spanish=spanish, translated=examples_translated)
            level_attr = f' data-level="{escape(point["jlpt"])}"' if point.get("jlpt") else ''
            sense = f'<div class="sense" data-source-row="{row_id}"{level_attr}>{heading}<div class="sense-meta">{level}{translation_badge}</div>{figure}{explanation}{examples}{also}{original_disclosure}</div>'
            senses.append(restore_imabi_ruby(sense, provenance_.get("pageId")) if source == "imabi" else sense)
        provenance = points[0].get("provenance", {})
        links = [provenance.get("url"), provenance.get("lessonUrl"), provenance.get("pageUrl"), *provenance.get("producerLinks", [])]
        upstream = next((safe_url(link) for link in links if safe_url(link)), '')
        link = f'<a class="upstream-link" href="{escape(upstream)}" rel="noreferrer">{t("Visit source ↗")}</a>' if upstream else ''
        sections.append(f'<section class="source-section" id="source-{escape(source)}" data-source="{escape(source)}"><div class="source-heading"><div><span class="source-number">{len(sections)+1:02}</span><h2>{escape(label)}</h2></div>{link}</div>{"".join(senses)}</section>')
    record = search_record(entry, english=english, spanish=spanish)
    languages = {"ja" if source in MONOLINGUAL_SOURCES else "en" for source in points_by_source}
    picker_groups = (f'<button type="button" class="pick" data-pick="ja" title="{t("Only in Japanese")}">日本語</button>'
                     f'<button type="button" class="pick" data-pick="en" title="{t("Only translated" if spanish else "Only in English")}">'
                     f'{"ES" if spanish else "EN"}</button>' if len(languages) > 1 else '')
    badges = "".join(f'<span class="level {level.lower()}">{level}</span>' for level in record["levels"])
    # Filter this entry's explanations by JLPT level: one, several or all. Only the
    # levels some explanation here has are offered; with none, there is no filter.
    entry_levels = [level for level in ("N5", "N4", "N3", "N2", "N1") if level in record["levels"]]
    level_picker = (f'<div class="level-picker" role="group" aria-label="{t("Filter explanations by JLPT level")}">'
                    f'<span class="picker-label">{t("Level")}</span>'
                    f'<button type="button" class="level-pick" data-entry-level="" aria-pressed="true">{"Todos" if spanish else "All"}</button>'
                    + "".join(f'<button type="button" class="level-pick level-chip {level.lower()}" data-entry-level="{level}" aria-pressed="false">{level}</button>'
                              for level in entry_levels)
                    + f'<span class="level-note" hidden></span></div>') if entry_levels else ''
    variants = ', '.join(entry['variants'])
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
    body = f'''<div class="entry-wrap wrap"><a class="back-link" href="{home}#library">{t('← Back to the library')}</a><div class="entry-intro"><div class="eyebrow">{t('A CLOSER LOOK')}</div>
<h1 lang="{'es' if record.get('title') else 'ja'}">{escape(record.get('title') or entry['expression'])}</h1>{main_note}{f'<p class="entry-reading" lang="ja">{escape(record["reading"])}</p>' if record['reading'] else ''}
<p class="entry-meaning">{escape(record['summary'])}</p><div class="entry-meta">{badges}<span>{len(points_by_source)} {t('source perspective') if len(points_by_source) == 1 else t('source perspectives')}</span>{edition_badge}</div>
{f'<p class="variants">{t("Also found as")} <span lang="ja">{escape(variants)}</span></p>' if variants else ''}</div>
<div class="source-picker" role="group" aria-label="{t('Sources in this entry')}"
 data-last="{t('Keep at least one source visible')}"
 data-fallback="{t('Every source here was hidden, so all are shown')}">
<div class="picker-bar"><span class="picker-label" title="{t('Your choice is remembered on every entry')}">{t('Sources')} <span class="picker-count"></span></span>
<button type="button" class="pick" data-pick="all">{t('All')}</button>{picker_groups}
<button type="button" id="furigana-toggle" aria-pressed="false">{t('Hide furigana')}</button></div>
<div class="picker-chips">{''.join(toc)}</div>{level_picker}
<span class="picker-status sr-only" aria-live="polite"></span></div>
<div class="entry-layout"><article class="entry-content">{''.join(sections)}</article></div></div>'''
    expression = entry['expression']
    alternate = root + (grammar_path(expression) if spanish else grammar_path(expression, english=not english))
    return shell(record.get('title') or expression, body, root=root,
                 path=grammar_path(expression, english=english, spanish=spanish),
                 translators=translators, english=english, alternate=alternate, description=record['summary'],
                 canonical=main_path, spanish=spanish,
                 spanish_page=root + grammar_path(expression, spanish=True) if spanish_page else None)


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
    original = grouped_entries(corpus)
    merge_grammar(original, main_entries(original))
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
    for english, in_spanish, edition in editions:
        groups = grouped_entries(edition)
        main_of = merge_grammar(groups, main_entries(groups))
        spellings = defaultdict(list)
        for expression, main in main_of.items():
            if main != expression:
                spellings[main].append(expression)
        records = [search_record(entry, english=english, spellings=spellings[expression], spanish=in_spanish)
                   for expression, entry in groups.items() if main_of[expression] == expression]
        records.sort(key=lambda r: (-len(r['sources']), r['expression']))
        entry_count = len(records)
        prefix = edition_prefix(english=english, spanish=in_spanish)
        base = output / prefix
        base.mkdir(parents=True, exist_ok=True)
        (base / "search.json").write_text(json.dumps(records, ensure_ascii=False, separators=(",", ":")))
        example_count = sum(sum(not ex.get("ai_generated") for ex in p.get("examples", []))
                            for entry in edition["entries"] for p in entry["contributions"])
        if in_spanish:
            translators = "Claude (Sonnet 5.5, Haiku 5.5 y Opus 5.5)"
            (base / "index.html").write_text(spanish_homepage(records, labels, example_count, translators=translators))
            (base / "about").mkdir(exist_ok=True)
            (base / "about" / "index.html").write_text(spanish_homepage(records, labels, example_count,
                                                                        translators=translators, about=True))
        else:
            translators = credit(edition.get("translationModels", ())) if english else ""
            (base / "index.html").write_text(homepage(records, labels, example_count, english=english,
                                                      translators=translators,
                                                      spanish_page=("../" if english else "") + "es/" if has_spanish else None))
            (base / "about").mkdir(exist_ok=True)
            (base / "about" / "index.html").write_text(homepage(records, labels, example_count, english=english,
                                                                translators=translators, about=True,
                                                                spanish_page="es/" if has_spanish else None))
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
    contributions = {source: sum(p["source"] == source for entry in corpus["entries"] for p in entry["contributions"])
                     for source in labels}
    sources = ''.join(f'<li><h2>{escape(label)}</h2><p>{contributions[source]:,} attributed contributions</p></li>' for source, label in sorted(labels.items()))
    (output / "sources").mkdir(exist_ok=True)
    (output / "sources" / "index.html").write_text(shell('Our sources', f'<section class="sources-page wrap"><div class="eyebrow">MANY PERSPECTIVES, ONE LIBRARY</div><h1>A good explanation<br><em>starts somewhere.</em></h1><p>Every explanation and example keeps the source it came from. Different sources may describe different senses or assign different JLPT levels; those distinctions remain visible.</p><ul class="sources-list">{sources}</ul><a class="text-link" href="{REPO_URL}/blob/main/SOURCES.md">Read the complete source inventory ↗</a></section>', root='../', path='sources/', english=False, alternate='../en/',
                                                         spanish_page='../es/sources/' if has_spanish else None))
    if has_spanish:
        fuentes = ''.join(f'<li><h2>{escape(label)}</h2><p>{contributions[source]:,} aportaciones atribuidas</p></li>' for source, label in sorted(labels.items()))
        (output / "es" / "sources").mkdir(parents=True, exist_ok=True)
        (output / "es" / "sources" / "index.html").write_text(shell('Nuestras fuentes', f'<section class="sources-page wrap"><div class="eyebrow">MUCHAS PERSPECTIVAS, UNA BIBLIOTECA</div><h1>Una buena explicación<br><em>empieza en algún lugar.</em></h1><p>Cada explicación y cada ejemplo conservan la fuente de la que provienen. Distintas fuentes pueden describir sentidos diferentes o asignar niveles del JLPT distintos; esas diferencias siguen visibles. En esta edición, el texto en inglés de las fuentes está traducido al español, y las explicaciones escritas en japonés se mantienen en japonés.</p><ul class="sources-list">{fuentes}</ul><a class="text-link" href="{REPO_URL}/blob/main/SOURCES.md">Leer el inventario completo de fuentes (en inglés) ↗</a></section>', root='../../', path='es/sources/', english=False, spanish=True, alternate='../../sources/'))
        pages.append('es/sources/')
    (output / '404.html').write_text(shell('Page not found', '<section class="sources-page wrap"><div class="eyebrow">A SMALL DETOUR</div><h1>Let’s find<br><em>your grammar point.</em></h1><p>This page could not be found.</p><a class="primary" href="/bees-ultimate-grammar-dictionary/#library">Search the library →</a></section>', root='/bees-ultimate-grammar-dictionary/', path='404.html', english=False, alternate='/bees-ultimate-grammar-dictionary/en/'))
    sitemap = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ''.join(f'<url><loc>{SITE_URL}/{path}</loc></url>' for path in [*pages, 'sources/']) + '</urlset>'
    (output / 'sitemap.xml').write_text(sitemap)
    (output / 'robots.txt').write_text(f'User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n')
    (output / '.nojekyll').touch()
    return {'grammarForms': len(original), 'grammarEntries': entry_count, 'editions': len(editions),
            'pages': len(pages), 'sources': len(labels),
            'illustrations': len(figures), 'spanishUntranslated': spanish_missing}
