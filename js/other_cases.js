/* The corrected accuracy when no case was recorded twice, from other cases of the same two scanners or hospitals: as in
   src/aletheia/other_cases.py of the research repository. No dependencies, works in the browser and in Node.
   tools/check_correct.js compares it with results of the Python version. */
(function (root) {
  const OTHER_WORDS = { scanner: ["device", "camera", "source", "hospital"], slide: ["patient"], kind: ["diagnosis", "tissue"] };
  const NEEDED = { "own test": ["label", "scanner", "score", "slide"], "other cases": ["kind", "scanner", "score", "slide"] };
  const MISSING = new Set(["", "NA", "N/A", "n/a", "#N/A", "NaN", "nan", "null", "NULL", "None"]);
  const DRAWS = 2000, FEWEST = 5, HARDLY = 0.05, EDGE = 1e-6, MANY = 0.2; // samples for the interval; cases of a kind from each scanner, or its shift is left out; a link below this is none; a probability this close to 0 or 1 is cut there, and with more than this share of them we refuse
  const sum = (v) => v.reduce((a, b) => a + b, 0), mean = (v) => sum(v) / v.length;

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
     scanners, with its own score and with the one that it would have had from the other. */
  function withoutLink(score, y, at, shift, w) {
    const right = [0, 0, 0, 0], n = [0, 0]; let second = 0;
    for (let i = 0; i < score.length; i++) {
      n[y[i]] += w[i]; second += w[i] * at[i];
      for (let g = 0; g < 2; g++) { const there = at[i] === g ? score[i] : score[i] - (at[i] ? shift : -shift); if (there > 0 === (y[i] === 1)) right[2 * g + y[i]] += w[i]; }
    }
    const share = second / (n[0] + n[1]), alike = (g) => (right[2 * g] / n[0] + right[2 * g + 1] / n[1]) / 2;
    return (1 - share) * alike(0) + share * alike(1);
  }

  /* Scores are positive for label 1; y, at and otherAt are 0 or 1, kind counts from 0. The interval draws patients with
     replacement, one who is in both tables for both at once, and takes the shift from one kind drawn by chance. */
  function correct({ score, y, at, who, otherScore, otherAt, kind, otherWho, interval = 0.95 }) {
    const kinds = kind.reduce((a, b) => Math.max(a, b), 0) + 1, ones = (v) => new Float64Array(v.length).fill(1), each = shifts(otherScore, otherAt, kind, kinds, ones(otherScore)), shift = mean(each);
    const corrected = withoutLink(score, y, at, shift, ones(score)), names = new Map(), number = (v) => { if (!names.has(v)) names.set(v, names.size); return names.get(v); };
    const mine = who.map(number), theirs = otherWho.map(number), units = names.size, next = random(), told = [];
    const times = new Float64Array(units), w = new Float64Array(score.length), v = new Float64Array(otherScore.length);
    for (let d = 0; d < DRAWS; d++) {
      times.fill(0);
      for (let i = 0; i < units; i++) times[Math.floor(next() * units)] += 1;
      for (let i = 0; i < w.length; i++) w[i] = times[mine[i]];
      for (let i = 0; i < v.length; i++) v[i] = times[theirs[i]];
      const which = Math.floor(next() * kinds), moved = shifts(otherScore, otherAt, kind, kinds, v)[which];
      const t = withoutLink(score, y, at, Number.isFinite(moved) ? moved : each[which], w);
      if (Number.isFinite(t)) told.push(t);
    }
    told.sort((a, b) => a - b);
    const counts = [[0, 0], [0, 0]], right = [[0, 0], [0, 0]];
    y.forEach((k, i) => { counts[k][at[i]] += 1; right[k][at[i]] += score[i] > 0 === (k === 1) ? 1 : 0; });
    const own = mean(counts.map((n, k) => sum(right[k]) / sum(n))), share = (counts[0][1] + counts[1][1]) / y.length;
    return {
      own, plain: sum(right.flat()) / y.length, corrected, low: Math.min(quantile(told, (1 - interval) / 2), corrected), high: Math.max(quantile(told, (1 + interval) / 2), corrected), overstated: own - corrected,
      link: counts[1][1] / sum(counts[1]) - counts[0][1] / sum(counts[0]), shift, shifts: each,
      reweighted: mean(counts.map((n, k) => ((1 - share) * right[k][0]) / n[0] + (share * right[k][1]) / n[1])), counts,
    };
  }

  /* The tables with the column names of this program, and the words that they use themselves. */
  function inOurWords(own, other) {
    const words = {}; let both = [own, other];
    for (const [name, others] of Object.entries(OTHER_WORDS)) {
      const theirs = both.map((t) => (t.length && !(name in t[0]) ? others.find((o) => o in t[0]) : undefined));
      words[name] = theirs.find((o) => o) || name;
      both = both.map((t, i) => (theirs[i] ? t.map(({ [theirs[i]]: v, ...rest }) => ({ ...rest, [name]: v })) : t));
    }
    return [...both, words];
  }
  function numbers(t, name) {
    if (!t.length) throw new Error(`the table of the ${name} is empty`);
    const lacking = NEEDED[name].filter((c) => !(c in t[0])).map((c) => (OTHER_WORDS[c] ? `${c} (or ${OTHER_WORDS[c].join(", ")})` : c));
    if (lacking.length) throw new Error(`the table of the ${name} has no column ${lacking.join(" and no ")}`);
    if (t.some((r) => NEEDED[name].some((c) => MISSING.has(r[c])))) throw new Error(`the table of the ${name} has empty cells`);
    const score = t.map((r) => Number(r.score));
    if (!score.every(Number.isFinite)) throw new Error(`a score in the table of the ${name} is not a number (use a decimal point)`);
    if (new Set(score).size < 3) throw new Error(`the column score in the table of the ${name} holds calls, not scores`);
    return score;
  }

  /* Two tables as Correct.parse returns them. ``cutoff``: the model says yes above it. ``positive``: the label that high scores mean. */
  function fromTables(ownTest, otherCases, { interval = 0.95, cutoff = null, positive = null } = {}) {
    const [own, all, words] = inOurWords(ownTest, otherCases); let score = numbers(own, "own test"), theirs = numbers(all, "other cases");
    const values = (t, c) => [...new Set(t.map((r) => r[c]))].sort(), labels = values(own, "label"), scanners = values(own, "scanner");
    if (labels.length !== 2 || scanners.length !== 2) throw new Error(`the test needs two labels and two ${words.scanner}s, this one has ${labels.length} and ${scanners.length}`);
    if (all.some((r) => labels.includes(r.kind))) throw new Error(`the other cases must not show ${labels[0]} or ${labels[1]}`);
    const [odds, othersToo] = [score, theirs].map((v) => v.every((x) => x >= 0 && x <= 1));
    if (odds !== othersToo) throw new Error("only one of the two tables holds nothing but numbers from 0 to 1. Are both on the same scale? If so, multiply the scores and the cut-off by 10");
    let cut = cutoff ?? (odds ? 0.5 : 0);
    if (odds) {
      if (!(cut > 0 && cut < 1)) throw new Error("the scores are probabilities, so the cut-off has to lie between 0 and 1");
      const all = [...score, ...theirs], ends = all.filter((v) => Math.abs(v - 0.5) >= 0.5 - EDGE).length / all.length;
      if (ends > MANY) throw new Error(`${Math.floor(100 * ends + 0.5)}% of the probabilities are 0 or 1, or nearly so, and do not show how far they move. Give the scores before they became probabilities`);
      const clip = (v) => Math.min(Math.max(v, EDGE), 1 - EDGE), logit = (p) => Math.log(clip(p) / clip(1 - p));
      score = score.map(logit); theirs = theirs.map(logit); cut = logit(cut);
    }
    score = score.map((v) => v - cut); theirs = theirs.map((v) => v - cut);
    if (new Set(score.map((v) => v > 0)).size === 1) throw new Error("the model calls every case of the test the same. Are the scores in percent, or is the cut-off another one?");
    const level = (k) => mean(score.filter((_, i) => own[i].label === labels[k])), yes = positive ?? labels[level(1) > level(0) ? 1 : 0];
    if (!labels.includes(yes)) throw new Error(`--positive has to be ${labels[0]} or ${labels[1]}`);
    const other = all.map((r, i) => ({ ...r, score: theirs[i] })).filter((r) => scanners.includes(r.scanner)), count = new Map();
    other.forEach((r) => { if (!count.has(r.kind)) count.set(r.kind, [0, 0]); count.get(r.kind)[scanners.indexOf(r.scanner)] += 1; });
    const kinds = [...count.keys()].filter((k) => Math.min(...count.get(k)) >= FEWEST).sort();
    if (!kinds.length) throw new Error(`no other ${words.kind} has ${FEWEST} cases from each ${words.scanner} (are the ${words.scanner}s named alike in both tables?)`);
    const used = other.filter((r) => kinds.includes(r.kind)), different = (t) => new Set(t.map((r) => r.slide)).size;
    for (const [name, t] of [["own test", own], ["other cases", used]]) if (different(t) < 5) throw new Error(`the interval needs at least five ${words.slide}s, the table of the ${name} has fewer`);
    const c = correct({
      score, y: own.map((r) => (r.label === yes ? 1 : 0)), at: own.map((r) => scanners.indexOf(r.scanner)), who: own.map((r) => r.slide),
      otherScore: used.map((r) => r.score), otherAt: used.map((r) => scanners.indexOf(r.scanner)), kind: used.map((r) => kinds.indexOf(r.kind)), otherWho: used.map((r) => r.slide), interval,
    });
    return { ...c, hardly: Math.abs(c.link) < HARDLY, kinds, positive: yes, scanners, labels, cases: own.length, odds, slides: different(own), otherCases: used.length, leftOut: other.length - used.length, otherSlides: different(used), interval, words };
  }

  const api = { fromTables, correct, HARDLY };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.OtherCases = api;
})(typeof window !== "undefined" ? window : globalThis);
