const XLSX = require('xlsx');
const path = require('path');

const files = [
  'c:\\Users\\banda\\Desktop\\student_profile\\II B.Tech attendance.xls',
  'c:\\Users\\banda\\Desktop\\student_profile\\III B.Tech attendance.xls',
  'c:\\Users\\banda\\Desktop\\student_profile\\IV B.Tech Attendance.xls'
];

files.forEach((filePath) => {
  console.log('\n========================================');
  console.log('FILE:', path.basename(filePath));
  try {
    const workbook = XLSX.readFile(filePath);
    console.log('Sheet Names:', workbook.SheetNames);
    
    workbook.SheetNames.forEach((sheetName) => {
      console.log(`\n--- Sheet: ${sheetName} ---`);
      const sheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      console.log('Total Rows:', data.length);
      console.log('First 10 rows:');
      for (let i = 0; i < Math.min(12, data.length); i++) {
        console.log(`Row ${i}:`, JSON.stringify(data[i]));
      }
    });
  } catch (err) {
    console.error('Error reading file:', err.message);
  }
});
