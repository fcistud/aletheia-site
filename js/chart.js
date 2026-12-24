/* Small SVG chart kit shared by all pages. No dependencies. */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function el(tag, attrs = {}, parent = null, text = null) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) node.setAttribute(k, v);
    if (text !== null) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  }

  function canvas(host, width, height, label) {
    host.replaceChildren();
    const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, width: "100%", height, role: "img", "aria-label": label, class: "chart" });
    host.appendChild(svg);
    return svg;
  }

  const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
  const path = (xs, ys) => xs.map((x, i) => (ys[i] === null || ys[i] === undefined ? null : `${x.toFixed(1)},${ys[i].toFixed(1)}`)).filter(Boolean).map((p, i) => (i ? "L" : "M") + p).join("");

  /* Tooltip: values first, names second. Content is set with textContent only. */
  let tipNode = null;
  function tip(lines, x, y) {
    if (!tipNode) {
      tipNode = document.createElement("div");
      tipNode.className = "tip";
      tipNode.setAttribute("role", "status");
      document.body.appendChild(tipNode);
    }
    tipNode.replaceChildren();
    lines.forEach(([value, name], i) => {
      const row = document.createElement("div");
      if (value) { const s = document.createElement("strong"); s.textContent = value + (name ? " " : ""); row.appendChild(s); }
      if (name) row.appendChild(document.createTextNode(name));
      tipNode.appendChild(row);
    });
    tipNode.dataset.on = "";
    const box = tipNode.getBoundingClientRect();
    tipNode.style.left = Math.max(8, Math.min(x + 14, innerWidth - box.width - 8)) + "px";
    tipNode.style.top = (y - box.height - 14 < 8 ? y + 18 : y - box.height - 14) + "px";
  }
  const hideTip = () => tipNode && delete tipNode.dataset.on;

  function hoverable(node, lines) {
    const show = (e) => {
      const b = node.getBoundingClientRect();
      tip(lines(), e.clientX ?? b.left + b.width / 2, e.clientY ?? b.top);
    };
    node.setAttribute("tabindex", "0");
    node.setAttribute("aria-label", lines().map((l) => l.filter(Boolean).join(" ")).join(". "));
    node.addEventListener("pointermove", show);
    node.addEventListener("focus", () => show({}));
    node.addEventListener("pointerleave", hideTip);
    node.addEventListener("blur", hideTip);
  }

  function table(host, head, rows) {
    host.replaceChildren();
    const wrap = document.createElement("div"); wrap.className = "scroll";
    const t = document.createElement("table");
    const tr = t.createTHead().insertRow();
    head.forEach((h, i) => { const th = document.createElement("th"); th.scope = "col"; th.textContent = h; if (i) th.className = "n"; tr.appendChild(th); });
    const body = t.createTBody();
    rows.forEach((r) => {
      const line = body.insertRow();
      if (r.focus) line.className = "focus";
      r.cells.forEach((c, i) => {
        const cell = document.createElement(i ? "td" : "th");
        if (i) cell.className = "n"; else cell.scope = "row";
        cell.textContent = c; line.appendChild(cell);
      });
    });
    wrap.appendChild(t); host.appendChild(wrap);
  }

  function onResize(draw) {
    let last = 0, frame = null;
    draw();
    new ResizeObserver(() => {
      if (Math.abs(innerWidth - last) < 2) return;
      last = innerWidth; cancelAnimationFrame(frame); frame = requestAnimationFrame(draw);
    }).observe(document.body);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
    document.addEventListener("themechange", draw);
  }

  /* A real minus sign, and never "-0.00". */
  const digits = (v, d) => { const s = v.toFixed(d); return +s === 0 ? s.replace("-", "") : s.replace("-", "−"); };
  const pct = (v, d = 0) => {
    if (v === null || v === undefined) return "n/a";
    // 0.3 is not 0 and 99.8 is not 100: more decimals where rounding would hide an exception
    while (d < 2 && [0, 100].includes(Math.abs(+(100 * v).toFixed(d))) && Math.abs(100 * v - Math.round(100 * v)) > 1e-6) d += 1;
    return digits(100 * v, d) + "%";
  };
  const fix = (v, d = 2) => (v === null || v === undefined ? "n/a" : digits(v, d));

  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

  /* A bar anchored to its baseline, with a 4px rounded data end: upward by default, rightward when ``flat``. */
  function bar(svg, x, y, w, h, fill, flat = false) {
    const r = Math.max(0, Math.min(4, flat ? w : h));
    const d = flat ? `M${x} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x}Z`
      : `M${x} ${y + h}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h}Z`;
    return el("path", { d, fill }, svg);
  }

  window.Chart = { el, canvas, scale, path, tip, hideTip, hoverable, table, onResize, css, pct, fix, bar, mean };

  /* Theme switch */
  const root = document.documentElement;
  const button = document.querySelector(".theme");
  const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
  const name = () => { if (button) button.textContent = isDark() ? "Light" : "Dark"; };
  try { const saved = localStorage.getItem("theme"); if (saved) root.dataset.theme = saved; } catch (e) { /* private mode */ }
  name();
  if (button) button.addEventListener("click", () => {
    root.dataset.theme = isDark() ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (e) { /* private mode */ }
    name(); document.dispatchEvent(new Event("themechange"));
  });
})();
