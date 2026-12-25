/* Home page: ten slides on two scanners with the slider for the link, then one chart or table per finding. Numbers inside
   the text are written into the page by tools/bake.py, so the page also reads correctly without JavaScript. */
(function () {
  const { el, canvas, scale, path, hoverable, table, onResize, css, pct, fix, mean } = Chart;
  const ex = window.EXAMPLE, res = window.RESULTS, trial = res.trial;
  const get = (id) => document.getElementById(id), encoders = Object.keys(res.encoders).filter((e) => /^(Apache|MIT)/.test(res.encoders[e].licence)), label = (e) => res.encoders[e].name;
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

  /* ---- Own test, correction and truth by link ------------------------------------------------------------------------- */
  const TASKS = { skin: "Tumour or dermis", groups: "Which group of slides" };
  const CURVES = { ...TASKS, cells: "Human tissue, rich or poor in cells" };
  const LINES = [["own", "--shortcut", "developer’s own test"], ["accuracy", "--ink", "true without the link"], ["corrected", "--audit", "corrected"]];
  const by = (task, k) => { const runs = encoders.map((e) => trial.corrected[e][task]); return runs[0].dose.map((_, i) => runs.map((r) => r[k][i])); };

  function drawCurves() {
    get("curves").querySelectorAll("[data-task]").forEach((box, k) => {
      const task = box.dataset.task, name = CURVES[task]; box.replaceChildren();
      const w = box.clientWidth, h = 300, left = k % 2 && innerWidth > 992 ? 12 : 46, bottom = 46, doses = trial.corrected[encoders[0]][task].dose;
      const svg = canvas(box, w, h, `${name}: ${LINES.map(([k, , said]) => `${said} ${pct(mean(by(task, k)[0]))} with no link, ${pct(mean(by(task, k).at(-1)))} with a complete one`).join("; ")}`);
      const sx = scale(0, 1, left + 8, w - 12), sy = scale(0.48, 1, h - bottom, 30);
      el("text", { x: left, y: 14, class: "strong" }, svg, name);
      [0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach((t) => {
        el("line", { x1: left, x2: w, y1: sy(t), y2: sy(t), class: "axis" }, svg);
        if (left > 12) el("text", { x: left - 8, y: sy(t) + 4.5, "text-anchor": "end" }, svg, pct(t));
      });
      [0, 0.5, 1].forEach((t) => el("text", { x: sx(t), y: h - 26, "text-anchor": t === 0 ? "start" : t === 1 ? "end" : "middle" }, svg, String(t)));
      el("text", { x: (left + w) / 2, y: h - 6, "text-anchor": "middle" }, svg, "link between tissue and scanner");
      LINES.forEach(([k, colour]) => {
        const v = by(task, k);
        if (k === "corrected") v.forEach((c, i) => el("circle", { cx: sx(doses[i]), cy: sy(mean(c)), r: 5, fill: css(colour), stroke: css("--page"), "stroke-width": 2 }, svg));
        else el("path", { d: path(doses.map(sx), v.map((c) => sy(mean(c)))), fill: "none", stroke: css(colour), "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      });
      const step = sx(doses[1]) - sx(doses[0]);
      doses.forEach((d, i) => hoverable(el("rect", { x: sx(d) - step / 2, y: 22, width: step, height: h - bottom - 16, class: "hit" }, svg),
        () => [[null, `Link ${d}`], ...LINES.map(([k, , said]) => [pct(mean(by(task, k)[i]), 1), said])]));
    });
    table(get("curves-table"), ["Link", ...Object.values(CURVES).flatMap((t) => LINES.map(([, , said]) => `${t}: ${said}`))],
      trial.corrected[encoders[0]].skin.dose.map((d, i) => ({ cells: [String(d), ...Object.keys(CURVES).flatMap((t) => LINES.map(([k]) => pct(mean(by(t, k)[i]), 1)))] })));
  }

  /* ---- Two hospitals, nothing planted --------------------------------------------------------------------------------- */
  const names = { ...res.encoders, ...res.more }, open = (e) => /^(Apache|MIT)/.test(names[e].licence);
  const READ = [["own", "own test"], ["accuracy", "true without the link"], ["corrected", "corrected"], ["reweighted", "own test, both diagnoses given the same mix of devices"]];
  /* One panel per place, one line per encoder: own test, truth and correction. Panels that stand below each other share the scale of the last. */
  function dots(host, places, { low, title, below = false }) {
    host.replaceChildren();
    places.forEach(([place, d], i) => {
      const box = host.appendChild(make("div")), rows = Object.keys(d.encoders).filter(open), wide = box.clientWidth, scaled = !below || i === places.length - 1;
      const left = i && !below && innerWidth > 992 ? 8 : 104, step = below ? 38 : 44, top = 38, h = top + step * rows.length + (scaled ? 28 : 6), x = scale(low, 1, left + 6, wide - 22);
      const svg = canvas(box, wide, h, `${title(place, d)}: ${rows.map((e) => `${names[e].name}: own test ${pct(d.encoders[e].own)}, true ${pct(d.encoders[e].accuracy)}, corrected ${pct(d.encoders[e].corrected)}`).join("; ")}`);
      el("text", { x: left, y: 14, class: "strong" }, svg, title(place, d));
      [0.5, 0.6, 0.7, 0.8, 0.9, 1].filter((v) => v >= low).forEach((v) => {
        el("line", { x1: x(v), x2: x(v), y1: top - 10, y2: top + step * rows.length, class: "axis" }, svg);
        if (scaled) el("text", { x: x(v), y: h - 8, "text-anchor": "middle" }, svg, pct(v));
      });
      rows.forEach((e, k) => {
        const v = d.encoders[e], y = top + step * (k + 0.5) - 6, three = [v.own, v.accuracy, v.corrected];
        if (left > 12) el("text", { x: left - 10, y: y + 4.5, "text-anchor": "end" }, svg, names[e].name);
        el("line", { x1: x(Math.min(...three)), x2: x(Math.max(...three)), y1: y, y2: y, stroke: css("--rule-strong"), "stroke-width": 2 }, svg);
        const apart = Math.abs(x(v.own) - x(v.corrected)) < 13 ? 7 : 0; // dots that would cover each other: one above, one below
        [["own", "--shortcut", -apart], ["corrected", "--audit", apart]].forEach(([c, colour, dy]) => el("circle", { cx: x(v[c]), cy: y + dy, r: 6.5, fill: css(colour), stroke: css("--page"), "stroke-width": 2 }, svg));
        el("line", { x1: x(v.accuracy), x2: x(v.accuracy), y1: y - 13 - apart, y2: y + 13 + apart, stroke: css("--ink"), "stroke-width": 3 }, svg);
        hoverable(el("rect", { x: left, y: y - step / 2, width: wide - left, height: step, class: "hit" }, svg), () => [[null, `${names[e].name}, ${place}`], ...READ.filter(([c]) => c in v).map(([c, said]) => [pct(v[c], 1), said])]);
      });
    });
  }
  function drawHospitals() {
    const places = Object.entries(res.hospitals);
    dots(get("hospital-chart"), places, { low: 0.6, title: (place, d) => `${place}, link ${fix(d.link)}` });
    table(get("hospital-table"), ["Hospital, encoder", ...READ.map(([, said]) => said[0].toUpperCase() + said.slice(1)), "One own test off by", "One corrected value off by"],
      places.flatMap(([place, d]) => Object.keys(d.encoders).filter(open).map((e) => ({ cells: [`${place}, ${names[e].name}`, ...READ.map(([c]) => pct(d.encoders[e][c], 1)), ...["off_own", "off_corrected"].map((c) => `${fix(100 * d.encoders[e][c], 1)} points`)] }))));
  }

  /* ---- No case recorded twice: other diagnoses of the same two sources ----------------------------------------------- */
  function drawSources() {
    const pairs = Object.entries(res.sources.pairs), three = READ.slice(0, 3);
    dots(get("sources-chart"), pairs, { low: 0.45, title: (pair, d) => `${pair}, ${d.links} tests`, below: true });
    table(get("sources-table"), ["Sources, encoder", ...three.map(([, said]) => said[0].toUpperCase() + said.slice(1)), "One own test off by", "One corrected value off by"],
      pairs.flatMap(([pair, d]) => Object.keys(d.encoders).filter(open).map((e) => ({ cells: [`${pair}, ${names[e].name}`, ...three.map(([c]) => pct(d.encoders[e][c], 1)), ...["off_own", "off_corrected"].map((c) => `${fix(100 * d.encoders[e][c], 1)} points`)] }))));
  }

  /* ---- Every audit on the same models ------------------------------------------------------------------------------- */
  const AUDITS = [
    ["The developer’s own tiles and labels", [
      ["own", "The own test as it stands", "What is usually reported"],
      ["table", "Table of label against scanner", "Shows a link, not whether the model uses it"],
      ["recipe", "Sorting features into biology and artefact", "Our own recipe of March 2026"],
      ["weights", "Comparison with a scanner classifier"],
      ["subgroups", "Accuracy with and against the link"],
      ["confounder", "Partial confounder test"]]],
    ["A public panel: 13 stains, 7 scanners", [["attr_plism", "Erasing the equipment from the embeddings"]]],
    ["Ten slides scanned on both scanners, no labels", [
      ["tcav", "Concept vectors, sign test"],
      ["attr_paired10", "Erasing the difference between the scans"],
      ["flips_paired10", "Counting the calls that change"],
      ["overstated", "Own test, corrected"]]],
    ["Ten ordinary slides from each scanner, no labels", [["ordinary", "Comparing the model’s outputs"]]],
  ];
  const average = (v) => { const known = v.filter((x) => x !== null && x !== undefined); return known.length ? mean(known) : null; };
  function drawAudits() {
    const t = make("table", "audit"), head = t.createTHead().insertRow(), body = t.createTBody(), wrap = make("div", "scroll bleed");
    [["Audit", ""], ["Clean models flagged", "n", "Clean, flagged"], ["Shortcuts found, partial link", "n", "Found, partial link"],
      ["Shortcuts found, complete link", "n", "Found, complete link"], ["Better of two preferred, complete link", "n", "Better of two"]]
      .forEach(([text, cls, short]) => {
        const th = make("th", cls); th.scope = "col"; head.appendChild(th);
        th.appendChild(make("span", short ? "on-wide" : "", text));
        if (short) th.appendChild(make("span", "on-narrow", short));
      });
    const cell = (row, v, colour, word) => {
      const c = row.insertCell(); c.className = "n";
      c.appendChild(make("span", "", v === null ? word : pct(v)));
      if (v !== null && colour) { const b = make("i", "level"); b.style.setProperty("--level", `${100 * v}%`); b.style.setProperty("--tone", `var(${colour})`); c.appendChild(b); }
    };
    AUDITS.forEach(([group, rows]) => {
      const g = make("th", "group", group); g.colSpan = 5; g.scope = "rowgroup"; body.insertRow().appendChild(g);
      rows.forEach(([k, name, note]) => {
        const row = body.insertRow(), th = make("th", "", name), at = (key) => average(encoders.map((e) => (trial.audits[e].scanners[k] || {})[key]));
        th.scope = "row"; if (note) th.appendChild(make("small", "", note));
        if (k === "overstated") row.className = "focus";
        row.appendChild(th);
        const blind = encoders.every((e) => (trial.audits[e].scanners[k] || {}).blind_complete), reading = k === "own" ? "home" : trial.readings[k];
        cell(row, at("flagged"), "--shortcut", "–"); cell(row, at("partial"), "--audit", "–"); cell(row, blind ? null : at("complete"), "--audit", "blind");
        const picks = reading && average(encoders.map((e) => { const c = (trial.choice[e].scanners || {})[reading]; return c ? c.prefers[c.dose.indexOf(1)] : null; }));
        cell(row, picks ?? null, null, "–");
      });
    });
    wrap.appendChild(t); get("audit-table").replaceChildren(wrap);
  }

  /* ---- Repair ------------------------------------------------------------------------------------------------------- */
  function drawOwn() {
    const task = "skin";
    get("own-task").textContent = `Share of the lost accuracy won back by erasing the difference. Task: ${TASKS[task].toLowerCase()}.`;
    Own.repaired(get("own-chart"), encoders.map((e) => res.own.repairs[e][task]));
  }

  drawAudits();
  update();
  onResize(() => { drawRuler(); drawCurves(); drawHospitals(); drawSources(); drawOwn(); });
})();
