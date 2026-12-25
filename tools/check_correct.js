/* node tools/check_correct.js [FILE] : the calculator against results of the Python version (python -m aletheia.correct).
   tools/correct_cases.json holds random tables with one to four scanners, matched or not, in three file formats, some in the
   words of other fields and some with a mistake, and what Python says. */
const path = require("path"), Correct = require("../js/correct.js"), cases = require(path.resolve(process.argv[2] || path.join(__dirname, "correct_cases.json")));
let largest = 0, wrong = 0;
cases.forEach((c, i) => {
  let mine;
  try { mine = Correct[c.single ? "oneScanner" : "fromTables"](Correct.parse(c.own), Correct.parse(c.rescans), c.interval); } catch (e) { mine = { refused: e.message }; }
  for (const [key, theirs] of Object.entries(c.out)) {
    [theirs].flat().forEach((v, j) => {
      const w = [mine[key]].flat()[j], number = typeof v === "number", off = number ? Math.abs(v - w) : 0;
      const same = number ? off <= 1e-9 * Math.max(1, Math.abs(v)) : v === null ? !Number.isFinite(w) : v === w;
      if (same) largest = Math.max(largest, off); else { wrong += 1; console.log(`case ${i}: ${key} is ${w}, Python says ${v}`); }
    });
  }
});
console.log(`${cases.length} tables, ${wrong} differences, largest rounding error ${largest}`);
process.exit(wrong ? 1 : 0);
