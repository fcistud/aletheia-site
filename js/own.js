/* Second study: accuracy won back by the number of the laboratory's own slides. Used by the home and the results page. */
window.Own = (function () {
  const { el, canvas, scale, path, hoverable, css, pct, mean } = Chart;
  const SLIDES = [1, 2, 3, 5, 10], ENOUGH_LOST = 0.05; // below five points lost, the plan does not judge a repair
  const KINDS = [["unpaired", "--ink-3", "other slides on the other scanner"], ["paired", "--audit", "the same slides on both scanners"]];

  /* `fixes` holds one table of repairs per encoder. Thick lines are means, thin lines single encoders. */
  function repaired(host, fixes) {
    const each = (m) => fixes.map((f) => f[m].won_back), won = (m) => mean(each(m)), lost = mean(fixes.map((f) => f.none.lost));
    if (lost < ENOUGH_LOST) {
      const note = document.createElement("p"); note.className = "chart-note";
      note.textContent = `A complete link costs only ${(100 * lost).toFixed(1)} points here. That is too little to judge a repair.`;
      return host.replaceChildren(note);
    }
    const w = host.clientWidth, h = 270, left = 46, bottom = 46, svg = canvas(host, w, h, `Share of lost accuracy won back: ${SLIDES.map((n) => `${n} slides ${pct(won("paired" + n))}`).join(", ")} with the same slides on both scanners`);
    const sx = (i) => left + 16 + (i * (w - left - 34)) / (SLIDES.length - 1);
    const best = won("macenko") > won("reinhard") ? "macenko" : "reinhard";
    const marks = [[best, "best stain normalisation", "normalisation"], ["public", "public panel", "public"]].sort((a, b) => won(b[0]) - won(a[0]));
    const every = [...KINDS.flatMap(([k]) => SLIDES.flatMap((n) => each(k + n))), ...marks.map(([m]) => won(m))];
    const sy = scale(Math.min(0, ...every) - 0.03, Math.max(1, ...every) + 0.03, h - bottom, 12);
    [0, 0.5, 1].forEach((t) => { el("line", { x1: left, x2: w - 4, y1: sy(t), y2: sy(t), class: "axis" }, svg); el("text", { x: left - 8, y: sy(t) + 4.5, "text-anchor": "end" }, svg, pct(t)); });
    const close = Math.abs(sy(won(marks[0][0])) - sy(won(marks[1][0]))) < 18;
    marks.forEach(([m]) => el("line", { x1: left, x2: w - 4, y1: sy(won(m)), y2: sy(won(m)), class: "limit" }, svg));
    const named = marks.map(([m, name, short]) => `${close || w < 460 ? short : name} ${pct(won(m))}`), label = (text, m) => el("text", { x: w - 6, y: sy(won(m)) - 7, "text-anchor": "end" }, svg, text);
    if (close) label(named.join(", "), marks[0][0]); else marks.forEach(([m], i) => label(named[i], m));
    const line = (v, colour, width, opacity) => el("path", { d: path(SLIDES.map((_, i) => sx(i)), v.map(sy)), fill: "none", stroke: css(colour), "stroke-width": width, opacity, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    KINDS.forEach(([k, colour]) => {
      if (fixes.length > 1) fixes.forEach((f) => line(SLIDES.map((n) => f[k + n].won_back), colour, 1, 0.45));
      const v = SLIDES.map((n) => won(k + n));
      line(v, colour, 2, 1);
      v.forEach((y, i) => el("circle", { cx: sx(i), cy: sy(y), r: 4.5, fill: css(colour), stroke: css("--page"), "stroke-width": 2 }, svg));
    });
    SLIDES.forEach((n, i) => {
      el("text", { x: sx(i), y: h - 26, "text-anchor": "middle" }, svg, String(n));
      hoverable(el("rect", { x: sx(i) - 22, y: 0, width: 44, height: h - 20, class: "hit" }, svg), () => [[null, n === 1 ? "1 slide" : `${n} slides`], ...[...KINDS].reverse().map(([k, , name]) => [pct(won(k + n)), name])]);
    });
    el("text", { x: (left + w) / 2, y: h - 6, "text-anchor": "middle" }, svg, "slides in the panel");
  }
  return { repaired, ENOUGH_LOST };
})();
