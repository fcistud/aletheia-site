/* How many more alarms the same patients get in bed, what that leaves of an accuracy, and how the AI does on these
   patients alone. Used by the page and by
   tools/check_count.js. Interval of a difference of paired shares: Agresti and Min, Statistics in Medicine 2005
   (half a patient added to each of the four cells). */
(function (root) {
  const Z = 1.959964;
  function more(n, b, c) {
    if (![n, b, c].every((v) => Number.isInteger(v) && v >= 0) || n < 1 || b + c > n) return null;
    const m = n + 2, up = b + 0.5, down = c + 0.5, middle = (up - down) / m;
    const se = Math.sqrt(up + down - (up - down) ** 2 / m) / m;
    return { value: (b - c) / n, low: Math.max(-1, middle - Z * se), high: Math.min(1, middle + Z * se), se };
  }
  /* own: mean of sensitivity and specificity in the test. a1, a0: shares filmed in bed, with and without the finding. */
  function left(own, a1, a0, s1, s0) {
    if (![own, a1, a0].every((v) => v >= 0 && v <= 1) || !s1 || !s0) return null;
    const link = a1 - a0, value = own - (link / 4) * (s1.value + s0.value);
    const centre = own - (link / 4) * ((s1.low + s1.high) / 2 + (s0.low + s0.high) / 2);
    const half = Z * Math.abs(link / 4) * Math.hypot(s1.se, s0.se);
    return { value, low: centre - half, high: centre + half, link };
  }
  /* The patients X-rayed both ways as a test of their own. In each group: n patients, a with an alarm on both films, b in
     bed only, c standing only. Each patient is one vote; the margin has two patients added on either side and takes
     Student's t for two groups of unequal spread (Welch). */
  function fair(sick, others) {
    const fits = ({ n, a, b, c }) => [n, a, b, c].every((v) => Number.isInteger(v) && v >= 0) && n > 0 && a + b + c <= n;
    if (!sick || !others || !fits(sick) || !fits(others)) return null;
    const bed = ((sick.a + sick.b) / sick.n + 1 - (others.a + others.b) / others.n) / 2, standing = ((sick.a + sick.c) / sick.n + 1 - (others.a + others.c) / others.n) / 2;
    const spread = (n, a, b, c) => { const p = (a + (b + c) / 2) / n; return (a + (b + c) / 4) / n - p * p; };
    const v = [sick, others].map(({ n, a, b, c }) => Math.max(n > 1 ? spread(n, a, b, c) / (n - 1) : 0, spread(n + 4, a + 2, b, c) / (n + 4)));
    const free = (v[0] + v[1]) ** 2 / (v[0] ** 2 / Math.max(sick.n - 1, 1) + v[1] ** 2 / Math.max(others.n - 1, 1));
    const { reachOf } = typeof window === "undefined" ? require("./archive.js") : window.Archive;
    const middle = (bed + standing) / 2, half = (reachOf(0.95, free) * Math.sqrt(v[0] + v[1])) / 2;
    return { value: middle, bed, standing, low: Math.max(0, middle - half), high: Math.min(1, middle + half) };
  }
  root.Count = { more, left, fair };
})(typeof window === "undefined" ? module.exports : window);
