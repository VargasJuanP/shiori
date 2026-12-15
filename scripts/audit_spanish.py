#!/usr/bin/env python3
"""Audit every Spanish translation and write a report for a human reviewer.

For each English text of the corpus it reports whether a reviewed translation
exists, re-runs the deterministic checks on every accepted translation, scans all
of them for glossary violations and literal calques, lists every correction the
reviewer made, and draws a reproducible random sample to read by hand.

  python scripts/audit_spanish.py --snapshot website/data   # writes data/translations/es-audit.md
"""

from __future__ import annotations

import argparse
import collections
import json
import pathlib
import random
import re
import sys

sys.path[:0] = [str(pathlib.Path(__file__).resolve().parent), str(pathlib.Path(__file__).resolve().parents[1] / "src")]

from bugd.spanish import (  # noqa: E402
    ACCEPTED, AUDIT_PERCENT, CACHE_PATH, collect_requests, entry_problems, load_cache, problems, reviewed_by,
)
from translate_spanish import load_points  # noqa: E402

#: Patterns that break the glossary or read as calques of English, with the reason.
SUSPECT = [
    (re.compile(r"Adjetivo-［"), "use ［い］Adjetivo / ［な］Adjetivo in formulas"),
    (re.compile(r"\bNombre\b"), "Noun is Sustantivo"),
    (re.compile(r"\bforma (?:te|-te)\b", re.I), "te-form is forma て"),
    (re.compile(r"\bforma plana\b", re.I), "plain form is forma simple"),
    (re.compile(r"\bforma educada\b", re.I), "polite form is forma cortés"),
    (re.compile(r"«|»"), "keep the source's quotation marks"),
    (re.compile(r"\busted(?:es)?\b", re.I), "address the reader with tú"),
    (re.compile(r"\bes el caso\b", re.I), "calque of 'is the case'"),
    (re.compile(r"\bhace sentido\b", re.I), "calque of 'makes sense'"),
    (re.compile(r"\b(?:aplicar|aplica) para\b", re.I), "calque of 'apply for'"),
]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--snapshot", type=pathlib.Path)
    parser.add_argument("--corpus", type=pathlib.Path, default=pathlib.Path("data/merged/corpus.json"))
    parser.add_argument("--cache", type=pathlib.Path, default=CACHE_PATH)
    parser.add_argument("--out", type=pathlib.Path, default=pathlib.Path("data/translations/es-audit.md"))
    parser.add_argument("--sample", type=int, default=60)
    args = parser.parse_args()

    requests = collect_requests(load_points(args))
    entries = load_cache(args.cache)["entries"]
    status = collections.Counter()
    failing, suspects, fixed, accepted = [], collections.defaultdict(list), [], []
    audit = collections.Counter()  # Opus verdicts on texts the screen had passed
    for key, request in requests.items():
        entry = entries.get(key)
        verdict = (entry or {}).get("review", {}).get("verdict")
        if entry and verdict and (entry.get("triage") or {}).get("verdict") == "ok":
            audit[verdict] += 1
        if entry is None:
            status["not translated yet"] += 1
        elif verdict is None and reviewed_by(entry) is None:
            status["translated, not checked yet"] += 1
        elif verdict is not None and verdict not in ACCEPTED:
            status[f"not publishable ({verdict})"] += 1
            failing.append((request, entry))
        elif found := entry_problems(request["text"], entry):
            status["accepted but fails the checks"] += 1
            failing.append((request, dict(entry, review={"verdict": "checks", "issues": "; ".join(found)})))
        else:
            verdict = verdict or "screened ok, Haiku only"
            status[f"publishable ({verdict})"] += 1
            accepted.append((request, entry))
            if verdict == "fixed":
                fixed.append((request, entry))
            for pattern, reason in SUSPECT:
                if pattern.search(entry["text"]) and not pattern.search(request["text"]):
                    suspects[reason].append((request, entry))

    def block(request: dict, spanish: str, note: str = "") -> str:
        context = f"\n- **Japonés:** {request['context']}" if request["context"] else ""
        extra = f"\n- **Nota:** {note}" if note else ""
        return (f"### {request['source']} · {request['field']} · {request['grammar']}{context}\n"
                f"- **Inglés:** {request['text'][:1500]}\n- **Español:** {(spanish or '')[:1500]}{extra}\n")

    lines = ["# Auditoría de la traducción al español", "",
             f"Textos en inglés en el corpus: **{len(requests):,}**", ""]
    lines += [f"- {name}: {count:,}" for name, count in sorted(status.items())]
    audited = sum(audit.values())
    if audited:
        lines += ["", f"Muestra de control ({AUDIT_PERCENT} % de lo que aprobó Haiku, revisada por Opus): "
                  f"{audited:,} textos, Opus corrigió {audit['fixed'] + audit['rejected']:,} "
                  f"({(audit['fixed'] + audit['rejected']) / audited:.1%}). Es la tasa estimada de errores "
                  "que quedan en los textos revisados solo por Haiku."]
    lines += ["", f"## No publicables ({len(failing)})", ""]
    lines += [block(r, e.get("text"), e["review"].get("issues", "")) for r, e in failing]
    lines += ["", "## Posibles problemas de glosario o estilo", ""]
    for reason, items in sorted(suspects.items()):
        lines += [f"### {reason}: {len(items)}", ""] + [block(r, e["text"]) for r, e in items[:15]]
    lines += ["", f"## Correcciones de la revisión ({len(fixed)})", ""]
    lines += [block(r, e["text"], f"{e['review'].get('issues', '')}") for r, e in fixed[:200]]
    lines += ["", f"## Muestra al azar para leer a mano ({min(args.sample, len(accepted))})", ""]
    sample = random.Random(11).sample(accepted, min(args.sample, len(accepted)))
    lines += [block(r, e["text"]) for r, e in sample]
    args.out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps(dict(status), indent=2, ensure_ascii=False))
    print(f"Suspect patterns: {sum(map(len, suspects.values()))}; reviewer fixes: {len(fixed)}; report: {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
