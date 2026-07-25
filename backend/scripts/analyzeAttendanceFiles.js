const XLSX = require('xlsx');
const path = require('path');

const files = [
  { year: 2, label: '2nd Year (II B.Tech)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\II B.Tech attendance.xls' },
  { year: 3, label: '3rd Year (III B.Tech)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\III B.Tech attendance.xls' },
  { year: 4, label: '4th Year (IV B.Tech)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\IV B.Tech Attendance.xls' }
];

files.forEach(({ year, label, path: filePath }) => {
  console.log('==================================================');
  console.log(`YEAR: ${label}`);
  const workbook = XLSX.readFile(filePath);
  
  const allSubjectsMap = new Map(); // subjectCode -> subjectName
  let totalStudentRows = 0;
  
  workbook.SheetNames.forEach(sheetName => {
    const sheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
    if (!data || data.length < 3) return;
    
    const row0 = data[0] || [];
    const row1 = data[1] || [];
    const row2 = data[2] || [];
    
    // Find subject columns
    for (let c = 3; c < row0.length; c++) {
      const name = String(row0[c] || '').trim();
      const code = String(row1[c] || '').trim();
      const hours = row2[c];
      
      if (name && name !== 'TOTAL %' && name !== 'SL' && name !== 'REGD.NO' && name !== 'NAME') {
        const key = code || name;
        if (!allSubjectsMap.has(key)) {
          allSubjectsMap.set(key, { code: code || name, name, sampleHours: hours });
        }
      }
    }
    
    for (let r = 3; r < data.length; r++) {
      const row = data[r];
      if (row && row[1] && String(row[1]).trim().match(/^[0-9]{2}[0-9A-Z]+/i)) {
        totalStudentRows++;
      }
    }
  });
  
  console.log(`Sheets: ${workbook.SheetNames.length}`);
  console.log(`Total valid student rows across sheets: ${totalStudentRows}`);
  console.log('Unique Subjects Found:');
  allSubjectsMap.forEach((sub, key) => {
    console.log(`  - Code: "${sub.code}" | Name: "${sub.name}" | Sample Conducted Hours: ${sub.sampleHours}`);
  });
});
