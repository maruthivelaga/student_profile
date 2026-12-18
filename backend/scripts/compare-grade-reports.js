if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const dotenv = require('dotenv');
const dns = require('dns');
const mongoose = require('mongoose');
const XLSX = require('xlsx');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

const files = [
  { name: 'II Year', path: 'IIYear_GradeReport(1).xlsx', semCount: 4 },
  { name: 'III Year', path: 'IIIYear_GradeReport(1).xlsx', semCount: 4 },
  { name: 'IV Year', path: 'IVYear_GradeReport(3).xlsx', semCount: 8 }
];

async function check() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (mongoUri && mongoUri.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');
  const db = mongoose.connection.db;
  
  const excelStudents = new Map();
  
  files.forEach(f => {
    const p = path.resolve(f.path);
    const wb = XLSX.readFile(p);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
    const header0 = rows[0];
    const totalIdx = header0.findIndex(x => x && x.toString().trim() === 'TOTAL');
    
    for (let i = 2; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r[1]) continue;
      const roll = r[1].toString().trim().toUpperCase();
      const name = r[2] ? r[2].toString().trim() : '';
      const year = Number(r[3]) || (f.name.includes('II Year') ? 2 : f.name.includes('III Year') ? 3 : 4);
      const section = r[4];
      const cgpa = Number(r[totalIdx + 1]) || 0;
      const totalCredits = Number(r[totalIdx]) || 0;
      const totalBacklogs = Number(r[totalIdx + 3]) || 0;
      
      const counselor = r[header0.length - 5] || r[r.length - 5];
      const gender = r[r.length - 1];
      const hosteler = r[r.length - 2];
      
      const sems = [];
      let curCol = 5;
      for (let s = 1; s <= f.semCount; s++) {
        const credits = Number(r[curCol]) || 0;
        const sgpa = Number(r[curCol + 1]) || 0;
        const backlogs = Number(r[curCol + 3]) || 0;
        if (credits > 0 || sgpa > 0 || backlogs > 0) {
          sems.push({ semester: s, credits, sgpa, backlogs });
        }
        curCol += 8;
      }
      
      excelStudents.set(roll, {
        rollNumber: roll,
        name,
        year,
        section,
        cgpa,
        totalCredits,
        totalBacklogs,
        sems,
        counselor,
        gender,
        hosteler,
        file: f.name
      });
    }
  });
  
  console.log('Total students parsed from 3 Excel files:', excelStudents.size);
  
  // Compare with MongoDB
  const dbStudents = await db.collection('students').find({}).toArray();
  console.log('Total students in DB:', dbStudents.length);
  
  let matchCount = 0;
  let diffCgpaCount = 0;
  let missingInDb = 0;
  
  const sampleDiffs = [];
  
  for (const [roll, ex] of excelStudents) {
    const s = dbStudents.find(d => d.rollNumber.toUpperCase() === roll);
    if (!s) {
      missingInDb++;
    } else {
      matchCount++;
      const dbCgpa = s.cgpa || 0;
      if (Math.abs(dbCgpa - ex.cgpa) > 0.05) {
        diffCgpaCount++;
        if (sampleDiffs.length < 10) {
          sampleDiffs.push({
            roll,
            name: ex.name,
            year: ex.year,
            excelCgpa: ex.cgpa,
            dbCgpa: dbCgpa,
            sems: ex.sems.map(x => `S${x.semester}:${x.sgpa}`).join(', ')
          });
        }
      }
    }
  }
  
  console.log('Matched in DB:', matchCount);
  console.log('Missing in DB:', missingInDb);
  console.log('Students with CGPA difference > 0.05:', diffCgpaCount);
  console.log('Sample Differences:');
  console.log(JSON.stringify(sampleDiffs, null, 2));
  
  // Calculate average CGPA in Excel across all students
  let totalCgpaSum = 0;
  let validCount = 0;
  for (const [roll, ex] of excelStudents) {
    if (ex.cgpa > 0) {
      totalCgpaSum += ex.cgpa;
      validCount++;
    }
  }
  console.log('Excel Overall Average CGPA:', (totalCgpaSum / validCount).toFixed(2), 'across', validCount, 'students');
  
  // Check year-wise average CGPA in Excel
  [2, 3, 4].forEach(yr => {
    let ySum = 0, yCount = 0;
    for (const [roll, ex] of excelStudents) {
      if (ex.year === yr && ex.cgpa > 0) {
        ySum += ex.cgpa;
        yCount++;
      }
    }
    console.log(`Year ${yr} Excel Avg CGPA: ${(ySum / yCount).toFixed(2)} (${yCount} students)`);
  });

  await mongoose.disconnect();
}

check().catch(console.error);
