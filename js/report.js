/* Sample report: fills the document from the audit data (experiments/site_correction.py). */
(function () {
  const { el, canvas, scale, hoverable, table, onResize, css, pct, fix } = Chart;
  const r = window.REPORT, T = r.task, M = r.method, A = r.models.linked, R = r.models.repaired, B = r.models.clean, [first, second] = T.scanners;
  const get = (id) => document.getElementById(id), put = (id, text) => { get(id).textContent = text; }, points = (v, d = 1) => fix(100 * v, d);
  const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"], word = (n) => WORDS[n] || String(n), Word = (n) => word(n).replace(/^./, (c) => c.toUpperCase());
  const home = T.scanners[T.tumour_from], away = T.scanners[1 - T.tumour_from], range = (m) => `${pct(m.low)} to ${pct(m.high)}`;
  const text = { ...T, encoder: r.encoder.replace("-", "\u2011"), licence: r.licence, of: r.of, scanners: `${first} and ${second}`, first: first.replace("-", "\u2011"), second: second.replace("-", "\u2011"), home, away, audit_slides: Word(T.audit_slides), own_slides: word(T.own_slides),
    train_slides: word(T.train_slides), linked: pct((1 + T.dose) / 2), date: new Date(r.date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) };
  document.querySelectorAll("[data-r]").forEach((n) => { n.textContent = text[n.dataset.r]; });

  /* ---- Result ---- */
  const over = A.own - A.corrected, harmful = over >= 0.05;
  put("headline", harmful ? `${points(over)} of the ${points(A.own)} points come from the link between tumour and scanner. Without it this model is right on about ${pct(A.corrected)} of the tiles.`
    : "The link between tumour and scanner adds less than five points to this accuracy.");
  put("own", pct(A.own, 1)); put("corrected", pct(A.corrected, 1)); put("accuracy", pct(A.accuracy, 1)); put("interval", `95% interval ${range(A)}`);
  put("known", `A customer audit ends with the second number. Here we could check it: the third one was measured on ${word(T.other_slides)} further slides, on both scanners, with tumour and scanner not linked. The audit never saw them.`);

  /* ---- Where the number comes from ---- */
  const right = Math.round(A.own * T.own_tiles), called = A.called.map((v) => Math.round(v * T.audit_tiles));
  table(get("counts"), ["Tiles", first, second], [["tumour", 1], ["dermis", 0]].map(([name, y]) => ({ cells: [name, ...T.counts[y].map(String)] })));
  put("link", `${right} of the ${T.own_tiles} tiles were called correctly: ${pct(A.own, 1)}. Label and scanner go together with a strength of ${fix(A.phi, 3)}, where 1 would be always.`);
  table(get("calls"), ["Tiles", first, second], [{ cells: ["called tumour", ...called.map(String)] }, { cells: ["called dermis", ...called.map((c) => String(T.audit_tiles - c))] }]);
  put("shift", `The same ${T.audit_tiles} tiles, read twice. On the ${home}, where most tumours of the test came from, ${points(Math.abs(A.shift))} points more of them are called tumour.`);
  put("equation", `${pct(A.own, 1)} − ½ × ${fix(A.phi, 3)} × ${points(A.shift)} points = ${pct(A.corrected, 1)}`);

  /* ---- The ten slides ---- */
  const n = r.calls.length, on = [0, 1].map((k) => r.calls.filter((c) => c[k]).length), changed = r.calls.filter((c) => c[0] !== c[1]).length;
  Band(get("pairs"), n).mark(r.calls);
  put("band-text", `One tile from each of the ${word(n)} slides, drawn at random. A frame means that model A calls it tumour. It changes its mind on ${word(changed)} of ${word(n)}, although only the scanner is different.`);
  get("pairs").setAttribute("aria-label", `${Word(n)} pieces of tissue, each as two scanners see it. Model A calls ${on[0]} of them tumour on the ${first} and ${on[1]} on the ${second}.`);

  /* One row per slide: share of tiles called tumour on either scanner. The line between the dots is the scanner's doing. */
  function slides() {
    const host = get("slides"); host.replaceChildren();
    [["Model A", A], ["Model A, repaired", R], ["Model B, clean twin", B]].forEach(([name, m]) => {
      const box = document.createElement("div"), t = document.createElement("h3"), plot = document.createElement("div");
      t.textContent = name; box.append(t, plot); host.appendChild(box);
      const w = box.clientWidth, row = 25, top = 6, h = top + m.slides.length * row + 42, left = 20, x = scale(0, 1, left + 14, w - 20);
      const svg = canvas(plot, w, h, `${name}: share of tiles called tumour on ${m.slides.length} slides, ${first} against ${second}. ${m.slides.map(([a, b], i) => `Slide ${i + 1}: ${pct(a)} and ${pct(b)}`).join(". ")}`);
      [0, 0.5, 1].forEach((v) => { el("line", { x1: x(v), x2: x(v), y1: 0, y2: h - 40, class: "axis" }, svg); el("text", { x: x(v), y: h - 24, "text-anchor": "middle" }, svg, pct(v)); });
      el("text", { x: x(0.5), y: h - 5, "text-anchor": "middle" }, svg, "tiles called tumour");
      m.slides.forEach(([a, b], i) => {
        const y = top + (i + 0.5) * row;
        el("text", { x: 0, y: y + 4.5 }, svg, String(i + 1));
        el("line", { x1: x(a), x2: x(b), y1: y, y2: y, stroke: css("--shortcut"), "stroke-width": 3 }, svg);
        el("circle", { cx: x(b), cy: y, r: 5, fill: css("--page"), stroke: css("--ink"), "stroke-width": 2 }, svg);
        el("circle", { cx: x(a), cy: y, r: 5, fill: css("--ink"), stroke: css("--page"), "stroke-width": 1.5 }, svg);
        hoverable(el("rect", { x: 0, y: y - row / 2, width: w, height: row, class: "hit" }, svg), () => [[null, `Slide ${i + 1}, tiles called tumour`], [pct(a), first], [pct(b), second]]);
      });
    });
  }

  /* ---- After a repair ---- */
  put("repair", `From the features of model A’s training tiles we erased what differs between the two scans of the ten slides, and trained the classifier again. Its own test falls from ${pct(A.own, 1)} to ${pct(R.own, 1)}, and what is left holds: ${pct(R.corrected, 1)} after the correction, ${pct(R.accuracy, 1)} on the other slides.`);
  table(get("models"), ["", "Model A", "A, repaired", "Model B (clean)"], [
    ["Accuracy in the reported test", (m) => pct(m.own, 1)],
    ["Corrected accuracy", (m) => pct(m.corrected, 1)],
    ["Its 95% interval", range],
    ["Accuracy on other slides", (m) => pct(m.accuracy, 1)],
    ["Calls that change with the scanner", (m) => pct(m.changed, 1)],
  ].map(([name, f]) => ({ cells: [name, ...[A, R, B].map(f)] })));
  put("twin", `Model B is the clean twin: same task, same number of training tiles, no link between tumour and scanner. All three read the same tiles. The intervals of the last two are wide because the reported test holds only ${word(T.own_slides)} slides.`);

  [["Distance from the truth", `Mean over ${M.models} models with a link of this strength. The reported accuracy is off by ${points(M.off_own)} points.`, points(M.off), "points"],
   ["Interval holds the truth", "It should be 95%. This is the rate of our first interval. The one above is longer, because the first can be too short with few slides or with many tiles per slide. The error of the measured truth is taken into account.", pct(M.covered)],
   ["False alarms", `${M.twins} clean models, read at links from 0.5 to 1 (${M.clean.toLocaleString("en")} readings): how often the correction lowers their accuracy by five points or more. At a complete link: ${pct(M.flagged_complete, 1)}.`, pct(M.flagged)],
   ["Harmful shortcuts found", `Of ${M.harmful} models whose planted link costs at least five points of accuracy on average over ten splits`, pct(M.found)],
   ["Lost accuracy won back by the repair", "Mean over all pairs of scanners, for a complete link", pct(M.won)]].forEach(([name, what, value, unit]) => {
    const row = document.createElement("div");
    [["dt", name, ""], ["dd", what, "what"], ["dd", value, "value num"]].forEach(([tag, t, c]) => { const e = document.createElement(tag); e.textContent = t; if (c) e.className = c; row.appendChild(e); });
    if (unit) { const u = document.createElement("small"); u.textContent = unit; row.lastChild.appendChild(u); }
    get("trust").appendChild(row);
  });

  (harmful ? [
    `Report ${pct(A.corrected)} for model A, not ${pct(A.own)}. A test with the same link cannot show the difference.`,
    R.corrected - A.corrected >= 0.05 ? `Use the repaired classifier instead, once it has passed a test on new slides scanned on both scanners.` : "Do not rely on the repair. It wins back less than five points.",
    "For the next version, collect tumour and dermis from both scanners.",
    "Repeat the audit when a scanner, its software or the encoder changes.",
  ] : ["The correction finds no harmful link. That says nothing about other shortcuts.", "Repeat the audit when a scanner, its software or the encoder changes."])
    .forEach((t) => { const li = document.createElement("li"); li.textContent = t; get("next").appendChild(li); });

  onResize(() => { Ruler(get("ruler"), { own: A.own, corrected: A.corrected, accuracy: A.accuracy, low: A.low, high: A.high }); slides(); });
})();
