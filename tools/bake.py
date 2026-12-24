#!/usr/bin/env python3
"""Write the numbers of the text into the pages, from data/results.js.

    python3 tools/bake.py            rewrites index.html
    python3 tools/bake.py --check    changes nothing and fails if a page is out of date

A number in the text is <span data-fact="name">value</span>. An unknown name, or a fact that no page uses, is an error,
so the text cannot drift away from the data. Charts and tables read data/results.js themselves.
"""

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen".split()
HOSPITALS = ("oesophagus", "lymph_node")


def number(v, digits=0, sign=False):
    text = f"{v:+.{digits}f}" if sign else f"{v:.{digits}f}"
    if float(text) == 0:
        text = text.lstrip("+-")
    return text.replace("-", "\N{MINUS SIGN}")


def share(v):
    """Percent without decimals, unless that would hide an exception: 0.3 is not 0, and 99.8 is not 100."""
    digits = 0
    while digits < 2 and float(f"{v:.{digits}f}") in (0, 100) and abs(v - round(v)) > 1e-6:
        digits += 1
    return number(v, digits)


def spread(values, digits=0, unit=""):
    """Lowest to highest, or one value when they agree after rounding."""
    values = [v for v in values if v is not None]
    low, high = (share(v) if unit == "%" else number(v, digits) for v in (min(values), max(values)))
    return f"{low}{unit}" if low == high else f"{low}\N{EN DASH}{high}{unit}"


def mean(values):
    values = list(values)
    return sum(values) / len(values)


def limit(values):
    """A detection limit, which some encoders may never reach."""
    if None not in values:
        return spread(values, 1)
    return f"{number(min(v for v in values if v is not None), 1)} at best" if any(values) else "none"


def outcome(held, encoders):
    """How the predictions came out. None: still open, because not all five encoders are in."""
    words = [(["none"] + WORDS[1:])[sum(h is state for h in held)] for state in (True, False, None)]
    if None not in held:
        return f"{words[0].capitalize()} of them held"
    return f"With {WORDS[encoders]} of five encoders in, {words[0]} have held, {words[1]} have failed and {words[2]} are open"


def facts(r):
    names = list(r["encoders"])
    ends = lambda f, reading, key: [r["endpoints"][e][f][reading][key] for e in names]  # noqa: E731
    percent = lambda values: [100 * v for v in values if v is not None]  # noqa: E731
    said = [v for e in names for k, runs in r["march"][e].items() if k != "tissue class" for v in runs]
    answers = [v for v in said if v != "refused"]
    held = [h["supported"] for h in r["hypotheses"].values()]
    out = {
        "encoders": WORDS[len(names)],
        "alarms": spread(percent(v for f in HOSPITALS for v in ends(f, "attr_plism", "alarms")), unit="%"),
        "found": spread(percent(v for f in HOSPITALS for v in ends(f, "attr_plism", "found")), unit="%"),
        "lod": limit(ends("bench", "attr_plism", "lod")),
        "lod_note": "scanners and stains, same tissue" + (
            f"; never reached with {WORDS[missing]} of {WORDS[len(names)]} encoders"
            if (missing := ends("bench", "attr_plism", "lod").count(None)) else ""
        ),
        "interference": spread(
            percent(max(r["interference"][e]["attr_plism"]["false_alarms"]) for e in names), unit="%"
        ),
        "alarms_cancer": spread(percent(ends("cancer_type", "attr_plism", "alarms")), unit="%"),
        "march_answers": str(len(answers)),
        "march_runs": str(len(said)),
        "march_biology": str(answers.count("biology")),
        "predictions": str(len(held)),
        "predictions_outcome": outcome(held, len(names)),
    }
    fix = [r["repair"][e]["mitosis"] for e in names]
    lost = [v["none"]["accuracy"][0] - v["none"]["accuracy"][-1] for v in fix]
    own, tasks = r["own"]["readings"], ("skin", "groups")
    after, silence, strict = (r["own"][k] for k in ("after", "quiet", "strict"))
    over = lambda value: spread(percent(value(e, t) for e in names for t in tasks), unit="%")  # noqa: E731
    of = lambda reading, key: over(lambda e, t: own[e][t][reading][key])  # noqa: E731
    out |= {f"own_flips_{k}": over(lambda e, t, k=k: after[e][t][k]["flips"]) for k in ("never", "linked", "repaired")}
    for name, reading in (("plain", "move_paired10"), ("reading", "attr_paired10")):
        out[f"own_quiet_{name}"] = spread(percent(silence[e][reading]["flagged"] for e in names), unit="%")
    return out | {
        "new_alarms": spread(percent(ends("mitosis", "attr_plism", "alarms")), unit="%"),
        "new_lost": spread(percent(lost)),
        "new_won": spread(
            [
                100 * (v["panel_conditions"]["accuracy"][-1] - v["none"]["accuracy"][-1]) / x
                for v, x in zip(fix, lost)
            ],
            unit="%",
        ),
        "own_hard_found": over(lambda e, t: strict[e][t]["study"]["found"]),
        "own_cut_found": over(lambda e, t: strict[e][t]["own"]["found"]),
        "own_cut_flagged": over(lambda e, t: strict[e][t]["own"]["flagged"]),
        "own_plain_alarms": of("move_paired10", "false_alarms"),
        "own_plain_found": of("move_paired10", "harm_found"),
        "own_one_alarms": of("attr_paired1", "false_alarms"),
        "own_one_found": of("attr_paired1", "harm_found"),
    }


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--check", action="store_true")
    p.add_argument("--root", type=Path, default=ROOT)
    p.add_argument("pages", nargs="*", default=["index.html", "results.html"])
    a = p.parse_args()
    source = (a.root / "data" / "results.js").read_text()
    known = facts(json.loads(source.removeprefix("window.RESULTS = ").rstrip().removesuffix(";")))
    used, stale = set(), []
    for name in a.pages:
        page = a.root / name
        text = page.read_text()

        def fill(m):
            if m[1] not in known:
                sys.exit(f"{name}: no fact is called {m[1]!r}")
            used.add(m[1])
            return f'<span data-fact="{m[1]}">{known[m[1]]}</span>'

        new = re.sub(r'<span data-fact="([^"]+)">[^<]*</span>', fill, text)
        if new != text:
            stale.append(name)
            if not a.check:
                page.write_text(new)
    if unused := sorted(set(known) - used):
        sys.exit(f"facts that no page uses: {', '.join(unused)}")
    if a.check and stale:
        sys.exit(f"out of date: {', '.join(stale)}; run python3 tools/bake.py")
    for k in sorted(known):
        print(f"{k:18s}{known[k]}")


if __name__ == "__main__":
    main()
