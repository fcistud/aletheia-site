/* Results explorer: one row of filters drives the charts and tables below it. */
(function () {
  const { el, canvas, scale, path, tip, hideTip, hoverable, table, onResize, css, pct, fix, bar } = Chart, trial = window.RESULTS.trial;
  const res = window.RESULTS, NAMES = window.READOUTS, FAMILIES = window.FAMILIES;
  const get = (id) => document.getElementById(id), encoder = get("encoder"), family = get("family");
  const option = (parent, value, text) => { const o = document.createElement("option"); o.value = value; o.textContent = text; parent.appendChild(o); };
  Object.entries(res.encoders).forEach(([k, e]) => option(encoder, k, e.name));
  if (res.encoders.dinob) encoder.value = "dinob"; // the page opens with the encoder whose licence allows any use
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
    L4: "Rescanning wins back at least 10 points more of the loss than anything that works without it",
    L5: "The reading stays silent when a group of slides, not the scanner, goes with the label, and a positive control raises the alarm in at least 80%",
    L6: "Simply comparing the model’s outputs on both scans finds the shortcuts as well",
  };
  const CONDITIONS = {
    C1: "Corrected accuracy: for every way of training within 3 points of the truth on average (link 0.8 and 1)",
    C2: "It prefers the better of two models in at least 80% of pairs at a complete link, and more often than the own test and the count of changed calls*",
    C3: "It lowers the test by 5 points or more for at least 80% of harmful shortcuts, and for at most 10% of clean twins",
    C4: "At a complete link it is off by at most 6 points for a single model",
    E1: "Lower bound: within 3 points of the truth on average for models trained as usual (link 0.8 and 1)",
    E2: "Lower bound: prefers the better of two models, as above*",
    E3: "Lower bound: for no way of training more than 3 points above the truth",
  };
  const HUMAN = {
    H1: "Within 3 points of the truth on average, for every link",
    H2: "For at least 90% of the models the 95% interval of the difference from the truth holds zero",
    H3: "It lowers the test by 5 points or more for at least 80% of harmful shortcuts, and for at most 10% of clean twins",
    H4: "It prefers the better of two models at least five points apart in at least 80% of pairs at a complete link, and more often than the own test and the count of changed calls*",
  };
  const OTHERS = {
    P1: "With a complete link that we planted, one corrected value is on average near the truth, much nearer than the own test, and nearer than two guesses (models that their own test misjudges)",
    P2: "In New York, where nobody planted the link, the correction takes away at least half of the mean error (models misjudged by 3 points or more)",
    P3: "With a complete link that we planted, it prefers the better of two models in most pairs, and more often than their own test",
    P4: "The 95% interval holds the truth about as often as it should, for every strength of the link and in New York",
    P5: "For the prostate detector it takes away at least half of the mean error (pairs of scanners on which its test is wrong by 5 points or more on average)",
  };
  const GROUPS = { P1: "Primary", S1: "Secondary", N1: "New slides, not used in development" };
  /* One row per prediction, one column per encoder. */
  const heading = (cell, text) => { const s = document.createElement("span"); s.textContent = text; cell.appendChild(s); }; // stays in view when a wide table scrolls
  function predictions(host, texts, judged, groups = {}, title = ["Prediction", "Supported"], known = res.encoders) {
    const names = Object.keys(Object.values(judged)[0].holds), wrap = document.createElement("div"); wrap.className = "scroll";
    const t = document.createElement("table"), head = t.createTHead().insertRow();
    [title[0], ...names.map((n) => known[n].name), title[1]].forEach((h) => { const th = document.createElement("th"); th.scope = "col"; th.textContent = h; th.style.whiteSpace = "nowrap"; head.appendChild(th); });
    const body = t.createTBody();
    const mark = (cell, holds, yes, no, none) => {
      const m = document.createElement("span"), open = holds === null;
      m.className = "mark"; m.dataset.holds = open ? "open" : holds; m.textContent = open ? none : holds ? yes : no; cell.appendChild(m);
    };
    Object.entries(texts).forEach(([id, text]) => {
      if (groups[id]) { const line = body.insertRow(), c = document.createElement("th"); c.colSpan = names.length + 2; c.scope = "rowgroup"; c.className = "group"; heading(c, groups[id]); line.appendChild(c); }
      const h = judged[id] || judged[Object.keys(judged).find((k) => k.startsWith(id + " "))], row = body.insertRow();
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
      if (s.dots) { s.values.forEach((v, i) => el("circle", { cx: sx(x[i]), cy: sy(v), r: 5, fill: css(s.colour), stroke: css("--page"), "stroke-width": 2 }, svg)); return; }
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
      series: [{ name: "developer’s own test", values: t.internal_accuracy, colour: "--shortcut" }, { name: "label and source unlinked", values: t.true_accuracy, colour: "--ink" }],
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
    endpoints(); pairs(); verdicts(); unplanted(); own(); corrected(); kinds(); audits();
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
    const left = res.own.after[e], shares = (state, key) => ["skin", "groups"].map((task) => pct(left[task][state][key]).replace("%", "")).join("\u00a0/\u00a0") + "%";
    table(get("own-after"), ["Model", "Tiles that agree with the shortcut", "Tiles that go against it", "Calls that change with the scanner"],
      [["never", "Never had the shortcut"], ["linked", "Has the shortcut"], ["repaired", "Repaired with ten slides", true]].map(([state, name, focus]) => ({ focus, cells: [name, shares(state, "aligned"), shares(state, "conflicting"), shares(state, "flips")] })));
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

  /* ---- The corrected accuracy ------------------------------------------------------------------------------------ */
  const TASKS = ["skin", "groups"], twice = (f) => TASKS.map(f).join(" / "), gap = (v) => (v === null || v === undefined ? "–" : fix(100 * v, 1));
  const bare = (v) => (v === null || v === undefined ? "–" : pct(v).replace("%", "")), both = (f) => { const v = TASKS.map((k) => bare(f(k))); return v.every((x) => x === "–") ? "–" : `${v.join(" / ")}%`; };
  function corrected() {
    const e = encoder.value, c = trial.corrected[e], n = c.skin.dose.length - 1;
    TASKS.forEach((task) => lines(get(`fix-${task}`), {
      x: c[task].dose, lo: 0.4, hi: 1, ticks: [0.4, 0.6, 0.8, 1], format: (v, full) => pct(v, full ? 1 : 0), label: "Own test, truth and corrected accuracy by link",
      series: [{ name: "own test", values: c[task].own, colour: "--shortcut" }, { name: "true", values: c[task].accuracy, colour: "--ink" }, { name: "corrected", values: c[task].corrected, colour: "--audit", dots: true }],
    }));
    table(get("fix-table"), ["Link", "Own test", "By the labels alone", "Corrected", "True", "Own test off by", "Corrected off by", "Interval holds the truth"],
      c.skin.dose.map((d, i) => ({ cells: [String(d), ...["own", "reweighted", "corrected", "accuracy"].map((k) => both((task) => c[task][k][i])), ...["off_own", "off_corrected"].map((k) => twice((task) => gap(c[task][k][i]))), both((task) => c[task].covered[i])] })));
    const s = trial.slides[e];
    table(get("fix-slides"), ["Slides", "Off by, points", "Harmful found", "Clean flagged"], s.skin.slides.map((k, i) => ({ focus: k === 10, cells: [String(k), twice((task) => gap(s[task].off[i])), both((task) => s[task].found[i]), both((task) => s[task].flagged[i])] })));
    lines(get("fix-cells"), {
      x: c.cells.dose, lo: 0.4, hi: 1, ticks: [0.4, 0.6, 0.8, 1], format: (v, full) => pct(v, full ? 1 : 0), label: "Human tissue: own test, truth and corrected accuracy by link",
      series: [{ name: "own test", values: c.cells.own, colour: "--shortcut" }, { name: "true", values: c.cells.accuracy, colour: "--ink" }, { name: "corrected", values: c.cells.corrected, colour: "--audit", dots: true }],
    });
    const OTHER = { cells: "Human tissue, rich or poor in cells", rescans: "Human tissue, two groups of slides", bench_scanner: "Public panel, seven scanners", bench_stain: "Public panel, thirteen stains", cancer_type: "Hospitals, cancer type", oesophagus: "Hospitals, oesophagus", lymph_node: "Hospitals, lymph node" };
    table(get("fix-other"), ["Data", "Own test", "Corrected", "True"], Object.entries(OTHER).filter(([k]) => c[k]).map(([k, name]) => ({ cells: [name, ...["own", "corrected", "accuracy"].map((v) => (c[k][v][c[k].dose.length - 1] === null ? "–" : pct(c[k][v][c[k].dose.length - 1])))] })));
  }

  const KINDS = { midnight: "Small classifier on Midnight-12k, a pathology encoder", network: "Small network on DINOv2-B", finetuned: "Image network trained from start to finish (ResNet-18)", augmented: "The same, with random colours in training", attention: "Eight squares at once, on DINOv2-B (attention)" };
  function kinds() {
    const all = { linear: { ...trial.corrected.dinob.skin, off: trial.corrected.dinob.skin.off_corrected }, ...res.kinds }, last = (k, key) => all[k][key][all[k].dose.length - 1];
    table(get("fix-kinds"), ["Model", "Own test", "Corrected", "True", "Own test off by", "Corrected off by"],
      Object.entries({ linear: "Small classifier on DINOv2-B, as above", ...KINDS }).map(([k, name]) => ({ cells: [name, ...["own", "corrected", "accuracy"].map((v) => pct(last(k, v))), ...["off_own", "off"].map((v) => gap(last(k, v)))] })));
    const a = res.kinds.attention, most = Math.max(...a.corrected_any.map((v, i) => v - a.accuracy[i]));
    const at = a.dose.findIndex((d) => Math.abs(d - 0.9) < 1e-6);
    get("any-note").textContent = `Groups drawn at random need no labels, but then the scanner moves fewer calls, and the corrected number is on average up to ${Math.round(100 * most)} points too high. At a complete link these models only guess, so the row says little. At a link of 0.9 their own test shows ${pct(a.own[at])}, the corrected number is ${pct(a.corrected[at])}, and the truth ${pct(a.accuracy[at])}.`;
  }

  /* ---- All audits on the same models ---------------------------------------------------------------------------- */
  const AUDITS = [
    ["The developer’s own tiles and labels", { table: "Table of label against scanner", recipe: "Sorting features, our recipe of March 2026", weights: "Comparison with a scanner classifier", subgroups: "Accuracy with and against the link", confounder: "Partial confounder test", regression: "Output regressed on the scanner" }],
    ["A public panel", { attr_plism: "Erasing the equipment from the embeddings", fit_colour: "Output explained by seven colour measurements" }],
    ["Ten slides scanned on both scanners, no labels", { overstated: "Own test, corrected", flips_paired10: "Counting the calls that change", move_paired10: "Comparing the outputs", attr_paired10: "Erasing the difference between the scans", tcav: "Concept vectors, sign test", concept: "Concept vector, size of the cosine" }],
    ["Ten ordinary slides from each scanner, no labels", { ordinary: "Comparing the outputs", attr_unpaired10: "Erasing the difference between the scanners" }],
  ];
  const READINGS = { home: "Own test, as it stands", reweighted: "Own test, by the labels alone", confounder: "Partial confounder test", weights: "Comparison with a scanner classifier", public: "Public panel, erasure", flips: "Calls that change", moved: "Outputs compared", erasure: "Erasure of the difference", ordinary: "Ordinary slides compared, five per scanner", corrected: "Own test, corrected", balanced: "A labelled test without the link" };
  function grouped(host, head, groups) {
    const t = document.createElement("table"), row = t.createTHead().insertRow(), body = t.createTBody(), wrap = document.createElement("div"); wrap.className = "scroll bleed";
    head.forEach((h, i) => { const th = document.createElement("th"); th.scope = "col"; th.textContent = h; if (i) th.className = "n"; row.appendChild(th); });
    groups.forEach(([name, rows]) => {
      if (name) { const g = document.createElement("th"); g.colSpan = head.length; g.scope = "rowgroup"; g.className = "group"; heading(g, name); body.insertRow().appendChild(g); }
      rows.forEach(({ cells, focus }) => { const line = body.insertRow(); if (focus) line.className = "focus"; cells.forEach((c, i) => { const cell = document.createElement(i ? "td" : "th"); if (i) cell.className = "n"; else { cell.scope = "row"; cell.style.fontWeight = focus ? 600 : 400; } cell.textContent = c; line.appendChild(cell); }); });
    });
    wrap.appendChild(t); host.replaceChildren(wrap);
  }
  function audits() {
    const a = trial.audits[encoder.value], c = trial.choice[encoder.value], share = (k, key) => {
      if (key === "complete" && TASKS.every((task) => (a[task][k] || {}).blind_complete)) return "blind";
      return both((task) => (a[task][k] || {})[key]);
    }, hospital = (k, key) => { const v = (a.hospitals[k] || {}); return v[`blind_${key}`] ? "blind" : bare(v[key]) === "–" ? "–" : pct(v[key]); };
    grouped(get("audit-table"), ["Audit", "Clean flagged", "Found, partial link", "Found, complete link", "Hospitals: clean flagged", "Hospitals: found, complete link"],
      AUDITS.map(([name, rows]) => [name, Object.entries(rows).map(([k, label]) => ({ focus: k === "overstated", cells: [label, share(k, "flagged"), share(k, "partial"), share(k, "complete"), hospital(k, "flagged"), hospital(k, "complete")] }))]));
    get("alarm-note").textContent = `The stronger the link, the more the correction takes off, for clean twins as well. At a complete link it flags ${share("overstated", "flagged_complete")} of them.`;
    const at = (k, key, dose, task) => { const v = c[task][k]; return v ? v[key][v.dose.indexOf(dose)] : null; };
    grouped(get("choice-table"), ["Reading", "Better of two, link 0.8", "Better of two, complete link", "Accuracy of its choice, link 0.8", "Accuracy of its choice, complete link"],
      [["", Object.entries(READINGS).filter(([k]) => c.skin[k]).map(([k, label]) => ({ focus: k === "corrected", cells: [label, both((task) => at(k, "prefers", 0.8, task)), both((task) => at(k, "prefers", 1, task)), both((task) => at(k, "chosen", 0.8, task)), both((task) => at(k, "chosen", 1, task))] }))]]);
  }

  /* ---- Human prostate biopsies: the same for every choice of encoder ----------------------------------------------- */
  const BIOPSY_RULES = {
    S1: "The mean corrected accuracy is within 2 points of the truth at links of 0.8, 0.9 and 1, within 3 for each pair of scanners, and within 7 if the audit holds only slides without cancer",
    S2: "One corrected accuracy is off by at most 5 points on average at links of 0.5, 0.8 and 1, by less than half of the own test’s error at 0.8 and less than a third at 1",
    S3: "It lowers the own test by 5 points or more for at least 90% of the harmful shortcuts and at most 10% of the clean twins, for links of 0.5 or more",
    S4: "It prefers the better of two models at least five points apart in at least 85% of pairs at a complete link, more often than the own test and than always taking the model that saw slides on both scanners",
    S5: "The 95% interval, once the error of the measured truth is allowed for, holds the truth in at least 90% of cases at every link, and in 92 to 98% of all",
    S6: "Over nine ways to train, at links of 0.8 and 1, it is at most three quarters as far off as a flat “50%” and as the own test minus the one share of the link that fits best afterwards",
  };
  function biopsies() {
    const b = res.biopsies, names = res.encoders, at = (e, k, d) => { const c = b.curves[e]; return c[k][c.dose.findIndex((x) => Math.abs(x - d) < 1e-6)]; }, every = Object.keys(b.models);
    const beside = (d) => { const v = b.beside.by[d.toFixed(1)]; return { cells: ["Midnight-12k (added)", ...["accuracy", "own", "corrected"].map((k) => pct(v[k], 1)), ...["own", "corrected", "labelled", "guess", "half", "perfect"].map((k) => gap(v[`off_${k}`])), pct(v.covered)] }; };
    grouped(get("biopsy-table"), ["Link, encoder", "True", "Own test", "Corrected", "Own test off by", "Corrected off by", "Labelled audit off by", "Guess off by", "Flat “50%” off by", "A perfect value off by", "Interval holds the truth"],
      [...[[0.5, "Link 0.5: three quarters of the slides with cancer from one scanner"], [0.8, "Link 0.8: nine in ten from one scanner"], [1, "Link 1: all from one scanner"]].map(([d, title]) => [title,
        [...every.map((e) => ({ cells: [names[e].name, ...["accuracy", "own", "corrected"].map((k) => pct(at(e, k, d), 1)), ...["own", "corrected", "labelled", "guess", "half", "perfect"].map((k) => gap(at(e, `off_${k}`, d))), pct(at(e, "covered", d))] })), beside(d)]]),
      ["Link 0.8, models that weigh the 60 squares themselves (attention), 20 divisions", every.map((e) => { const v = b.models[e].attention["0.8"]; return { cells: [names[e].name, ...["accuracy", "own", "corrected"].map((k) => pct(v[k], 1)), ...["own", "corrected", "labelled", "guess", "half", "perfect"].map((k) => gap(v[`off_${k}`])), pct(v.covered)] }; })]]);
    const WAYS = { corrected: "Corrected", labelled: "Labelled audit", guess: "Best guess, chosen afterwards", half: "Flat “50%”" };
    const CHOICE = { corrected: "Corrected", changed: "Count of the calls that change", fixed: "Always the model that saw slides on both scanners", own: "Own test" };
    const rows = (texts, cell) => Object.entries(texts).map(([k, said]) => ({ cells: [said, ...every.map((e) => cell(b.models[e], k))], focus: k === "corrected" }));
    grouped(get("biopsy-ways"), ["", ...every.map((e) => names[e].name)], [["Off by, points, links 0.8 and 1", rows(WAYS, (m, k) => gap(m.any_way[k]))], ["Prefers the better of two models, link 1", rows(CHOICE, (m, k) => pct(m.prefers[k], 1))]]);
    const over = (k, d) => every.reduce((sum, e) => sum + at(e, k, d), 0) / every.length;
    const user = (n, value) => every.reduce((sum, e) => sum + value(b.models[e].user[n]), 0) / every.length;
    table(get("biopsy-sizes"), ["Slides on both scanners", "Off by, link 0.5", "Off by, link 0.8", "Off by, link 1", "Interval, link 0.5", "Interval, link 0.8", "Interval, link 1", "Clean models flagged, link 1"],
      [["10", "_first_10", "10"], ["20", "_first_20", "20"], ["40", "_first_40", "40"], ["about 67", "_corrected", "all"]].map(([n, off, size]) => ({
        cells: [n, ...[0.5, 0.8, 1].map((d) => gap(over(`off${off}`, d))), ...["0.5", "0.8", "1"].map((d) => `±${gap(user(size, (v) => v.half[d]))}`), pct(user(size, (v) => v.twins))], focus: size === "all" })));
    predictions(get("biopsy-rules"), BIOPSY_RULES, b.rules, {}, ["Rule", "Supported"]);
  }

  /* ---- Two hospitals, nothing planted: the same for every choice of encoder ---------------------------------------- */
  const HOSPITAL_RULES = {
    "New York": "New York: the own test is off by at least 5 points, the corrected accuracy by at most 5 and by at most half as much",
    "Buenos Aires": "Buenos Aires, hardly a link: the corrected accuracy is within 3 points of the truth, and at most 1 point farther from it than the own test",
  };
  function hospitals() {
    const names = { ...res.encoders, ...res.more }, columns = ["accuracy", "own", "corrected", "reweighted"];
    grouped(get("hospital-table"), ["Hospital, encoder", "True", "Own test", "Corrected", "By the labels alone", "Own test off by", "Corrected off by", "By the labels off by", "Guess off by", "Interval holds the truth"],
      Object.entries(res.hospitals).map(([place, d]) => [`${place}: the dermatoscope took ${pct(d.malignant)} of the malignant and ${pct(d.benign)} of the benign pictures, link ${fix(d.link)}`,
        Object.entries(d.encoders).map(([e, v]) => ({ cells: [names[e].name, ...columns.map((k) => pct(v[k], 1)), ...["own", "corrected", "reweighted", "guess"].map((k) => gap(v[`off_${k}`])), pct(v.covered)] }))]));
    predictions(get("hospital-rules"), HOSPITAL_RULES, res.hospitals, {}, ["Rule", "Supported"], names);
  }

  /* ---- Models that others trained: the same for every choice of encoder ------------------------------------------------- */
  function others() {
    const o = res.others, page = (name) => { const a = document.createElement("a"); a.href = `https://huggingface.co/${name}`; a.textContent = name; return a; };
    grouped(get("others-detector"), ["Slides with cancer from", "True", "Its test", "Corrected", "Test off by", "Corrected off by", "Interval holds the truth"],
      Object.entries(o.detector).map(([pair, d]) => [`${pair}: calls ${fix(100 * Math.abs(d.more), 0)} more of 100 slides cancer on the ${pair.split(" and ")[d.more > 0 ? 1 : 0]} scanner`,
        Object.entries(d.cancer_from).map(([scanner, v]) => ({ cells: [scanner, ...["accuracy", "own", "corrected"].map((k) => pct(v[k], 1)), gap(v.off_own), gap(v.off_corrected), pct(v.covered)] }))]));
    grouped(get("others-york"), ["Model", "True", "Its test", "Corrected", "By the labels alone", "Test off by", "Corrected off by", "By the labels off by"],
      [[`${o.york.misjudged} of ${o.york.models.length} are misjudged by 3 points or more. Their mean error: ${gap(o.york.off.own)} points before the correction, ${gap(o.york.off.corrected)} after`,
        o.york.models.map((v) => ({ cells: [v.name, ...["accuracy", "own", "corrected", "reweighted"].map((k) => pct(v[k], 1)), ...["own", "corrected", "reweighted"].map((k) => gap(v[`off_${k}`]))] }))]]);
    predictions(get("others-rules"), OTHERS, o.criteria, {}, ["Criterion", "Counts"], { ours: { name: "Our program" }, second: { name: "Second program" } });
    o.pages.forEach((name, i) => get("others-names").append(...(i ? [", ", page(name)] : [page(name)])));
    get("others-detector-name").append(page(o.page));
  }

  /* ---- No case recorded twice: other diagnoses of the same two sources, for the pairs that anybody may use ------------ */
  function sources() {
    const names = { ...res.encoders, ...res.more };
    grouped(get("sources-table"), ["Sources, encoder", "True", "Own test", "Corrected", "Own test off by", "Corrected off by", "Test minus 25 points off by", "Flat “50%” off by", "Interval holds the truth"],
      Object.entries(res.sources.pairs).map(([pair, d]) => [`${pair}: ${d.links} tests in which each diagnosis comes from one source only`,
        Object.entries(d.encoders).map(([e, v]) => ({ cells: [names[e].name, ...["accuracy", "own", "corrected"].map((k) => pct(v[k], 1)), gap(v.off_own), gap(v.off_corrected), gap(v.off_guess), gap(v.off_flat), pct(v.covered)] }))]));
  }

  [encoder, family].forEach((s) => s.addEventListener("change", draw));
  predictions(get("hypotheses"), TEXT, res.hypotheses, GROUPS);
  predictions(get("own-rules"), RULES, res.own.rules);
  predictions(get("conditions"), CONDITIONS, trial.conditions, {}, ["Condition", "Confirmed"]);
  predictions(get("human-conditions"), HUMAN, trial.human, {}, ["Condition", "Confirmed"]);
  biopsies();
  hospitals();
  others();
  sources();
  onResize(draw);
})();
