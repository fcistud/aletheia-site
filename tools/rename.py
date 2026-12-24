#!/usr/bin/env python3
"""Give the site another name.

    python3 tools/rename.py "New Name"

Changes the brand (every element marked data-brand) and the page titles. Repository links, the March 2026 archive and
the sentence that names projects of the same name need a person to read them; the script lists where they are.
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGES = ["index.html", "results.html", "correct.html", "sample-report.html", "archive/index.html"]

if len(sys.argv) != 2 or not sys.argv[1].strip() or re.search(r"[<>&]", sys.argv[1]):
    sys.exit(__doc__)
new = sys.argv[1].strip()
old = re.search(r"data-brand>([^<]+)<", (ROOT / "index.html").read_text())[1]
for name in PAGES:
    page = ROOT / name
    text = page.read_text()
    text, brands = re.subn(r"(data-brand>)[^<]+(<)", lambda m: m[1] + new + m[2], text)
    text = re.sub(r"<title>.*?</title>", lambda m: m[0].replace(old, new), text)
    page.write_text(text)
    print(f"{name}: {brands} brand names")
    for i, line in enumerate(text.splitlines(), 1):
        if old in line and old != new:
            print(f"  still says {old}, line {i}: {line.strip()[:110]}")
