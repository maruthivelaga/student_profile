const XLSX = require('xlsx');
const path = require('path');

const files = [
  { name: '3rd years 1st sem .xls (Sem 1)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 1st sem .xls' },
  { name: '3rd years 3rd sem .xls (Sem 3)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 3rd sem .xls' },
  { name: '3rd years 4th sem.xls (Sem 4)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 4th sem.xls' },
];

files.forEach(({ name, path: filePath }) => {
  console.log('\n==================================================');
  console.log('FILE:', name);
  try {
    const workbook = XLSX.readFile(filePath);
    console.log('Sheets count:', workbook.SheetNames.length);
    console.log('Sheet names:', workbook.SheetNames.slice(0, 5).join(', '), '...');
    
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
    console.log(`First Sheet (${workbook.SheetNames[0]}): ${data.length} rows`);
    for (let r = 0; r < Math.min(12, data.length); r++) {
      console.log(`Row ${r}:`, JSON.stringify(data[r]));
    }
  } catch (err) {
    console.error('Error reading file:', err.message);
  }
});
