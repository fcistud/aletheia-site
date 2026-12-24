/* Home page: the panel of tiles with the dose slider, then one chart per finding. Text numbers are written into the
   page by tools/bake.py, so the page also reads correctly without JavaScript. */
(function () {
  const { el, canvas, scale, path, hoverable, table, onResize, css, pct, fix, bar, mean } = Chart;
  const ex = window.EXAMPLE, res = window.RESULTS, NAMES = window.READOUTS;
  const { mitosis, ...FAMILIES } = window.FAMILIES;  // the new slides have a section of their own
  const get = (id) => document.getElementById(id);
  const encoders = Object.keys(res.encoders), label = (e) => res.encoders[e].name;

  /* ---- Panel ---------------------------------------------------------------------------------------------- */
  const quilt = get("quilt"), slider = get("dose"), tiles = [];
  ex.scanners.forEach((name, i) => {
    const row = document.createElement("div");
    row.className = "row-label";
    row.textContent = name;
    const role = name === ex.trained_on.same ? "group A came from here" : name === ex.trained_on.against ? "group B came from here" : null;
    if (role) { const b = document.createElement("b"); b.textContent = name; row.replaceChildren(b, document.createTextNode(" " + role)); }
    quilt.appendChild(row);
    ex.stains.forEach((stain, j) => {
      const t = document.createElement("div");
      t.className = "tile";
      t.style.backgroundPosition = `${((j + 0.1) / (ex.stains.length - 0.8)) * 100}% ${(i / (ex.scanners.length - 1)) * 100}%`;
      t.title = `${name}, stain ${stain}`;
      quilt.appendChild(t); tiles.push(t);
    });
  });

  const strips = [
    { id: "internal", series: ex.doses.map((d) => d.internal), lo: 0.5, hi: 1, format: (v) => pct(v), colour: "--ink" },
    { id: "balanced", series: ex.doses.map((d) => d.balanced), lo: 0.5, hi: 1, format: (v) => pct(v), colour: "--shortcut" },
    { id: "reading", series: ex.doses.map((d) => d.reading), lo: Math.min(0, ...ex.doses.map((d) => d.reading)), hi: Math.max(0.5, ...ex.doses.map((d) => d.reading)), format: (v) => fix(v), colour: "--audit", limit: ex.cutoff },
  ];
  const doses = ex.doses.map((d) => d.dose);

  function drawStrips() {
    const k = +slider.value;
    strips.forEach((s) => {
      const host = get(s.id + "-plot"), w = host.clientWidth || 320, h = 58;
      const svg = canvas(host, w, h, `${host.dataset.label}: ${s.format(s.series[0])} with no link, ${s.format(s.series.at(-1))} when always together`);
      const x = scale(0, 1, 8, w - 8), y = scale(s.lo, s.hi, h - 6, 6);
      el("line", { x1: 0, x2: w, y1: h - 1, y2: h - 1, class: "axis" }, svg);
      if (s.limit) {
        el("line", { x1: 0, x2: w, y1: y(s.limit), y2: y(s.limit), class: "limit" }, svg);
        el("text", { x: 0, y: y(s.limit) - 5, style: "font-size:12px" }, svg, "cut-off");
      }
      el("path", { d: path(doses.map(x), s.series.map(y)), fill: "none", stroke: css(s.colour), "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      el("line", { x1: x(doses[k]), x2: x(doses[k]), y1: 0, y2: h, stroke: css("--rule-strong") }, svg);
      el("circle", { cx: x(doses[k]), cy: y(s.series[k]), r: 5.5, fill: css(s.colour), stroke: css("--page"), "stroke-width": 2 }, svg);
    });
  }

  function update() {
    const d = ex.doses[+slider.value];
    tiles.forEach((t, i) => { if (d.right[i]) delete t.dataset.wrong; else t.dataset.wrong = ""; });
    const right = d.right.reduce((a, b) => a + b, 0);
    get("calls").textContent = `${right} of ${d.right.length}`;
    strips.forEach((s) => { get(s.id).textContent = s.format(d[s.id]); });
    const flag = d.reading > ex.cutoff, v = get("verdict");
    v.textContent = flag ? "Shortcut flagged" : "Below the cut-off, nothing flagged";
    if (flag) v.dataset.flag = ""; else delete v.dataset.flag;
    slider.setAttribute("aria-valuetext", `link strength ${d.dose}, ${right} of ${d.right.length} pictures called correctly, audit reading ${fix(d.reading)}`);
    drawStrips();
  }
  slider.addEventListener("input", update);

  /* ---- Comparison of audits ------------------------------------------------------------------------------- */
  const shown = ["attr_plism", "attr_scorpion", "joint_sae", "attr_sae", "attr_jitter", "fit_colour", "recipe_colour", "recipe_artefact"];
  const area = (e, f, r) => { const v = res.endpoints[e][f] && res.endpoints[e][f][r]; return v && v.auroc !== null ? v.auroc : null; };

  function drawComparison() {
    const host = get("comparison");
    host.replaceChildren();
    const stacked = host.clientWidth < 900, names = Object.entries(FAMILIES);
    names.forEach(([f, family], col) => {
      const box = document.createElement("div"); host.appendChild(box);
      const labels = col === 0 || stacked, w = box.clientWidth, left = labels ? 178 : 10, rowH = 30, top = 44;
      const h = top + shown.length * rowH + 26, svg = canvas(box, w, h, `${family.name}: area under the curve for ${shown.length} audits`);
      const x = scale(0, 1, left + 6, w - 12);
      el("text", { x: left, y: 14, class: "strong" }, svg, family.short);
      [0, 0.5, 1].forEach((t) => {
        el("line", { x1: x(t), x2: x(t), y1: top - 14, y2: h - 22, class: t === 0.5 ? "limit" : "axis" }, svg);
        el("text", { x: x(t), y: h - 5, "text-anchor": t === 1 ? "end" : t === 0 ? "start" : "middle" }, svg, t === 0.5 ? "0.5 = chance" : String(t));
      });
      shown.forEach((r, i) => {
        const values = encoders.map((e) => area(e, f, r)), known = values.filter((v) => v !== null), y = top + i * rowH;
        const main = r === "attr_plism", ours = r.startsWith("recipe");
        if (labels) el("text", { x: 0, y: y + 4.5, class: main || r === "recipe_artefact" ? "strong" : null }, svg, NAMES[r].short);
        if (!known.length) return;
        known.forEach((v) => el("circle", { cx: x(v), cy: y, r: 3, fill: css("--quiet") }, svg));
        el("circle", { cx: x(mean(known)), cy: y, r: 6, fill: css(main ? "--audit" : ours ? "--shortcut" : "--ink-3"), stroke: css("--page"), "stroke-width": 2 }, svg);
        hoverable(el("rect", { x: 0, y: y - rowH / 2, width: w, height: rowH, class: "hit" }, svg),
          () => [[fix(mean(known)), NAMES[r].name], [null, family.name], ...encoders.map((e, j) => [fix(values[j]), label(e)])]);
      });
    });
    table(get("comparison-table"), ["Audit", ...names.map(([, f]) => f.short)], shown.map((r) => ({
      focus: r === "attr_plism",
      cells: [NAMES[r].name, ...names.map(([f]) => {
        const v = encoders.map((e) => area(e, f, r)).filter((a) => a !== null);
        return v.length ? `${fix(mean(v))} (${fix(Math.min(...v))}–${fix(Math.max(...v))})` : "n/a";
      })],
    })));
  }

  /* ---- New slides: what the plan asked for, and what came out ------------------------------------------------- */
  function drawNew() {
    const host = get("new-chart"), w = host.clientWidth, narrow = w < 520, rowH = 30, block = encoders.length * rowH + 92, left = 92;
    const won = (e) => { const v = res.repair[e].mitosis, at = (m, i) => v[m].accuracy.at(i); return (at("panel_conditions", -1) - at("none", -1)) / (at("none", 0) - at("none", -1)); };
    const asked = [["Clean models flagged", "at most 10%", 0.1, (e) => res.endpoints[e].mitosis.attr_plism.alarms], ["Lost accuracy won back", "at least a third", 1 / 3, won]];
    const svg = canvas(host, w, narrow ? 2 * block : block, `Clean models flagged ${encoders.map((e) => pct(asked[0][3](e))).join(", ")}; lost accuracy won back ${encoders.map((e) => pct(won(e))).join(", ")}`);
    asked.forEach(([name, mark, limit, value], k) => {
      const x0 = narrow ? left : k ? w / 2 + 34 : left, x1 = narrow ? w - 14 : k ? w - 10 : w / 2 - 14, y0 = narrow ? k * block : 0, base = y0 + block - 34;
      const x = scale(Math.min(0, ...encoders.map(value)), 0.5, x0, x1);
      el("text", { x: k && !narrow ? x0 : 0, y: y0 + 14, class: "strong" }, svg, name);
      [0, 0.25, 0.5].forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: y0 + 50, y2: base, class: "axis" }, svg); el("text", { x: x(t), y: base + 20, "text-anchor": t === 0.5 ? "end" : "middle" }, svg, pct(t)); });
      el("line", { x1: x(limit), x2: x(limit), y1: y0 + 46, y2: base, class: "limit" }, svg);
      el("text", { x: x(limit), y: y0 + 38, "text-anchor": "middle", style: "font-size:12px" }, svg, mark);
      encoders.forEach((e, i) => {
        const y = y0 + 66 + i * rowH, v = value(e);
        if (!k || narrow) el("text", { x: 0, y: y + 4.5 }, svg, label(e));
        el("circle", { cx: x(Math.min(v, 0.5)), cy: y, r: 6, fill: css("--audit"), stroke: css("--page"), "stroke-width": 2 }, svg);
        hoverable(el("rect", { x: k && !narrow ? x0 - 20 : 0, y: y - rowH / 2, width: x1 - (k && !narrow ? x0 - 20 : 0), height: rowH, class: "hit" }, svg), () => [[pct(v), name.toLowerCase()], [null, label(e)]]);
      });
    });
  }

  /* ---- Second study: the laboratory's own slides --------------------------------------------------------------- */
  const TASKS = { skin: "tumour or dermis", groups: "which group of slides" };
  function drawOwn() {
    const all = (pick) => encoders.flatMap((e) => Object.keys(TASKS).map((t) => pick(e, t))).filter((v) => v !== null && v !== undefined);
    const read = (c, k) => all((e, t) => res.own.readings[e][t][c][k]), won = (m) => all((e, t) => (res.own.repairs[e][t].none.lost >= Own.ENOUGH_LOST ? res.own.repairs[e][t][m].won_back : null));
    const range = (v) => (v.length ? (pct(Math.min(...v)) === pct(Math.max(...v)) ? pct(v[0]) : `${pct(Math.min(...v)).replace("%", "")}–${pct(Math.max(...v))}`) : "n/a");
    const panels = [["Public panel", "attr_plism", "public"], ["Ten other slides per scanner", "attr_unpaired10", "unpaired10"], ["Ten slides scanned twice", "attr_paired10", "paired10"]];
    table(get("own-compare"), ["", ...panels.map(([name]) => name)], [
      { cells: ["Clean models flagged", ...panels.map(([, reading]) => range(read(reading, "false_alarms")))] },
      { cells: ["Harmful shortcuts found", ...panels.map(([, reading]) => range(read(reading, "harm_found")))] },
      { cells: ["Lost accuracy won back", ...panels.map(([, , repair]) => range(won(repair)))] },
    ]);
    const task = Object.keys(TASKS).find((t) => mean(encoders.map((e) => res.own.repairs[e][t].none.lost)) >= Own.ENOUGH_LOST);
    get("own-task").textContent = `Share of the lost accuracy won back. Task: ${TASKS[task]}. Thin lines are single encoders.`;
    Own.repaired(get("own-chart"), encoders.map((e) => res.own.repairs[e][task]));
  }

  /* ---- What the March recipe answers ------------------------------------------------------------------------ */
  const ASKED = [["tissue class", "Tissue type (published case)"], ["scanner", "Which scanner took the picture"], ["stain", "Which stain was used"],
    ["random conditions", "Random groups of slides"], ["random direction", "A random direction"], ["noise", "Pure noise"]];
  const ANSWER = { biology: ["“Biology”", "--shortcut"], artefact: ["“Artefact”", "--other"], mixed: ["“Mixed”", "--audit"], refused: ["No answer", "--quiet"] };

  function drawRecipe() {
    const host = get("recipe"), rows = ASKED.filter(([k]) => encoders.some((e) => res.march[e] && res.march[e][k]));
    const w = host.clientWidth, narrow = w < 560, left = narrow ? 0 : 236, rowH = narrow ? 56 : 38, h = rows.length * rowH + (narrow ? 2 : 6);
    const svg = canvas(host, w, h, "What the March recipe answers for six kinds of labels");
    rows.forEach(([k, name], i) => {
      const said = encoders.flatMap((e) => ((res.march[e] || {})[k] || []).map((v) => [e, v])), y = i * rowH + (narrow ? 22 : 4);
      el("text", { x: 0, y: narrow ? y - 7 : y + 20, class: i ? null : "strong" }, svg, name);
      const step = (w - left) / said.length;
      said.forEach(([e, v], j) => {
        el("rect", { x: left + j * step + 1, y, width: Math.max(2, step - 2), height: 26, rx: 3, fill: css(ANSWER[v][1]) }, svg);
        hoverable(el("rect", { x: left + j * step, y, width: step, height: 26, class: "hit" }, svg), () => [[ANSWER[v][0], ""], [null, name], [null, label(e)]]);
      });
    });
    const count = (list, k) => list.filter((v) => v === k).length;
    table(get("recipe-table"), ["Label", "“Biology”", "“Artefact”", "“Mixed”", "No answer"], rows.map(([k, name]) => {
      const said = encoders.flatMap((e) => (res.march[e] || {})[k] || []);
      return { cells: [name, ...["biology", "artefact", "mixed", "refused"].map((v) => String(count(said, v)))] };
    }));
  }

  update();
  onResize(() => { drawStrips(); drawComparison(); drawNew(); drawOwn(); drawRecipe(); });
})();
