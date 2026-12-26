#!/usr/bin/env python3
"""Invented exports and what the Python program says about them, for check_archive.js.

    PYTHONPATH=../../Aletheia/src python3 tools/make_archive_cases.py        (from the folder xrays)
"""

import io
import json
from dataclasses import asdict
from pathlib import Path

import numpy as np

from aletheia import archive

OUT = Path(__file__).with_name("archive_cases.json")


def export(rng: np.random.Generator, n: int, days: bool, words: bool, apart: str) -> str:
    rows = []
    for i in range(n):
        ill, films = rng.random() < 0.35, rng.integers(1, 6)
        leaning = rng.random()
        for _ in range(films):
            bed = rng.random() < (0.65 if ill else 0.25)
            finding = ill and rng.random() < 0.7
            alarm = rng.random() < 0.15 + 0.3 * bed + 0.35 * finding + 0.2 * leaning - 0.1
            day = int(rng.integers(0, 400))
            date = str(np.datetime64("2025-01-01") + np.timedelta64(day, "D")) if days else str(day)
            says = (["standing", "Bed"][bed], ["no", "Yes"][finding], ["no", "yes"][alarm]) if words else (["PA", "AP"][bed], int(finding), int(alarm))
            rows.append(apart.join(map(str, (f"P{i:04d}", date, *says))))
    return "\n".join([apart.join(archive.COLUMNS), *rows]) + "\n"


def main() -> None:
    rng, cases = np.random.default_rng(12), []
    for k, n in enumerate((12, 30, 60, 60, 120, 120, 250, 250, 500, 40, 40, 25)):
        text = export(rng, n, days=k % 2 == 0, words=k % 3 == 0, apart=",")
        cases.append(dict(text=text, says=asdict(archive.measure(archive.read(io.StringIO(text)), (0.95, 0.9, 0.99)[k % 3])), interval=(0.95, 0.9, 0.99)[k % 3]))
    calm = "patient,date,view,finding,alarm\n" + "".join(f"{g}{i},{v},{'PA AP'.split()[v]},{g},{g}\n" for g in (0, 1) for i in range(30) for v in ((0, 1) if i < 12 else (g,)))
    cases.append(dict(text=calm, says=asdict(archive.measure(archive.read(io.StringIO(calm)))), interval=0.95))
    text = export(rng, 80, days=True, words=False, apart=",").replace("-", "")  # dates as DICOM writes them
    cases.append(dict(text=text, says=asdict(archive.measure(archive.read(io.StringIO(text)))), interval=0.95))
    clinic = "patient,date,view,finding,alarm\n" + "".join(f"{g}{i},1,{'PA AP'.split()[g]},{g},{int(i % 4 > 0) if g else int(i % 5 == 0)}\n" for g in (0, 1) for i in range(20))
    cases.append(dict(text=clinic, says=asdict(archive.measure(archive.read(io.StringIO(clinic)))), interval=0.95))  # the sick in bed only
    pairs = "patient,date,view,finding,alarm\n" + "".join(f"{g}{i},{v},{'PA AP'.split()[v]},{g},{int(v and i % 3 == 0)}\n" for g in (0, 1) for i in range(30) for v in (0, 1))
    cases.append(dict(text=pairs, says=asdict(archive.measure(archive.read(io.StringIO(pairs)))), interval=0.95))
    for apart in (";", "\t"):  # Excel writes semicolons in many countries
        text = export(rng, 60, days=True, words=False, apart=apart)
        cases.append(dict(text=text, says=asdict(archive.measure(archive.read(io.StringIO(text)))), interval=0.95))
    for c in cases:
        c["only_pairs"] = archive.measure(archive.read(io.StringIO(c["text"]))).only_pairs
    OUT.write_text(json.dumps(cases))
    print(len(cases), "cases,", sum(c["says"]["corrected"] is None for c in cases), "without a corrected number")


if __name__ == "__main__":
    main()
