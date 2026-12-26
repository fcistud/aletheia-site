/* How many more alarms the same patients get in bed, what that leaves of an accuracy, how the AI does on these patients
   alone, and what the slider shows. Used by the page and by tools/check_count.js. Interval of a difference of paired
   shares: Agresti and Min, Statistics in Medicine 2005 (half a patient added to each of the four cells). */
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
    const half = Z * Math.abs(link / 4) * Math.hypot(s1.se, s0.se), share = (v) => Math.min(1, Math.max(0, v));
    return { value: share(value), low: share(centre - half), high: share(centre + half), link };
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
  /* The slider. The shares X-rayed in bed for a link: with the finding (sick), without it (well), and of both groups (all),
     which stays at that of the archive (mean) as long as the link allows it. */
  function mix(link, mean) {
    const sick = Math.min(1, Math.max(link, mean + link / 2));
    return { sick, well: sick - link, all: sick - link / 2 };
  }
  /* What the same answers of an AI reach there. r.standing, r.bed: its accuracy if everybody is X-rayed that way. */
  function reached(r, link, mean) {
    const accuracy = r.standing + mix(link, mean).all * (r.bed - r.standing), own = accuracy + (link / 4) * r.between;
    return { accuracy, own, corrected: own - (link / 4) * r.within };
  }
  root.Count = { more, left, fair, mix, reached };
})(typeof window === "undefined" ? module.exports : window);
