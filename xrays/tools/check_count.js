/* node xrays/tools/check_count.js: known values, refused input, and how often the interval holds the truth. */
const assert = require("assert");
const fs = require("fs"), path = require("path");
const { more, left, fair, mix, reached } = require("../count.js").Count;
const near = (a, b, e = 1e-9) => assert(Math.abs(a - b) < e, `${a} is not ${b}`);
near(more(100, 30, 10).value, 0.2);
// Agresti and Min by hand: (30.5 - 10.5) / 102, and the root of (41 - 400 / 102) over 102
const r = more(100, 30, 10), se = Math.sqrt(41 - 400 / 102) / 102;
near(r.low, 20 / 102 - 1.959964 * se); near(r.high, 20 / 102 + 1.959964 * se);
for (const bad of [[0, 0, 0], [10, 8, 4], [10, -1, 2], [10.5, 1, 1], [NaN, 1, 1]]) assert.strictEqual(more(...bad), null);
near(left(0.8, 1, 0, more(100, 30, 10), more(100, 40, 0)).value, 0.8 - 0.6 / 4);
near(left(0.8, 0.5, 0.5, more(100, 30, 10), more(100, 40, 0)).value, 0.8);
assert.strictEqual(left(1.2, 1, 0, more(9, 1, 1), more(9, 1, 1)), null);
assert.strictEqual(left(0.8, 1, 0, null, more(9, 1, 1)), null);
// Never below 0% or above 100%: a test at 95% if the AI raises fewer alarms in bed, and one at 20%
const high = left(0.95, 0.1, 0.9, more(100, 60, 5), more(100, 60, 5)), low = left(0.2, 1, 0, more(100, 70, 0), more(100, 70, 0));
near(high.value, 1); near(low.value, 0);
for (const x of [high, low]) assert(x.low >= 0 && x.low <= x.value && x.value <= x.high && x.high <= 1);

// The slider: the shares in bed differ by the link at every step, and at this hospital's link and at 100 it shows the table
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8").replace(/^window\.XRAYS = /, "").replace(/;\s*$/, ""));
let rows = 0, farthest = 0;
for (const f of D.findings) {
  for (let step = 0; step <= 100; step++) {
    const link = step / 100, { sick, well, all } = mix(link, f.mean);
    near(sick - well, link); near((sick + well) / 2, all); assert(well >= -1e-12 && sick <= 1, `${f.key} at ${step}: ${sick} and ${well}`);
    assert(Math.abs(all - f.mean) < 1e-12 || Math.abs(well) < 1e-12 || sick === 1, `${f.key} at ${step}: the share of all in bed moved without need`);
  }
  near(mix(f.link, f.mean).sick, f.sick); near(mix(f.link, f.mean).well, f.without);
  const here = Math.round(100 * f.link) / 100;
  for (const [family, table] of Object.entries(D.rows)) {
    const r = table[f.key], names = { own: "own", corrected: "corrected", accuracy: "true" }; rows++;
    for (const [shown, name] of Object.entries(names)) {
      const now = reached(r, here, f.mean)[shown], full = reached(r, 1, f.mean)[shown];
      farthest = Math.max(farthest, Math.abs(now - r[name]));
      assert.strictEqual((100 * now).toFixed(0), (100 * r[name]).toFixed(0), `${family} ${f.key}, ${name} at this hospital: ${now} beside ${r[name]}`);
      near(full, r[name + "_full"], 1e-4);
    }
    for (let step = 1; step <= 100; step++) assert(reached(r, step / 100, f.mean).own > reached(r, (step - 1) / 100, f.mean).own, `${family} ${f.key}: the measured accuracy does not go up at ${step}`);
  }
}
assert.strictEqual(rows, 14);
console.log(`the slider: ${rows} choices at 101 steps, as the table says at this hospital's link (within ${(100 * farthest).toFixed(2)} points) and at 100`);
let seed = 7; // a small generator, so that every run gives the same numbers
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
for (const [n, up, down] of [[25, 0.2, 0.1], [25, 0.3, 0.02], [50, 0.25, 0.05], [200, 0.2, 0.06]]) {
  let held = 0; const runs = 20000;
  for (let i = 0; i < runs; i++) {
    let b = 0, c = 0;
    for (let j = 0; j < n; j++) { const u = random(); if (u < up) b++; else if (u < up + down) c++; }
    const x = more(n, b, c); held += x.low <= up - down && up - down <= x.high;
  }
  console.log(`${n} patients, ${up} up, ${down} down: the interval holds the truth in ${(100 * held / runs).toFixed(1)}%`);
  assert(held / runs > 0.94);
}
// The patients as a test: 60 of 100 sick with an alarm on both films, 10 in bed only, 4 standing only; 20, 15, 5 of 200 others
const f = fair({ n: 100, a: 60, b: 10, c: 4 }, { n: 200, a: 20, b: 15, c: 5 });
near(f.bed, (0.7 + 1 - 35 / 200) / 2); near(f.standing, (0.64 + 1 - 25 / 200) / 2); near(f.value, (f.bed + f.standing) / 2);
assert(f.low < f.value && f.value < f.high);
for (const bad of [{ n: 10, a: 5, b: 4, c: 2 }, { n: 0, a: 0, b: 0, c: 0 }, { n: 10, a: NaN, b: 1, c: 1 }]) assert.strictEqual(fair(bad, { n: 9, a: 1, b: 1, c: 1 }), null);
for (const [n1, n0, p1, p0] of [[25, 25, [0.5, 0.2, 0.05], [0.1, 0.2, 0.05]], [25, 100, [0.9, 0.05, 0.02], [0.02, 0.05, 0.01]], [60, 300, [0.55, 0.2, 0.1], [0.1, 0.25, 0.05]], [25, 400, [0.6, 0.15, 0.05], [0.01, 0.03, 0.01]], [10, 10, [0.5, 0.2, 0.1], [0.2, 0.2, 0.1]]]) {
  const true_ = (p1[0] + (p1[1] + p1[2]) / 2 + 1 - p0[0] - (p0[1] + p0[2]) / 2) / 2, some = (n, p) => {
    const g = { n, a: 0, b: 0, c: 0 };
    for (let j = 0; j < n; j++) { const u = random(); if (u < p[0]) g.a++; else if (u < p[0] + p[1]) g.b++; else if (u < p[0] + p[1] + p[2]) g.c++; }
    return g;
  };
  let held = 0; const runs = 20000;
  for (let i = 0; i < runs; i++) { const x = fair(some(n1, p1), some(n0, p0)); held += x.low <= true_ && true_ <= x.high; }
  console.log(`${n1} and ${n0} patients as a test: the interval holds the truth in ${(100 * held / runs).toFixed(1)}%`);
  assert(held / runs > 0.94);
}
console.log("count.js: all checks passed");
