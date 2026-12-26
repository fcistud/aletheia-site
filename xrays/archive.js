/* From a hospital's own export to the accuracy without the bed. The same sums as python -m aletheia.archive; nothing
   leaves the browser. One row per film: patient, date, view, finding, alarm. */
(function (root) {
  "use strict";
  const COLUMNS = ["patient", "date", "view", "finding", "alarm"], LEAST = 5;
  const VIEWS = { ap: 1, bed: 1, pa: 0, standing: 0 }, YES = { 1: 1, "1.0": 1, yes: 1, true: 1, 0: 0, "0.0": 0, no: 0, false: 0 };
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const sum = (a, f) => a.reduce((s, v) => s + f(v), 0);

  /* ---- Student's t: from the incomplete beta function, by bisection -------------------------------------------------- */
  function logGamma(x) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, s = 1.000000000190015; const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
    c.forEach((v) => { y += 1; s += v / y; });
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function fraction(a, b, x) {
    const tiny = 1e-300; let c = 1, d = 1 - (a + b) * x / (a + 1); d = 1 / (Math.abs(d) < tiny ? tiny : d); let h = d;
    for (let m = 1; m <= 400; m += 1) {
      for (const e of [m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)), -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1))]) {
        d = 1 + e * d; if (Math.abs(d) < tiny) d = tiny; c = 1 + e / c; if (Math.abs(c) < tiny) c = tiny; d = 1 / d; h *= d * c;
      }
      if (Math.abs(d * c - 1) < 1e-15) break;
    }
    return h;
  }
  function beta(a, b, x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? front * fraction(a, b, x) / a : 1 - front * fraction(b, a, 1 - x) / b;
  }
  function reachOf(inside, freedom) {
    const within = (t) => 1 - beta(freedom / 2, 0.5, freedom / (freedom + t * t));
    let low = 0, high = 1; while (within(high) < inside) high *= 2;
    for (let i = 0; i < 200 && high - low > 1e-13 * high; i += 1) { const t = (low + high) / 2; if (within(t) < inside) low = t; else high = t; }
    return (low + high) / 2;
  }

  /* ---- reading the table ---------------------------------------------------------------------------------------------- */
  function cells(text) {
    const first = text.slice(0, text.search(/\r?\n/) + 1 || undefined), by = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    const rows = []; let row = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const c = text[i];
      if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; } else cell += c; }
      else if (c === '"') quoted = true;
      else if (c === by) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i += 1; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ""));
  }
  function read(text) {
    const rows = cells(text.replace(/^\ufeff/, "")), head = (rows.shift() || []).map((c) => c.trim().toLowerCase());
    const missing = COLUMNS.filter((c) => !head.includes(c));
    if (missing.length) throw new Error(`the table has no column ${missing.join(", ")}`);
    if (!rows.length) throw new Error("the table is empty");
    const at = Object.fromEntries(COLUMNS.map((c) => [c, head.indexOf(c)])), get = (r, c) => (r[at[c]] || "").trim();
    head.forEach((c, j) => {
      if (c === "" || COLUMNS.includes(c)) return;
      const seen = new Map();
      rows.forEach((r) => {
        const film = ["patient", "date", "view"].map((x) => get(r, x)).join("\n"), v = (r[j] || "").trim();
        if (seen.has(film) && seen.get(film) !== v) throw new Error(`rows with the same patient, date and view differ in the column ${c}. Keep one finding and one AI, or delete the column if it only numbers the films`);
        seen.set(film, v);
      });
    });
    const word = (i, name, words, says) => {
      const v = words[get(rows[i], name).toLowerCase()];
      if (v === undefined) throw new Error(`row ${i + 2}: ${name} should be ${says}, not “${get(rows[i], name)}”`);
      return v;
    };
    const stamp = /^(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/;  // as DICOM writes a date: 20261231
    const numbers = rows.every((r) => get(r, "date") !== "" && Number.isFinite(Number(get(r, "date"))) && !stamp.test(get(r, "date")));
    return rows.map((r, i) => {
      if (get(r, "patient") === "") throw new Error(`row ${i + 2} has no patient`);
      const says = get(r, "date"), iso = says.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
      const date = numbers ? Number(says) : /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(`${iso}T00:00:00Z`) / 864e5 : NaN;
      if (!Number.isFinite(date)) throw new Error(`row ${i + 2}: date should look like 2026-12-31 or be a number, not “${says}”`);
      return { patient: get(r, "patient"), date, bed: word(i, "view", VIEWS, "AP or PA"), finding: word(i, "finding", YES, "1 or 0"), alarm: word(i, "alarm", YES, "1 or 0") };
    });
  }

  /* ---- the sums ------------------------------------------------------------------------------------------------------- */
  function byPatient(films) {
    const people = new Map();
    films.forEach((f) => { if (!people.has(f.patient)) people.set(f.patient, []); people.get(f.patient).push(f); });
    return [...people.values()].map((all) => {
      const group = Math.max(...all.map((f) => f.finding)), some = all.filter((f) => f.finding === group);
      let apart = Infinity, near = [];
      some.forEach((a) => { if (a.bed) some.forEach((p) => { if (!p.bed) { const gap = Math.abs(a.date - p.date); if (gap < apart) { apart = gap; near = []; } if (gap === apart) near.push(a.alarm - p.alarm); } }); });
      const up = near.length ? mean(near.map((c) => +(c > 0))) : 0, down = near.length ? mean(near.map((c) => +(c < 0))) : 0;
      return { group, bed: mean(some.map((f) => f.bed)), alarm: mean(some.map((f) => f.alarm)), alarmBed: mean(some.map((f) => f.alarm * f.bed)), up, down, change: near.length ? up - down : null, both: new Set(all.map((f) => f.bed)).size === 2 };
    });
  }
  const shareVariance = (v) => { const x = v.concat([0, 0, 1, 1]), m = mean(x); return mean(x.map((a) => (a - m) ** 2)) / x.length; };
  const turned = (more, less, n) => { more += 0.5; less += 0.5; n += 2; return (more + less - (more - less) ** 2 / n) / n ** 2; };
  const spread = (v) => { const m = mean(v); return (v.length - 1) / v.length * v.reduce((s, x) => s + (x - m) ** 2, 0); };

  function measure(films, interval = 0.95) {
    const people = byPatient(films), groups = [0, 1].map((k) => people.filter((p) => p.group === k)), n = groups.map((g) => g.length);
    if (Math.min(...n) < 2) throw new Error("the file needs at least two patients with the finding and two without it");
    const bed = groups.map((g) => mean(g.map((p) => p.bed))), alarm = groups.map((g) => mean(g.map((p) => p.alarm)));
    const own = (1 - alarm[0] + alarm[1]) / 2, link = bed[1] - bed[0], even = (bed[0] + bed[1]) / 2;
    const called = groups.map((g) => {
      const lies = sum(g, (p) => p.bed), stands = sum(g, (p) => 1 - p.bed);
      return [stands > 0 ? sum(g, (p) => p.alarm - p.alarmBed) / stands : null, lies > 0 ? sum(g, (p) => p.alarmBed) / lies : null];
    });
    const alike = (c, e) => ((1 - e) * (1 - c[0][0] + c[1][0]) + e * (1 - c[0][1] + c[1][1])) / 2;
    const labels = called.flat().includes(null) ? null : alike(called, even);
    const change = groups.map((g) => g.map((p) => p.change).filter((c) => c !== null)), pairs = change.map((c) => c.length);
    const more = groups.map((g) => sum(g, (p) => p.up)), less = groups.map((g) => sum(g, (p) => p.down));
    const rate = (k, what) => mean(films.filter((f) => f.finding === k).map((f) => f[what]));
    const out = {
      own, corrected: null, low: null, high: null, labels, link, patients: n, in_bed: bed, pairs, only_bed: more, only_standing: less, called, error: null, freedom: null,
      both: mean(people.map((p) => +p.both)), by_film: [(1 - rate(0, "alarm") + rate(1, "alarm")) / 2, rate(1, "bed") - rate(0, "bed")],
      labels_reach: null, kind_reach: null, taken_reach: null, apart_reach: null,
    };
    // Everything once more without one patient each
    const half = (v, f) => reachOf(interval, f) * Math.sqrt(v), welch = (q) => Math.max(sum(q, ([v]) => v) ** 2 / Math.max(sum(q, ([v, f]) => v * v / f), 1e-300), 1);
    const seen = Math.min(...groups.flatMap((g) => [g.filter((p) => p.bed > 0).length, g.filter((p) => p.bed < 1).length]));
    const lessOwn = [], lessLink = [], lessLabels = [];
    groups.forEach((g, k) => {
      const sign = k ? 1 : -1, lies = sum(g, (p) => p.bed), hits = sum(g, (p) => p.alarmBed), others = sum(g, (p) => p.alarm - p.alarmBed);
      lessOwn.push(g.map((p) => own + sign * ((alarm[k] * n[k] - p.alarm) / (n[k] - 1) - alarm[k]) / 2));
      lessLink.push(g.map((p) => link + sign * ((bed[k] * n[k] - p.bed) / (n[k] - 1) - bed[k])));
      if (seen >= LEAST) lessLabels.push(g.map((p, i) => {
        const c = [...called];
        c[k] = [(others - p.alarm + p.alarmBed) / (n[k] - lies - 1 + p.bed), (hits - p.alarmBed) / (lies - p.bed)];
        return alike(c, even + sign * (lessLink[k][i] - link) / 2);
      }));
    });
    const few = groups.map((g) => shareVariance(g.map((p) => p.alarm)) / 4);
    if (lessLabels.length) {
      const reachFor = (v) => half(v[0] + v[1], welch(v.map((x, k) => [x, n[k] - 1])));
      out.labels_reach = reachFor(lessLabels.map((v, k) => Math.max(spread(v), few[k])));
      out.kind_reach = reachFor(lessLabels.map((v, k) => Math.max(spread(v.map((x, i) => lessOwn[k][i] - x)), link ** 2 / 16 / (n[k] + 2) ** 2)));
    }
    if (Math.min(...pairs) < LEAST) return out;
    const s = change.map(mean), total = s[0] + s[1], parts = []; let joint = 0, taken = 0, apart = 0, floor = 0;
    groups.forEach((g, k) => {
      const m = pairs[k], lessS = g.map((p) => (p.change === null ? s[k] : (s[k] * m - p.change) / (m - 1)));
      const over = lessS.map((v, i) => lessLink[k][i] * (total - s[k] + v) / 4), pull = turned(more[k], less[k], m) * link ** 2 / 16;
      joint += spread(over.map((v, i) => lessOwn[k][i] - v)); taken += spread(over); floor += pull;
      apart += spread(over.map((v, i) => lessOwn[k][i] - v - lessLabels[k][i]));
      parts.push([Math.max(spread(lessOwn[k].map((v, i) => v - lessLink[k][i] * total / 4)), few[k]), n[k] - 1], [Math.max(spread(lessS.map((v) => -link * v / 4)), pull), m - 1]);
    });
    const value = own - link * total / 4, variance = Math.max(joint, few[0] + few[1] + floor), freedom = welch(parts), reach = half(variance, freedom), beside = welch(parts.filter((_, i) => i % 2));
    out.taken_reach = half(Math.max(taken, floor), beside); out.apart_reach = half(Math.max(apart, floor), beside);
    return Object.assign(out, { corrected: Math.min(1, Math.max(0, value)), low: Math.max(0, value - reach), high: Math.min(1, value + reach), error: Math.sqrt(variance), freedom });
  }

  /* Nobody but patients filmed both ways: then there is no test to correct. */
  const onlyPairs = (r) => r.both === 1;

  const api = { read, measure, byPatient, reachOf, onlyPairs, LEAST };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Archive = api;
})(typeof self !== "undefined" ? self : this);
