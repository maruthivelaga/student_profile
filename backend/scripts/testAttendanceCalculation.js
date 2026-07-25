const XLSX = require('xlsx');

const files = [
  { year: 2, semester: 3, label: '2nd Year (II B.Tech)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\II B.Tech attendance.xls' },
  { year: 3, semester: 5, label: '3rd Year (III B.Tech)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\III B.Tech attendance.xls' },
  { year: 4, semester: 7, label: '4th Year (IV B.Tech)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\IV B.Tech Attendance.xls' }
];

files.forEach(({ year, semester, label, path: filePath }) => {
  console.log('\n==================================================');
  console.log(`PREVIEW FOR: ${label} (Sem ${semester})`);
  const workbook = XLSX.readFile(filePath);
  
  const sampleSheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(sampleSheet, { header: 1 });
  
  const row0 = data[0] || [];
  const row1 = data[1] || [];
  const row2 = data[2] || [];
  
  console.log('Columns:');
  const subjectCols = [];
  for (let c = 3; c < row0.length; c++) {
    const name = String(row0[c] || '').trim();
    const code = String(row1[c] || '').trim();
    const hours = Number(row2[c]);
    if (name && name !== 'TOTAL %' && name !== 'SL' && name !== 'REGD.NO' && name !== 'NAME') {
      const conducted = (!isNaN(hours) && hours > 0) ? hours : 10;
      subjectCols.push({ colIdx: c, name, code: code || name, conducted });
      console.log(`  Col ${c}: ${name} (${code || name}) -> Conducted Hours: ${conducted}`);
    }
  }
  
  console.log('\nFirst 3 Students Attendance Breakdown:');
  let count = 0;
  for (let r = 3; r < data.length && count < 3; r++) {
    const row = data[r];
    const rollNumber = String(row[1] || '').trim().toUpperCase();
    const name = String(row[2] || '').trim();
    if (!rollNumber || !rollNumber.match(/^[0-9]{2}[0-9A-Z]+/i)) continue;
    
    count++;
    console.log(`\nStudent [${rollNumber}] ${name}:`);
    let grandAttended = 0;
    let grandTotal = 0;
    
    subjectCols.forEach(col => {
      const val = row[col.colIdx];
      if (val !== undefined && val !== null && val !== '' && val !== '-') {
        const ratio = Number(val);
        if (!isNaN(ratio)) {
          const attended = Math.round(ratio * col.conducted);
          const total = col.conducted;
          grandAttended += attended;
          grandTotal += total;
          console.log(`  - ${col.code} (${col.name}): ratio=${ratio} => ${attended}/${total} (${((attended/total)*100).toFixed(1)}%)`);
        }
      }
    });
    const overallPct = grandTotal > 0 ? ((grandAttended / grandTotal) * 100).toFixed(1) : '0.0';
    console.log(`  => TOTAL: ${grandAttended}/${grandTotal} = ${overallPct}% (Excel Total: ${row[row0.length - 1]}%)`);
  }
});
