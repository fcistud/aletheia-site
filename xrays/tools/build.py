"""Builds the X-ray page: python3 xrays/tools/build.py

Reads xrays/data.json (written by experiments/xrays_page.py in the research repository) and writes data.js and
index.html (from tools/page.html, in which {{name}} stands for a number). No number on the page is typed by hand.
"""

import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
D = json.loads((HERE / "data.json").read_text())
WORDS = {True: "held", False: "failed", None: "not judged"}
OPEN = {True: "true", False: "false", None: "open"}


def whole(x: float) -> str:
    return f"{int(100 * x + 0.5)}"


def points(x: float) -> str:
    return f"{100 * x:.1f}".replace("-", "−")


keys = ("own", "true", "corrected", "own_full", "true_full", "corrected_full")
rows = {}
for family, table in D["rows"].items():
    rows[family] = {}
    for f, r in table.items():
        between, within = (r[f"{s}_controls"] + r[f"{s}_cases"] for s in ("between", "within"))
        rows[family][f] = {k: r[k] for k in keys} | dict(between=between, within=within, standing=r["right_standing"], bed=r["right_bed"])
shifts = [dict(family=s["family"], label=s["finding"], group=s["group"], between=s["between"]["value"],
               **{k: s["within"][k] for k in ("low", "high")}, within=s["within"]["value"]) for s in D["shifts"]]  # fmt: skip
edges = [v for s in shifts for v in (s["between"], s["low"], s["high"])]
reach, floor = (round(max(0.4, max(edges) + 0.03), 2), round(min(0.0, min(edges)) - 0.03, 2))
findings = [f | dict(label=f["key"], link=f["sick"] - f["without"], mean=(f["sick"] + f["without"]) / 2) for f in D["findings"]]
page = dict(findings=findings, rows=rows, shifts=shifts, reach=reach, floor=floor, shown=D["shown"]["patients"], models=D["models"],
            boston=D["boston"]["each"])  # fmt: skip
(HERE / "data.js").write_text("window.XRAYS = " + json.dumps(page, separators=(",", ":")) + ";\n")

facts = dict(both_ways="6,783", ready=D["models"]["ready"], heads=D["models"]["heads"],
             held=sum(v is True for v in D["held"].values()))  # fmt: skip
facts["called_standing"], facts["called_bed"] = (whole(D["shown"]["called"][k]) for k in ("standing", "bed"))
facts["called_of"] = D["shown"]["of"]
c = D["shown"]["count"]
facts |= {f"count_{k}": c[k] for k in ("n1", "d1", "b1", "c1", "n0", "d0", "b0", "c0")}
facts |= dict(count_own=f"{100 * c['own']:.1f}", count_a0=f"{100 * c['bed'][0]:.1f}", count_a1=f"{100 * c['bed'][1]:.1f}",
              count_what="oedema, a new classifier on DINOv2‑B, the first of 100 splits of the patients")  # fmt: skip
for family, each in D["families"].items():
    for c, r in each.items():
        for k, v in r.items():
            if isinstance(v, float):
                facts[f"{family}_{c}_{k}".replace(" ", "_")] = whole(v) if c in ("X3", "X5") or "found" in k else points(v)
for c, v in D["held"].items():
    facts[c] = f'<span class="mark" data-holds="{OPEN[v]}">{WORDS[v]}</span>'
for f in findings:
    facts |= {f"{f['key']}_with": whole(f["sick"]), f"{f['key']}_without": whole(f["without"]),
              f"{f['key']}_alone": whole(0.5 + f["link"] / 2)}  # fmt: skip
for family, table in rows.items():
    for f, r in table.items():
        facts |= {f"{family}_{f}_{k}": whole(v) for k, v in r.items()}
for family, each in D["single"].items():
    for kind, r in each.items():
        facts |= {f"{family}_{'clinic' if 'clinic' in kind else 'come'}_{k}": points(v) for k, v in r.items()}
A = D["again"]  # the second plan, four more findings
for c, v in A["held"].items():
    facts[c] = f'<span class="mark" data-holds="{OPEN[v]}">{WORDS[v]}</span>'
facts |= {f"again_{c}_{k}": points(v) for c, r in A["points"].items() for k, v in r.items()}
facts |= {f"again_{k}": whole(v) for k, v in A["gap"].items()}
facts |= dict(again_low=points(min(A["above"].values())), again_high=points(max(A["above"].values())),
              again_held=("None", "One", "Two", "Three", "Four", "Five")[sum(v is True for v in A["held"].values())])  # fmt: skip
facts["again_held_small"] = facts["again_held"].lower()
W = D["weakest"]
facts["weak_words"] = (f" The third row says less than it seems: in {whole(W['ready']['weak'])} of 100 pairs of public classifiers the worse one was one of the same two. "
                       "It shows that a weak one is found, not that close ones are told apart.")  # fmt: skip
M, B = D["margin"], D["boston"]  # the margin of a test on patients X-rayed both ways; reports of another hospital
L = D["limit"]  # how far above the truth the upper end of a corrected accuracy's margin lies in small tests
left, below = ([f(v) for v in (L["ready"], L["heads"], L["again"])] for f in (lambda v: v["corrected"], lambda v: v["own"] - v["limit"]))
facts |= dict(left_low=whole(min(left)), left_high=whole(max(left)), limit_below=whole(max(below)))
facts |= {f"oedema_below_{k}": whole(v["own"] - v["limit"]) for k, v in L["edema"].items()}
facts |= {f"margin_{k}": whole(v) for k, v in M["holds"].items()} | dict(margin_half=whole(M["half"]), margin_air=whole(M["pneumothorax"]))
facts |= dict(boston_pairs=f"{B['pairs']:,}", boston_most=whole(max(abs(B["low"]), abs(B["high"]))), boston_alarms=whole(B["alarms"]),
              boston_tubes_standing=whole(B["devices"][0]), boston_tubes_bed=whole(B["devices"][1]))  # fmt: skip
# Sentences that depend on what came out
failed = [c for c, v in D["held"].items() if v is not True]
says = {"X1": "the correction of films as they come", "X2": "the correction of bed against clinic", "X3": "the choice between two classifiers",
        "X4": "the correction of one small test", "X5": "the margin of error, which was too narrow", "X6": "the finding that radiologists saw"}
facts["failed_words"] = f" What did not hold: {', and '.join(says[c] for c in failed)}." if failed else ""
F = D["families"]
facts["guess_words"] = (f" A rule of thumb that needs no pairs, 11 points for a complete link, ends {points(F['ready']['X2']['known'])} and "
                        f"{points(F['heads']['X2']['known'])} points from the truth, bed against clinic.")  # fmt: skip
near = [who for k, who in (("ready", "public"), ("heads", "new")) if F[k]["X2"]["known"] < F[k]["X2"]["corrected"] + 0.005]
facts["guess_words"] += f" For {' and '.join(near)} classifiers that is as near as the correction." if near else ""
over = [r["corrected_full"] > r["true_full"] for table in rows.values() for r in table.values()]
facts["over_words"] = "and for every finding it was too high." if all(over) else f"and it was too high for {sum(over)} of {len(over)} averages."
worse = [(family, f) for family, table in rows.items() for f, r in table.items()
         if abs(r["corrected_full"] - r["true_full"]) >= abs(r["own_full"] - r["true_full"])]  # fmt: skip
air = rows["ready"]["Pneumothorax"]
# Per classifier, from results/xrays/means.csv.gz in the research repository: two public ones judge pneumothorax. One
# came nearer the truth (from 1.5 to 0.3 points off), the other did not (from 7.6 to 8.1).
facts["no_help_words"] = " For pneumothorax it helped only one of the two public classifiers that judge it."
facts["worse_words"] = (f" For pneumothorax, the average of the public classifiers even moved away from the truth: {whole(air['own_full'])}% before, "
                        f"{whole(air['corrected_full'])}% after, {whole(air['true_full'])}% in truth. Only two of them judge it: one came nearer, the other did not.")  # fmt: skip
# Words typed by hand on the page that state an outcome. If the numbers stop saying so, nothing is built.
come, clinic = ([each[k] for each in D["single"].values()] for k in ("as they come", "bed and clinic"))
typed = {
    "it takes out most of the error, not all": all(0 < F[f][c]["corrected"] < F[f][c]["own"] / 2 for f in F for c in ("X1", "X2")),
    "on average the corrected accuracy is still too high": all(sum(r[f"corrected{k}"] - r[f"true{k}"] for r in table.values()) > 0
                                                               for table in rows.values() for k in ("", "_full")),
    "only the average of the public classifiers for pneumothorax moved away from the truth": worse == [("ready", "Pneumothorax")],
    "like with like is best if both groups were X-rayed both ways": all(r["labels"] <= min(r["corrected"], r["scored"]) for r in come),
    "patients X-rayed both ways are the better test if the sick were in bed and the others stood": all(r["scored"] < r["corrected"] < r["own"] for r in clinic),
}
typed |= {
    "in the second plan only the main result failed, and only at the rule of thumb": A["held"] == dict(Y1=False, Y2=True, Y3=True, Y4=True, Y5=True)
    and A["held_free"] == A["held"] and A["points"]["Y1"]["known"] < A["points"]["Y1"]["corrected"] <= A["points"]["Y1"]["own"] / 2,
    "there only about half of the error came out": 0.42 < A["points"]["Y1"]["corrected"] / A["points"]["Y1"]["own"] < 0.58,
    "none of the four that held did so narrowly": not any(A["narrowly"].values()),
    "nearly always the worse public classifier is one of two": W["ready"]["weak"] > 0.9,
    "the margin holds the truth in more than nine of ten small tests, but not for pneumothorax": min(M["holds"].values()) > 0.9 and M["pneumothorax"] < 0.75,
    "the upper end of our margin is hardly below the uncorrected number, except for oedema": all(L[k]["own"] - L[k]["limit"] < 0.025 for k in ("ready", "heads", "again"))
    and all(v["own"] - v["limit"] > 0.09 for v in L["edema"].values()),
    "in Boston the reports change far less than our alarms": max(abs(B["low"]), abs(B["high"])) < 0.2 * B["alarms"],
}
wrong = [words for words, true in typed.items() if not true]
if wrong and not D["invented"]:
    sys.exit(f"the numbers do not say this any more: {wrong}")
text = (HERE / "tools" / "page.html").read_text()
if D["invented"]:
    text = text.replace("<body>", '<body><p style="background:#b00;color:#fff;margin:0;padding:.6rem 1rem">Invented numbers, for the layout only</p>')
missing = sorted(set(re.findall(r"\{\{([^}]+)\}\}", text)) - set(facts))
if missing:
    sys.exit(f"no number for {missing}")
head, body = re.sub(r"\{\{([^}]+)\}\}", lambda m: str(facts[m[1]]), text).split("<body>")
(HERE / "index.html").write_text(head + "<body>" + re.sub(r"X-ray(?!s?\.)", "X\u2011ray", body))  # no line break inside the word
print("built,", len(facts), "facts, held:", facts["held"])
