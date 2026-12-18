if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
/**
 * update-backlogs-from-excel.js
 * 
 * Updates active backlog counts (totalBacklogs, rGradeCount, iGradeCount) and student
 * metadata (section, hostelerStatus, gender, intermediatePercentage) from
 * "II,III&IV B.Tech backlog details.xls".
 * 
 * Also updates scholarship status history for eligible concession holders.
 */

'use strict';

const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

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

async function runUpdate() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error('MONGO_URI is not set.');
    process.exit(1);
  }

  const excelPath = path.resolve(__dirname, '../../II,III&IV B.Tech backlog details.xls');
  if (!fs.existsSync(excelPath)) {
    console.error(`Excel file not found at: ${excelPath}`);
    process.exit(1);
  }

  console.log('Connecting to MongoDB...');
  await mongoose.connect(mongoUri);
  console.log('✅ Connected to MongoDB.');

  const Student = mongoose.model('Student', new mongoose.Schema({}, { strict: false }), 'students');
  const Academic = mongoose.model('Academic', new mongoose.Schema({}, { strict: false }), 'academics');

  console.log('Loading all students from DB...');
  const allStudents = await Student.find({}).select('_id rollNumber year section hostelerStatus gender intermediatePercentage initialConcession concessionPercentage scholarshipEligible scholarshipStatusHistory').lean();
  const studentMap = new Map();

  allStudents.forEach(s => {
    if (s.rollNumber) {
      studentMap.set(cleanRoll(s.rollNumber), s);
    }
  });

  console.log('Loading all academic records from DB...');
  const allAcademics = await Academic.find({}).select('_id studentId semester sgpa activeBacklogs rGradeCount iGradeCount').lean();
  const academicMap = new Map();
  allAcademics.forEach(ac => {
    const sId = ac.studentId.toString();
    if (!academicMap.has(sId)) academicMap.set(sId, []);
    academicMap.get(sId).push(ac);
  });

  console.log(`Loaded ${studentMap.size} students and ${allAcademics.length} academic records into memory.`);

  console.log(`Reading Excel file: ${excelPath}`);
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

      const student = studentMap.get(rollNumber);
      if (!student) {
        continue;
      }
      totalMatched++;

      const sId = student._id;
      const studentAcs = academicMap.get(sId.toString()) || [];

      // 1. Prepare Student updates
      const studentUpdateFields = {};
      if (hostelerStatus && hostelerStatus !== student.hostelerStatus) {
        studentUpdateFields.hostelerStatus = hostelerStatus;
      }
      if (gender && gender !== student.gender) {
        studentUpdateFields.gender = gender;
      }
      if (section && section !== student.section) {
        studentUpdateFields.section = section;
      }
      if (interPct > 0 && interPct !== student.intermediatePercentage) {
        studentUpdateFields.intermediatePercentage = interPct;
      }

      // Check scholarship status history if initialConcession > 0
      const initialConcession = student.initialConcession || 0;
      if (initialConcession > 0) {
        let isEligible = true;
        let currentConcession = initialConcession;
        const history = [];

        // Sort academics by semester
        const sortedAcs = [...studentAcs].sort((a, b) => (a.semester || 0) - (b.semester || 0));
        sortedAcs.forEach(ac => {
          const sem = ac.semester;
          const semSgpa = Number(ac.sgpa || 0);
          const semBacklogs = sem === targetSem ? totalBacklogs : 0;

          let reason = '';
          if (isEligible) {
            if (semSgpa < 7.0 || semBacklogs > 0) {
              isEligible = false;
              currentConcession = 0;
              reason = `Suspended (SGPA ${semSgpa.toFixed(2)} < 7.0 ${semBacklogs > 0 ? `& ${semBacklogs} Active Backlog(s)` : ''})`;
            } else {
              reason = `Maintained (${initialConcession}% Concession - SGPA ${semSgpa.toFixed(2)} >= 7.0 & 0 Backlogs)`;
            }
          } else {
            if (semSgpa >= 7.0 && semBacklogs === 0) {
              isEligible = true;
              currentConcession = initialConcession;
              reason = `Restored (${initialConcession}% Concession - SGPA ${semSgpa.toFixed(2)} >= 7.0 & 0 Backlogs)`;
            } else {
              reason = `Suspended (SGPA ${semSgpa.toFixed(2)} < 7.0 ${semBacklogs > 0 ? `& ${semBacklogs} Active Backlog(s)` : ''})`;
            }
          }

          history.push({
            semester: sem,
            sgpa: semSgpa,
            activeBacklogs: semBacklogs,
            eligible: isEligible,
            concessionPercentage: currentConcession,
            reason
          });
        });

        studentUpdateFields.scholarshipStatusHistory = history;
        studentUpdateFields.scholarshipEligible = isEligible;
        studentUpdateFields.concessionPercentage = currentConcession;
      }

      if (Object.keys(studentUpdateFields).length > 0) {
        studentBulkOps.push({
          updateOne: {
            filter: { _id: sId },
            update: { $set: studentUpdateFields }
          }
        });
      }

      // 2. Prepare Academic updates
      let targetAcFound = false;

      for (const ac of studentAcs) {
        if (ac.semester === targetSem) {
          targetAcFound = true;
          academicBulkOps.push({
            updateOne: {
              filter: { _id: ac._id },
              update: {
                $set: {
                  activeBacklogs: totalBacklogs,
                  rGradeCount: rGradeCount,
                  iGradeCount: iGradeCount
                }
              }
            }
          });
        } else {
          // Reset other semesters' activeBacklogs to 0
          if (ac.activeBacklogs !== 0 || ac.rGradeCount !== 0 || ac.iGradeCount !== 0) {
            academicBulkOps.push({
              updateOne: {
                filter: { _id: ac._id },
                update: {
                  $set: {
                    activeBacklogs: 0,
                    rGradeCount: 0,
                    iGradeCount: 0
                  }
                }
              }
            });
          }
        }
      }

      // If target semester academic record was missing, create it
      if (!targetAcFound) {
        academicBulkOps.push({
          insertOne: {
            document: {
              studentId: sId,
              semester: targetSem,
              sgpa: cgpa || 0,
              activeBacklogs: totalBacklogs,
              rGradeCount: rGradeCount,
              iGradeCount: iGradeCount,
              clearedBacklogs: 0,
              crtAttendance: 0,
              crtPerformance: 0,
              subjects: []
            }
          }
        });
      }
    }
  }

  console.log(`\n================ PREPARING BULK WRITES ================`);
  console.log(`Academic Bulk Operations: ${academicBulkOps.length}`);
  console.log(`Student Bulk Operations: ${studentBulkOps.length}`);

  const CHUNK_SIZE = 500;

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
  console.log('\n🎉 Successfully updated backlogs count from Excel!');
}

runUpdate().catch(err => {
  console.error('Fatal Error:', err);
  process.exit(1);
});
