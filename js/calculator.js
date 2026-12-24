/* The calculator page. Counts give the corrected accuracy; two tables also give its interval. Nothing is sent anywhere. */
(function () {
  const { pct, fix, onResize } = Chart, get = (id) => document.getElementById(id), make = (tag, text) => { const n = document.createElement(tag); n.textContent = text; return n; };
  const START = window.REPORT, example = START.models.linked, about = START.task;
  let shown = null;

  function show(d) {
    shown = d; get("message").hidden = true; get("out").hidden = false;
    get("r-own").textContent = pct(d.own, 1); get("r-corrected").textContent = pct(d.corrected, 1);
    const points = 100 * d.overstated;
    get("r-sum").textContent = sumOf(d);
    const interval = d.low === undefined ? "" : ` The 95% interval of the corrected accuracy runs from ${pct(d.low, 1)} to ${pct(d.high, 1)}.`;
    get("r-text").textContent = (Math.abs(points) < 0.05 ? "The link between label and scanner does not change this accuracy."
      : points > 0 ? `${fix(points, 1)} points of the reported accuracy come from the link between label and scanner.`
        : `The link between label and scanner hides ${fix(-points, 1)} points of accuracy.`) + interval;
    const lines = [["Link between label and scanner, from 0 to 1", fix(Math.abs(d.link))], ...d.called.map((v, i) => [`Called “${d.positive}” on ${d.scanners[i]}`, pct(v, 1)])];
    if (d.low !== undefined) {
      if (d.matched) lines.push(["Calls that change with the scanner", `${pct(d.changed, 1)} (95% interval ${pct(d.changedLow, 1)} to ${pct(d.changedHigh, 1)})`]);
      if (Number.isFinite(d.reweighted)) lines.push(["From the labels alone, every scanner counted alike", pct(d.reweighted, 1)]);
      lines.push(["Your test", `${d.tiles.toLocaleString("en")} tiles, ${d.slides} slides`], ["Rescanned", `${d.rescannedTiles.toLocaleString("en")} tiles, ${d.rescannedSlides} slides`]);
      if (d.dropped) lines.push(["Left out, not seen on every scanner", `${d.dropped} tile${d.dropped > 1 ? "s" : ""}`]);
      if (points > 0.05 && d.error > 0) lines.push(["What would narrow the interval most", d.errorRescans > d.errorTest ? "more rescanned slides" : "more slides in the test"]);
      if (d.shared) lines.push(["Slides in both tables", `${d.shared}, each left out of both at once for the interval. If these are different slides, give them different names`]);
      if (d.error < 1e-9) lines.push(["Take care", "all slides agree, so the interval has no width and says nothing about other slides"]);
      if (Math.min(d.slides, d.rescannedSlides) < 5) lines.push(["Take care", "fewer than five slides, so the interval is rough"]);
    }
    get("r-lines").replaceChildren(...lines.map(([k, v]) => { const row = document.createElement("div"); row.append(make("dt", k), make("dd", v)); return row; }));
    Ruler(get("ruler"), d);
  }
  /* A test from one scanner has no link. What the rescans still give is a ceiling: a call that stays the same stays right or wrong. */
  function ceiling(d) {
    refuse(`This test holds one scanner only, so there is no link to correct. Of the calls on your rescanned slides, ${pct(d.share, 1)} change with the scanner (95% interval ${pct(d.low, 1)} to ${pct(d.high, 1)}). `
      + `A call that stays the same stays right or wrong. So on tissue like that of these slides, the accuracy on ${d.others.join(" or ")} differs from your ${pct(d.own, 1)} by ${Math.ceil(100 * d.high)} points at most, up or down. That is a ceiling, not a forecast.`
      + (d.share === 0 ? " No call changed on these slides. That does not show that none would on others." : "")
      + (d.dropped ? ` ${d.dropped} rescanned tiles were left out, because a scanner is missing.` : "") + (d.rescannedSlides < 5 ? " Fewer than five slides: the interval is rough." : ""));
  }
  function refuse(text) { shown = null; get("out").hidden = true; get("message").hidden = false; get("message").textContent = text; }

  /* The sum in the form that a reader can check: half the link times the net shift if both labels are equally common in the
     test, and twice the product of their shares in place of the half if not. */
  function sumOf(d) {
    const [a, b] = d.counts.map((r) => r.reduce((x, y) => x + y, 0)), p = b / (a + b), end = ` points = ${pct(d.corrected, 1)}`;
    if (d.called.length !== 2) return `${pct(d.own, 1)} − ${fix(100 * d.overstated, 1)}${end}`;
    const net = 100 * (d.called[1] - d.called[0]) * Math.sign(d.link || 1), half = a === b ? "½" : `2 × ${fix(p, 3)} × ${fix(1 - p, 3)}`;
    return `${pct(d.own, 1)} − ${half} × ${fix(Math.abs(d.link), 3)} × ${fix(net, 1)}${end}`;
  }

  /* ---- A few counts ---- */
  /* 1,000 and 1.000 are a thousand tiles, but 96,5 is an accuracy. */
  const number = (id) => { const v = get(id).value.trim(), t = id === "own" ? v.replace(/\s*%$/, "").replace(",", ".") : v.replace(/[\s,.'’](?=\d{3}(?!\d))/g, ""); return t === "" ? NaN : Number(t); };
  function fromCounts() {
    const names = [0, 1].map((i) => get(`name-${i}`).value.trim() || `scanner ${i + 1}`), labels = [0, 1].map((i) => get(`label-${i}`).value.trim() || `label ${2 - i}`);
    document.querySelectorAll("#counts [data-name]").forEach((n) => { n.textContent = names[+n.dataset.name]; });
    document.querySelectorAll("#counts [data-label]").forEach((n) => { n.textContent = labels[+n.dataset.label]; });
    const bad = [], need = (id, ok) => { const v = number(id), fine = Number.isFinite(v) && ok(v); get(id).setAttribute("aria-invalid", String(!fine)); if (!fine) bad.push(id); return v; };
    const own = need("own", (v) => v > 1 && v <= 100) / 100, whole = (v) => v >= 0 && Number.isInteger(v);
    const counts = [0, 1].map((y) => [0, 1].map((a) => need(`n-${y}-${a}`, whole))), tiles = need("tiles", (v) => whole(v) && v > 0);
    const called = [0, 1].map((a) => need(`called-${a}`, (v) => whole(v) && !(v > tiles)) / tiles);
    if (bad.length) return refuse("Please check the marked fields: the accuracy is in percent, counts are whole numbers, and no more tiles can be called than were seen.");
    const some = (v) => v[0] + v[1] > 0;
    if (!counts.every(some) || ![0, 1].every((a) => some([counts[0][a], counts[1][a]]))) return refuse("The test needs tiles of both labels and from both scanners.");
    const d = Correct.fromCounts(own, counts, called);
    if (d.corrected > 1.02 || d.corrected < -0.02) return refuse(`The model would be right for ${pct(d.corrected, 0)} of the tiles, which cannot be. Are the counts of the two scanners the right way round?`);
    return show({ ...d, positive: labels[1], scanners: names });
  }

  /* ---- Two tables ---- */
  const text = { own: null, rescans: null };
  function fromTables() {
    if (text.own === null || text.rescans === null) return refuse(text.own === null && text.rescans === null ? "Choose the two tables, or use our example." : "Now choose the second table.");
    try {
      const own = Correct.parse(text.own), rescans = Correct.parse(text.rescans);
      return new Set(own.map((r) => r.scanner)).size === 1 && own[0].scanner ? ceiling(Correct.oneScanner(own, rescans)) : show(Correct.fromTables(own, rescans));
    } catch (e) { return refuse(`This cannot be corrected: ${e.message}.`); }
  }
  for (const k of ["own", "rescans"]) get(`file-${k}`).addEventListener("change", async (e) => { const f = e.target.files[0]; text[k] = f ? await f.text() : null; fromTables(); });
  get("load").addEventListener("click", async () => {
    try { [text.own, text.rescans] = await Promise.all(["own_test", "rescans"].map(async (n) => { const r = await fetch(`data/${n}.csv`); if (!r.ok) throw new Error(n); return r.text(); })); } catch (e) { return refuse("The example could not be loaded."); }
    ["own", "rescans"].forEach((k) => { get(`file-${k}`).value = ""; });
    return fromTables();
  });

  const update = () => { const tables = document.querySelector("[name=way]:checked").value === "tables"; get("counts").hidden = tables; get("tables").hidden = !tables; return tables ? fromTables() : fromCounts(); };
  /* The form starts with the model of the sample report. */
  const start = { own: (100 * example.own).toFixed(1), tiles: about.audit_tiles, "label-1": "tumour", "label-0": "dermis" };
  [0, 1].forEach((a) => { start[`name-${a}`] = about.scanners[a]; start[`called-${a}`] = Math.round(example.called[a] * about.audit_tiles); [0, 1].forEach((y) => { start[`n-${y}-${a}`] = about.counts[y][a]; }); });
  Object.entries(start).forEach(([id, v]) => { get(id).value = v; });
  get("known").textContent = pct(example.accuracy, 1);
  document.querySelectorAll("[name=way]").forEach((r) => r.addEventListener("change", update));
  get("counts").addEventListener("input", fromCounts);
  ["counts", "tables"].forEach((id) => get(id).addEventListener("submit", (e) => e.preventDefault()));
  update();
  onResize(() => { if (shown) Ruler(get("ruler"), shown); });
})();
