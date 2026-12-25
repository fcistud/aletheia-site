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
| `plan.sha256` | Fingerprints of the six analysis plans and of the criteria for models that others trained, pushed before the encoders and models shown here were analysed under them |

## Numbers

Tables, charts and the marked numbers in the text (`data-fact`) are not typed by hand. The research repository writes the data files, and a script puts the numbers into the text:

```
python experiments/site_data.py --results results --out <site>/data/results.js --encoders phikonv2 phikon kaikob plip dinob
python experiments/site_correction.py --encoder dinob --results results --out <site>
python experiments/prostate_example.py --out <site>/data           # the example of the calculator with one answer per slide
python experiments/site_data.py --spots <site>/img/spots.webp     # the six skin lesions on two devices
python experiments/site_data.py --biopsy <site>/img/biopsy.webp   # six spots of a biopsy on three scanners
python3 tools/bake.py             # in this repository; --check fails if a page is out of date
node tools/check_correct.js       # the calculator against results of the Python version
```

`python3 tools/rename.py "New Name"` changes the name and the titles on the five new pages, and lists where the old name still stands.

## Look at it locally

```
python3 -m http.server
```

## Credits

Tissue pictures: skin tumours of dogs on five scanners (Wilm et al., 2023), CC BY 4.0 according to its page, resized. Prostate biopsies: PAR data set (Muhammad Ali et al., 2026), University of Turku, CC BY 4.0, cut out and resized. Skin lesions: Memorial Sloan Kettering Cancer Center and
Hospital Italiano de Buenos Aires, ISIC Archive, CC BY 4.0 and CC0, resized. Typeface: Instrument Sans, SIL Open Font License (`fonts/OFL-instrument-sans.txt`). Results for Phikon, Phikon-v2, Kaiko, PLIP, ConvNeXt V2-B, MONET and MAKE
are shown for non-commercial research only.
