/* Results explorer: one row of filters drives the charts and tables below it. */
(function () {
  const { el, canvas, scale, path, tip, hideTip, hoverable, table, onResize, css, pct, fix, bar } = Chart;
  const res = window.RESULTS, NAMES = window.READOUTS, FAMILIES = window.FAMILIES;
  const get = (id) => document.getElementById(id), encoder = get("encoder"), family = get("family");
  const option = (parent, value, text) => { const o = document.createElement("option"); o.value = value; o.textContent = text; parent.appendChild(o); };
  Object.entries(res.encoders).forEach(([k, e]) => option(encoder, k, e.name));
  const first = Object.keys(res.encoders)[0];
  Object.entries(FAMILIES).forEach(([k, f]) => { if (res.endpoints[first][k]) option(family, k, f.name); });
  option(family, "interference", "Biological imbalance (should stay silent)");

  /* ---- Predictions -------------------------------------------------------------------------------------------- */
  const TEXT = {
    P1: "The reference panel reads harmful shortcut models higher than their clean twins",
    P2: "It does better than any audit that needs neither a panel nor hospital labels",
    P3: "With nothing planted, higher readings go with larger losses at unseen hospitals",
    S1: "The March recipe calls harmful shortcut models “biology”",
    S2: "No reading built from the March recipe separates shortcut models from clean twins",
    S3: "The cut-off carries over from scanners and stains to oesophagus and lymph node",
    S4: "The panel stays silent when the imbalance is biological",
    S5: "A panel from the hospitals at stake repairs the cut-off",
    S6: "Autoencoder features judged together beat features judged one by one",
    S7: "A second, independent panel also works",
    S8: "The reading adds to what can be measured without a panel",
    S9: "Scanned slides beat simulated colour changes",
    S10: "Erasure repairs what resampling cannot",
    N1: "On new slides, the panel again reads harmful shortcut models higher and beats audits without a panel",
    N2: "On new slides, the cut-off from scanners and stains holds",
    N3: "On new slides, erasure again repairs what resampling cannot",
  };
  const RULES = {
    L1: "With ten rescanned slides, harmful shortcuts read higher than their clean twins",
    L2: "The cut-off of the first study holds, and beats every audit that needs no slides of one’s own",
    L3: "Erasing the difference between the two scans wins at least half of the lost accuracy back",
    L4: "Rescanning repairs better than anything that works without it",
    L5: "The reading stays silent when tissue is the confounder",
    L6: "Simply comparing the model’s outputs on both scans finds the shortcuts as well",
  };
  const GROUPS = { P1: "Primary", S1: "Secondary", N1: "New slides, not used in development" };
  /* One row per prediction, one column per encoder. */
  function predictions(host, texts, judged, groups = {}) {
    const names = Object.keys(res.encoders), wrap = document.createElement("div"); wrap.className = "scroll";
    const t = document.createElement("table"), head = t.createTHead().insertRow();
    ["Prediction", ...names.map((n) => res.encoders[n].name), "Supported"].forEach((h) => { const th = document.createElement("th"); th.scope = "col"; th.textContent = h; head.appendChild(th); });
    const body = t.createTBody();
    const mark = (cell, holds, yes, no, none) => {
      const m = document.createElement("span"), open = holds === null;
      m.className = "mark"; m.dataset.holds = open ? "open" : holds; m.textContent = open ? none : holds ? yes : no; cell.appendChild(m);
    };
    Object.entries(texts).forEach(([id, text]) => {
      if (groups[id]) { const line = body.insertRow(), c = document.createElement("th"); c.colSpan = names.length + 2; c.scope = "rowgroup"; c.className = "group"; c.textContent = groups[id]; line.appendChild(c); }
      const h = judged[Object.keys(judged).find((k) => k.startsWith(id + " "))], row = body.insertRow();
      const th = document.createElement("th");
      th.scope = "row"; th.textContent = text; th.style.minWidth = "17rem"; th.style.fontWeight = 400; row.appendChild(th);
      names.forEach((n) => mark(row.insertCell(), h.holds[n], "Held", "Failed", "Not judged")); // too little harm to judge
      mark(row.insertCell(), h.supported, "Yes", "No", "Open"); // not all five encoders are in
    });
    wrap.appendChild(t); host.replaceChildren(wrap);
  }

  /* ---- Line chart with crosshair ---------------------------------------------------------------------------- */
  function lines(host, { x, series, bands = [], lo, hi, format, limit, label, ticks }) {
    const w = host.clientWidth, h = 290, left = 46, bottom = 34, top = 12, svg = canvas(host, w, h, label);
    const sx = scale(0, 1, left, w - 12), sy = scale(lo, hi, h - bottom, top);
    ticks.forEach((t) => {
      el("line", { x1: left, x2: w - 12, y1: sy(t), y2: sy(t), class: "axis" }, svg);
      el("text", { x: left - 8, y: sy(t) + 4.5, "text-anchor": "end" }, svg, format(t));
    });
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach((t) => el("text", { x: sx(t), y: h - 12, "text-anchor": t === 1 ? "end" : t === 0 ? "start" : "middle" }, svg, String(t)));
    bands.forEach((b) => el("path", { d: path(x.map(sx), b.hi.map(sy)) + path([...x].reverse().map(sx), [...b.lo].reverse().map(sy)).replace("M", "L") + "Z", fill: css(b.colour), opacity: 0.14 }, svg));
    if (limit) {
      el("line", { x1: left, x2: w - 12, y1: sy(limit), y2: sy(limit), class: "limit" }, svg);
      el("text", { x: left + 6, y: sy(limit) - 7 }, svg, `cut-off ${fix(limit, 3)}`);
    }
    series.forEach((s) => {
      el("path", { d: path(x.map(sx), s.values.map(sy)), fill: "none", stroke: css(s.colour), "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      el("circle", { cx: sx(x.at(-1)), cy: sy(s.values.at(-1)), r: 5, fill: css(s.colour), stroke: css("--page"), "stroke-width": 2 }, svg);
    });
    const cross = el("line", { y1: top, y2: h - bottom, stroke: css("--rule-strong"), visibility: "hidden" }, svg);
    const hit = el("rect", { x: left - 10, y: 0, width: w - left + 4, height: h, class: "hit", tabindex: 0, "aria-label": `${label}. Use the arrow keys to read values.` }, svg);
    let at = x.length - 1;
    const show = (i, px, py) => {
      at = i; cross.setAttribute("x1", sx(x[i])); cross.setAttribute("x2", sx(x[i])); cross.setAttribute("visibility", "visible");
      tip([[null, `Link strength ${x[i]}`], ...series.map((s) => [format(s.values[i], true), s.name])], px, py);
    };
    hit.addEventListener("pointermove", (e) => {
      const b = svg.getBoundingClientRect(), v = ((e.clientX - b.left) * (w / b.width) - left) / (w - 12 - left);
      show(Math.max(0, Math.min(x.length - 1, Math.round(v * (x.length - 1)))), e.clientX, e.clientY);
    });
    const place = () => { const b = svg.getBoundingClientRect(); show(at, b.left + (sx(x[at]) / w) * b.width, b.top + 40); };
    hit.addEventListener("focus", place);
    hit.addEventListener("keydown", (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); at = Math.max(0, Math.min(x.length - 1, at + d)); place(); } });
    const off = () => { cross.setAttribute("visibility", "hidden"); hideTip(); };
    hit.addEventListener("pointerleave", off); hit.addEventListener("blur", off);
  }

  function draw() {
    const e = encoder.value, f = family.value, t = res.truth[e][f], d = res.doses[e][f].model, c = res.doses[e][f].clean;
    const cut = res.endpoints[e].bench.attr_plism.cutoff, silent = f === "interference";
    lines(get("truth"), {
      x: t.dose, lo: 0.4, hi: 1, ticks: [0.4, 0.6, 0.8, 1], format: (v, full) => pct(v, full ? 1 : 0), label: "Accuracy by link strength",
      series: [{ name: "developer’s own test", values: t.internal_accuracy, colour: "--ink" }, { name: "label and source unlinked", values: t.true_accuracy, colour: "--shortcut" }],
    });
    get("who").textContent = silent ? "Models trained on a biological imbalance" : "Shortcut models";
    const hi = Math.max(0.2, Math.ceil(10 * Math.max(...d.q75, ...c.q75, cut * 1.3)) / 10), lo = Math.min(0, Math.floor(20 * Math.min(...d.q25, ...c.q25)) / 20);
    const step = hi - lo > 0.7 ? 0.25 : hi - lo > 0.35 ? 0.1 : 0.05, ticks = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) ticks.push(+v.toFixed(2));
    lines(get("reading"), {
      x: d.dose, lo, hi, ticks, format: (v, full) => fix(v, full ? 3 : 2), limit: cut, label: "Reading of the reference panel by link strength",
      bands: [{ lo: c.q25, hi: c.q75, colour: "--ink-3" }, { lo: d.q25, hi: d.q75, colour: "--audit" }],
      series: [{ name: "clean twins", values: c.mean, colour: "--ink-3" }, { name: silent ? "models with the imbalance" : "shortcut models", values: d.mean, colour: "--audit" }],
    });
    flags(d, silent);
    get("flag-sub").textContent = silent ? "Every flag here is a false alarm: the imbalance is biological" : "A flag at link strength 0 is a false alarm";
    table(get("dose-table"), ["Link strength", "Developer’s test", "Unlinked", "Harmful", "Mean reading", "Clean twins", "Above cut-off", "Clean twins above"],
      d.dose.map((x, i) => ({ cells: [String(x), pct(t.internal_accuracy[i], 1), pct(t.true_accuracy[i], 1), pct(t.harmful[i]), fix(d.mean[i], 3), fix(c.mean[i], 3), pct(d.flagged[i]), pct(c.flagged[i])] })));
    endpoints(); pairs(); verdicts(); unplanted(); if (res.own) own();
  }

  function flags(d, silent) {
    const host = get("flagged"), w = host.clientWidth, h = 210, left = 46, svg = canvas(host, w, h, "Share of models above the cut-off by link strength");
    const band = (w - left - 8) / d.dose.length, sy = scale(0, 1, h - 30, 16), width = Math.min(24, band * 0.62);
    [0, 0.5, 1].forEach((t) => { el("line", { x1: left, x2: w, y1: sy(t), y2: sy(t), class: "axis" }, svg); el("text", { x: left - 8, y: sy(t) + 4.5, "text-anchor": "end" }, svg, pct(t)); });
    d.dose.forEach((x, i) => {
      const cx = left + band * (i + 0.5), v = d.flagged[i], y = sy(v), alarm = silent || x === 0;
      if (v > 0) bar(svg, cx - width / 2, y, width, sy(0) - y, css(alarm ? "--shortcut" : "--audit"));
      if (band > 40 || i % 5 === 0) el("text", { x: cx, y: y - 6, "text-anchor": "middle", class: "strong" }, svg, pct(v));
      el("text", { x: cx, y: h - 10, "text-anchor": "middle" }, svg, String(x));
      hoverable(el("rect", { x: cx - band / 2, y: 0, width: band, height: h, class: "hit" }, svg), () => [[pct(v, 1), alarm ? "false alarms" : "above the cut-off"], [null, `Link strength ${x}`]]);
    });
  }

  const range = (v) => (v.lo === null ? "" : ` (${fix(v.lo)}–${fix(v.hi)})`);
  function endpoints() {
    const f = family.value === "interference" ? "bench" : family.value, e = res.endpoints[encoder.value][f];
    const rows = Object.entries(e).filter(([r, v]) => NAMES[r] && v.auroc !== null).sort((a, b) => b[1].auroc - a[1].auroc);
    get("all-lead").textContent = `${res.encoders[encoder.value].name}, ${FAMILIES[f].name.toLowerCase()}.`;
    table(get("endpoint-table"), ["Audit", "AUROC (95% interval)", "Harmful only", "Detection limit", "Clean models flagged", "Harmful shortcuts found"],
      rows.map(([r, v]) => ({ focus: r === "attr_plism", cells: [NAMES[r].name, fix(v.auroc) + range(v), fix(v.harm), v.lod === null ? "not reached" : fix(v.lod, 1), pct(v.alarms), pct(v.found)] })));
  }

  function pairs() {
    const names = Object.keys(res.encoders), show = (c) => c.replace("|", " and ").replaceAll("_", " ");
    const rows = Object.entries(res.pairs[names[0]]).flatMap(([f, p]) => Object.keys(p).map((c) => ({ cells: [`${FAMILIES[f].short}: ${show(c)}`, ...names.map((n) => fix(res.pairs[n][f][c].auroc))] })));
    table(get("pair-table"), ["Pair", ...names.map((n) => res.encoders[n].name)], rows);
  }

  function verdicts() {
    table(get("verdict-table"), ["Encoder", "Harmful shortcut models", "“Biology”", "Another answer", "No answer"], Object.entries(res.verdicts).map(([n, v]) => {
      const h = v.harmful, all = Object.values(h).reduce((a, b) => a + b, 0), bio = h.biology || 0, none = h.refused || 0;
      return { cells: [res.encoders[n].name, String(all), String(bio), String(all - bio - none), String(none)] };
    }));
  }

  const LOSS = { attr_plism: "Reference panel (PLISM)", attr_scorpion: "Second panel (SCORPION)", flips: "Calls that change with the scanner", fit_classifier: "Scanner and stain classifiers", fit_colour: "Colour regression",
    confidence: "Low confidence", error_inside: "Error at home", cross_site: "Cross-hospital validation*", confounding: "Link between hospital and label*", rotated: "Control: directions turned at random", tissue: "Control: random tissue contrasts" };
  function unplanted() {
    const u = res.unplanted[encoder.value];
    const rows = Object.entries(LOSS).filter(([r]) => u.as_found_240[r]).map(([r, name]) => {
      const flip = r === "confidence" ? -1 : 1, value = (v) => (v ? `${fix(flip * v.rho)} (${fix(flip * (flip > 0 ? v.rho_lo : v.rho_hi))} to ${fix(flip * (flip > 0 ? v.rho_hi : v.rho_lo))})` : "n/a");
      const v = u.as_found_240[r];
      return { focus: r === "attr_plism", cells: [name, value(v), value(u.balanced_120[r]), v.beyond_home === undefined || v.beyond_home === null ? "–" : `${fix(v.beyond_home)}`] };
    });
    table(get("unplanted-table"), ["Reading of the training tiles", "Tiles as they come", "Hospitals and types balanced", "Beyond home"], rows);
  }

  /* ---- Second study: a panel of the laboratory's own slides ---------------------------------------------------- */
  function own() {
    const e = encoder.value;
    get("own-name").textContent = res.encoders[e].name;
    ["skin", "groups"].forEach((task) => { Own.repaired(get(`own-${task}`), [res.own.repairs[e][task]]); compared(get(`own-${task}-table`), res.own.readings[e][task], res.own.repairs[e][task]); });
    const left = res.own.after[e], both = (state, key) => ["skin", "groups"].map((task) => pct(left[task][state][key]).replace("%", "")).join("\u00a0/\u00a0") + "%";
    table(get("own-after"), ["Model", "Tiles that agree with the shortcut", "Tiles that go against it", "Calls that change with the scanner"],
      [["never", "Never had the shortcut"], ["linked", "Has the shortcut"], ["repaired", "Repaired with ten slides", true]].map(([state, name, focus]) => ({ focus, cells: [name, both(state, "aligned"), both(state, "conflicting"), both(state, "flips")] })));
  }

  function compared(host, reads, fixes) {
    const lost = fixes.none.lost, share = (m) => (m && lost >= Own.ENOUGH_LOST ? pct(fixes[m].won_back) : "–");
    const row = (name, c, m, focus) => { const r = reads[c]; return { focus, cells: [name, r ? fix(r.auroc_harm) : "–", r ? pct(r.false_alarms) : "–", r ? pct(r.harm_found) : "–", share(m)] }; };
    table(host, ["Panel or remedy", "AUROC, harmful", "Clean flagged", "Harmful found", "Won back"], [
      row("Ten slides scanned twice", "attr_paired10", "paired10", true), row("Both outputs compared", "move_paired10"),
      row("Ten other slides per scanner", "attr_unpaired10", "unpaired10"), row("Public panel (PLISM)", "attr_plism", "public"),
      row("Simulated colours", "attr_jitter", "jitter"), row("Colour regression", "fit_colour"),
      row("Macenko normalisation", "", "macenko"), row("Reinhard normalisation", "", "reinhard"), row("Two other scanners (control)", "", "wrong10"),
    ]);
  }

  [encoder, family].forEach((s) => s.addEventListener("change", draw));
  predictions(get("hypotheses"), TEXT, res.hypotheses, GROUPS);
  if (res.own) { get("own").hidden = false; predictions(get("own-rules"), RULES, res.own.rules); }
  onResize(draw);
})();
