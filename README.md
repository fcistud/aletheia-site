# aletheia-site

The public website: <https://fcistud.github.io/aletheia-site/>. Plain HTML, CSS and JavaScript, no build step. The new pages make no
third-party requests; the archived ones load fonts from Google.

| Page | What it holds |
|---|---|
| `index.html` | How much of a reported accuracy is the scanner? The main results, for a general reader |
| `correct.html` | A calculator for the corrected accuracy. It runs in the browser and sends nothing anywhere |
| `results.html` | Every audit, rule and error rate, encoder by encoder |
| `sample-report.html` | What a scanner audit looks like: ten public slides, each scanned twice, and a classifier with a planted shortcut. It prints on A4 |
| `archive/` | The pages of March 2026, with a correction |
| `plan.sha256` | Fingerprints of the two analysis plans, pushed before the encoders shown here were analysed under them |

## Numbers

No result is typed by hand. The research repository writes the data files, and a script puts the numbers into the text:

```
python experiments/site_data.py --results results --out <site>/data/results.js --encoders phikonv2 phikon kaikob plip dinob
python experiments/site_correction.py --encoder dinob --results results --out <site>
python3 tools/bake.py             # in this repository; --check fails if a page is out of date
node tools/check_correct.js       # the calculator against results of the Python version
```

`tools/rename.py "New Name"` changes the name of the project on every page.

## Look at it locally

```
python3 -m http.server
```

## Credits

Tissue pictures: skin tumours of dogs on five scanners (Wilm et al., 2023), CC BY 4.0 according to its page, resized. Typeface: Instrument Sans, SIL Open Font License (`fonts/OFL-instrument-sans.txt`). Results for Phikon, Phikon-v2, Kaiko and PLIP
are shown for non-commercial research only.
