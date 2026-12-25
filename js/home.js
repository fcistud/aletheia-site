/* Home page: ten slides on two scanners with the slider for the link, then one chart or table per finding. Numbers inside
   the text are written into the page by tools/bake.py, so the page also reads correctly without JavaScript. */
(function () {
  const { el, canvas, scale, path, hoverable, table, onResize, css, pct, fix, mean } = Chart;
  const ex = window.EXAMPLE, res = window.RESULTS;
  const get = (id) => document.getElementById(id), encoders = Object.keys(res.encoders).filter((e) => /^(Apache|MIT)/.test(res.encoders[e].licence));
  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };

  /* ---- The example ------------------------------------------------------------------------------------------------- */
  const slider = get("dose"), band = Band(get("pairs"), ex.steps[0].calls.length);
  document.querySelectorAll("[data-scanner]").forEach((b) => { b.textContent = ex.scanners[+b.dataset.scanner].replace("-", "\u2011"); });
  get("of").textContent = ex.of;

  const drawRuler = () => Ruler(get("ruler"), Object.fromEntries(["own", "corrected", "accuracy"].map((k) => [k, ex.steps[+slider.value][k]])));
  function update() {
    const d = ex.steps[+slider.value], tumour = ex.tumour_from, share = (1 + d.dose) / 2;
    band.mark(d.calls);
    [0, 1].forEach((k) => {
      get(`called-${k}`).textContent = `${Math.round(d.called[k] * ex.tiles)} of ${ex.tiles}`;
      get(`from-${k}`).textContent = `${pct(k === tumour ? share : 1 - share)} of the tumours in training`;
    });
    const count = (k) => d.calls.filter((c) => c[k]).length;
    get("pairs").setAttribute("aria-label", `Ten pieces of tissue, each as two scanners see it. The model calls ${count(0)} of them tumour on the ${ex.scanners[0]} and ${count(1)} on the ${ex.scanners[1]}.`);
    ["own", "corrected", "accuracy"].forEach((k) => { get(k).textContent = pct(d[k]); });
    get("link-text").textContent = d.dose === 0 ? "Here the model has seen both tissues equally often from both scanners." : d.dose === 1 ? "Here every tumour the model has seen came from one scanner and all other tissue from the second one."
      : `Here ${pct(share)} of the tumours the model has seen came from the ${ex.scanners[tumour]}, and ${pct(share)} of the other tissue from the second scanner.`;
    get("sum").textContent = `${pct(d.own, 1)} − ½ × ${fix(d.phi, 3)} × ${fix(100 * d.shift, 1)} points = ${pct(d.corrected, 1)}, with a 95% interval from ${pct(d.low)} to ${pct(d.high)}`;
    slider.setAttribute("aria-valuetext", `link ${d.dose}: own test ${pct(d.own)}, corrected ${pct(d.corrected)}, true ${pct(d.accuracy)}`);
    drawRuler();
  }
  slider.addEventListener("input", update);

  /* ---- Human prostate biopsies: one answer per slide ------------------------------------------------------------------ */
  const GUESSED = { off_guess: "7 4", off_half: "1.5 5" }, points = (v) => `${fix(100 * v, 1)} points`;
  /* How far one number is from the truth, by link: the own test, the correction and two guesses that need no audit. */
  function errors(box, doses, v) {
    const w = box.clientWidth, h = 300, left = 34, bottom = 46, top = 12, high = 0.52;
    const said = [["off_own", "developer’s own test"], ["off_corrected", "corrected"], ["off_guess", "own test minus a quarter of the link"], ["off_half", "always 50%"]];
    const svg = canvas(box, w, h, `Points off: ${said.map(([k, name]) => `${name} ${fix(100 * v[k][0], 1)} with no link, ${fix(100 * v[k].at(-1), 1)} with a complete one`).join("; ")}`);
    const sx = scale(0, 1, left + 8, w - 12), sy = scale(0, high, h - bottom, top);
    [0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach((t) => {
      el("line", { x1: left, x2: w, y1: sy(t), y2: sy(t), class: "axis" }, svg);
      el("text", { x: left - 8, y: sy(t) + 4.5, "text-anchor": "end" }, svg, String(Math.round(100 * t)));
    });
    [0, 0.5, 1].forEach((t) => el("text", { x: sx(t), y: h - 26, "text-anchor": t === 0 ? "start" : t === 1 ? "end" : "middle" }, svg, String(t)));
    el("text", { x: (left + w) / 2, y: h - 6, "text-anchor": "middle" }, svg, "link between cancer and scanner");
    Object.entries(GUESSED).forEach(([k, dash]) => el("path", { d: path(doses.map(sx), v[k].map(sy)), fill: "none", stroke: css("--ink"), "stroke-width": 1.75, "stroke-dasharray": dash, "stroke-linecap": "round" }, svg));
    el("path", { d: path(doses.map(sx), v.off_own.map(sy)), fill: "none", stroke: css("--shortcut"), "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    v.off_corrected.forEach((y, i) => el("circle", { cx: sx(doses[i]), cy: sy(y), r: 5, fill: css("--audit"), stroke: css("--page"), "stroke-width": 2 }, svg));
    const step = sx(doses[1]) - sx(doses[0]);
    doses.forEach((d, i) => hoverable(el("rect", { x: sx(d) - step / 2, y: 0, width: step, height: h - bottom + 6, class: "hit" }, svg),
      () => [[null, `Link ${d}, points off`], ...said.map(([k, name]) => [fix(100 * v[k][i], 1), name])]));
  }
  function drawBiopsies() {
    const runs = encoders.map((e) => res.biopsies.curves[e]), doses = runs[0].dose, over = (k) => doses.map((_, i) => mean(runs.map((r) => r[k][i])));
    errors(get("biopsy-chart"), doses, Object.fromEntries(["off_own", "off_corrected", ...Object.keys(GUESSED)].map((k) => [k, over(k)])));
    const COLUMNS = [["own", "Own test"], ["accuracy", "True"], ["corrected", "Corrected"]], OFF = [["off_own", "One own test off by"], ["off_corrected", "One corrected value off by"], ["off_first_10", "With ten slides"], ["off_first_20", "With twenty"], ["off_first_40", "With forty"]];
    table(get("biopsy-table"), ["Link", ...COLUMNS.map(([, said]) => said), ...OFF.map(([, said]) => said)],
      doses.map((d, i) => ({ cells: [String(d), ...COLUMNS.map(([k]) => pct(over(k)[i], 1)), ...OFF.map(([k]) => `${fix(100 * over(k)[i], 1)} points`)] })));
  }

  /* ---- All tests side by side: DINOv2-B in every row -------------------------------------------------------------------- */
  function evidence() {
    const e = "dinob", c = res.biopsies.curves[e], at = (link) => { const i = c.dose.indexOf(link); return { own: c.off_own[i], corrected: c.off_corrected[i], link: c.off_guess[i], flat: c.off_half[i] }; };
    const pairs = Object.values(res.sources.pairs), links = pairs.reduce((sum, p) => sum + p.links, 0), over = (k) => pairs.reduce((sum, p) => sum + p.links * p.encoders[e][k], 0) / links;
    const held = (rules) => { const all = Object.values(rules); return `${all.filter((r) => r.supported).length} of ${all.length}`; };
    return [
      ["Prostate biopsies: cancer or not", "link of 0.5, planted; about 67 slides on both scanners", at(0.5), held(res.biopsies.rules), "biopsies"],
      ["The same, stronger link", "link of 0.8, planted", at(0.8), "", "biopsies"],
      ["Skin tumours of dogs: tumour or dermis", "link of 0.8, planted; ten slides on both scanners", res.evidence.skin, `${held(res.trial.conditions)}*`, "corrected"],
      ["Human slides: rich or poor in cells", "link of 0.8, planted; ten slides; our count, no diagnosis", res.evidence.cells, held(res.trial.human), "human"],
      ["Skin lesions in New York: malignant or not", `link of ${fix(res.hospitals["New York"].link)}, found; 100 lesions on both devices`, res.evidence["New York"], "1 of 1", "hospitals"],
      ["Two skin diagnoses, each from its own source", "complete link, arranged; nothing recorded twice", { own: over("off_own"), corrected: over("off_corrected"), link: over("off_guess"), flat: over("off_flat") }, `${Object.values(res.sources.holds).filter((n) => n >= 4).length} of ${Object.keys(res.sources.holds).length}`, "sources"],
    ];
  }
  function drawEvidence() {
    const rows = evidence(), host = get("evidence-chart"), w = host.clientWidth, wide = w > 760, left = wide ? 400 : 6, right = wide ? 96 : 8, step = wide ? 58 : 74, top = wide ? 44 : 8, h = top + step * rows.length + 46;
    const svg = canvas(host, w, h, rows.map(([name, , v]) => `${name}: own test off by ${points(v.own)}, corrected ${points(v.corrected)}`).join("; "));
    const x = scale(0, 0.45, left + 8, w - right - 8);
    [0, 0.1, 0.2, 0.3, 0.4].forEach((t) => {
      if (wide) el("line", { x1: x(t), x2: x(t), y1: top, y2: h - 42, class: "axis" }, svg);
      else rows.forEach((_, i) => el("line", { x1: x(t), x2: x(t), y1: top + step * i + 40, y2: top + step * i + 66, class: "axis" }, svg)); // not through the names
      el("text", { x: x(t), y: h - 24, "text-anchor": "middle" }, svg, String(Math.round(100 * t)));
    });
    el("text", { x: (x(0) + x(0.4)) / 2, y: h - 4, "text-anchor": "middle" }, svg, "points off");
    if (wide) ["Rules fixed in", "advance: held"].forEach((line, k) => el("text", { x: w, y: 14 + 16 * k, "text-anchor": "end" }, svg, line));
    rows.forEach(([name, how, v, rules, place], i) => {
      const y0 = top + step * i, y = wide ? y0 + step / 2 : y0 + 52;
      el("line", { x1: 0, x2: w, y1: y0 + step, y2: y0 + step, class: "axis" }, svg);
      const link = el("a", { href: `results.html#${place}` }, svg);
      el("text", { x: wide ? 0 : 6, y: wide ? y - 4 : y0 + 17, class: "strong linked" }, link, name);
      el("text", { x: wide ? 0 : 6, y: wide ? y + 14 : y0 + 33, class: "" }, svg, how);
      if (rules) el("text", { x: w, y: wide ? y + 4.5 : y0 + 17, "text-anchor": "end" }, svg, rules);
      el("line", { x1: x(v.corrected), x2: x(v.own), y1: y, y2: y, stroke: css("--rule-strong"), "stroke-width": 2 }, svg);
      [["own", "--shortcut"], ["corrected", "--audit"]].forEach(([k, colour]) => el("circle", { cx: x(v[k]), cy: y, r: 7, fill: css(colour), stroke: css("--page"), "stroke-width": 2 }, svg));
      el("line", { x1: x(v.link), x2: x(v.link), y1: y - 11, y2: y + 11, stroke: css("--ink"), "stroke-width": 2.5 }, svg);
      const c = x(v.flat); el("path", { d: `M${c - 5} ${y - 5}L${c + 5} ${y + 5}M${c - 5} ${y + 5}L${c + 5} ${y - 5}`, stroke: css("--ink"), "stroke-width": 2.25, "stroke-linecap": "round" }, svg);
      hoverable(el("rect", { x: wide ? left : 0, y: y0, width: wide ? w - left - right : w, height: step, class: "hit" }, svg),
        () => [[null, name], [points(v.own), "own test"], [points(v.corrected), "corrected"], [points(v.link), "own test minus a quarter of the link"], [points(v.flat), "always 50%"]]);
    });
    table(get("evidence-table"), ["Test", "Own test off by", "Corrected", "Own test minus a quarter of the link", "Always 50%", "Rules that held"],
      rows.map(([name, how, v, rules]) => ({ cells: [`${name} (${how})`, ...["own", "corrected", "link", "flat"].map((k) => points(v[k])), rules || "the same"] })));
  }

  /* ---- How many slides, if the model gives one answer per slide -------------------------------------------------------- */
  function drawMany() {
    const runs = encoders.map((e) => { // how far off: from the study, like the numbers in the text; the rest as a user of the program sees it
      const c = res.biopsies.curves[e], at = (k, d) => c[k][c.dose.indexOf(d)], off = { 10: "off_first_10", 20: "off_first_20", 40: "off_first_40", all: "off_corrected" };
      return Object.fromEntries(Object.entries(res.biopsies.models[e].user).map(([n, v]) => [n, { ...v, off: { "0.5": at(off[n], 0.5), "0.8": at(off[n], 0.8) } }]));
    }), sizes = ["10", "20", "40", "all"], row = (said, value) => ({ cells: [said, ...sizes.map((n) => value((get) => mean(runs.map((r) => get(r[n]))))) ] });
    table(get("many-table"), ["Slides on both scanners", "10", "20", "40", "67"], [
      row("Off by, points: link 0.5", (at) => fix(100 * at((r) => r.off["0.5"]), 1)), // as in the text above
      row("link 0.8", (at) => fix(100 * at((r) => r.off["0.8"]), 1)),
      row("95% interval, points: link 0.5", (at) => `±${fix(100 * at((r) => r.half["0.5"]), 0)}`),
      row("link 0.8", (at) => `±${fix(100 * at((r) => r.half["0.8"]), 0)}`),
      row("Clean models blamed, complete link", (at) => pct(at((r) => r.twins)))]);
  }

  /* ---- Two hospitals, nothing planted --------------------------------------------------------------------------------- */
  const names = { ...res.encoders, ...res.more }, open = (e) => /^(Apache|MIT)/.test(names[e].licence);
  const READ = [["own", "own test"], ["accuracy", "true without the link"], ["corrected", "corrected"], ["reweighted", "own test, both diagnoses given the same mix of devices"]];
  /* One panel per place, one line per encoder: own test, truth and correction. Panels that stand below each other share the scale of the last. */
  function dots(host, places, { low, title, below = false, name = (e) => names[e].name, shown = open }) {
    host.replaceChildren();
    places.forEach(([place, d], i) => {
      const box = host.appendChild(make("div")), rows = Object.keys(d.encoders).filter(shown), wide = box.clientWidth, scaled = !below || i === places.length - 1;
      const left = i && !below && innerWidth > 992 ? 8 : 104, step = below ? 38 : 44, top = 38, h = top + step * rows.length + (scaled ? 28 : 6), x = scale(low, 1, left + 6, wide - 22);
      const svg = canvas(box, wide, h, `${title(place, d)}: ${rows.map((e) => `${name(e)}: own test ${pct(d.encoders[e].own)}, true ${pct(d.encoders[e].accuracy)}, corrected ${pct(d.encoders[e].corrected)}`).join("; ")}`);
      el("text", { x: left, y: 14, class: "strong" }, svg, title(place, d));
      [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].filter((v) => v >= low).forEach((v) => {
        el("line", { x1: x(v), x2: x(v), y1: top - 10, y2: top + step * rows.length, class: "axis" }, svg);
        if (scaled) el("text", { x: x(v), y: h - 8, "text-anchor": "middle" }, svg, pct(v));
      });
      rows.forEach((e, k) => {
        const v = d.encoders[e], y = top + step * (k + 0.5) - 6, three = [v.own, v.accuracy, v.corrected];
        if (left > 12) el("text", { x: left - 10, y: y + 4.5, "text-anchor": "end" }, svg, name(e));
        el("line", { x1: x(Math.min(...three)), x2: x(Math.max(...three)), y1: y, y2: y, stroke: css("--rule-strong"), "stroke-width": 2 }, svg);
        const apart = Math.abs(x(v.own) - x(v.corrected)) < 13 ? 7 : 0; // dots that would cover each other: one above, one below
        [["own", "--shortcut", -apart], ["corrected", "--audit", apart]].forEach(([c, colour, dy]) => el("circle", { cx: x(v[c]), cy: y + dy, r: 6.5, fill: css(colour), stroke: css("--page"), "stroke-width": 2 }, svg));
        el("line", { x1: x(v.accuracy), x2: x(v.accuracy), y1: y - 13 - apart, y2: y + 13 + apart, stroke: css("--ink"), "stroke-width": 3 }, svg);
        hoverable(el("rect", { x: left, y: y - step / 2, width: wide - left, height: step, class: "hit" }, svg), () => [[null, `${name(e)}, ${place}`], ...READ.filter(([c]) => c in v).map(([c, said]) => [pct(v[c], 1), said])]);
      });
    });
  }
  function drawHospitals() {
    const places = Object.entries(res.hospitals);
    dots(get("hospital-chart"), places, { low: 0.6, title: (place, d) => `${place}, link ${fix(d.link)}` });
    table(get("hospital-table"), ["Hospital, encoder", ...READ.map(([, said]) => said[0].toUpperCase() + said.slice(1)), "One own test off by", "One corrected value off by"],
      places.flatMap(([place, d]) => Object.keys(d.encoders).filter(open).map((e) => ({ cells: [`${place}, ${names[e].name}`, ...READ.map(([c]) => pct(d.encoders[e][c], 1)), ...["off_own", "off_corrected"].map((c) => `${fix(100 * d.encoders[e][c], 1)} points`)] }))));
  }

  /* ---- A detector that others trained: one panel per pair of scanners, one line per scanner with the cancers -------------- */
  function drawOthers() {
    const pairs = Object.entries(res.others.detector).map(([pair, d]) => [pair, { encoders: d.cancer_from }]);
    dots(get("others-chart"), pairs, { low: 0.35, below: true, title: (pair) => pair, name: (scanner) => scanner, shown: () => true });
    table(get("others-table"), ["Pair, scanner of the slides with cancer", "Its test", "True without the link", "Corrected"],
      pairs.flatMap(([pair, d]) => Object.entries(d.encoders).map(([scanner, v]) => ({ cells: [`${pair}: ${scanner}`, ...["own", "accuracy", "corrected"].map((k) => pct(v[k], 1))] }))));
  }

  /* ---- Repair ------------------------------------------------------------------------------------------------------- */
  function drawOwn() {
    const task = "skin";
    get("own-task").textContent = `Share of the lost accuracy won back by erasing the difference. Skin tumours of dogs, tumour or dermis.`;
    Own.repaired(get("own-chart"), encoders.map((e) => res.own.repairs[e][task]));
  }

  drawMany();
  update();
  onResize(() => { drawRuler(); drawBiopsies(); drawEvidence(); drawHospitals(); drawOthers(); drawOwn(); });
})();
