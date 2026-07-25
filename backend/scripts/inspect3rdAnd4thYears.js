const XLSX = require('xlsx');
const path = require('path');

const files = [
  { year: 3, name: 'III B.Tech (3rd Year)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\III B.Tech attendance.xls' },
  { year: 4, name: 'IV B.Tech (4th Year)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\IV B.Tech Attendance.xls' }
];

files.forEach(({ year, name, path: filePath }) => {
  console.log('========================================');
  console.log('YEAR FILE:', name);
  try {
    const workbook = XLSX.readFile(filePath);
    console.log('Sheets count:', workbook.SheetNames.length);
    console.log('Sheets list:', workbook.SheetNames.join(', '));
    
    // Sample sheet 0 and last sheet
    [0, 1, Math.floor(workbook.SheetNames.length / 2)].forEach(idx => {
      const sheetName = workbook.SheetNames[idx];
      if (!sheetName) return;
      const sheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      console.log(`\n--- ${name} | Sheet [${idx}] ${sheetName} (${data.length} rows) ---`);
      for (let r = 0; r < Math.min(5, data.length); r++) {
        console.log(`Row ${r}:`, JSON.stringify(data[r]));
      }
    });
  } catch (err) {
    console.error('Error reading:', err.message);
  }
});
