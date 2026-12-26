#!/usr/bin/env node
/* Does the page say the same as the Python program? node tools/check_archive.js (from the folder xrays) */
const fs = require("fs"), path = require("path"), Archive = require("../archive.js");
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, "archive_cases.json"), "utf8"));
let wrong = 0, largest = 0;
const same = (a, b, where) => {
  if (Array.isArray(b)) return b.forEach((v, i) => same(a[i], v, `${where}.${i}`));
  if (b === null || a === null) { if (a !== b) { wrong += 1; console.log("differs:", where, a, b); } return undefined; }
  const gap = Math.abs(a - b) / Math.max(1, Math.abs(b)); largest = Math.max(largest, gap);
  if (!(gap < 1e-9)) { wrong += 1; console.log("differs:", where, a, b); }
  return undefined;
};
cases.forEach((c, i) => { const says = Archive.measure(Archive.read(c.text), c.interval); Object.keys(c.says).forEach((k) => same(says[k], c.says[k], `${i}.${k}`)); if (Archive.onlyPairs(says) !== c.only_pairs) { wrong += 1; console.log("no test to correct:", i, Archive.onlyPairs(says)); } });
if (cases.filter((c) => c.only_pairs).length !== 1) { wrong += 1; console.log("one case should hold nobody but patients filmed both ways"); }

const head = "patient,date,view,finding,alarm\n";
const refuses = [
  ["patient,date,view,finding\nA,1,AP,1\n", "no column alarm"], [head, "empty"], [`${head}A,1,AP,1,1\n,2,PA,0,0\n`, "row 3 has no patient"],
  [`${head}A,1,lateral,1,1\n`, "view should be AP or PA"], [`${head}A,31/12/2026,AP,1,1\n`, "date should look like"], [`${head}A,1,AP,maybe,1\n`, "finding should be 1 or 0"],
  ["patient,date,view,name,finding,alarm\nA,1,AP,oedema,1,1\nA,1,AP,effusion,0,1\n", "differ in the column name"],
  [`${head}A,1,AP,1,1\nB,1,PA,0,0\n`, "at least two patients"], [`${head}A,20261231,PA,0,0\nA,7,AP,0,1\n`, "row 3: date should look like"],
];
refuses.forEach(([text, says]) => { try { Archive.measure(Archive.read(text)); wrong += 1; console.log("took a faulty table:", says); } catch (e) { if (!e.message.includes(says)) { wrong += 1; console.log("other words:", e.message, "| expected", says); } } });
const reads = [["patient;date;view;finding;alarm\r\nA;1;AP;1;1\r\n\r\n", 1], ['"patient","date","view","finding","alarm"\n"A, x",2026-01-31,"PA",yes,no', 1], ["\ufeffAlarm\tFinding\tView\tDate\tPatient\n1\t0\tbed\t3\tQ\n", 1]];
reads.forEach(([text, n]) => { if (Archive.read(text).length !== n) { wrong += 1; console.log("cannot read:", text); } });
if (Archive.read(`${head}A,20261231,PA,0,0\nA,20270101,AP,0,1\n`).map((f) => f.date).join() !== "20818,20819") { wrong += 1; console.log("reads the dates of DICOM wrongly"); }
if (Archive.read(reads[2][0])[0].bed !== 1 || Archive.read(reads[1][0])[0].patient !== "A, x") { wrong += 1; console.log("read wrongly"); }
console.log(wrong ? `${wrong} faults` : `${cases.length} exports and ${refuses.length + reads.length} odd tables: all as expected, largest difference ${largest.toExponential(1)}`);
process.exit(wrong ? 1 : 0);
