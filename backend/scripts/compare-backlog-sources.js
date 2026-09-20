const XLSX = require('xlsx');
const path = require('path');

const p1 = path.resolve(__dirname, '../../II,III&IV B.Tech backlog details.xls');
const p2 = path.resolve(__dirname, '../../IVYear_GradeReport(3).xlsx');

console.log('Comparing backlog details xls with IVYear_GradeReport...');
const wb1 = XLSX.readFile(p1);
console.log('SheetNames in backlog details:', wb1.SheetNames);

const ws1 = wb1.Sheets[wb1.SheetNames[0]];
const data1 = XLSX.utils.sheet_to_json(ws1, { header: 1 });
console.log('Total rows in backlog details:', data1.length);
console.log('Row 0 in backlog details:', data1[0]);
console.log('Row 1 in backlog details:', data1[1]);
console.log('Row 2 in backlog details:', data1[2]);

// Parse 4th year from backlog details.xls:
let y4BacklogCount = 0;
let y4StudentsWithBacklog = 0;
for (let i = 2; i < data1.length; i++) {
  const r = data1[i];
  if (!r || !r[1]) continue;
  const yr = Number(r[3]);
  const bCount = Number(r[7]) || 0; // Total backlogs in col 7
  if (yr === 4) {
    y4BacklogCount += bCount;
    if (bCount > 0) y4StudentsWithBacklog++;
  }
}
console.log('\n--- II,III&IV B.Tech backlog details.xls ---');
console.log('Year 4 total students with backlogs:', y4StudentsWithBacklog, 'Total backlogs sum:', y4BacklogCount);

// Compare with IVYear_GradeReport(3).xlsx
const wb2 = XLSX.readFile(p2);
const ws2 = wb2.Sheets[wb2.SheetNames[0]];
const data2 = XLSX.utils.sheet_to_json(ws2, { header: 1 });
console.log('\n--- IVYear_GradeReport(3).xlsx ---');
console.log('Total rows:', data2.length);

const header0 = data2[0];
const totalIdx = header0.findIndex(x => x && x.toString().trim() === 'TOTAL');
let g4BacklogSum = 0;
let g4StudentsWithBacklog = 0;

// Also sem by sem backlogs in IVYear_GradeReport
const semBacklogs = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
const semStudentsWithBacklogs = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

for (let i = 2; i < data2.length; i++) {
  const r = data2[i];
  if (!r || !r[1]) continue;
  const rTot = Number(r[totalIdx + 3]) || 0;
  const iTot = Number(r[totalIdx + 6]) || 0;
  const totB = rTot + iTot;
  g4BacklogSum += totB;
  if (totB > 0) g4StudentsWithBacklog++;

  let curCol = 5;
  for (let s = 1; s <= 6; s++) {
    const sR = Number(r[curCol + 3]) || 0;
    const sI = Number(r[curCol + 6]) || 0;
    const sB = sR + sI;
    semBacklogs[s] += sB;
    if (sB > 0) semStudentsWithBacklogs[s]++;
    curCol += 8;
  }
}

console.log('Year 4 Grade Report total students with backlogs:', g4StudentsWithBacklog, 'Total backlogs sum:', g4BacklogSum);
console.log('Semester-wise backlogs in Year 4 Grade Report:');
Object.keys(semBacklogs).forEach(s => {
  console.log(`Sem ${s}: Total Backlogs = ${semBacklogs[s]}, Students with Backlogs = ${semStudentsWithBacklogs[s]}`);
});
