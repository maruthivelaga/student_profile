if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const dotenv = require('dotenv');
const dns = require('dns');
const mongoose = require('mongoose');
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
if (fs.existsSync('/root/student_profile_server.env')) {
  dotenv.config({ path: '/root/student_profile_server.env' });
}

function findFilePath(filename) {
  const candidates = [
    path.resolve(__dirname, '../../', filename),
    path.resolve(__dirname, '../', filename),
    path.resolve(__dirname, filename),
    path.resolve(process.cwd(), filename),
    path.resolve(process.cwd(), '../', filename),
    `/data/projects/docker-apps/student_profile/${filename}`,
    `/root/student_profile/${filename}`
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return path.resolve(__dirname, '../../', filename);
}

const files = [
  { name: 'II Year', filename: 'IIYear_GradeReport(1).xlsx', semCount: 4, expectedYear: 2 },
  { name: 'III Year', filename: 'IIIYear_GradeReport(1).xlsx', semCount: 4, expectedYear: 3 },
  { name: 'IV Year', filename: 'IVYear_GradeReport(3).xlsx', semCount: 8, expectedYear: 4 }
];

async function syncGradeReports() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (mongoUri && mongoUri.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
  
  console.log('Connecting to MongoDB...');
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB!');
  const db = mongoose.connection.db;

  const studentsCollection = db.collection('students');
  const academicsCollection = db.collection('academics');
  const usersCollection = db.collection('users');

  const allStudents = await studentsCollection.find({}).toArray();
  const studentMap = new Map();
  allStudents.forEach(s => {
    studentMap.set(s.rollNumber.toUpperCase(), s);
  });

  console.log(`Loaded ${allStudents.length} students from DB.`);

  let totalExcelStudents = 0;
  let matchedStudents = 0;
  
  const studentUpdates = [];
  const academicOps = [];
  const userUpdates = [];

  const semStats = {}; // To calculate sem 1 to 6 stats

  for (const f of files) {
    const filePath = findFilePath(f.filename);
    console.log(`\nProcessing ${f.name} from ${filePath}...`);
    if (!fs.existsSync(filePath)) {
      console.warn(`File not found: ${filePath}, skipping...`);
      continue;
    }
    const wb = XLSX.readFile(filePath);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
    
    const header0 = rows[0];
    const totalIdx = header0.findIndex(x => x && x.toString().trim() === 'TOTAL');
    
    console.log(`Total rows in sheet: ${rows.length}, TOTAL col index: ${totalIdx}`);

    for (let i = 2; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r[1]) continue;
      
      const rollNumber = r[1].toString().trim().toUpperCase();
      const name = r[2] ? r[2].toString().trim() : '';
      const year = Number(r[3]) || f.expectedYear;
      const section = r[4] ? r[4].toString().trim().toUpperCase() : '1';
      
      const totalCredits = Number(r[totalIdx]) || 0;
      const officialCgpa = Number(r[totalIdx + 1]) || 0;
      const totalRGrade = Number(r[totalIdx + 3]) || 0;
      const totalIGrade = Number(r[totalIdx + 6]) || 0;
      const totalBacklogs = totalRGrade + totalIGrade;

      // Metadata columns
      // [ 'Current Sem Counselor name', 'Previous Sem Counselor name', 'Inter %', 'Hosteler', 'Gender' ]
      const counselorName = r[header0.length - 5] ? r[header0.length - 5].toString().trim() : (r[r.length - 5] ? r[r.length - 5].toString().trim() : '');
      const interPct = Number(r[header0.length - 3] || r[r.length - 3]) || 0;
      const hosteler = r[header0.length - 2] ? r[header0.length - 2].toString().trim().toUpperCase() : (r[r.length - 2] ? r[r.length - 2].toString().trim().toUpperCase() : '');
      const gender = r[header0.length - 1] ? r[header0.length - 1].toString().trim().toUpperCase() : (r[r.length - 1] ? r[r.length - 1].toString().trim().toUpperCase() : '');

      totalExcelStudents++;

      const existingStudent = studentMap.get(rollNumber);
      if (!existingStudent) {
        console.warn(`Student ${rollNumber} (${name}) not found in DB!`);
        continue;
      }

      matchedStudents++;

      // Build student update
      studentUpdates.push({
        updateOne: {
          filter: { _id: existingStudent._id },
          update: {
            $set: {
              name: name || existingStudent.name,
              year: year,
              section: section,
              cgpa: officialCgpa,
              activeBacklogs: totalBacklogs,
              counselorName: counselorName || existingStudent.counselorName || '',
              intermediatePercentage: interPct || existingStudent.intermediatePercentage || 0,
              hostelerStatus: (hosteler === 'H' || hosteler === 'D') ? hosteler : existingStudent.hostelerStatus,
              gender: (gender === 'M' || gender === 'F') ? gender : existingStudent.gender
            }
          }
        }
      });

      // Also update user name if present
      if (name && existingStudent.userId) {
        userUpdates.push({
          updateOne: {
            filter: { _id: existingStudent.userId },
            update: { $set: { name: name } }
          }
        });
      }

      // Parse semesters
      let curCol = 5;
      for (let s = 1; s <= f.semCount; s++) {
        const semCredits = Number(r[curCol]) || 0;
        const semSgpa = Number(r[curCol + 1]) || 0;
        const semRGrade = Number(r[curCol + 3]) || 0;
        const semIGrade = Number(r[curCol + 6]) || 0;
        const semBacklogs = semRGrade + semIGrade;

        // If student had any credits or SGPA or backlogs in this sem
        if (semCredits > 0 || semSgpa > 0 || semBacklogs > 0) {
          if (!semStats[s]) semStats[s] = { count: 0, sumSgpa: 0, sumBacklogs: 0 };
          semStats[s].count++;
          semStats[s].sumSgpa += semSgpa;
          semStats[s].sumBacklogs += semBacklogs;

          academicOps.push({
            updateOne: {
              filter: { studentId: existingStudent._id, semester: s },
              update: {
                $set: {
                  sgpa: semSgpa,
                  activeBacklogs: semBacklogs,
                  rGradeCount: semRGrade,
                  iGradeCount: semIGrade,
                }
              },
              upsert: true
            }
          });
        }
        curCol += 8;
      }
    }
  }

  console.log(`\nParsed: ${totalExcelStudents} students from Excel, matched ${matchedStudents} in DB.`);
  console.log(`Student updates: ${studentUpdates.length}`);
  console.log(`Academic ops: ${academicOps.length}`);
  console.log(`User name updates: ${userUpdates.length}`);

  console.log('\n--- Semester Averages from Official Grade Reports ---');
  Object.keys(semStats).sort((a,b) => Number(a)-Number(b)).forEach(s => {
    const st = semStats[s];
    console.log(`Sem ${s}: Avg SGPA = ${(st.sumSgpa / st.count).toFixed(2)}, Avg Backlogs = ${(st.sumBacklogs / st.count).toFixed(2)} (${st.count} students)`);
  });

  const CHUNK_SIZE = 1000;
  async function chunkedBulkWrite(collection, ops) {
    if (!ops || ops.length === 0) return;
    console.log(`Writing ${ops.length} ops...`);
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const slice = ops.slice(i, i + CHUNK_SIZE);
      await collection.bulkWrite(slice, { ordered: false });
    }
  }

  console.log('\nApplying updates to MongoDB...');
  await chunkedBulkWrite(studentsCollection, studentUpdates);
  await chunkedBulkWrite(academicsCollection, academicOps);
  if (userUpdates.length > 0) {
    await chunkedBulkWrite(usersCollection, userUpdates);
  }

  console.log('\n--- Re-running scoring engine recalculation ---');
  await mongoose.disconnect();
  
  // Now run fast-sync-all-scores
  const { fastSyncAllScores } = require('./fast-sync-all-scores');
  if (fastSyncAllScores) {
    await fastSyncAllScores();
  }
}

syncGradeReports().catch(console.error);
