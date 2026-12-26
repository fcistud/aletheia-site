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

  /* The value below which a beta variable lies with probability ``p``. */
  function betaAt(p, a, b) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 200 && hi - lo > 1e-15; i++) { const mid = (lo + hi) / 2; if (incompleteBeta(a, b, mid) < p) lo = mid; else hi = mid; }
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
  /* Share of the positive tiles from the second scanner minus that of the negative ones. With more than two scanners: the
     share of the positive tiles that would have to come from another scanner to be spread like the negative ones. */
  function linkOf(n) {
    const each = n.map(sum), gap = n[1].map((v, a) => v / each[1] - n[0][a] / each[0]), v = sum(gap.map(Math.abs)) / 2;
    return gap.length === 2 && gap[1] < 0 ? -v : v;
  }

  function jackknife(leftOut) {
    const n = leftOut.length, mean = sum(leftOut) / n;
    return [Math.sqrt(((n - 1) / n) * sum(leftOut.map((v) => (v - mean) ** 2))), n - 1];
  }
  function together(parts) {
    const total = Math.sqrt(sum(parts.map(([s]) => s * s)));
    if (total < 1e-12) return [0, /* rounding is no spread */ sum(parts.map(([, f]) => f))];
    return [total, total ** 4 / sum(parts.map(([s, f]) => (f ? s ** 4 / f : 0)))];
  }

  /* Share called positive on every scanner, with all rescanned slides and without one slide each (by its name). A slide
     counts alike on every scanner, whatever its number of tiles there: the scans need not show the same tiles. */
  function calledPositive(twice, slide) {
    const panel = new Map(), scanners = twice[0].map((_, j) => j);
    twice.forEach((calls, i) => {
      if (!panel.has(slide[i])) panel.set(slide[i], { m: scanners.map(() => 0), h: scanners.map(() => 0) });
      const s = panel.get(slide[i]); calls.forEach((v, j) => { if (v !== null) { s.m[j] += 1; s.h[j] += v; } });
    });
    const slides = [...panel.values()].map(({ m, h }) => {
      if (m.some((v) => !v)) throw new Error("a rescanned slide lacks a scanner");
      return { m, rate: h.map((v, j) => v / m[j]) };
    });
    const whole = scanners.map((j) => sum(slides.map((s) => s.m[j]))), mean = (f) => sum(scanners.map(f)) / scanners.length;
    const every = scanners.map((b) => scanners.map((j) => sum(slides.map((s) => s.m[b] * s.rate[j]))));
    return {
      all: scanners.map((j) => mean((b) => every[b][j] / whole[b])),
      without: new Map([...panel.keys()].map((name, i) => {
        const s = slides[i];
        return [name, scanners.map((j) => mean((b) => (every[b][j] - s.m[b] * s.rate[j]) / (whole[b] - s.m[b])))];
      })),
    };
  }

  /* As many independent tiles say as much as these slides with ``tiles`` each: calls on a slide go together, here with a correlation of 0.1 unless another is given. */
  const TOGETHER = 0.1, independent = (tiles, together = TOGETHER) => sum(tiles) ** 2 / sum(tiles.map((n) => n * (1 + together * Math.max(n - 1, 0))));

  /* Limits of a share that was counted on so many ``tiles`` of each slide (Korn and Graubard, 1998). They have a width even if all slides
     agree. The exact limits are wide enough if the tiles are worth as many. The others (Jeffreys) are shorter and right on average over all shares. */
  function limits(share, error, tiles, interval, exact = true) {
    const all = sum(tiles), most = independent(tiles);
    let worth = error === 0 ? most : Math.min(most, (share * (1 - share)) / error ** 2);
    if (all > tiles.length) worth *= (reachOf(interval, all - 1) / reachOf(interval, tiles.length - 1)) ** 2;
    const hits = share * worth, side = (1 + interval) / 2, more = exact ? 1 : 0.5, less = 1 - more;
    return [share > 0 ? betaAt(1 - side, hits + less, worth - hits + more) : 0, share < 1 ? betaAt(side, hits + more, worth - hits + less) : 1];
  }

  /* Limits of the share of right calls from the numbers alone, so they have a width even if no call is wrong. Every mix of label and
     scanner counts for itself (Price and Bonett, 2004), because the link belongs to the test and is not left to chance. */
  function rights(n, k, slides, interval = 0.95) {
    const mixes = n.flatMap((row, i) => row.map((v, j) => [v, i ? k[1][j] : v - k[0][j]])).filter(([v]) => v > 0), more = 2 / mixes.length, all = sum(mixes.map(([v]) => v));
    const parts = mixes.map(([v, right]) => { const share = (right + more) / (v + 2 * more), weight = v / all; return [weight * share, (weight ** 2 * share * (1 - share)) / (v + 2 * more)]; });
    const middle = sum(parts.map((p) => p[0])), reach = reachOf(interval, slides - 1) * Math.sqrt(sum(parts.map((p) => p[1])));
    return [middle - reach, middle + reach];
  }

  /* How far the corrected accuracy may lie below and above its value because only these slides were rescanned. A rescanned tile
     takes at most ``most`` off the accuracy, if the scanner turns its call with the link, and adds as much, if it turns the call
     against the link. The limits of both shares are joined by the root of the sum of squares (Zou and Donner, 2008). If the scans
     are not matched, each slide says how its share of calls turns. */
  function pulls(twice, slide, cov, interval = 0.95) {
    const most = sum(cov.map(Math.abs)), panel = new Map(), scanners = cov.map((_, j) => j);
    if (most < 1e-12) return [0, 0];
    const pullOf = (calls) => (2 * sum(cov.map((v, a) => v * calls[a]))) / most, matched = twice.every((calls) => calls.every((v) => v !== null));
    twice.forEach((calls, i) => {
      if (!panel.has(slide[i])) panel.set(slide[i], { weight: 0, withLink: 0, against: 0, m: scanners.map(() => 0), h: scanners.map(() => 0) });
      const s = panel.get(slide[i]);
      if (matched) { const p = pullOf(calls); s.weight += 1; s.withLink += Math.max(p, 0); s.against += Math.max(-p, 0); }
      else calls.forEach((v, j) => { if (v !== null) { s.m[j] += 1; s.h[j] += v; } });
    });
    const slides = [...panel.values()], whole = scanners.map((j) => sum(slides.map((s) => s.m[j])));
    if (!matched) slides.forEach((s) => {
      const p = pullOf(s.h.map((v, j) => v / s.m[j]));
      s.weight = sum(s.m.map((v, j) => v / whole[j])) / scanners.length; s.withLink = s.weight * Math.max(p, 0); s.against = s.weight * Math.max(-p, 0);
    });
    const tiles = matched ? slides.map((s) => s.weight) : scanners.map((j) => slides.map((s) => s.m[j])).reduce((p, q) => (independent(q) < independent(p) ? q : p));
    const all = sum(slides.map((s) => s.weight));
    let below = 0, above = 0;
    for (const key of ["withLink", "against"]) {
      const h = sum(slides.map((s) => s[key])), raw = Math.min(1, Math.max(0, h / all)), share = Math.abs(raw - Math.round(raw)) < 1e-9 ? Math.round(raw) : raw;
      const [spread] = jackknife(slides.map((s) => (h - s[key]) / (all - s.weight)));
      const [low, high] = limits(share, spread > 1e-9 ? spread : 0, tiles, interval, false);
      const [down, up] = key === "withLink" ? [high - share, share - low] : [share - low, high - share];
      below += down ** 2; above += up ** 2;
    }
    return [most * Math.sqrt(below), most * Math.sqrt(above)];
  }

  /* Share of the tiles whose call is not the same on all scanners, and its interval. Missing if the scans are not matched. */
  function changes(twice, slide, interval = 0.95) {
    const panel = new Map();
    twice.forEach((calls, i) => {
      if (calls.some((v) => v === null)) return;
      if (!panel.has(slide[i])) panel.set(slide[i], { m: 0, h: 0 });
      const s = panel.get(slide[i]); s.m += 1; s.h += calls.some((c) => c !== calls[0]) ? 1 : 0;
    });
    const slides = [...panel.values()], m = sum(slides.map((s) => s.m)), h = sum(slides.map((s) => s.h)), share = h / m;
    if (slides.length < 2) return { share, low: NaN, high: NaN };
    const [error] = jackknife(slides.map((s) => (h - s.h) / (m - s.m))), [low, high] = limits(share, error, slides.map((s) => s.m), interval);
    return { share, low, high };
  }

  /* y and call: 0 or 1; a: scanner from 0; twice: per rescanned tile one call for each scanner, null where it was not seen.
     joint: slides with the same name in the test and in the rescans are the same slides, so each is left out of both at once.
     The interval never says less than ``rights`` and ``pulls``: slides that all agree are no proof if they are few. */
  function correct({ y, a, call, slide, twice, twiceSlide, interval = 0.95, joint = false }) {
    const scanners = twice[0].length, own = new Map();
    y.forEach((v, i) => {
      if (!own.has(slide[i])) own.set(slide[i], { n: zeros(scanners), k: zeros(scanners) });
      const s = own.get(slide[i]); s.n[v][a[i]] += 1; s.k[v][a[i]] += call[i];
    });
    if (own.size < 2 || new Set(twiceSlide).size < 2) throw new Error("the interval needs at least two slides in the test and two rescanned slides");
    const add = (list, key) => list.reduce((t, s) => t.map((row, i) => row.map((v, j) => v + s[key][i][j])), zeros(scanners));
    const slides = [...own.values()], whole = add(slides, "n"), right = add(slides, "k"), moved = changes(twice, twiceSlide, interval);
    const { all: called, without } = calledPositive(twice, twiceSlide);
    const cov = links(whole), over = overstated(cov, called), reported = accuracy(whole, right);
    const estimate = (s, calls) => { const n = s ? minus(whole, s.n) : whole; return accuracy(n, s ? minus(right, s.k) : right) - overstated(links(n), calls); };
    const parts = [jackknife(slides.map((s) => estimate(s, called))), jackknife([...without.values()].map((v) => -overstated(cov, v)))];
    const every = [...new Set([...own.keys(), ...without.keys()])];
    const [error, freedom] = joint ? jackknife(every.map((s) => estimate(own.get(s), without.get(s) || called))) : together(parts), reach = error * reachOf(interval, freedom);
    const [reachTest, spread] = parts.map(([e, f]) => e * reachOf(interval, f)), [less, more] = pulls(twice, twiceSlide, cov, interval);
    const worth = independent(slides.map((s) => sum(s.n.flat()))) / y.length, times = (t) => t.map((row) => row.map((v) => worth * v));  // tiles of a slide are often wrong together
    const [least, most] = rights(times(whole), times(right), slides.length, interval);
    const down = Math.max(reachTest, reported - least), up = Math.max(reachTest, most - reported);
    const below = Math.max(reach, Math.hypot(down, less)), above = Math.max(reach, Math.hypot(up, more));
    const all = y.length, prior = whole.map((r) => sum(r) / all), share = whole[0].map((v, j) => (v + whole[1][j]) / all);
    const rate = whole.map((row, i) => row.map((n, j) => (i ? right[1][j] / n : 1 - right[0][j] / n)));
    return {
      own: reported, corrected: reported - over, low: Math.max(0, reported - over - below), high: Math.min(1, reported - over + above),
      overstated: over, link: linkOf(whole), called, changed: moved.share, changedLow: moved.low, changedHigh: moved.high,
      reweighted: sum(prior.map((p, i) => p * sum(rate[i].map((v, j) => v * share[j])))), error, freedom, errorTest: parts[0][0], errorRescans: parts[1][0],
      reachTest: (down + up) / 2, reachRescans: Math.max(spread, (less + more) / 2),
      counts: whole,
    };
  }

  /* ---- Tables ------------------------------------------------------------------------------------------------------- */
  const NEEDED = { "own test": ["label", "scanner", "call", "slide"], rescans: ["slide", "scanner", "call"] };
  /* The sum is the same for any two devices that can record the same case, so the columns may have other names. */
  const OTHER_WORDS = { scanner: ["device", "camera"], slide: ["patient"], tile: ["lesion", "eye"] };
  const MISSING = new Set(["", "NA", "N/A", "n/a", "#N/A", "NaN", "nan", "null", "NULL", "None"]);

  function parse(text, name = "a table") {
    const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/^\s*\n/, ""), head = src.split("\n", 1)[0];
    const sep = [",", ";", "\t"].sort((p, q) => head.split(q).length - head.split(p).length)[0];
    const rows = []; let row = [], cell = "", quoted = false;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (quoted) { if (c !== '"') cell += c; else if (src[i + 1] === '"') { cell += c; i++; } else quoted = false; }
      else if (c === '"' && cell.trim() === "") { cell = ""; quoted = true; } // elsewhere in a cell it is a character like any other, as in 5"
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    const names = (rows.shift() || []).map((v) => v.trim().toLowerCase()), again = names.find((n, i) => n && names.indexOf(n) !== i);
    if (again) throw new Error(`${name} has two columns named ${again}`);
    if (rows.some((r) => r.slice(names.length).some((v) => v.trim() !== ""))) throw new Error(`${name} has rows with more cells than its first line. Do the numbers have a decimal comma?`);
    return rows.filter((r) => r.some((v) => v.trim() !== "")).map((r) => Object.fromEntries(names.map((k, i) => [k, (r[i] ?? "").trim()])));
  }

  /* Does the model give one answer per slide (or whatever ``group`` names), and no more than that? */
  function once(own, rescans, group) {
    const has = (t, c) => t.length > 0 && c in t[0], named = (name) => [name, ...OTHER_WORDS[name]];
    const scanner = named("scanner").find((c) => has(rescans, c)), tiles = named("tile").some((c) => has(own, c) || has(rescans, c));
    if (tiles || !scanner || !has(rescans, group)) return false;
    const single = (t, key) => new Set(t.map(key)).size === t.length;
    return single(rescans, (r) => JSON.stringify([r[group], r[scanner]])) && (!has(own, group) || single(own, (r) => r[group]));
  }

  /* The tables with the column names of this program, and the words that they use themselves. If the model gives one answer
     per slide, the slide stands where a tile stands otherwise, and the patient where the slide stands. */
  function inOurWords(own, rescans) {
    const words = {}; let both = [own, rescans];
    const whole = both.every((t) => t.length && "patient" in t[0]) && once(own, rescans, "slide");
    if (whole) both = both.map((t) => t.map(({ patient, slide, ...rest }) => ({ ...rest, slide: patient, ...(slide === undefined ? {} : { tile: slide }) })));
    for (const [name, others] of Object.entries(OTHER_WORDS)) {
      const theirs = both.map((t) => (t.length && !(name in t[0]) ? others.find((o) => o in t[0]) : undefined));
      words[name] = theirs.find((o) => o) || name;
      both = both.map((t, i) => (theirs[i] ? t.map(({ [theirs[i]]: v, ...rest }) => ({ ...rest, [name]: v })) : t));
    }
    if (whole) Object.assign(words, { slide: "patient", tile: "slide" });
    else if (both[0].length && "slide" in both[0][0] && once(...both, "slide")) { both[1] = both[1].map((r) => ({ ...r, tile: r.slide })); words.tile = words.slide; }
    return [...both, words];
  }

  /* A column patient that ``inOurWords`` did not take: only one table has it, or the model answers per tile. */
  const unusedIn = (...tables) => tables.some((t) => t.length > 0 && "patient" in t[0]);

  /* The two labels and the scanners of the test. Says in words what does not fit. */
  function checked(own, rescans) {
    for (const [name, t] of [["own test", own], ["rescans", rescans]]) {
      if (!t.length) throw new Error(`the table of the ${name} is empty`);
      const lacking = NEEDED[name].filter((c) => !(c in t[0]));
      if (lacking.length) throw new Error(`the table of the ${name} has no column ${lacking.map((c) => (OTHER_WORDS[c] ? `${c} (or ${OTHER_WORDS[c][0]})` : c)).join(", ")}`);
      const used = [...NEEDED[name], "tile"].filter((c) => c in t[0]);
      const gap = used.find((c) => t.some((r) => MISSING.has(r[c])));
      if (gap) throw new Error(`the table of the ${name} has empty cells in the column ${gap} (NA, None and null count as empty)`);
    }
    const labels = [...new Set(own.map((r) => r.label))].sort();
    if (labels.length !== 2) throw new Error(`the correction needs a label with two values, this one has ${labels.length}`);
    const strange = [...new Set([...own, ...rescans].map((r) => r.call))].filter((c) => !labels.includes(c)).sort();
    if (strange.length) throw new Error(`calls have to use the words of the label (${labels.join(", ")}), not ${strange[0]}`);
    return [labels, [...new Set(own.map((r) => r.scanner))].sort()];
  }

  /* The calls on the rescans, one row per tile, with the slide of each row and what was counted and left out. */
  function seenOn(rescans, scanners, positive) {
    const code = new Map(scanners.map((s, i) => [s, i])), rows = rescans.filter((r) => code.has(r.scanner)), matched = "tile" in rescans[0];
    const blank = () => Array(scanners.length).fill(null), yes = (r) => (r.call === positive ? 1 : 0);
    let full, dropped;
    if (matched) {
      const tiles = new Map();
      rows.forEach((r) => {
        const key = JSON.stringify([r.slide, r.tile]);
        if (!tiles.has(key)) tiles.set(key, { slide: r.slide, calls: blank() });
        const t = tiles.get(key), j = code.get(r.scanner);
        if (t.calls[j] !== null) throw new Error("a rescanned tile appears twice on the same scanner");
        t.calls[j] = yes(r);
      });
      full = [...tiles.values()].filter((t) => t.calls.every((c) => c !== null)); dropped = tiles.size - full.length;
      if (!full.length) throw new Error("no rescanned tile was seen on every scanner (if the scans are not matched, leave out the column tile)");
    } else {
      const on = new Map();
      rows.forEach((r) => { if (!on.has(r.slide)) on.set(r.slide, new Set()); on.get(r.slide).add(r.scanner); });
      const whole = rows.filter((r) => on.get(r.slide).size === scanners.length);
      if (!whole.length) throw new Error("no rescanned slide was seen on every scanner");
      full = whole.map((r) => { const calls = blank(); calls[code.get(r.scanner)] = yes(r); return { slide: r.slide, calls }; }); dropped = rows.length - whole.length;
    }
    const twiceSlide = full.map((t) => t.slide);
    return { twice: full.map((t) => t.calls), twiceSlide, rescannedTiles: full.length, rescannedSlides: new Set(twiceSlide).size, dropped, matched };
  }

  function fromTables(ownTest, seenTwice, interval = 0.95) {
    const [own, rescans, words] = inOurWords(ownTest, seenTwice), [labels, scanners] = checked(own, rescans);
    if (scanners.length < 2) throw new Error(`the test holds only one ${words.scanner}, so there is no link to correct`);
    const seen = new Set(rescans.map((r) => r.scanner)), lacking = scanners.filter((s) => !seen.has(s));
    if (lacking.length) throw new Error(`the second table holds nothing from the ${words.scanner} ${lacking[0]}`);
    const code = new Map(scanners.map((s, i) => [s, i])), { twice, twiceSlide, ...about } = seenOn(rescans, scanners, labels[1]);
    const tested = new Set(own.map((r) => r.slide)), shared = [...new Set(twiceSlide)].filter((s) => tested.has(s)).length;
    const c = correct({
      y: own.map((r) => (r.label === labels[1] ? 1 : 0)), a: own.map((r) => code.get(r.scanner)), call: own.map((r) => (r.call === labels[1] ? 1 : 0)),
      slide: own.map((r) => r.slide), twice, twiceSlide, interval, joint: shared > 0,
    });
    if (c.low - c.high > 1e-9) { // the whole interval lies outside
      throw new Error(`the model would be right for ${(100 * c.corrected).toFixed(0)}% of the ${words.tile}s, so the ${words.scanner} does not move the calls in the second table as it does in the test (are the names of the ${words.scanner}s the right way round?)`);
    }
    return { ...c, scanners, labels, positive: labels[1], tiles: own.length, slides: tested.size, ...about, shared, interval, words, unused: unusedIn(own, rescans) };
  }

  /* The calls that change, for a test whose tiles all come from one scanner. */
  function oneScanner(ownTest, seenTwice, interval = 0.95) {
    const [own, rescans, words] = inOurWords(ownTest, seenTwice), [labels, [home]] = checked(own, rescans), others = [...new Set(rescans.map((r) => r.scanner))].filter((s) => s !== home).sort();
    if (!others.length || !rescans.some((r) => r.scanner === home)) throw new Error(`the second table has to hold ${home}, as in the test, and another ${words.scanner}`);
    if (!("tile" in rescans[0])) throw new Error("the calls that change can only be counted if a column tile names the same tiles on all scans");
    const { twice, twiceSlide, ...about } = seenOn(rescans, [home, ...others], labels[1]);
    if (about.rescannedSlides < 2) throw new Error("the interval needs at least two rescanned slides");
    return { ...changes(twice, twiceSlide, interval), own: own.filter((r) => r.label === r.call).length / own.length, home, others, tiles: own.length,
      slides: new Set(own.map((r) => r.slide)).size, ...about, interval, words, unused: unusedIn(own, rescans) };
  }

  /* Without an interval, from counts that fit on a slip of paper: tiles by label and scanner, and shares called positive. */
  function fromCounts(own, counts, called) {
    const over = overstated(links(counts), called);
    return { own, overstated: over, corrected: own - over, link: linkOf(counts), called, counts };
  }

  const api = { correct, fromTables, fromCounts, oneScanner, inOurWords, changes, parse, reachOf, independent, TOGETHER, links, linkOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Correct = api;
})(typeof window !== "undefined" ? window : globalThis);
