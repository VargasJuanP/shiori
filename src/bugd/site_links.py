"""Stable page addresses shared by the website and both dictionary editions."""

from __future__ import annotations

import hashlib

SITE_URL = "https://vargasjuanp.github.io/bees-diccionario-gramatica-es"


def grammar_slug(expression: str) -> str:
    return hashlib.sha256(expression.encode("utf-8")).hexdigest()[:20]


def edition_prefix(*, english: bool = False, spanish: bool = False) -> str:
    """The path below the base URL where an edition's pages live."""
    return "es/" if spanish else "en/" if english else ""


def grammar_path(expression: str, *, english: bool = False, spanish: bool = False) -> str:
    return f"{edition_prefix(english=english, spanish=spanish)}grammar/{grammar_slug(expression)}/"


def grammar_url(expression: str, *, english: bool = False, spanish: bool = False) -> str:
    return f"{SITE_URL}/{grammar_path(expression, english=english, spanish=spanish)}"
