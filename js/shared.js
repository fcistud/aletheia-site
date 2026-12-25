/* Shared by the opening, the calculator and the sample report. */

/* Ten slides (columns) on two scanners (rows) from img/ten.webp; ``mark`` frames the tiles that the model calls tumour. */
window.Band = function (host, n) {
  const make = (cls) => { const d = document.createElement("div"); d.className = cls; return d; };
  const shots = Array.from({ length: n }, (_, j) => {
    const pair = make("pair");
    host.appendChild(pair);
    return [0, 1].map((k) => {
      const s = make("shot");
      s.style.backgroundSize = `${100 * n}% 200%`;
      s.style.backgroundPosition = `${(100 * j) / (n - 1)}% ${100 * k}%`;
      pair.appendChild(s);
      return s;
    });
  });
  return { mark(calls) { shots.forEach((pair, j) => pair.forEach((s, k) => { if (calls[j][k]) s.dataset.call = ""; else delete s.dataset.call; })); } };
};

/* A scale from half (or none) to all right, with the own test, the corrected accuracy and, where it is known, the truth. */
window.Ruler = (function () {
  const { el, canvas, scale, css, pct } = Chart;
  return function ruler(host, d) {
    const known = (k) => Number.isFinite(d[k]), low = ["own", "corrected", "accuracy", "low"].some((k) => known(k) && d[k] < 0.5) ? 0 : 0.5;
    const w = host.clientWidth || 600, h = 92, y = 46, x = scale(low, 1, 14, w - 14), at = (v) => x(Math.max(low, Math.min(1, v)));
    const points = Math.round(100 * (d.own - d.corrected)), marks = low ? [0.5, 0.6, 0.7, 0.8, 0.9, 1] : [0, 0.25, 0.5, 0.75, 1];
    const svg = canvas(host, w, h, [["own", "Own test"], ["corrected", "corrected"], ["accuracy", "true"]].filter(([k]) => known(k)).map(([k, said]) => `${said} ${pct(d[k])}`).join(", "));
    el("line", { x1: x(low), x2: x(1), y1: y, y2: y, stroke: css("--rule-strong"), "stroke-width": 2 }, svg);
    marks.forEach((t, i) => {
      const end = i === 0 ? "start" : i === marks.length - 1 ? "end" : "middle";
      el("line", { x1: x(t), x2: x(t), y1: y + 12, y2: y + 18, stroke: css("--rule-strong") }, svg);
      el("text", { x: x(t), y: y + 36, "text-anchor": end, dx: { start: -14, end: 14, middle: 0 }[end] }, svg, pct(t));
    });
    if (points > 0 && !d.hardly) {
      const a = at(d.corrected), b = at(d.own), what = (d.words || {}).scanner || "scanner", text = points === 1 ? `1 point is the ${what}` : `${points} points are the ${what}`;
      el("rect", { x: a, y: y - 5, width: b - a, height: 10, fill: css("--shortcut"), opacity: 0.32 }, svg);
      const room = 7 * text.length, mid = Math.max(room / 2 + 2, Math.min(w - room / 2 - 2, (a + b) / 2));
      el("text", { x: mid, y: y - 18, "text-anchor": "middle", class: "strong" }, svg, text);
    }
    if (known("low") && known("high")) {
      el("line", { x1: at(d.low), x2: at(d.high), y1: y, y2: y, stroke: css("--audit"), "stroke-width": 3 }, svg);
      [d.low, d.high].forEach((v) => el("line", { x1: at(v), x2: at(v), y1: y - 6, y2: y + 6, stroke: css("--audit"), "stroke-width": 2 }, svg));
    }
    if (known("accuracy")) el("line", { x1: at(d.accuracy), x2: at(d.accuracy), y1: y - 12, y2: y + 12, stroke: css("--ink"), "stroke-width": 3 }, svg);
    [["own", "--shortcut"], ["corrected", "--audit"]].forEach(([k, colour]) => el("circle", { cx: at(d[k]), cy: y, r: 7.5, fill: css(colour), stroke: css("--page"), "stroke-width": 2 }, svg));
  };
})();
