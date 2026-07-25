const XLSX = require('xlsx');
const path = require('path');

const files = [
  { name: '1-1.xls (Sem 1)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\1-1.xls' },
  { name: '1-2.xls (Sem 2)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\1-2.xls' },
  { name: '2-1.xls (Sem 3)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\2-1.xls' },
  { name: '3-1.xls (Sem 5)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\3-1.xls' },
  { name: '3-2.xls (Sem 6)', path: 'c:\\Users\\banda\\Desktop\\student_profile\\3-2.xls' },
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
    for (let r = 0; r < Math.min(6, data.length); r++) {
      console.log(`Row ${r}:`, JSON.stringify(data[r]));
    }
  } catch (err) {
    console.error('Error reading file:', err.message);
  }
});
