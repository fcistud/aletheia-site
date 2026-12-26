/* The calculator page. Counts give the corrected accuracy; two tables also give its interval. Nothing is sent anywhere. */
(function () {
  const { pct, fix, onResize } = Chart, get = (id) => document.getElementById(id), make = (tag, text) => { const n = document.createElement(tag); n.textContent = text; return n; };
  const START = window.REPORT, example = START.models.linked, about = START.task, OURS = { scanner: "scanner", slide: "slide", tile: "tile" };
  const UNUSED = "the column patient is not used, so the interval counts every slide for itself. If a patient has several, add the column to both tables or, with tiles, put the patient under slide";
  let shown = null;

  /* The answer uses the words of the tables: tiles of slides on scanners, or lesions of patients on cameras. */
  function show(d) {
    const { scanner, slide, tile } = d.words || OURS, rescanned = slide === "slide", twice = rescanned ? "rescanned slides" : `${slide}s recorded on every ${scanner}`;
    shown = d; get("message").hidden = true; get("out").hidden = false; get("r-known").hidden = true;
    get("r-own-name").textContent = "As reported"; get("r-own").textContent = pct(d.own, 1); get("r-corrected").textContent = pct(d.corrected, 1);
    const points = 100 * d.overstated;
    get("r-sum").textContent = sumOf(d);
    const interval = d.low === undefined ? "" : ` The 95% interval of the corrected accuracy runs from ${pct(d.low, 1)} to ${pct(d.high, 1)}.`;
    get("r-text").textContent = (Math.abs(points) < 0.05 ? `The link between label and ${scanner} does not change this accuracy.`
      : points > 0 ? `${fix(points, 1)} points of the reported accuracy come from the link between label and ${scanner}.`
        : `The link between label and ${scanner} hides ${fix(-points, 1)} points of accuracy.`) + interval;
    const lines = [[`Link between label and ${scanner}, from 0 to 1`, fix(Math.abs(d.link))], ...d.called.map((v, i) => [`Called “${d.positive}” on ${d.scanners[i]}`, pct(v, 1)])];
    if (d.low !== undefined) {
      if (d.matched) lines.push([`Calls that change with the ${scanner}`, `${pct(d.changed, 1)} (95% interval ${pct(d.changedLow, 1)} to ${pct(d.changedHigh, 1)})`]);
      if (Number.isFinite(d.reweighted)) lines.push([`From the labels alone, both labels given the same mix of ${scanner}s`, pct(d.reweighted, 1)]);
      const counted = (n, groups) => `${n.toLocaleString("en")} ${tile}s${tile === slide ? "" : `, ${groups} ${slide}s`}`; // a model may give one answer per slide
      lines.push(["The test", counted(d.tiles, d.slides)], [rescanned ? "Rescanned" : `Recorded on every ${scanner}`, counted(d.rescannedTiles, d.rescannedSlides)]);
      if (d.dropped) lines.push([`Left out, not seen on every ${scanner}`, `${d.dropped} ${tile}${d.dropped > 1 ? "s" : ""}`]);
      if (points > 0.05) lines.push(["What would narrow the interval most", d.reachRescans > d.reachTest ? `more ${twice}` : `more ${slide}s in the test`]);
      if (d.shared) lines.push([`In both tables`, `${d.shared} ${slide}s, each left out of both at once for the interval. If these are different ${slide}s, give them different names`]);
      if (d.error < 1e-9) lines.push(["Take care", `all ${slide}s agree, so the interval rests on the counts alone`]);
      if (Math.min(d.slides, d.rescannedSlides) < 5) lines.push(["Take care", `fewer than five ${slide}s, so the interval is rough`]);
      if (d.unused) lines.push(["Take care", UNUSED]);
    }
    if (d.corrected > 1.0005 || d.corrected < -0.0005) lines.push(["Take care", `no accuracy can be ${pct(d.corrected, 1)}. Either chance did this, or the ${scanner} does not move the calls on the ${twice} as in the test. Are the ${d.low === undefined ? "counts" : "names"} of the ${scanner}s the right way round?`]);
    get("r-lines").replaceChildren(...lines.map(([k, v]) => { const row = document.createElement("div"); row.append(make("dt", k), make("dd", v)); return row; }));
    Ruler(get("ruler"), d);
  }
  /* A test from one scanner has no link. What the rescans still give is a ceiling: a call that stays the same stays right or wrong. */
  function ceiling(d) {
    const { scanner, slide, tile } = d.words;
    refuse(`This test holds one ${scanner} only, so there is no link to correct. Of the calls on the ${tile}s in your second table, ${pct(d.share, 1)} change with the ${scanner} (95% interval ${pct(d.low, 1)} to ${pct(d.high, 1)}). `
      + `A call that stays the same stays right or wrong. So on cases like these ${tile}s, the accuracy on ${d.others.join(" or ")} differs from your ${pct(d.own, 1)} by ${Math.ceil(100 * d.high)} points at most, up or down. That is a ceiling for slides like these, not a forecast. It cannot know a fault that sits on few ${slide}s and on none of these.`
      + (d.share === 0 ? ` No call changed on these ${slide}s. That does not show that none would on others.` : "")
      + (d.dropped ? ` ${d.dropped} ${tile}${d.dropped > 1 ? "s" : ""} of the second table ${d.dropped > 1 ? "were" : "was"} left out, because a ${scanner} is missing.` : "") + (d.rescannedSlides < 5 ? ` Fewer than five ${slide}s: the interval is rough.` : "")
      + (d.unused ? ` ${UNUSED[0].toUpperCase()}${UNUSED.slice(1)}.` : ""));
  }
  /* No case recorded twice: the scores of other cases from both sources say how far the source moves a score. */
  function showOthers(d) {
    const { scanner, slide, kind } = d.words, sign = d.shift < 0 ? -1 : 1, [from, to] = sign < 0 ? [...d.scanners].reverse() : d.scanners, points = 100 * d.overstated, most = Math.max(...d.shifts.map(Math.abs)),
      decimals = most > 0 ? Math.min(20, Math.max(1, 1 - Math.floor(Math.log10(most)))) : 1, plus = (v) => `${v < 0 ? "−" : "+"}${fix(Math.abs(v), decimals)}`; // two that count, if the scores are small
    shown = d; get("message").hidden = true; get("out").hidden = false; get("r-known").hidden = true;
    get("r-own-name").textContent = "Your test, both labels counted alike"; get("r-own").textContent = pct(d.own, 1); get("r-corrected").textContent = pct(d.corrected, 1);
    get("r-sum").textContent = `Scores move by ${plus(sign * d.shift)}${d.odds ? " (log-odds)" : ""} from ${from} to ${to}, towards “${d.positive}”`;
    get("r-text").textContent = (Math.abs(d.link) < OtherCases.HARDLY ? `Label and ${scanner} are hardly linked in this test, so there is nothing to correct. If the two numbers differ by more than chance, the ${scanner} does not move your scores as it moves those of the other cases.`
      : Math.abs(points) < 0.05 ? `The link between label and ${scanner} does not change this accuracy.`
      : points > 0 ? `${fix(points, 1)} points of this accuracy come from the link between label and ${scanner}, if the ${scanner} moves your scores as it moves those of the other cases.`
        : `The link between label and ${scanner} hides ${fix(-points, 1)} points of accuracy, if the ${scanner} moves your scores as it moves those of the other cases.`)
      + (d.kinds.length === 1 ? ` There is no 95% interval, because a single other ${kind} cannot show how far ${kind.replace("diagnosis", "diagnose")}s differ. Take five or more, but no close relatives.`
        : ` The 95% interval of the corrected accuracy runs from ${pct(d.low, 1)} to ${pct(d.high, 1)}. ${d.kinds.length > 4 ? "It is wide if the other kinds of case do not move alike." : `${["Two", "Three", "Four"][d.kinds.length - 2]} other kinds of case can hardly show how far kinds differ. Take five or more, but no close relatives.`}`);
    const lines = [[`Link between label and ${scanner}, from 0 to 1`, fix(Math.abs(d.link))], ...d.kinds.map((k, i) => [`Shift for ${k}`, plus(sign * d.shifts[i])])];
    if (Number.isFinite(d.reweighted)) lines.push([`From the labels alone, both labels given the same mix of ${scanner}s`, pct(d.reweighted, 1)]);
    if (Math.abs(d.plain - d.own) >= 0.005) lines.push(["Your test as the plain share of right calls", pct(d.plain, 1)]);
    lines.push(["The test", `${d.cases.toLocaleString("en")} cases, ${d.slides} ${slide}s`], ["Other cases", `${d.otherCases.toLocaleString("en")} cases, ${d.otherSlides} ${d.words.otherSlide}s`]);
    if (d.leftOut) lines.push(["Left out", `${d.leftOut} other case${d.leftOut === 1 ? "" : "s"}, because one ${scanner} has fewer than five of the same ${kind}`]);
    get("r-lines").replaceChildren(...lines.map(([k, v]) => { const row = document.createElement("div"); row.append(make("dt", k), make("dd", v)); return row; }));
    Ruler(get("ruler"), d);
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
  const text = { own: null, rescans: null, test: null, other: null };
  function fromTables() {
    if (text.own === null || text.rescans === null) return refuse(text.own === null && text.rescans === null ? "Choose the two tables, or open an example." : "Now choose the second table.");
    try {
      const own = Correct.parse(text.own, "the table of the own test"), rescans = Correct.parse(text.rescans, "the table of the rescans"), devices = new Set(Correct.inOurWords(own, rescans)[0].map((r) => r.scanner));
      return devices.size === 1 && !devices.has(undefined) && !devices.has("") ? ceiling(Correct.oneScanner(own, rescans)) : show(Correct.fromTables(own, rescans));
    } catch (e) { return refuse(`This cannot be corrected: ${e.message}${e.message.endsWith("?") ? "" : "."}`); }
  }
  function fromOthers() {
    if (text.test === null || text.other === null) return refuse(text.test === null && text.other === null ? "Choose the two tables, or open the example." : "Now choose the other table.");
    const typed = get("cutoff").value.trim().replace(",", "."), cutoff = typed === "" ? null : Number(typed); get("cutoff").setAttribute("aria-invalid", String(Number.isNaN(cutoff)));
    if (Number.isNaN(cutoff)) return refuse("The cut-off has to be a number.");
    try { return showOthers(OtherCases.fromTables(Correct.parse(text.test, "the table of the own test"), Correct.parse(text.other, "the table of the other cases"), { cutoff })); } catch (e) { return refuse(`This cannot be corrected: ${e.message}${e.message.endsWith("?") ? "" : "."}`); }
  }
  /* A table of an example goes once a table of one's own is chosen: the page never mixes the two. */
  const PARTNER = { own: "rescans", rescans: "own", test: "other", other: "test" };
  for (const [k, then] of [["own", fromTables], ["rescans", fromTables], ["test", fromOthers], ["other", fromOthers]]) get(`file-${k}`).addEventListener("change", async (e) => {
    asked += 1; const f = e.target.files[0]; text[k] = f ? await f.text() : null; if (!get(`file-${PARTNER[k]}`).files.length) text[PARTNER[k]] = null; then();
  });
  get("cutoff").addEventListener("input", fromOthers);
  /* Four examples. The true accuracy of each model is known from other cases, which neither table holds. */
  const ALIKE = "on other patients, with the same mix of", EXAMPLES = {
    tissue: { files: ["own_test.csv", "rescans.csv"], where: "on other tissue" },
    biopsies: { files: ["biopsies_own_test.csv", "biopsies_twice.csv", "biopsies_example.json"], where: `${ALIKE} scanners for both diagnoses`, credit: " Slides: PAR data set, University of Turku, CC BY 4.0." },
    skin: { files: ["skin_own_test.csv", "skin_twice.csv", "skin_example.json"], where: `${ALIKE} devices for both diagnoses`, credit: " Pictures: Memorial Sloan Kettering Cancer Center, ISIC Archive, CC BY 4.0 and CC0." },
    sources: { way: "others", files: ["sources_own_test.csv", "sources_other_cases.csv", "sources_example.json"], where: `${ALIKE} sources for both diagnoses`, credit: " Pictures: PAD-UFES-20 (phones) and Imperial College London, ISIC Archive, both CC BY 4.0." },
  };
  let asked = 0; // only what was asked for last may show its answer: files can arrive late
  async function open(name) {
    const { files, where, credit = "", way = "tables" } = EXAMPLES[name], [a, b, then] = way === "others" ? ["test", "other", fromOthers] : ["own", "rescans", fromTables], mine = ++asked; let found = null;
    try { found = await Promise.all(files.map(async (n) => { const r = await fetch(`data/${n}`); if (!r.ok) throw new Error(n); return r.text(); })); } catch (e) { /* told below */ }
    if (mine !== asked) return undefined;
    if (!found) return refuse("The example could not be loaded.");
    const known = found[2]; [text[a], text[b]] = found;
    [a, b].forEach((k) => { get(`file-${k}`).value = ""; }); if (way === "others") get("cutoff").value = "";
    then();
    get("r-known").textContent = `Its true accuracy, measured ${where}: ${pct(known ? JSON.parse(known).accuracy : example.accuracy, 1)}.${credit}`;
    get("r-known").hidden = false;
    return undefined;
  }
  document.querySelectorAll("[data-example]").forEach((b) => b.addEventListener("click", () => open(b.dataset.example)));

  const FORMS = { counts: fromCounts, tables: fromTables, others: fromOthers }, only = (way) => Object.keys(FORMS).forEach((id) => { get(id).hidden = id !== way; });
  const update = () => { asked += 1; const { value } = document.querySelector("[name=way]:checked"); only(value); return FORMS[value](); };
  /* The form starts with the model of the sample report. */
  const start = { own: (100 * example.own).toFixed(1), tiles: about.audit_tiles, "label-1": "tumour", "label-0": "dermis" };
  [0, 1].forEach((a) => { start[`name-${a}`] = about.scanners[a]; start[`called-${a}`] = Math.round(example.called[a] * about.audit_tiles); [0, 1].forEach((y) => { start[`n-${y}-${a}`] = about.counts[y][a]; }); });
  Object.entries(start).forEach(([id, v]) => { get(id).value = v; });
  get("known").textContent = pct(example.accuracy, 1);
  document.querySelectorAll("[name=way]").forEach((r) => r.addEventListener("change", update));
  get("counts").addEventListener("input", fromCounts);
  get("counts").addEventListener("input", () => { get("filled").hidden = true; }, { once: true });
  Object.keys(FORMS).forEach((id) => get(id).addEventListener("submit", (e) => e.preventDefault()));
  /* correct.html#skin opens that example, also from a link on this page. */
  function fromAddress() {
    const wanted = location.hash.slice(1);
    if (!Object.hasOwn(EXAMPLES, wanted)) return false;
    const way = EXAMPLES[wanted].way || "tables";
    document.querySelector(`[name=way][value=${way}]`).checked = true; only(way); open(wanted);
    return true;
  }
  window.addEventListener("hashchange", () => { // back to the plain address: an example gives way to the start
    if (!fromAddress() && !location.hash && !get("r-known").hidden) { document.querySelector("[name=way][value=counts]").checked = true; update(); }
  });
  if (!fromAddress()) update();
  onResize(() => { if (shown) Ruler(get("ruler"), shown); });
})();
