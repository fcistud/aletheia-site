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
WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen".split() + (
    "seventeen eighteen nineteen twenty twenty-one twenty-two".split()
)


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


def outcome(held, encoders):
    """How the predictions came out. None: still open, because not all five encoders are in."""
    words = [(["none"] + WORDS[1:])[sum(h is state for h in held)] for state in (True, False, None)]
    if None not in held:
        return f"{words[0].capitalize()} of them held"
    return f"With {WORDS[encoders]} of five encoders in, {words[0]} have held, {words[1]} have failed and {words[2]} are open"


def facts(r):
    names, tasks, trial, own = list(r["encoders"]), ("skin", "groups"), r["trial"], r["own"]
    percent = lambda values: [100 * v for v in values if v is not None]  # noqa: E731
    each = lambda value, **k: spread(percent(value(e) for e in names), **k)  # noqa: E731
    over = lambda value: spread(percent(value(e, t) for e in names for t in tasks), unit="%")  # noqa: E731

    # the corrected accuracy: models of two scanners, link 1 is the last step
    fixed, audits, choice = trial["corrected"], trial["audits"], trial["choice"]
    off = lambda key: each(lambda e: mean(fixed[e][t][key][-1] for t in tasks))  # noqa: E731
    audited = [sum(sum(fixed[e][t]["models"]) for t in tasks) for e in names]
    assert len(set(audited)) == 1, audited

    def picks(e, reading):
        c = choice[e]["scanners"][reading]
        return c["prefers"][c["dose"].index(1)]

    def found(family):
        return spread(percent(audits[e][family]["overstated"][k] for e in names for k in ("partial", "complete")), unit="%")

    won = lambda task, way: each(lambda e: own["repairs"][e][task][way]["won_back"], unit="%")  # noqa: E731
    rules = [h["supported"] for h in (*r["hypotheses"].values(), *own["rules"].values())]
    rho = [r["unplanted"][e]["as_found_240"]["attr_plism"]["rho"] for e in names]
    out = {
        "encoders": WORDS[len(names)],
        "models": f"{audited[0]:,}",
        "off_own": off("off_own"),
        "off_corrected": off("off_corrected"),
        "found": found("scanners"),
        "flagged": each(lambda e: audits[e]["scanners"]["overstated"]["flagged"], unit="%"),
        "choice_own": each(lambda e: picks(e, "home"), unit="%"),
        "choice_corrected": each(lambda e: picks(e, "corrected"), unit="%"),
        "far_found": found("hospitals"),
        "unplanted": spread(rho, 2),
        "rules": str(len(rules)),
        "rules_outcome": outcome(rules, len(names)),
    }
    out |= {f"won_{k}_{t}": won(t, way) for k, way in (("added", "added10"), ("erased", "paired10")) for t in tasks}
    out |= {
        f"oeso_{k}": each(lambda e, key=key: fixed[e]["oesophagus"][key][-1], unit="%")
        for k, key in (("own", "own"), ("corrected", "corrected"), ("true", "accuracy"))
    }
    after, silence, strict = (own[k] for k in ("after", "quiet", "strict"))
    out |= {f"flips_{k}": over(lambda e, t, k=k: after[e][t][k]["flips"]) for k in ("never", "linked", "repaired")}
    for name, reading in (("plain", "move_paired10"), ("reading", "attr_paired10")):
        out[f"own_quiet_{name}"] = each(lambda e, k=reading: silence[e][k]["flagged"], unit="%")
    return out | {
        "own_hard_found": over(lambda e, t: strict[e][t]["study"]["found"]),
        "own_cut_found": over(lambda e, t: strict[e][t]["own"]["found"]),
        "own_cut_flagged": over(lambda e, t: strict[e][t]["own"]["flagged"]),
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
