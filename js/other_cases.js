/* The corrected accuracy when no case was recorded twice, from other cases of the same two scanners or hospitals: as in
   src/aletheia/other_cases.py of the research repository. Needs js/correct.js, works in the browser and in Node.
   tools/check_correct.js compares it with results of the Python version. */
(function (root) {
  const OTHER_WORDS = { scanner: ["device", "camera", "source", "hospital"], slide: ["patient"], kind: ["diagnosis", "tissue"] };
  const NEEDED = { "own test": ["label", "scanner", "score", "slide"], "other cases": ["kind", "scanner", "score", "slide"] };
  const MISSING = new Set(["", "NA", "N/A", "n/a", "#N/A", "NaN", "nan", "null", "NULL", "None"]);
  const DRAWS = 2000, FEWEST = 5, HARDLY = 0.05, EDGE = 1e-6, MANY = 0.2, STEPS = 13; // samples for the interval; cases of a kind from each scanner, or its shift is left out; a link below this is none; a probability this close to 0 or 1 is cut there, and with more than this share of them we refuse; with fewer different scores they lie in steps too wide to be moved
  const sum = (v) => v.reduce((a, b) => a + b, 0), mean = (v) => sum(v) / v.length;
  const variance = (v) => { const m = mean(v); return sum(v.map((x) => (x - m) ** 2)) / (v.length - 1); };
  const { reachOf, independent, TOGETHER } = typeof module !== "undefined" && module.exports ? require("./correct.js") : root.Correct;

  /* The generator mulberry32 with seed 0, as in the Python version: numbers from 0 up to 1. */
  function random() {
    let a = 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  /* As numpy.quantile: linear between the two neighbours. */
  function quantile(sorted, q) { const at = q * (sorted.length - 1), k = Math.floor(at); return k + 1 < sorted.length ? sorted[k] + (at - k) * (sorted[k + 1] - sorted[k]) : sorted[k]; }

  /* Mean score from the second scanner minus that from the first, for every other kind. ``w`` counts each case. */
  function shifts(score, at, kind, kinds, w) {
    const total = new Float64Array(2 * kinds), n = new Float64Array(2 * kinds);
    for (let i = 0; i < score.length; i++) { const c = 2 * kind[i] + at[i]; total[c] += w[i] * score[i]; n[c] += w[i]; }
    return Array.from({ length: kinds }, (_, k) => total[2 * k + 1] / n[2 * k + 1] - total[2 * k] / n[2 * k]);
  }
  /* Accuracy, both labels alike, if both had the test's share of cases from the second scanner. Every case counts for both
     scanners, with its own score and with the one that it would have had from the other. ``apart`` is added to the shift of label 1
     and taken off that of label 0. */
  function withoutLink(score, y, at, shift, w, apart = 0) {
    const right = [0, 0, 0, 0], n = [0, 0]; let second = 0;
    for (let i = 0; i < score.length; i++) {
      n[y[i]] += w[i]; second += w[i] * at[i];
      const far = shift + (y[i] ? apart : -apart);
      for (let g = 0; g < 2; g++) { const there = at[i] === g ? score[i] : score[i] - (at[i] ? far : -far); if (there > 0 === (y[i] === 1)) right[2 * g + y[i]] += w[i]; }
    }
    const share = second / (n[0] + n[1]), alike = (g) => (right[2 * g] / n[0] + right[2 * g + 1] / n[1]) / 2;
    return (1 - share) * alike(0) + share * alike(1);
  }

  /* Correlation of the calls of a patient in this test (analysis of variance), but never less than TOGETHER. ``groups``: the calls of
     each patient. */
  function gathered(groups) {
    const cases = groups.map((v) => v.length), n = sum(cases), many = groups.length;
    if (many === 1 || many === n) return TOGETHER;
    const middle = sum(groups.map(sum)) / n, own = groups.map(mean);
    const between = sum(groups.map((v, g) => v.length * (own[g] - middle) ** 2)) / (many - 1), within = sum(groups.map((v, g) => sum(v.map((x) => (x - own[g]) ** 2)))) / (n - many);
    const total = between + ((n - sum(cases.map((v) => v * v)) / n) / (many - 1) - 1) * within;
    return total > 1e-20 ? Math.min(1, Math.max(TOGETHER, (between - within) / total)) : TOGETHER;
  }

  /* Limits of the mean of sensitivity and specificity from the numbers alone, so they have a width even if no call is wrong.
     ``right``: the share of a case's two scores that is judged rightly, each weighted by the share of its scanner in the test. The
     cases of a patient count for less than their number. */
  function rights(right, y, who, interval) {
    let middle = 0, spread = 0;
    for (const k of [0, 1]) {
      const cases = new Map(); let hits = 0, n = 0;
      y.forEach((v, i) => { if (v === k) { if (!cases.has(who[i])) cases.set(who[i], []); cases.get(who[i]).push(right[i]); hits += right[i]; n += 1; } });
      const groups = [...cases.values()], worth = independent(groups.map((v) => v.length), gathered(groups)), share = ((hits / n) * worth + 1) / (worth + 2);
      middle += share / 2; spread += (share * (1 - share)) / (worth + 2) / 4;
    }
    const reach = reachOf(interval, new Set(who).size - 1) * Math.sqrt(spread);
    return [middle - reach, middle + reach];
  }
  /* How far the mean shift of the test's two labels may lie from that of the other kinds, whose shifts are ``each``, and how far
     either of the two from their mean. ``eachTime``: the same with the patients drawn again, which tells how much of the distance
     between the kinds is chance, once what a patient does to all kinds alike is taken off. */
  function astray(each, eachTime, interval) {
    const kinds = each.length, middles = eachTime.map(mean), chance = sum(each.map((_, k) => variance(eachTime.map((v, d) => v[k] - middles[d])))) / (kinds - 1);
    const between = Math.max(variance(each), chance), apart = (between - chance) / 2, together = (between - chance) / kinds + variance(middles) + apart;
    return [together, apart].map((v) => reachOf(interval, kinds - 1) * Math.sqrt(v));
  }

  /* Scores are positive for label 1; y, at and otherAt are 0 or 1, kind counts from 0. The interval is the longer of two on either
     side. The first draws patients with replacement, one who is in both tables for both at once, and takes the shift from one kind
     drawn by chance. The second joins the reach of the test, that of the shift and that of the distance between the two labels. A single kind gives
     none. */
  function correct({ score, y, at, who, otherScore, otherAt, kind, otherWho, interval = 0.95 }) {
    const kinds = kind.reduce((a, b) => Math.max(a, b), 0) + 1, ones = (v) => new Float64Array(v.length).fill(1), each = shifts(otherScore, otherAt, kind, kinds, ones(otherScore)), shift = mean(each);
    const corrected = withoutLink(score, y, at, shift, ones(score)), names = new Map(), number = (v) => { if (!names.has(v)) names.set(v, names.size); return names.get(v); };
    const mine = who.map(number), theirs = otherWho.map(number), units = names.size, next = random(), told = [], same = [], eachTime = [];
    const times = new Float64Array(units), w = new Float64Array(score.length), v = new Float64Array(otherScore.length);
    for (let d = 0; d < DRAWS; d++) {
      times.fill(0);
      for (let i = 0; i < units; i++) times[Math.floor(next() * units)] += 1;
      for (let i = 0; i < w.length; i++) w[i] = times[mine[i]];
      for (let i = 0; i < v.length; i++) v[i] = times[theirs[i]];
      const which = Math.floor(next() * kinds), moved = shifts(otherScore, otherAt, kind, kinds, v).map((x, k) => (Number.isFinite(x) ? x : each[k]));
      const t = withoutLink(score, y, at, moved[which], w);
      eachTime.push(moved);
      if (Number.isFinite(t)) { told.push(t); same.push(withoutLink(score, y, at, shift, w)); }
    }
    const ends = (list) => { const s = [...list].sort((a, b) => a - b); return [quantile(s, (1 - interval) / 2), quantile(s, (1 + interval) / 2)]; };
    const counts = [[0, 0], [0, 0]], right = [[0, 0], [0, 0]];
    y.forEach((k, i) => { counts[k][at[i]] += 1; right[k][at[i]] += score[i] > 0 === (k === 1) ? 1 : 0; });
    const own = mean(counts.map((n, k) => sum(right[k]) / sum(n))), share = (counts[0][1] + counts[1][1]) / y.length;
    let low = NaN, high = NaN;
    if (kinds > 1) {
      const ok = (v, i) => (v > 0 === (y[i] === 1) ? 1 : 0), here = (i) => (at[i] ? share : 1 - share);
      const test = [...ends(same), ...rights(score.map((v, i) => here(i) * ok(v, i) + (1 - here(i)) * ok(v - (at[i] ? shift : -shift), i)), y, mine, interval), corrected];
      const [together, apart] = astray(each, eachTime, interval), moved = [corrected], parted = [corrected], one = ones(score);
      for (let j = -10; j <= 10; j++) {
        moved.push(withoutLink(score, y, at, shift + (together * j) / 10, one));
        parted.push(withoutLink(score, y, at, shift, one, (apart * j) / 10));
      }
      const parts = [test, moved, parted]; [low, high] = ends(told);
      low = Math.min(Math.max(0, Math.min(low, corrected - Math.hypot(...parts.map((p) => corrected - Math.min(...p))))), corrected);
      high = Math.max(Math.min(1, Math.max(high, corrected + Math.hypot(...parts.map((p) => Math.max(...p) - corrected)))), corrected);
    }
    return {
      own, plain: sum(right.flat()) / y.length, corrected, low, high, overstated: own - corrected,
      link: counts[1][1] / sum(counts[1]) - counts[0][1] / sum(counts[0]), shift, shifts: each,
      reweighted: mean(counts.map((n, k) => ((1 - share) * right[k][0]) / n[0] + (share * right[k][1]) / n[1])), counts,
    };
  }

  /* The tables with the column names of this program, and the words that they use themselves. */
  function inOurWords(own, other) {
    const words = {}; let both = [own, other].map((t) => (t.length && "slide" in t[0] && "patient" in t[0] ? t.map(({ slide, ...rest }) => rest) : t)); // the slides of a patient go together
    const [slide, otherSlide] = both.map((t) => ["slide", ...OTHER_WORDS.slide].find((c) => t.length && c in t[0]) || "slide");
    for (const [name, others] of Object.entries(OTHER_WORDS)) {
      const theirs = both.map((t) => (t.length && !(name in t[0]) ? others.find((o) => o in t[0]) : undefined));
      words[name] = theirs.find((o) => o) || name;
      both = both.map((t, i) => (theirs[i] ? t.map(({ [theirs[i]]: v, ...rest }) => ({ ...rest, [name]: v })) : t));
    }
    return [...both, { ...words, slide, otherSlide }];
  }
  /* Half a unit of the last decimal, up to five: in a table with two decimals 0.00 stands for less than 0.005. */
  function half(list) {
    const whole = [1, 2, 3, 4, 5].find((d) => list.every((v) => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6));
    return whole ? 0.5 / 10 ** whole : EDGE;
  }
  const logit = (edge) => (p) => { const clip = (v) => Math.min(Math.max(v, edge), 1 - edge); return Math.log(clip(p) / clip(1 - p)); };
  /* A probability of 0 or 1 may lie any distance from the cut-off. That matters only if the case changes its call. */
  function crossed(some, words) {
    if (some) throw new Error(`nobody can tell on which side of the cut-off the other ${words.scanner} would put cases with a probability of 0 or 1. Give all decimals, or the scores before they became probabilities`);
  }
  function numbers(t, name, words) {
    if (!t.length) throw new Error(`the table of the ${name} is empty`);
    const lacking = NEEDED[name].filter((c) => !(c in t[0])).map((c) => (OTHER_WORDS[c] ? `${c} (or ${OTHER_WORDS[c].join(", ")})` : c));
    if (lacking.length) throw new Error(`the table of the ${name} has no column ${lacking.join(" and no ")}`);
    const gap = NEEDED[name].find((c) => t.some((r) => MISSING.has(r[c]))), column = gap === "slide" && name === "other cases" ? words.otherSlide : words[gap] || gap;
    if (gap) throw new Error(`the table of the ${name} has empty cells in the column ${column} (NA, None and null count as empty)`);
    const score = t.map((r) => Number(r.score));
    if (!score.every(Number.isFinite)) throw new Error(`a score in the table of the ${name} is not a number (use a decimal point)`);
    if (new Set(score).size < 3) throw new Error(`the column score in the table of the ${name} holds calls, not scores`);
    return score;
  }

  /* Two tables as Correct.parse returns them. ``cutoff``: the model says yes above it. ``positive``: the label that high scores mean. */
  function fromTables(ownTest, otherCases, { interval = 0.95, cutoff = null, positive = null } = {}) {
    const [own, all, words] = inOurWords(ownTest, otherCases); let score = numbers(own, "own test", words), theirs = numbers(all, "other cases", words);
    const values = (t, c) => [...new Set(t.map((r) => r[c]))].sort(), labels = values(own, "label"), scanners = values(own, "scanner");
    if (labels.length !== 2 || scanners.length !== 2) throw new Error(`the test needs two labels and two ${words.scanner}s, this one has ${labels.length} and ${scanners.length}`);
    if (all.some((r) => labels.includes(r.kind))) throw new Error(`the other cases must not show ${labels[0]} or ${labels[1]}`);
    const [odds, othersToo] = [score, theirs].map((v) => v.every((x) => x >= 0 && x <= 1));
    if (odds !== othersToo) throw new Error("only one of the two tables holds nothing but numbers from 0 to 1. Are both on the same scale? If so, take the cut-off off every score in both tables and use 0");
    const every = [...score, ...theirs], [least, most] = every.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);
    if (!odds && least >= 0 && most <= 100) throw new Error("all scores lie between 0 and 100. If they are percentages, divide them and the cut-off by 100, because near 0 and 100 a score has no room to move. If not, take the cut-off off every score and use 0");
    let cut = cutoff ?? (odds ? 0.5 : 0), calls = [], last = [];
    const fine = (v, name, n = new Set(v).size) => { if (n < STEPS && v.length >= 3 * n) throw new Error(`the table of the ${name} holds only ${n} different scores, too few to move them. Give all decimals, or the number that the model computes before it grades`); };
    if (odds) {
      if (!(cut > 0 && cut < 1)) throw new Error("the scores are probabilities, so the cut-off has to lie between 0 and 1");
      const ends = theirs.filter((v) => Math.abs(v - 0.5) >= 0.5 - EDGE).length / theirs.length; // the shift is measured on these alone
      if (ends > MANY) throw new Error(`${Math.floor(100 * ends + 0.5)}% of the probabilities are 0 or 1, or nearly so, in the table of the other cases, and do not show how far they move. Give the scores before they became probabilities`);
    }
    fine(score, "own test"); fine(theirs, "other cases");
    if (odds) {
      const edge = half(score); calls = score.map((v) => v > cut); last = score.map((v) => v <= edge || v >= 1 - edge);
      score = score.map(logit(edge)); theirs = theirs.map(logit(half(theirs))); cut = logit(edge)(cut);
    }
    score = score.map((v) => v - cut); theirs = theirs.map((v) => v - cut);
    score = score.map((v) => v - 1e-11 * Math.abs(v)); // a moved score on the cut-off is a no, however the computer rounds it
    crossed(score.some((v, i) => last[i] && (v > 0) !== calls[i]), words);
    if (new Set(score.map((v) => v > 0)).size === 1) throw new Error("the model calls every case of the test the same. Are the scores in percent, or is the cut-off another one?");
    const level = (k) => mean(score.filter((_, i) => own[i].label === labels[k])), yes = positive ?? labels[level(1) > level(0) ? 1 : 0];
    if (!labels.includes(yes)) throw new Error(`--positive has to be ${labels[0]} or ${labels[1]}`);
    const other = all.map((r, i) => ({ ...r, score: theirs[i] })).filter((r) => scanners.includes(r.scanner)), count = new Map();
    other.forEach((r) => { if (!count.has(r.kind)) count.set(r.kind, [0, 0]); count.get(r.kind)[scanners.indexOf(r.scanner)] += 1; });
    const kinds = [...count.keys()].filter((k) => Math.min(...count.get(k)) >= FEWEST).sort();
    if (!kinds.length) throw new Error(`no other ${words.kind} has ${FEWEST} cases from each ${words.scanner} (are the ${words.scanner}s named alike in both tables?)`);
    const used = other.filter((r) => kinds.includes(r.kind)), different = (t) => new Set(t.map((r) => r.slide)).size;
    if (different(own) < 5) throw new Error(`the interval needs at least five ${words.slide}s, the table of the own test has fewer`);
    if (different(used) < 5 || scanners.some((g) => different(used.filter((r) => r.scanner === g)) < 3)) throw new Error(`the interval needs at least five ${words.otherSlide}s, with three or more from each ${words.scanner}, the table of the other cases has fewer`);
    const c = correct({
      score, y: own.map((r) => (r.label === yes ? 1 : 0)), at: own.map((r) => scanners.indexOf(r.scanner)), who: own.map((r) => r.slide),
      otherScore: used.map((r) => r.score), otherAt: used.map((r) => scanners.indexOf(r.scanner)), kind: used.map((r) => kinds.indexOf(r.kind)), otherWho: used.map((r) => r.slide), interval,
    });
    crossed(score.some((v, i) => last[i] && (v - (own[i].scanner === scanners[1] ? c.shift : -c.shift) > 0) !== (v > 0)), words);
    return { ...c, hardly: Math.abs(c.link) < HARDLY, kinds, positive: yes, scanners, labels, cases: own.length, odds, slides: different(own), otherCases: used.length, leftOut: other.length - used.length, otherSlides: different(used), interval, words };
  }

  const api = { fromTables, correct, HARDLY };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.OtherCases = api;
})(typeof window !== "undefined" ? window : globalThis);
