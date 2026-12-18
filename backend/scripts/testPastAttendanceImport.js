if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const XLSX = require('xlsx');
const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';

const pastFiles = [
  { label: 'Semester 1 (1-1.xls)', sem: 1, path: 'c:\\Users\\banda\\Desktop\\student_profile\\1-1.xls', hasDetails: true },
  { label: 'Semester 2 (1-2.xls)', sem: 2, path: 'c:\\Users\\banda\\Desktop\\student_profile\\1-2.xls', hasDetails: true },
  { label: 'Semester 3 (2-1.xls)', sem: 3, path: 'c:\\Users\\banda\\Desktop\\student_profile\\2-1.xls', hasDetails: true },
  { label: 'Semester 5 (3-1.xls)', sem: 5, path: 'c:\\Users\\banda\\Desktop\\student_profile\\3-1.xls', hasDetails: true },
  { label: 'Semester 6 (3-2.xls)', sem: 6, path: 'c:\\Users\\banda\\Desktop\\student_profile\\3-2.xls', hasDetails: false },
];

async function testPastImport() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');
  const Student = mongoose.model('Student', new mongoose.Schema({ rollNumber: String, name: String, year: Number }));
  
  for (const config of pastFiles) {
    console.log(`\n==================================================`);
    console.log(`FILE: ${config.label}`);
    const workbook = XLSX.readFile(config.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
    
    const matchedRolls = new Set();
    let totalRows = 0;
    
    if (config.hasDetails) {
      // Row 6 is header: ["S.No","Registerno","Name","Course","Branch","Year","Section","Count","Subj Code","Subj Name","Conducted","Attended","Perc"]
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
      // Row 5 is header: ["SL.No","Registerno","Name","Section","Counseller Name","Father Phoneno","Percentage"]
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
    
    // Check match count in DB
    const rollsArray = Array.from(matchedRolls);
    const dbMatchedStudents = await Student.find({ rollNumber: { $in: rollsArray } }).lean();
    console.log(`Matched Students in DB: ${dbMatchedStudents.length} / ${matchedRolls.size}`);
  }
  
  process.exit(0);
}

testPastImport().catch(console.error);
