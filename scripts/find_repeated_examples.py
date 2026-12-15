#!/usr/bin/env python3
"""List the examples a source already prints inside its own explanation (no model calls).

The website hides these, because showing them again under "In context" repeats the
lesson; IMABI's lessons contain all of their example sentences, notes and exercises,
and the parser also stored them as examples. This report shows how often it happens
in each source and lists the cases, so a person can check them.

  python scripts/find_repeated_examples.py --snapshot website/data            # summary
  python scripts/find_repeated_examples.py --snapshot website/data --list 20  # plus 20 cases per source
"""

from __future__ import annotations

import argparse
import collections
import pathlib
import sys

sys.path[:0] = [str(pathlib.Path(__file__).resolve().parent), str(pathlib.Path(__file__).resolve().parents[1] / "src")]

from bugd.website import repeated_examples  # noqa: E402
from translate_spanish import load_points  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--snapshot", type=pathlib.Path)
    parser.add_argument("--corpus", type=pathlib.Path, default=pathlib.Path("data/merged/corpus.json"))
    parser.add_argument("--list", type=int, default=0, help="cases to print per source")
    parser.add_argument("--source", help="only this source")
    args = parser.parse_args()

    total, repeated, cases = collections.Counter(), collections.Counter(), collections.defaultdict(list)
    for point in load_points(args):
        source = point["source"]
        if args.source and source != args.source:
            continue
        examples = point.get("examples") or []
        hidden = repeated_examples(point)
        total[source] += sum(not example.get("ai_generated") for example in examples)
        repeated[source] += len(hidden)
        for index in sorted(hidden):
            cases[source].append((point["expression"], examples[index].get("japanese", "")))
    print(f"{'source':20} {'examples':>9} {'repeated':>9}")
    for source in sorted(total):
        share = repeated[source] / total[source] if total[source] else 0
        print(f"{source:20} {total[source]:9,} {repeated[source]:9,}  {share:5.0%}")
        for expression, japanese in cases[source][:args.list]:
            print(f"    {expression[:30]:30}  {japanese[:90]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
