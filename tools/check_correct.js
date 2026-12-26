/* node tools/check_correct.js [FILE [FILE]] : the calculator against results of the Python versions, python -m aletheia.correct and
   python -m aletheia.other_cases. tools/correct_cases.json holds random tables with one to four scanners, matched or not, some with
   one answer per slide, and tools/other_cases.json random tests with other cases of the same two scanners, both in three file formats, some in the words of
   other fields and some with a mistake, and what Python says. */
const path = require("path"), Correct = require("../js/correct.js"), OtherCases = require("../js/other_cases.js");
const cases = (i, name) => require(path.resolve(process.argv[2 + i] || path.join(__dirname, name))), tried = (f) => { try { return f(); } catch (e) { return { refused: e.message }; } };
const PROGRAMS = {
  correct: [cases(0, "correct_cases.json"), (c) => Correct[c.single ? "oneScanner" : "fromTables"](Correct.parse(c.own, "own.csv"), Correct.parse(c.rescans, "rescans.csv"), c.interval)],
  other_cases: [cases(1, "other_cases.json"), (c) => OtherCases.fromTables(Correct.parse(c.own, "own.csv"), Correct.parse(c.other, "other.csv"), c.options)],
};
let failed = false;
for (const [name, [tables, ours]] of Object.entries(PROGRAMS)) {
  let largest = 0, wrong = 0;
  tables.forEach((c, i) => {
    const mine = tried(() => ours(c)); mine.wording = Object.values(mine.words || {});
    for (const [key, theirs] of Object.entries(c.out)) {
      [theirs].flat().forEach((v, j) => {
        const w = [mine[key]].flat()[j], number = typeof v === "number", off = number ? Math.abs(v - w) : 0;
        const same = number ? off <= 1e-9 * Math.max(1, Math.abs(v)) : v === null ? !Number.isFinite(w) : v === w;
        if (same) largest = Math.max(largest, off); else { wrong += 1; console.log(`${name}, case ${i}: ${key} is ${w}, Python says ${v}`); }
      });
    }
  });
  console.log(`${name}: ${tables.length} tables, ${wrong} differences, largest rounding error ${largest}`);
  failed ||= wrong > 0;
}
process.exit(failed ? 1 : 0);
