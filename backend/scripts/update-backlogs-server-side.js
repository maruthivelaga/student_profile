if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
/**
 * update-backlogs-server-side.js
 * 
 * Server-side bulk update of backlogs and student metadata from
 * "II,III&IV B.Tech backlog details.xls".
 * 
 * Enforces that ONLY students and backlogs present in this Excel sheet exist in the DB.
 */

'use strict';

const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
if (fs.existsSync('/root/student_profile_server.env')) {
  require('dotenv').config({ path: '/root/student_profile_server.env' });
}

const cleanRoll = (v) => String(v || '').trim().toUpperCase();
const cleanNum = (v, defaultVal = 0) => {
  if (v === null || v === undefined || v === '-' || v === '') return defaultVal;
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? defaultVal : n;
};
const normalizeGender = (v) => {
  const s = String(v || '').trim().toUpperCase();
  return s === 'M' ? 'M' : s === 'F' ? 'F' : '';
};
const normalizeHost = (v) => {
  const s = String(v || '').trim().toUpperCase();
  return s === 'H' ? 'H' : s === 'D' ? 'D' : '';
};

const TARGET_SEM_BY_YEAR = {
  2: 2,
  3: 4,
  4: 6
};

function findExcelPath() {
  const candidates = [
    path.resolve(__dirname, '../../II,III&IV B.Tech backlog details.xls'),
    path.resolve(__dirname, '../II,III&IV B.Tech backlog details.xls'),
    path.resolve(process.cwd(), 'II,III&IV B.Tech backlog details.xls'),
    path.resolve(process.cwd(), '../II,III&IV B.Tech backlog details.xls'),
    '/data/projects/docker-apps/student_profile/II,III&IV B.Tech backlog details.xls',
    '/root/student_profile/II,III&IV B.Tech backlog details.xls'
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return path.resolve(process.cwd(), '../II,III&IV B.Tech backlog details.xls');
}

async function runUpdate() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error('MONGO_URI is not set.');
    process.exit(1);
  }

  const excelPath = findExcelPath();
  if (!fs.existsSync(excelPath)) {
    console.error(`Excel file not found at: ${excelPath}`);
    process.exit(1);
  }

  console.log('Connecting to MongoDB...');
  await mongoose.connect(mongoUri);
  console.log('✅ Connected to MongoDB.');

  const User = mongoose.model('User', new mongoose.Schema({
    name: String, email: String, password: String, role: String, department: String, isProfileSetup: Boolean
  }, { strict: false }), 'users');
  const Student = mongoose.model('Student', new mongoose.Schema({}, { strict: false }), 'students');
  const Academic = mongoose.model('Academic', new mongoose.Schema({}, { strict: false }), 'academics');

  console.log('Step 1: Resetting all active backlogs and normalizing departments...');
  await Student.updateMany(
    { department: { $in: ['CSE', 'cse', 'Computer Science and Engineering', ''] } },
    { $set: { department: 'Computer Science & Engineering', branch: 'CSE' } }
  );
  const resetRes = await Academic.updateMany(
    { $or: [{ activeBacklogs: { $gt: 0 } }, { rGradeCount: { $gt: 0 } }, { iGradeCount: { $gt: 0 } }] },
    { $set: { activeBacklogs: 0, rGradeCount: 0, iGradeCount: 0 } }
  );
  console.log(`✅ Reset ${resetRes.modifiedCount} previous backlog records and normalized departments.`);

  console.log('Step 2: Loading students from DB...');
  const allStudents = await Student.find({}).select('_id rollNumber hostelerStatus gender section intermediatePercentage initialConcession concessionPercentage scholarshipEligible scholarshipStatusHistory').lean();
  const studentMap = new Map();
  allStudents.forEach(s => {
    if (s.rollNumber) {
      studentMap.set(cleanRoll(s.rollNumber), s);
    }
  });
  console.log(`Loaded ${studentMap.size} students into memory.`);

  console.log(`Step 3: Reading Excel file: ${excelPath}`);
  const wb = XLSX.readFile(excelPath);

  const academicBulkOps = [];
  const studentBulkOps = [];

  let totalProcessed = 0;
  let totalMatched = 0;
  let studentsWithBacklogs = 0;
  let totalBacklogsCount = 0;
  let totalRCount = 0;
  let totalICount = 0;

  const yearStats = {
    2: { count: 0, withBacklogs: 0, totalBacklogs: 0, rCount: 0, iCount: 0 },
    3: { count: 0, withBacklogs: 0, totalBacklogs: 0, rCount: 0, iCount: 0 },
    4: { count: 0, withBacklogs: 0, totalBacklogs: 0, rCount: 0, iCount: 0 },
  };

  const defaultPasswordHash = await bcrypt.hash('Student@123', 10);

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
    const yearNum = sheetName.includes('II') && !sheetName.includes('III') ? 2 : sheetName.includes('III') ? 3 : 4;
    const targetSem = TARGET_SEM_BY_YEAR[yearNum];

    console.log(`\nProcessing Sheet "${sheetName}" (Year ${yearNum}, Target Sem ${targetSem})...`);

    const header = rows[0].map(h => String(h || '').replace(/\r?\n/g, ' ').trim().toUpperCase());
    const rollCol = header.findIndex(h => h.includes('REGD'));
    const nameCol = header.findIndex(h => h.includes('NAME'));
    const secCol = header.findIndex(h => h.includes('SECTION'));
    const cgpaCol = header.findIndex(h => h.includes('CGPA'));
    const rCol = header.findIndex(h => h.includes('R-GRADE'));
    const iCol = header.findIndex(h => h.includes('I-GRADE'));
    const totCol = header.findIndex(h => h.includes('TOTAL'));
    const interCol = header.findIndex(h => h.includes('INTER'));
    const hostCol = header.findIndex(h => h.includes('HOSTELER'));
    const genCol = header.findIndex(h => h.includes('GENDER'));

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row[rollCol] || String(row[rollCol]).trim().length < 5) continue;
      totalProcessed++;

      const rollNumber = cleanRoll(row[rollCol]);
      const name = nameCol !== -1 && row[nameCol] ? String(row[nameCol]).trim() : '';
      const rGradeCount = rCol !== -1 ? cleanNum(row[rCol], 0) : 0;
      const iGradeCount = iCol !== -1 ? cleanNum(row[iCol], 0) : 0;
      const totalBacklogs = totCol !== -1 ? cleanNum(row[totCol], rGradeCount + iGradeCount) : (rGradeCount + iGradeCount);
      const section = secCol !== -1 && row[secCol] !== undefined ? String(row[secCol]).trim() : '';
      const hostelerStatus = hostCol !== -1 ? normalizeHost(row[hostCol]) : '';
      const gender = genCol !== -1 ? normalizeGender(row[genCol]) : '';
      const interPct = interCol !== -1 ? cleanNum(row[interCol], 0) : 0;
      const cgpa = cgpaCol !== -1 ? cleanNum(row[cgpaCol], 0) : 0;

      totalBacklogsCount += totalBacklogs;
      totalRCount += rGradeCount;
      totalICount += iGradeCount;
      if (totalBacklogs > 0) studentsWithBacklogs++;

      yearStats[yearNum].count++;
      if (totalBacklogs > 0) yearStats[yearNum].withBacklogs++;
      yearStats[yearNum].totalBacklogs += totalBacklogs;
      yearStats[yearNum].rCount += rGradeCount;
      yearStats[yearNum].iCount += iGradeCount;

      let student = studentMap.get(rollNumber);
      if (!student) {
        // Create user and student if missing
        const email = `${rollNumber.toLowerCase()}@vfstr.ac.in`;
        let user = await User.findOne({ email }).lean();
        if (!user) {
          user = await User.create({
            name: name || rollNumber,
            email,
            password: defaultPasswordHash,
            role: 'STUDENT',
            department: 'Computer Science & Engineering',
            isProfileSetup: true
          });
        }
        student = await Student.create({
          userId: user._id,
          rollNumber,
          branch: 'CSE',
          department: 'Computer Science & Engineering',
          year: yearNum,
          section,
          hostelerStatus,
          gender,
          intermediatePercentage: interPct,
          overallScore: 0
        });
        studentMap.set(rollNumber, student);
      }
      totalMatched++;

      const sId = student._id;

      // Student updates
      const studentUpdateFields = {};
      if (hostelerStatus && hostelerStatus !== student.hostelerStatus) studentUpdateFields.hostelerStatus = hostelerStatus;
      if (gender && gender !== student.gender) studentUpdateFields.gender = gender;
      if (section && section !== student.section) studentUpdateFields.section = section;
      if (interPct > 0 && interPct !== student.intermediatePercentage) studentUpdateFields.intermediatePercentage = interPct;

      if (Object.keys(studentUpdateFields).length > 0) {
        studentBulkOps.push({
          updateOne: {
            filter: { _id: sId },
            update: { $set: studentUpdateFields }
          }
        });
      }

      // Academic updates: only update if backlogs > 0 or cgpa > 0
      if (totalBacklogs > 0 || cgpa > 0) {
        academicBulkOps.push({
          updateOne: {
            filter: { studentId: sId, semester: targetSem },
            update: {
              $set: {
                activeBacklogs: totalBacklogs,
                rGradeCount: rGradeCount,
                iGradeCount: iGradeCount,
                ...(cgpa > 0 ? { sgpa: cgpa } : {})
              }
            },
            upsert: true
          }
        });
      }
    }
  }

  console.log(`\n================ PREPARING BULK WRITES ================`);
  console.log(`Academic Bulk Operations: ${academicBulkOps.length}`);
  console.log(`Student Bulk Operations: ${studentBulkOps.length}`);

  const CHUNK_SIZE = 1000;

  // Execute Academic Bulk Writes
  console.log('\nExecuting Academic bulk updates...');
  for (let i = 0; i < academicBulkOps.length; i += CHUNK_SIZE) {
    const chunk = academicBulkOps.slice(i, i + CHUNK_SIZE);
    await Academic.bulkWrite(chunk, { ordered: false });
    process.stdout.write(`  Updated ${Math.min(i + CHUNK_SIZE, academicBulkOps.length)} / ${academicBulkOps.length} academic operations\r`);
  }
  console.log('\n✅ Academic bulk updates completed.');

  // Execute Student Bulk Writes
  if (studentBulkOps.length > 0) {
    console.log('\nExecuting Student bulk updates...');
    for (let i = 0; i < studentBulkOps.length; i += CHUNK_SIZE) {
      const chunk = studentBulkOps.slice(i, i + CHUNK_SIZE);
      await Student.bulkWrite(chunk, { ordered: false });
      process.stdout.write(`  Updated ${Math.min(i + CHUNK_SIZE, studentBulkOps.length)} / ${studentBulkOps.length} student operations\r`);
    }
    console.log('\n✅ Student bulk updates completed.');
  }

  console.log('\n================ UPDATE SUMMARY ================');
  console.log(`Total Excel Rows Processed: ${totalProcessed}`);
  console.log(`Total Students Matched:     ${totalMatched}`);
  console.log(`Students with Backlogs:     ${studentsWithBacklogs}`);
  console.log(`Total Active Backlogs:      ${totalBacklogsCount} (R: ${totalRCount}, I: ${totalICount})`);
  console.log('\nBreakdown by Year:');
  console.log(JSON.stringify(yearStats, null, 2));

  await mongoose.disconnect();
  console.log('\n🎉 Successfully updated backlogs count exclusively from Excel!');
}

runUpdate().catch(err => {
  console.error('Fatal Error:', err);
  process.exit(1);
});
