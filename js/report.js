/* Sample report: fills the document from the audit data (experiments/sample_audit.py). */
(function () {
  const { el, canvas, scale, hoverable, table, onResize, css, pct, fix } = Chart;
  const r = window.REPORT, T = r.task, M = r.method, get = (id) => document.getElementById(id);
  const A = r.models.linked, R = r.models.repaired, B = r.models.clean, [first, second] = T.scanners;
  const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"], word = (n) => WORDS[n] || String(n), Word = (n) => word(n).replace(/^./, (c) => c.toUpperCase());
  const text = { ...T, encoder: r.encoder, licence: r.licence, name: r.name, scanners: `${first} and ${second}`, first, second, panel_slides: Word(T.panel_slides), test_slides: Word(T.test_slides), cutoff: fix(M.cutoff),
    date: new Date(r.date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) };
  document.querySelectorAll("[data-r]").forEach((n) => { n.textContent = text[n.dataset.r]; });

  const flagged = A.reading > M.cutoff, linked = pct((1 + T.dose) / 2);
  get("outcome-mark").textContent = flagged ? "Model A: flagged" : "Model A: not flagged";
  if (flagged) get("outcome-mark").dataset.flag = "";
  get("headline").textContent = `When only the scanner changes, ${pct(A.calls)} of model A’s calls change. After our repair it is ${pct(R.calls)}, and ${pct(B.calls)} for its clean twin, model B.${flagged ? "" : " Even so, this audit missed a shortcut that we know is there."}`;
  get("twin").textContent = `We planted the shortcut: ${linked} of model A’s tumour tiles came from one scanner and ${linked} of its dermis tiles from the other. Model B is its clean twin: same task, same number of tiles, no link. In a customer audit there is one model, and the link, if any, is unknown.`;
  table(get("outcome"), ["", "Model A", "A, repaired", "Model B (clean)"], [
    ["Accuracy in the developer’s own test, with the same link", "internal"],
    ["Accuracy on new slides, both scanners", "balanced"],
    ["Accuracy on tiles that go against the link", "conflicting"],
    ["Calls that change with the scanner", "calls"],
  ].map(([name, k]) => ({ cells: [name, ...[A, R, B].map((m) => pct(m[k], 1))] })));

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

  function gauge() {
    const host = get("gauge"), w = host.clientWidth, h = 118, left = w < 520 ? 0 : 96, svg = canvas(host, w, h, `Reading of model A ${fix(A.reading)}, model B ${fix(B.reading)}, cut-off ${fix(M.cutoff)}`);
    const hi = Math.max(0.2, Math.ceil(Math.max(A.reading, B.reading, M.cutoff) * 12) / 10), x = scale(0, hi, left, w - 48);
    [["Model A", A.reading, "--shortcut"], ["Model B", B.reading, "--quiet"]].forEach(([name, v, colour], i) => {
      const y = 28 + i * 34, end = x(Math.max(v, 0));
      el("text", { x: 0, y: y + (left ? 13 : -4), class: "strong" }, svg, name);
      if (v > 0) el("path", { d: `M${x(0)} ${y}H${Math.max(x(0), end - 4)}a4 4 0 0 1 4 4V${y + 14}a4 4 0 0 1 -4 4H${x(0)}Z`, fill: css(colour) }, svg);
      el("text", { x: end + 8, y: y + 14, class: "strong" }, svg, fix(v));
    });
    el("line", { x1: x(M.cutoff), x2: x(M.cutoff), y1: 14, y2: 88, class: "limit" }, svg);
    el("text", { x: x(M.cutoff) + 5, y: 14 }, svg, `cut-off ${fix(M.cutoff)}`);
    [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].filter((t) => t <= hi).forEach((t) => el("text", { x: x(t), y: 110, "text-anchor": t ? "middle" : "start" }, svg, t.toFixed(1)));
  }

  [["Clean models flagged by mistake", `On the least favourable pair of scanners: ${pct(M.clean_worst)}`, pct(M.clean_flagged)],
   ["Harmful shortcuts found", `Of ${M.harmful} models that lost at least 5 points of accuracy to a planted link`, pct(M.found)],
   ["Detection limit", M.lod === null ? "No link, however strong, is revealed by 95% of models" : "Weakest link that at least 95% of models reveal, from 0 to 1. Weaker links are missed more often, so silence is no proof.", M.lod === null ? "not reached" : fix(M.lod, 1)],
   ["Lost accuracy won back by the repair", "Mean over all pairs of scanners, for a complete link", pct(M.won)]].forEach(([name, what, value]) => {
    const row = document.createElement("div");
    [["dt", name, ""], ["dd", what, "what"], ["dd", value, "value num"]].forEach(([tag, t, c]) => { const n = document.createElement(tag); n.textContent = t; if (c) n.className = c; row.appendChild(n); });
    get("trust").appendChild(row);
  });

  /* Pictures */
  const ex = r.examples, kind = (tumour) => (tumour ? "tumour" : "dermis");
  if (ex.calls.length) {
    const same = [0, 1].every((k) => ex.calls.every((c) => c[k] === ex.calls[0][k]));
    get("pictures-text").textContent = `Each column is one piece of tissue. ${same ? `Model A calls all the upper pictures ${kind(ex.calls[0][0])} and all the lower ones ${kind(ex.calls[0][1])}.` : "Model A calls the two pictures differently."} One tile per slide, drawn at random among those whose call changes.`;
    const box = document.createElement("div"), names = document.createElement("div"), img = document.createElement("img");
    box.className = "flips"; names.className = "names";
    T.scanners.forEach((s, k) => { const d = document.createElement("div"), b = document.createElement("b"); b.textContent = s; const row = document.createElement("span"); row.className = "row"; row.textContent = k ? "Lower row: " : "Upper row: "; d.append(row, b, same ? `called ${kind(ex.calls[0][k])}` : ""); names.appendChild(d); });
    img.src = "img/flips.webp"; img.width = ex.size * ex.calls.length; img.height = ex.size * 2;
    img.alt = `${ex.calls.length} pieces of tissue, each shown as scanned by the ${first} and the ${second}. The upper pictures are called ${ex.calls.map((c) => kind(c[0])).join(", ")}, the lower ones the opposite.`;
    box.append(names, img); get("pictures").appendChild(box);
  } else get("pictures-section").remove();

  // Below half of the loss, the second plan calls a repair failed.
  const won = (R.balanced - A.balanced) / (B.balanced - A.balanced), gain = `from ${pct(A.balanced, 1)} to ${pct(R.balanced, 1)}`;
  const repair = won >= 1 / 2 ? `Use the repaired classifier in its place, once it has passed a test on both scans of new patients. Here such a test was possible: accuracy rose ${gain}, against ${pct(B.balanced, 1)} for model B.`
    : `Do not rely on the repair. Accuracy on new slides went ${gain}, while model B reaches ${pct(B.balanced, 1)}.`;
  const next = flagged
    ? ["Do not use model A on the strength of its own test. That test repeats the link and hides the fault.", repair, "For the next version, collect tumour and dermis from both scanners.", "Repeat the audit when a scanner, its software or the encoder changes."]
    : ["Treat the silence with care: the link was real and this audit did not find it.", "Test on slides from both scanners in which scanner and label are not linked before any release."];
  next.forEach((t) => { const li = document.createElement("li"); li.textContent = t; get("next").appendChild(li); });

  onResize(() => { slides(); gauge(); });
})();
