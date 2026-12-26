/* The X‑ray page: films of the same patients, a bench with a movable link, and two charts. Data: data.js */
(function () {
  const D = window.XRAYS, { el, canvas, scale, css, pct, hoverable, table, onResize } = Chart;
  const $ = (id) => document.getElementById(id), points = (v) => (100 * v).toFixed(1).replace("-", "−");

  /* Opening: the same patients standing (upper row) and in bed (lower row) */
  const n = D.shown.length;
  ["standing", "bed"].forEach((view, k) => {
    D.shown.forEach((p, j) => {
      const s = document.createElement("div");
      s.className = "film";
      s.style.backgroundSize = `${100 * n}% 200%`;
      s.style.backgroundPosition = `${(100 * j) / (n - 1)}% ${100 * k}%`;
      if (p[view]) s.dataset.call = "";
      $("films-" + view).appendChild(s);
    });
    $("called-" + view).textContent = `alarm in ${D.shown.filter((p) => p[view]).length} of ${n}`;
  });

  /* The names of the findings, and what they mean */
  const NAMES = { Edema: ["Oedema", "fluid in the lungs"], Consolidation: ["Consolidation", "lung filled with fluid instead of air"], Atelectasis: ["Atelectasis", "partly collapsed lung"],
    Effusion: ["Effusion", "fluid around the lungs"], Cardiomegaly: ["Cardiomegaly", "enlarged heart"], Pneumothorax: ["Pneumothorax", "air around the lung"] };
  const named = (key) => (NAMES[key] || [key])[0], explained = (key) => (NAMES[key] ? NAMES[key].join(" (") + ")" : key);

  /* The bench. The answers of an AI are fixed, only the shares in bed move (count.js). At the link of this hospital and at
     100 it shows the numbers of the table at the end of the criteria. */
  const pick = $("finding"), who = $("family"), link = $("link");
  D.findings.forEach((f) => pick.add(new Option(explained(f.key), f.key)));
  function state() {
    const f = D.findings.find((x) => x.key === pick.value), phi = link.value / 100;
    return { f, phi, ...window.Count.mix(phi, f.mean), ...window.Count.reached(D.rows[who.value][pick.value], phi, f.mean) };
  }
  const whole = (v) => Math.round(100 * v) / 100;  // so that the words on the ruler fit the numbers above it
  function bench() {
    const s = state(), f = s.f;
    $("mix").textContent = s.phi === 0 ? "Patients with and without the finding are X‑rayed in bed equally often." :
      s.phi === 1 ? "All patients with the finding are X‑rayed in bed, all others standing in the clinic." :
      `${pct(s.sick)} of the patients with the finding are X‑rayed in bed, and ${pct(s.well)} of the others.`;
    $("own").textContent = pct(s.own); $("corrected").textContent = pct(s.corrected); $("true").textContent = pct(s.accuracy);
    window.Ruler($("ruler"), { own: whole(s.own), corrected: whole(s.corrected), accuracy: whole(s.accuracy), words: { scanner: "correction" } });
    $("here").style.left = `calc(${100 * f.link}% + ${(0.5 - f.link) * 1}rem)`;
    $("here").firstChild.textContent = "this hospital";
  }
  function settle() { link.value = Math.round(100 * D.findings.find((x) => x.key === pick.value).link); bench(); }
  [who, link].forEach((x) => x.addEventListener("input", bench)); pick.addEventListener("input", settle);
  pick.value = "Edema"; settle(); onResize(bench);

  /* Who is X‑rayed in bed: for each finding the share among patients without it and with it */
  onResize(() => {
    const host = $("shares"), w = host.clientWidth, left = Math.min(150, w * 0.32), row = 34, h = row * D.findings.length + 34;
    const svg = canvas(host, w, h, "Share of patients X‑rayed in bed, with and without each finding"), x = scale(0, 1, left, w - 16);
    [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
      el("line", { x1: x(t), x2: x(t), y1: 4, y2: h - 28, class: "axis" }, svg);
      el("text", { x: x(t), y: h - 8, "text-anchor": t === 1 ? "end" : "middle", dx: t === 1 ? 14 : 0 }, svg, pct(t));
    });
    D.findings.forEach((f, i) => {
      const y = 20 + i * row;
      el("text", { x: 0, y: y + 4, class: "strong" }, svg, named(f.key));
      el("line", { x1: x(f.without), x2: x(f.sick), y1: y, y2: y, stroke: css("--rule-strong"), "stroke-width": 2 }, svg);
      el("circle", { cx: x(f.without), cy: y, r: 6.5, fill: css("--page"), stroke: css("--ink-2"), "stroke-width": 2 }, svg);
      el("circle", { cx: x(f.sick), cy: y, r: 7, fill: css("--shortcut"), stroke: css("--page"), "stroke-width": 2 }, svg);
      hoverable(el("rect", { x: 0, y: y - row / 2, width: w, height: row, class: "hit" }, svg), () => [[pct(f.sick), "with the finding"], [pct(f.without), "without it"], [null, explained(f.key)]]);
    });
  });

  /* Within patients against between patients */
  onResize(() => {
    ["ready", "heads"].forEach((family) => {
      const host = $("shift-" + family), w = host.clientWidth, h = Math.min(380, w), m = 44;
      const all = D.shifts.filter((s) => s.family === family), top = D.reach, low = D.floor;
      const svg = canvas(host, w, h, "Extra alarms in bed in the same patients, against those in other patients"), x = scale(low, top, m, w - 12), y = scale(low, top, h - 34, 10);
      for (let t = Math.ceil(low * 5 - 1e-9) / 5; t <= top + 1e-9; t += 0.2) {
        el("line", { x1: x(t), x2: x(t), y1: 10, y2: h - 34, class: "axis" }, svg); el("line", { x1: m, x2: w - 12, y1: y(t), y2: y(t), class: "axis" }, svg);
        el("text", { x: x(t), y: h - 14, "text-anchor": "middle" }, svg, String(Math.round(100 * t)));
        el("text", { x: m - 8, y: y(t) + 4, "text-anchor": "end" }, svg, String(Math.round(100 * t)));
      }
      el("text", { x: w - 12, y: h - 40, "text-anchor": "end" }, svg, "other patients →");
      el("text", { x: m + 6, y: 22 }, svg, "↑ same patients");
      el("line", { x1: x(low), x2: x(top), y1: y(low), y2: y(top), stroke: css("--ink-3"), "stroke-width": 1.5 }, svg);
      el("line", { x1: x(0), x2: x(top), y1: y(0), y2: y(top / 2), class: "limit" }, svg);
      all.forEach((s) => {
        const colour = css(s.group ? "--shortcut" : "--other");
        el("line", { x1: x(s.between), x2: x(s.between), y1: y(s.low), y2: y(s.high), stroke: colour, "stroke-width": 2, opacity: 0.45 }, svg);
        el("circle", { cx: x(s.between), cy: y(s.within), r: 6, fill: colour, stroke: css("--page"), "stroke-width": 2 }, svg);
      });
      // Drawn last, and no larger than half the way to the next dot, so that a dot answers for itself
      const next = (s) => Math.min(...all.filter((o) => o !== s).map((o) => Math.hypot(x(o.between) - x(s.between), y(o.within) - y(s.within))));
      all.forEach((s) => {
        hoverable(el("circle", { cx: x(s.between), cy: y(s.within), r: Math.max(5, Math.min(14, next(s) / 2)), class: "hit" }, svg), () => [[points(s.within), "more alarms per 100 films in bed, same patients"], [points(s.between), "the same for other patients"], [null, `${named(s.label)}, patients ${s.group ? "with" : "without"} it`]]);
      });
    });
  });

  /* The same people in bed and standing: what the reports of another hospital say, and what our classifiers say */
  onResize(() => {
    const host = $("boston"), w = host.clientWidth, left = Math.min(130, w * 0.32), row = 30, h = row * D.boston.length + 34;
    const svg = canvas(host, w, h, "Change from standing to bed in the same people, for each finding: reports and alarms"), x = scale(-0.1, 0.5, left, w - 12);
    (w < 480 ? [0, 0.2, 0.4] : [-0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5]).forEach((t) => {
      el("line", { x1: x(t), x2: x(t), y1: 4, y2: h - 28, class: "axis", ...(t === 0 && { style: `stroke:${css("--ink-3")}` }) }, svg);
      el("text", { x: x(t), y: h - 8, "text-anchor": "middle" }, svg, (t < 0 ? "−" : t > 0 ? "+" : "") + Math.round(Math.abs(100 * t)));
    });
    D.boston.forEach((f, i) => {
      const y = 18 + i * row, r = 5.5;
      el("text", { x: 0, y: y + 4, class: "strong" }, svg, named(f.key));
      el("circle", { cx: x(f.heads), cy: y, r: r + 0.5, fill: css("--other"), stroke: css("--page"), "stroke-width": 2 }, svg);
      el("circle", { cx: x(f.ready), cy: y, r, fill: css("--page"), stroke: css("--other"), "stroke-width": 2 }, svg);
      el("rect", { x: x(f.reports) - r, y: y - r, width: 2 * r, height: 2 * r, fill: css("--ink"), stroke: css("--page"), "stroke-width": 1.5 }, svg);
      const more = (v) => (v < 0 ? "−" : "+") + points(Math.abs(v));
      hoverable(el("rect", { x: 0, y: y - row / 2, width: w, height: row, class: "hit" }, svg), () => [[more(f.reports), "reports that name it, Boston"], [more(f.ready), "alarms, public classifiers"], [more(f.heads), "alarms, new classifiers"], [null, explained(f.key)]]);
    });
  });

  /* The count: four numbers per group, and what they leave of an accuracy */
  const read = (id) => ($(id).value.trim() === "" ? NaN : Number($(id).value)), signed = (v) => (v < 0 ? "−" : "+") + Math.abs(100 * v).toFixed(0);
  function count() {
    const clash = (k) => read("d" + k) + read("b" + k) + read("c" + k) > read("n" + k);  // false as long as a box is empty
    const s = [1, 0].map((k) => (clash(k) ? null : window.Count.more(read("n" + k), read("b" + k), read("c" + k))));
    const f = window.Count.fair(...[1, 0].map((k) => ({ n: read("n" + k), a: read("d" + k), b: read("b" + k), c: read("c" + k) })));
    $("fair").textContent = f ? pct(f.value) : "–";
    $("fair-text").textContent = f ? `is the accuracy on these patients, where the bed cannot help the AI: ${pct(f.standing)} on their films standing, ${pct(f.bed)} on those in bed. 95% interval ${pct(f.low)} to ${pct(f.high)}` :
      "Not ready yet. Each group needs four whole numbers and at least one patient, and its three alarm counts cannot add up to more than its patients.";
    const alarms = (k, view) => pct((read("d" + k) + read(view + k)) / read("n" + k)), missed = (view) => pct(1 - (read("d1") + read(view + "1")) / read("n1"));
    $("fair-both").textContent = f ? `Look behind the ${pct(f.value)}: the AI misses ${missed("c")} of the patients with the finding when they stand, and ${missed("b")} in bed. It raises a false alarm for ${alarms(0, "c")} of the others when they stand, and ${alarms(0, "b")} in bed.` : "";
    s.forEach((x, i) => {
      const k = 1 - i, who = k ? "patients with the finding" : "patients without it";
      $("more" + k).textContent = x ? signed(x.value) : "–";
      $(`more${k}-text`).textContent = x ? `alarms per 100 ${who} if they are X‑rayed in bed instead of standing (95% interval ${signed(x.low)} to ${signed(x.high)})` :
        `Not ready yet for the ${who}. This takes whole numbers, at least one patient, and alarm counts that do not add up to more than the patients.`;
    });
    const l = window.Count.left(read("t") / 100, read("a1") / 100, read("a0") / 100, s[0], s[1]);
    $("left").textContent = l ? pct(l.value) : "–";
    $("left-text").textContent = l ? `is what is left of the ${pct(read("t") / 100)} in your test on other patients, if you take out the extra alarms.${l.value < read("t") / 100 ? " On average that is still too high." : ""} 95% interval ${pct(l.low)} to ${pct(l.high)}, from the counts alone` :
      "Nothing to correct yet. This takes the counts of both groups and the three numbers about your test, in percent from 0 to 100.";
  }
  $("count").addEventListener("input", count); $("count").addEventListener("submit", (e) => e.preventDefault()); count();

  /* An export from an archive */
  function show(text, what) {
    const note = $("export-note"), out = $("export-out"); let r;
    try { r = window.Archive.measure(window.Archive.read(text)); }
    catch (e) { note.textContent = `Cannot do this: ${e.message}.`; note.hidden = false; out.hidden = true; return; }
    const given = r.corrected !== null, noTest = window.Archive.onlyPairs(r), LEAST = window.Archive.LEAST;
    const ends = (v, reach) => (reach === null ? "" : ` (95% interval ${pct(Math.max(0, v - reach))} to ${pct(Math.min(1, v + reach))})`);
    note.hidden = given && r.labels !== null; out.hidden = false; $("e-what").textContent = what;
    if (r.labels === null) note.textContent = "One group has no film in one of the views, so this file cannot say what is left without the bed. Count patients X‑rayed both ways from another file and put them into the form above.";
    else if (!given) note.textContent = `No number from the pairs: it takes at least ${LEAST} patients X‑rayed both ways in each group. This file holds ${r.pairs[1]} with the finding and ${r.pairs[0]} without it.`;
    $("e-own").textContent = pct(r.own); $("e-like").textContent = r.labels === null ? "–" : pct(r.labels); $("e-corrected").textContent = given && !noTest ? pct(r.corrected) : "–";
    const says = [];
    if (noTest && r.labels !== null) says.push(`Every patient in this file was X‑rayed both ways. So it holds no test to correct. But the bed cannot help the AI here either: ${pct(r.labels)}${ends(r.labels, r.labels_reach)} is what it reaches on these patients.`);
    else if (r.labels !== null) {
      const off = 100 * (r.own - r.labels), reach = 100 * (r.kind_reach || 0), size = Math.abs(off);
      says.push(`If both groups had the same share of films in bed, the AI would reach ${pct(r.labels)}${ends(r.labels, r.labels_reach)}.${r.labels_reach === null ? ` This number has no margin and can be far off, because one group has fewer than ${LEAST} patients with a film in bed, or standing.` : ""}`);
      if (r.kind_reach !== null && size >= 0.05) says.push(`So the test is too ${off > 0 ? "kind" : "strict"} by ${size.toFixed(1)} points (${(size - reach).toFixed(1)} to ${(size + reach).toFixed(1)}).${size <= reach ? " This includes zero: the file does not show that the bed changes the test." : ""}`);
      if (given) says.push(Math.abs(r.corrected - r.labels) > r.apart_reach ? `The same patients show ${(r.corrected - r.labels) * (r.own - r.labels) > 0 ? "only a part of" : "more than"} the difference, by more than chance. Believe like with like.` : `The same patients, X‑rayed both ways, leave ${pct(r.corrected)} (${pct(r.low)} to ${pct(r.high)}). That agrees within chance.`);
    }
    $("e-text").textContent = says.join(" ");
    const cell = (v, turn) => (v === null ? "no film" : pct(turn ? 1 - v : v));
    $("e-half").hidden = [...r.only_bed, ...r.only_standing].every(Number.isInteger);
    table($("e-table"), ["", "With the finding", "Without it"], [
      { cells: ["Patients", r.patients[1].toLocaleString("en"), r.patients[0].toLocaleString("en")] },
      { cells: ["X‑rayed in bed", pct(r.in_bed[1]), pct(r.in_bed[0])] },
      { cells: ["Right when standing", cell(r.called[1][0]), cell(r.called[0][0], true)] },
      { cells: ["Right in bed", cell(r.called[1][1]), cell(r.called[0][1], true)] },
      { cells: ["X‑rayed both ways", String(r.pairs[1]), String(r.pairs[0])] },
      { cells: ["Alarm in bed only", String(Math.round(10 * r.only_bed[1]) / 10), String(Math.round(10 * r.only_bed[0]) / 10)] },
      { cells: ["Alarm standing only", String(Math.round(10 * r.only_standing[1]) / 10), String(Math.round(10 * r.only_standing[0]) / 10)] },
    ]);
  }
  const example = () => fetch("edema_export.csv").then((r) => { if (!r.ok) throw new Error("no example"); return r.text(); }).then((s) => show(s, "Example: oedema, NIH Clinical Center")).catch(() => {});
  $("export-file").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) f.text().then((s) => show(s, f.name)); });
  $("export-file").addEventListener("click", (e) => { e.target.value = ""; });  // so that the same file can be chosen again
  $("export-example").addEventListener("click", example); example();

  /* The numbers behind the charts */
  table($("numbers"), ["Finding", "Films as they come: measured", "Corrected", "True", "Bed against clinic: measured", "Corrected", "True"],
    ["ready", "heads"].flatMap((family) => D.findings.map((f) => {
      const r = D.rows[family][f.key];
      return { cells: [`${named(f.key)}, ${family === "ready" ? "public classifiers" : "new classifiers"}`, ...["own", "corrected", "true", "own_full", "corrected_full", "true_full"].map((k) => pct(r[k], 1))] };
    })));
})();
