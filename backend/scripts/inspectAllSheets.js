const XLSX = require('xlsx');
const path = require('path');

const files = [
  { name: 'II B.Tech (2nd Year)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\II B.Tech attendance.xls' },
  { name: 'III B.Tech (3rd Year)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\III B.Tech attendance.xls' },
  { name: 'IV B.Tech (4th Year)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\IV B.Tech Attendance.xls' }
];

files.forEach(({ name, path: filePath }) => {
  console.log('\n========================================');
  console.log('YEAR FILE:', name, '(', path.basename(filePath), ')');
  try {
    const workbook = XLSX.readFile(filePath);
    console.log('Total Sheets:', workbook.SheetNames.length);
    workbook.SheetNames.forEach((sheetName, index) => {
      const sheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      if (data.length > 0) {
        console.log(`\nSheet [${index}] ${sheetName}: ${data.length} rows`);
        console.log('Row 0 (Headers):', JSON.stringify(data[0]));
        console.log('Row 1 (Codes/Extra):', JSON.stringify(data[1]));
        if (data.length > 2) console.log('Row 2 (Hours/Extra):', JSON.stringify(data[2]));
        if (data.length > 3) console.log('Row 3 (Sample Student):', JSON.stringify(data[3]));
      }
    });
  } catch (err) {
    console.error('Error reading:', err.message);
  }
});
