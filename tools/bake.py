#!/usr/bin/env python3
"""Write the numbers of the text into the pages, from data/results.js.

    python3 tools/bake.py            rewrites index.html, results.html and correct.html
    python3 tools/bake.py --check    changes nothing and fails if a page is out of date

A number in the text is <span data-fact="name">value</span>. An unknown name, or a fact that no page uses, is an error,
so the text cannot drift away from the data. Charts and tables read data/results.js themselves.

The front page looks for partners, so it shows only encoders whose licence allows commercial use (OPEN, and the same rule
in js/home.js). The results page shows every encoder in the data, as research.
"""

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OPEN = ("Apache-2.0", "MIT")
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
    low, high = (share(v) if unit == "%" and not digits else number(v, digits) for v in (min(values), max(values)))
    return f"{low}{unit}" if low == high else f"{low}\N{EN DASH}{high}{unit}"


def mean(values):
    values = list(values)
    return sum(values) / len(values)


def outcome(held, encoders):
    """How the predictions came out. None: still open, because not all five encoders are in."""
    words = [(["none"] + WORDS[1:])[sum(h is state for h in held)] for state in (True, False, None)]
    if all(held):
        return f"All {WORDS[len(held)]} held"
    if None not in held:
        return f"{words[0].capitalize()} of them held"
    return f"With {WORDS[encoders]} of five encoders in, {words[0]} have held, {words[1]} have failed and {words[2]} are open"


def facts(r, names):
    """What the pages may quote, over the encoders ``names``."""
    tasks, trial, own = ("skin", "groups"), r["trial"], r["own"]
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

    human = lambda key: each(lambda e: fixed[e]["cells"][key][-1])  # noqa: E731 (human tissue, link 1)
    judged = [h["supported"] for h in trial["human"].values()]
    alarms = [audits[e][t]["overstated"] for e in names for t in tasks]  # harmful shortcuts, partial and complete links
    harmful = sum(v[f"harmful_{k}"] for v in alarms for k in ("partial", "complete"))
    found = sum(round(v[k] * v[f"harmful_{k}"]) for v in alarms for k in ("partial", "complete"))
    won = lambda task, way: each(lambda e: own["repairs"][e][task][way]["won_back"], unit="%")  # noqa: E731
    rules = [h["supported"] for h in (*r["hypotheses"].values(), *own["rules"].values())]  # of all encoders
    out = {
        "models": f"{audited[0]:,}",
        "off_own": off("off_own"),
        "off_corrected": off("off_corrected"),
        "found": spread([100 * found / harmful], digits=1, unit="%"),
        "found_count": f"{found:,} of {harmful:,}",
        "flagged": each(lambda e: audits[e]["scanners"]["overstated"]["flagged"], unit="%"),
        "flagged_complete": each(lambda e: audits[e]["scanners"]["overstated"]["flagged_complete"], digits=1, unit="%"),
        "choice_own": each(lambda e: picks(e, "home"), unit="%"),
        "choice_corrected": each(lambda e: picks(e, "corrected"), unit="%"),
        "human_off_own": human("off_own"),
        "human_off_corrected": human("off_corrected"),
        "human_outcome": outcome(judged, len(r["encoders"])),
        "rules": str(len(rules)),
        "rules_held": str(sum(h is True for h in rules)),
        "conditions_outcome": outcome([h["supported"] for h in trial["conditions"].values()], len(r["encoders"])),
    }
    out |= {f"won_{k}_{t}": won(t, way) for k, way in (("added", "added10"), ("erased", "paired10")) for t in tasks}
    sixth = [r["sixth"][t] for t in tasks]  # the pathology encoder that may be used commercially, link 1
    n, hits = (sum(v[k] for v in sixth) for k in ("harmful", "found"))
    out |= {
        "sixth_off_own": spread([100 * r["sixth"]["skin"]["off_own"]]),
        "sixth_off_corrected": spread([100 * r["sixth"]["skin"]["off"]]),
        "sixth_too_low": spread([100 * r["sixth"]["skin"]["too_low"]]),
        "sixth_found": f"all {n:,}" if hits == n else f"{hits:,} of {n:,}",
        "sixth_flagged_complete": spread([100 * mean(v["flagged_complete"] for v in sixth)], digits=1, unit="%"),
    }
    human_too = r["sixth"]["cells"]  # the same encoder on the human slides, link 1
    said = {"own": "own", "corrected": "corrected", "true": "accuracy", "off_own": "off_own", "off_corrected": "off"}
    out |= {f"sixth_human_{k}": spread([100 * human_too[v]]) for k, v in said.items()}
    if "hospitals" in r:  # nothing planted, the encoders that may be used commercially
        licences = {e: v["licence"] for e, v in (r["encoders"] | r["more"]).items()}
        for key, place in (("ny", r["hospitals"]["New York"]), ("ba", r["hospitals"]["Buenos Aires"])):
            shown = [v for e, v in place["encoders"].items() if licences[e] in OPEN]
            out |= {f"{key}_{k}": number(100 * mean(v[c] for v in shown)) + "%"
                    for k, c in (("own", "own"), ("true", "accuracy"), ("corrected", "corrected"), ("labels", "reweighted"))}  # fmt: skip
        out |= {f"ny_{k}": number(100 * r["hospitals"]["New York"][k]) + "%" for k in ("malignant", "benign")}
        del out["ba_labels"]  # hardly a link there, so nothing to weight
        here = [e for e in r["hospitals"]["New York"]["encoders"] if licences[e] in OPEN]  # a guess without an audit
        for way, k in (("repeated", "guess"), ("repeated", "corrected")):
            out[f"ny_{way}_{k}"] = number(100 * mean(r["hospitals"]["New York"][way][e][k] for e in here))
    if "biopsies" in r:  # human prostate biopsies: a strong link (0.8), and a weaker one (0.5)
        b = r["biopsies"]
        at = lambda key, link, **k: each(lambda e: b["curves"][e][key][b["curves"][e]["dose"].index(link)], **k)  # noqa: E731
        near = ("own", "corrected", "half", "guess", "labelled")
        out |= {f"bio_{k}": at(f"off_{k}", 0.8, digits=1) for k in near}
        out |= {f"bio_weak_{k}": at(f"off_{k}", 0.5, digits=1) for k in near}
        user = lambda n: each(lambda e: b["models"][e]["user"][n]["half"]["0.5"])  # noqa: E731, half the width of the interval
        out |= {f"bio_weak_width_{n}": user(n) for n in ("10", "40")}
        mid = b["beside"]["by"]["0.8"]  # the pathology encoder beside the plan
        out |= {f"bio_mid_{k}": spread([100 * mid[k]], unit="%") for k in ("own", "corrected", "accuracy")}
        out |= {f"bio_mid_off_{k}": spread([100 * mid[f"off_{k}"]], digits=1) for k in ("own", "corrected")}
        out["bio_mid_poor"] = spread([100 * b["beside"]["poor"]], digits=1)
        weighs = lambda key: each(lambda e: b["models"][e]["attention"]["0.8"][f"off_{key}"], digits=1)  # noqa: E731
        out |= {f"bio_weighs_{k}": weighs(k) for k in ("own", "corrected", "half")}
        out |= {f"bio_{k}": each(lambda e, k=k: b["models"][e][k], unit="%") for k in ("found", "flagged", "flagged_complete")}
        out |= {f"bio_prefers_{k}": each(lambda e, k=k: b["models"][e]["prefers"][k], digits=1, unit="%") for k in ("corrected", "changed")}
        every = all(all(v["holds"].values()) for v in b["rules"].values())
        out["bio_outcome"] = outcome([v["supported"] for v in b["rules"].values()], len(r["encoders"])) + (" for all five encoders" if every else " for at least four of five encoders")
        out["rules_in_all"] = str(28 + sum(v["supported"] for v in b["rules"].values()))  # 28 of the 42 in the first five plans hold
        out["rules_correction"] = str(8 + 2 + 5 + sum(v["supported"] for v in b["rules"].values()))  # of 8, 6 and 6 on skin
        out["bio_new_held"] = f"{100 * min(h for m in b['models'].values() for v in m['user'].values() for h in v['holds'].values()) // 1:.0f}%"
        many = r["interval"]  # invented slides with 25 tiles each: the interval of the calculator
        out |= {f"many_{k}": f"{many[k]:.0f}%" for k in ("held", "before")} | {"many_settings": str(many["settings"])}
        out |= {f"many_half_{n}": f"{many['half'][n]:.0f}" for n in ("6", "20", "60")}
        out |= {"uneven_held": f"{many['uneven']:.0f}%"} | {f"rare_held_{n}": f"{many['rare'][n]:.0f}%" for n in ("10", "30")}
        out["bio_agreed"] = outcome([n >= 4 for n in b["agreed"].values()], len(r["encoders"]))
    if "others" in r:  # models that others trained
        o, words = r["others"], ("no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten")
        both = [o["detector"][pair]["cancer_from"] for pair in o["detector"] if "Grundium" in pair]
        way = lambda k, high: 100 * mean(v[k] for d in both for s, v in d.items() if (s == "Grundium") == high)  # noqa: E731
        gap = lambda v, k: v[k] - v["accuracy"]  # noqa: E731
        york = o["york"]["models"]
        wrong = [v for v in york if abs(gap(v, "own")) >= 0.03]  # misjudged
        out |= {
            "others_more": number(100 * mean(v["more"] for pair, v in o["detector"].items() if "Grundium" in pair)),
            "others_high": number(way("own", True)) + "%",
            "others_low": number(way("own", False)) + "%",
            "others_true": number((way("accuracy", True) + way("accuracy", False)) / 2) + "%",
            "others_corrected_high": number(way("corrected", True)) + "%",
            "others_corrected_low": number(way("corrected", False)) + "%",
            "others_misjudged": words[o["york"]["misjudged"]],
            "others_harsh": words[sum(gap(v, "own") < 0 for v in wrong)],
            "others_off_labels": number(100 * mean(abs(gap(v, "reweighted")) for v in wrong), 1),
            "others_one_labels": number(100 * mean(v["off_reweighted"] for v in wrong), 1),
            "others_one_corrected": number(100 * mean(v["off_corrected"] for v in wrong), 1),
            "others_worse": words[sum(abs(gap(v, "corrected")) > abs(gap(v, "own")) for v in york)],
            "others_off_own": f"{100 * o['york']['off']['own']:.1f}",
            "others_off_corrected": f"{100 * o['york']['off']['corrected']:.1f}",
            "others_outcome": outcome([c["supported"] for c in o["criteria"].values()], len(r["encoders"])),
        }
    if "sources" in r:  # no case recorded twice, the pairs of sources and the encoders that may be used commercially
        licences = {e: v["licence"] for e, v in (r["encoders"] | r["more"]).items()}
        rows = [(name, p["links"], v) for name, p in r["sources"]["pairs"].items()
                for e, v in p["encoders"].items() if licences[e] in OPEN]  # fmt: skip
        whole = lambda key, some: sum(n * v[key] for _, n, v in some) / sum(n for _, n, _ in some)  # noqa: E731
        london = [row for row in rows if row[0].startswith("London")]
        out |= {f"src_{k}": number(100 * whole(c, rows)) + "%"
                for k, c in (("own", "own"), ("true", "accuracy"), ("corrected", "corrected"))}  # fmt: skip
        out["src_london_corrected"] = number(100 * (whole("corrected", london) - whole("accuracy", london)))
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
    p.add_argument("pages", nargs="*", default=["index.html", "results.html", "correct.html"])
    a = p.parse_args()
    source = (a.root / "data" / "results.js").read_text()
    data = json.loads(source.removeprefix("window.RESULTS = ").rstrip().removesuffix(";"))
    every = list(data["encoders"])
    free = [e for e in every if data["encoders"][e]["licence"] in OPEN]
    used, stale = {}, []
    for name in a.pages:
        page = a.root / name
        text = page.read_text()
        known = facts(data, every if name == "results.html" else free)

        def fill(m, name=name, known=known):
            if m[1] not in known:
                sys.exit(f"{name}: no fact is called {m[1]!r}")
            used[m[1]] = f"{known[m[1]]:30s}{name}"
            return f'<span data-fact="{m[1]}">{known[m[1]]}</span>'

        new = re.sub(r'<span data-fact="([^"]+)">[^<]*</span>', fill, text)
        if new != text:
            stale.append(name)
            if not a.check:
                page.write_text(new)
    if unused := sorted(set(known) - set(used)):
        sys.exit(f"facts that no page uses: {', '.join(unused)}")
    if a.check and stale:
        sys.exit(f"out of date: {', '.join(stale)}; run python3 tools/bake.py")
    for k in sorted(used):
        print(f"{k:18s}{used[k]}")


if __name__ == "__main__":
    main()
