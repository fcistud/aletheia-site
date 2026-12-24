/* The correction of a reported accuracy, as in src/aletheia/correct.py of the research repository. No dependencies, works in
   the browser and in Node. tools/check_correct.js compares it with results of the Python version. */
(function (root) {
  const sum = (v) => v.reduce((a, b) => a + b, 0);

  /* ---- Student's t: the distribution function by the incomplete beta function, its inverse by bisection ------------- */
  function logGamma(x) {
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    const y = x - 1, t = y + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (y + 0.5) * Math.log(t) - t + Math.log(c.slice(1).reduce((s, v, i) => s + v / (y + i + 1), c[0]));
  }
  function fraction(a, b, x) {
    const tiny = 1e-300, fix = (v) => (Math.abs(v) < tiny ? tiny : v);
    let c = 1, d = 1 / fix(1 - ((a + b) * x) / (a + 1)), h = d;
    for (let m = 1; m < 500; m++) {
      let k = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m));
      d = 1 / fix(1 + k * d); c = fix(1 + k / c); h *= d * c;
      k = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
      d = 1 / fix(1 + k * d); c = fix(1 + k / c);
      h *= d * c;
      if (Math.abs(d * c - 1) < 1e-15) break;
    }
    return h;
  }
  function incompleteBeta(a, b, x) {
    if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1;
    const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x));
    return x < (a + 1) / (a + b + 2) ? (front * fraction(a, b, x)) / a : 1 - (front * fraction(b, a, 1 - x)) / b;
  }
  /* The value that a t variable stays within on either side with probability ``inside``. */
  function reachOf(inside, freedom) {
    const outside = (t) => incompleteBeta(freedom / 2, 0.5, freedom / (freedom + t * t)), goal = 1 - inside;
    let lo = 0, hi = 1;
    while (outside(hi) > goal && hi < 1e12) hi *= 2;
    for (let i = 0; i < 200 && hi - lo > 1e-13 * hi; i++) { const mid = (lo + hi) / 2; if (outside(mid) > goal) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  /* ---- Counts, by label (rows) and scanner (columns) ------------------------------------------------------------------- */
  const zeros = (scanners) => [Array(scanners).fill(0), Array(scanners).fill(0)];
  const minus = (n, m) => n.map((row, y) => row.map((v, a) => v - m[y][a]));
  /* Covariance of the label with every scanner. */
  function links(n) {
    const all = sum(n.map(sum)), positive = sum(n[1]) / all;
    return n[1].map((v, a) => v / all - (positive * (n[0][a] + v)) / all);
  }
  const accuracy = (n, k) => sum(n[1].map((_, a) => k[1][a] + n[0][a] - k[0][a])) / sum(n.map(sum));
  /* Accuracy that the link adds: twice the covariances times the shares called positive. */
  const overstated = (cov, called) => 2 * sum(cov.map((v, a) => v * called[a]));
  /* Correlation of label and scanner; Cramér's V for more than two scanners. */
  function linkOf(n) {
    const all = sum(n.map(sum)), cov = links(n), prior = n.map((r) => sum(r) / all);
    const v = Math.sqrt(sum(cov.map((c, a) => { const share = (n[0][a] + n[1][a]) / all; return share > 0 ? (c * c) / share : 0; })) / (prior[0] * prior[1]));
    return cov.length === 2 && cov[1] < 0 ? -v : v;
  }

  function jackknife(leftOut) {
    const n = leftOut.length, mean = sum(leftOut) / n;
    return [Math.sqrt(((n - 1) / n) * sum(leftOut.map((v) => (v - mean) ** 2))), n - 1];
  }
  function together(parts) {
    const total = Math.sqrt(sum(parts.map(([s]) => s * s)));
    if (total === 0) return [0, sum(parts.map(([, f]) => f))];
    return [total, total ** 4 / sum(parts.map(([s, f]) => (f ? s ** 4 / f : 0)))];
  }

  /* y and call: 0 or 1; a: scanner from 0; twice: per rescanned tile one call for each scanner. */
  function correct({ y, a, call, slide, twice, twiceSlide, interval = 0.95 }) {
    const scanners = twice[0].length, own = new Map(), scans = new Map();
    y.forEach((v, i) => {
      if (!own.has(slide[i])) own.set(slide[i], { n: zeros(scanners), k: zeros(scanners) });
      const s = own.get(slide[i]); s.n[v][a[i]] += 1; s.k[v][a[i]] += call[i];
    });
    twice.forEach((calls, i) => {
      if (!scans.has(twiceSlide[i])) scans.set(twiceSlide[i], { m: 0, h: Array(scanners).fill(0) });
      const s = scans.get(twiceSlide[i]); s.m += 1; calls.forEach((v, j) => { s.h[j] += v; });
    });
    if (own.size < 2 || scans.size < 2) throw new Error("the interval needs at least two slides in the test and two rescanned slides");
    const add = (list, key) => list.reduce((t, s) => t.map((row, i) => row.map((v, j) => v + s[key][i][j])), zeros(scanners));
    const slides = [...own.values()], panel = [...scans.values()], whole = add(slides, "n"), right = add(slides, "k");
    const tiles = sum(panel.map((s) => s.m)), calls = panel[0].h.map((_, j) => sum(panel.map((s) => s.h[j])));
    const called = calls.map((v) => v / tiles), cov = links(whole), over = overstated(cov, called), reported = accuracy(whole, right);
    const parts = [
      jackknife(slides.map((s) => { const n = minus(whole, s.n); return accuracy(n, minus(right, s.k)) - overstated(links(n), called); })),
      jackknife(panel.map((s) => -overstated(cov, calls.map((v, j) => (v - s.h[j]) / (tiles - s.m))))),
    ];
    const [error, freedom] = together(parts), reach = error * reachOf(interval, freedom);
    const all = y.length, prior = whole.map((r) => sum(r) / all), share = whole[0].map((v, j) => (v + whole[1][j]) / all);
    const rate = whole.map((row, i) => row.map((n, j) => (i ? right[1][j] / n : 1 - right[0][j] / n)));
    return {
      own: reported, corrected: reported - over, low: Math.max(0, reported - over - reach), high: Math.min(1, reported - over + reach),
      overstated: over, link: linkOf(whole), called, changed: sum(twice.map((v) => (v.some((c) => c !== v[0]) ? 1 : 0))) / twice.length,
      reweighted: sum(prior.map((p, i) => p * sum(rate[i].map((v, j) => v * share[j])))), error, freedom, errorTest: parts[0][0], errorRescans: parts[1][0],
      counts: whole,
    };
  }

  /* ---- Tables ------------------------------------------------------------------------------------------------------- */
  const NEEDED = { "own test": ["label", "scanner", "call", "slide"], rescans: ["slide", "tile", "scanner", "call"] };
  const MISSING = new Set(["", "NA", "N/A", "NaN", "nan", "null", "NULL", "None"]);

  function parse(text) {
    const src = text.replace(/^\uFEFF/, ""), head = src.split(/\r?\n/, 1)[0];
    const sep = [",", ";", "\t"].sort((p, q) => head.split(q).length - head.split(p).length)[0];
    const rows = []; let row = [], cell = "", quoted = false;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (quoted) { if (c !== '"') cell += c; else if (src[i + 1] === '"') { cell += c; i++; } else quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c !== "\r") cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    const names = (rows.shift() || []).map((v) => v.trim().toLowerCase());
    return rows.filter((r) => r.some((v) => v.trim() !== "")).map((r) => Object.fromEntries(names.map((k, i) => [k, (r[i] ?? "").trim()])));
  }

  function fromTables(own, rescans, interval = 0.95) {
    for (const [name, t] of [["own test", own], ["rescans", rescans]]) {
      if (!t.length) throw new Error(`the table of the ${name} is empty`);
      const lacking = NEEDED[name].filter((c) => !(c in t[0]));
      if (lacking.length) throw new Error(`the table of the ${name} has no column ${lacking.join(", ")}`);
      if (t.some((r) => NEEDED[name].some((c) => MISSING.has(r[c])))) throw new Error(`the table of the ${name} has empty cells`);
    }
    const labels = [...new Set(own.map((r) => r.label))].sort();
    if (labels.length !== 2) throw new Error(`the correction needs a label with two values, this one has ${labels.length}`);
    const strange = [...new Set([...own, ...rescans].map((r) => r.call))].filter((c) => !labels.includes(c)).sort();
    if (strange.length) throw new Error(`calls have to use the words of the label (${labels.join(", ")}), not ${strange[0]}`);
    const scanners = [...new Set(own.map((r) => r.scanner))].sort();
    if (scanners.length < 2) throw new Error("the test holds only one scanner, so it cannot say anything about a link");
    const seen = new Set(rescans.map((r) => r.scanner)), lacking = scanners.filter((s) => !seen.has(s));
    if (lacking.length) throw new Error(`no rescanned tile from scanner ${lacking[0]}`);
    const code = new Map(scanners.map((s, i) => [s, i])), tiles = new Map();
    rescans.filter((r) => code.has(r.scanner)).forEach((r) => {
      const key = JSON.stringify([r.slide, r.tile]);
      if (!tiles.has(key)) tiles.set(key, { slide: r.slide, calls: Array(scanners.length).fill(null) });
      const t = tiles.get(key), j = code.get(r.scanner);
      if (t.calls[j] !== null) throw new Error("a rescanned tile appears twice on the same scanner");
      t.calls[j] = r.call === labels[1] ? 1 : 0;
    });
    const full = [...tiles.values()].filter((t) => t.calls.every((c) => c !== null));
    if (!full.length) throw new Error("no rescanned tile was seen on every scanner of the test");
    const c = correct({
      y: own.map((r) => (r.label === labels[1] ? 1 : 0)), a: own.map((r) => code.get(r.scanner)), call: own.map((r) => (r.call === labels[1] ? 1 : 0)),
      slide: own.map((r) => r.slide), twice: full.map((t) => t.calls), twiceSlide: full.map((t) => t.slide), interval,
    });
    return { ...c, scanners, labels, positive: labels[1], tiles: own.length, slides: new Set(own.map((r) => r.slide)).size, rescannedTiles: full.length,
      rescannedSlides: new Set(full.map((t) => t.slide)).size, dropped: tiles.size - full.length, interval };
  }

  /* Without an interval, from counts that fit on a slip of paper: tiles by label and scanner, and shares called positive. */
  function fromCounts(own, counts, called) {
    const over = overstated(links(counts), called);
    return { own, overstated: over, corrected: own - over, link: linkOf(counts), called, counts };
  }

  const api = { correct, fromTables, fromCounts, parse, reachOf, links, linkOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Correct = api;
})(typeof window !== "undefined" ? window : globalThis);
