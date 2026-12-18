if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const XLSX = require('xlsx');
const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';

const thirdYearPastFiles = [
  { label: '3rd Year Sem 1 (3rd years 1st sem .xls)', sem: 1, path: 'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 1st sem .xls', hasDetails: true },
  { label: '3rd Year Sem 3 (3rd years 3rd sem .xls)', sem: 3, path: 'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 3rd sem .xls', hasDetails: true },
  { label: '3rd Year Sem 4 (3rd years 4th sem.xls)', sem: 4, path: 'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 4th sem.xls', hasDetails: false },
];

async function test3rdYearPastImport() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');
  const Student = mongoose.model('Student', new mongoose.Schema({ rollNumber: String, name: String, year: Number }));
  
  for (const config of thirdYearPastFiles) {
    console.log(`\n==================================================`);
    console.log(`FILE: ${config.label}`);
    const workbook = XLSX.readFile(config.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
    
    const matchedRolls = new Set();
    let totalRows = 0;
    
    if (config.hasDetails) {
      for (let r = 7; r < data.length; r++) {
        const row = data[r];
        if (row && row[1]) {
          const regNo = String(row[1]).trim().toUpperCase();
          if (regNo.match(/^[0-9]{2}[0-9A-Z]+/i)) {
            matchedRolls.add(regNo);
            totalRows++;
          }
        }
      }
    } else {
      for (let r = 6; r < data.length; r++) {
        const row = data[r];
        if (row && row[1]) {
          const regNo = String(row[1]).trim().toUpperCase();
          if (regNo.match(/^[0-9]{2}[0-9A-Z]+/i)) {
            matchedRolls.add(regNo);
            totalRows++;
          }
        }
      }
    }
    
    console.log(`Total Rows: ${totalRows}, Unique Students in file: ${matchedRolls.size}`);
    
    const rollsArray = Array.from(matchedRolls);
    const dbMatchedStudents = await Student.find({ rollNumber: { $in: rollsArray } }).lean();
    console.log(`Matched Students in DB: ${dbMatchedStudents.length} / ${matchedRolls.size}`);
  }
  
  process.exit(0);
}

test3rdYearPastImport().catch(console.error);
