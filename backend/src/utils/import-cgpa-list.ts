if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import path from 'path';
import xlsx from 'xlsx';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

const backendPath = path.join(__dirname, '../../');
dotenv.config({ path: path.join(backendPath, '.env') });

import Student from '../models/Student';
import Academic from '../models/Academic';
import { calculateOverallScore, clearAllScoreCache } from '../services/scoringEngine';

function parseNum(val: any): number {
  if (val === null || val === undefined || val === '' || val === '-' || val === 'RA' || val === 'AB') return 0;
  const num = Number(val);
  return isNaN(num) ? 0 : num;
}

export async function importCgpaList() {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/student_profile';
  console.log('Connecting to MongoDB database at:', mongoUri);

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(mongoUri);
  }

  clearAllScoreCache();

  // Excel path can be overridden by CGPA_EXCEL_PATH env var
  const excelPath = process.env.CGPA_EXCEL_PATH || path.join(__dirname, '../../../CGPA List.xlsx');
  console.log('Loading CGPA Excel file from:', excelPath);

  const workbook = xlsx.readFile(excelPath);

  const sheetsToProcess = [
    { name: 'II', year: 2, sems: [{ col: 5, sem: 1 }, { col: 6, sem: 2 }], totalCol: 7, maxCompletedSem: 2 },
    { name: 'III', year: 3, sems: [{ col: 5, sem: 1 }, { col: 6, sem: 2 }, { col: 7, sem: 3 }, { col: 8, sem: 4 }], totalCol: 9, maxCompletedSem: 4 },
    { name: 'IV', year: 4, sems: [{ col: 5, sem: 1 }, { col: 6, sem: 2 }, { col: 7, sem: 3 }, { col: 8, sem: 4 }, { col: 9, sem: 5 }, { col: 10, sem: 6 }], totalCol: 11, maxCompletedSem: 6 }
  ];

  let totalStudentsProcessed = 0;

  for (const config of sheetsToProcess) {
    console.log(`\nProcessing Sheet: ${config.name} (Year ${config.year})...`);
    const sheet = workbook.Sheets[config.name];
    if (!sheet) {
      console.warn(`⚠️ Sheet "${config.name}" not found in Excel file! Skipping...`);
      continue;
    }

    const data = xlsx.utils.sheet_to_json<any[]>(sheet, { header: 1 });
    let sheetUpdated = 0;

    const studentBulk: any[] = [];
    const academicBulk: any[] = [];

    const allStudentsInDb = await Student.find({}).lean();
    const studentMap = new Map<string, any>();
    allStudentsInDb.forEach(s => studentMap.set(String(s.rollNumber).toUpperCase(), s));

    const allAcademicsInDb = await Academic.find({}).lean();
    const academicMap = new Map<string, any>();
    allAcademicsInDb.forEach(a => academicMap.set(`${a.studentId.toString()}_${a.semester}`, a));

    for (let r = 4; r < data.length; r++) {
      const row = data[r];
      if (!row || !row[1]) continue;

      const rollNumber = String(row[1]).trim().toUpperCase();
      const student = studentMap.get(rollNumber);
      if (!student) continue;

      const overallCgpa = parseNum(row[config.totalCol]);

      if (overallCgpa > 0) {
        studentBulk.push({
          updateOne: {
            filter: { _id: student._id },
            update: { $set: { cgpa: overallCgpa } }
          }
        });
      }

      for (const semItem of config.sems) {
        const sgpaVal = parseNum(row[semItem.col]);
        const key = `${student._id.toString()}_${semItem.sem}`;
        const existing = academicMap.get(key);

        if (existing) {
          academicBulk.push({
            updateOne: {
              filter: { _id: existing._id },
              update: { $set: { sgpa: sgpaVal } }
            }
          });
        } else {
          academicBulk.push({
            insertOne: {
              document: {
                studentId: student._id,
                semester: semItem.sem,
                sgpa: sgpaVal,
                activeBacklogs: 0,
                clearedBacklogs: 0,
                rGradeCount: 0,
                iGradeCount: 0,
                subjects: []
              }
            }
          });
        }
      }

      // Zero out SGPAs for uncompleted semesters > maxCompletedSem
      for (let uncompletedSem = config.maxCompletedSem + 1; uncompletedSem <= 8; uncompletedSem++) {
        const key = `${student._id.toString()}_${uncompletedSem}`;
        const existingUncompleted = academicMap.get(key);
        if (existingUncompleted && existingUncompleted.sgpa > 0) {
          academicBulk.push({
            updateOne: {
              filter: { _id: existingUncompleted._id },
              update: { $set: { sgpa: 0 } }
            }
          });
        }
      }

      sheetUpdated++;
      totalStudentsProcessed++;
    }

    if (studentBulk.length > 0) {
      console.log(`Executing student bulkWrite (${studentBulk.length} ops)...`);
      await Student.bulkWrite(studentBulk);
    }
    if (academicBulk.length > 0) {
      console.log(`Executing academic bulkWrite (${academicBulk.length} ops)...`);
      await Academic.bulkWrite(academicBulk);
    }

    console.log(`Finished Sheet ${config.name}: ${sheetUpdated} students processed.`);
  }

  console.log(`\n🎉 IMPORT COMPLETED! Total Students Processed: ${totalStudentsProcessed}`);
  
  console.log('\nRecalculating student score summaries in parallel batches...');
  const allStudents = await Student.find({}).select('_id').lean();

  const BATCH_SIZE = 50;
  const scoreBulkOps: any[] = [];

  for (let i = 0; i < allStudents.length; i += BATCH_SIZE) {
    const batch = allStudents.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(s => calculateOverallScore(s._id.toString()))
    );

    results.forEach((res, idx) => {
      const s = batch[idx];
      scoreBulkOps.push({
        updateOne: {
          filter: { _id: s._id },
          update: {
            $set: {
              overallScore: res.overallScore,
              yearScores: res.yearScores
            }
          }
        }
      });
    });
  }

  if (scoreBulkOps.length > 0) {
    console.log(`Saving ${scoreBulkOps.length} recalculated student score documents to database...`);
    await Student.bulkWrite(scoreBulkOps);
    console.log('🎉 All student profile scores recalculated and saved successfully!');
  }

  await mongoose.disconnect();
  console.log('Database connection closed.');
}

if (require.main === module) {
  importCgpaList().catch(err => {
    console.error('Fatal Import Error:', err);
    process.exit(1);
  });
}
