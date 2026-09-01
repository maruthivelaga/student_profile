import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import Student from '../models/Student';
import Academic from '../models/Academic';
import { calculateOverallScore } from '../services/scoringEngine';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const XLSX = require(path.join(__dirname, '../../../frontend/node_modules/xlsx'));
const excelPath = path.join(__dirname, '../../../CRT Performance & Attendance 2023-27.xlsx');

async function updateCrtData() {
  console.log('=======================================================');
  console.log('  STARTING FAST 4TH YEAR CRT DATA IMPORT & UPDATE');
  console.log('=======================================================\n');

  const connString = process.env.MONGO_URI || 'mongodb://localhost:27017/edupulse';
  await mongoose.connect(connString);
  console.log('Connected to MongoDB successfully.\n');

  const wb = XLSX.readFile(excelPath);

  // 1. Parse Attendance Sheet
  const attWs = wb.Sheets['Attendance'];
  if (!attWs) throw new Error('Sheet "Attendance" not found in Excel file.');
  const attRows: any[][] = XLSX.utils.sheet_to_json(attWs, { header: 1 });

  let attHeaderIdx = -1;
  for (let i = 0; i < Math.min(10, attRows.length); i++) {
    if (attRows[i] && attRows[i].some((c: any) => String(c).toLowerCase().includes('roll number'))) {
      attHeaderIdx = i;
      break;
    }
  }

  const attMap = new Map<string, number>();
  for (let i = attHeaderIdx + 1; i < attRows.length; i++) {
    const r = attRows[i];
    if (r && r[1]) {
      const rollNumber = String(r[1]).trim().toUpperCase();
      const crtAttPct = r[4] !== undefined && r[4] !== null ? Number(r[4]) : null;
      if (crtAttPct !== null && !isNaN(crtAttPct)) {
        attMap.set(rollNumber, Math.min(100, Math.max(0, Math.round(crtAttPct))));
      }
    }
  }
  console.log(`Parsed CRT Attendance for ${attMap.size} students from "Attendance" sheet.`);

  // 2. Parse Assessments Sheet
  const assWs = wb.Sheets['Assessments'];
  if (!assWs) throw new Error('Sheet "Assessments" not found in Excel file.');
  const assRows: any[][] = XLSX.utils.sheet_to_json(assWs, { header: 1 });

  let assHeaderIdx = -1;
  for (let i = 0; i < Math.min(10, assRows.length); i++) {
    if (assRows[i] && assRows[i].some((c: any) => String(c).toLowerCase().includes('registerno') || String(c).toLowerCase().includes('roll'))) {
      assHeaderIdx = i;
      break;
    }
  }

  const perfMap = new Map<string, { avgPerf: number; testsCount: number }>();
  for (let i = assHeaderIdx + 2; i < assRows.length; i++) {
    const r = assRows[i];
    if (r && r[1]) {
      const rollNumber = String(r[1]).trim().toUpperCase();
      const scores: number[] = [];
      for (let c = 5; c < r.length; c++) {
        const val = r[c];
        if (typeof val === 'number' && !isNaN(val)) {
          scores.push(val);
        }
      }
      if (scores.length > 0) {
        const avg = Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1));
        perfMap.set(rollNumber, { avgPerf: Math.min(100, Math.max(0, avg)), testsCount: scores.length });
      }
    }
  }
  console.log(`Parsed CRT Performance for ${perfMap.size} students from "Assessments" sheet.\n`);

  // 3. Find 4th Year Students in MongoDB
  const year4Students = await Student.find({ year: 4 }).lean();
  console.log(`Found ${year4Students.length} 4th Year (Year 4) students in MongoDB database.`);

  let updatedCount = 0;
  let missingCount = 0;
  let totalAttSum = 0;
  let totalPerfSum = 0;

  const bulkOps: any[] = [];
  const updatedStudentIds: string[] = [];

  for (const student of year4Students) {
    const roll = student.rollNumber.trim().toUpperCase();
    const crtAtt = attMap.get(roll);
    const crtPerfObj = perfMap.get(roll);
    const crtPerf = crtPerfObj ? crtPerfObj.avgPerf : null;

    if (crtAtt === undefined && crtPerf === null) {
      missingCount++;
      continue;
    }

    const finalCrtAtt = crtAtt !== undefined ? crtAtt : 75;
    const finalCrtPerf = crtPerf !== null ? crtPerf : 70;

    totalAttSum += finalCrtAtt;
    totalPerfSum += finalCrtPerf;

    bulkOps.push({
      updateMany: {
        filter: { studentId: student._id, semester: { $in: [5, 6] } },
        update: { $set: { crtAttendance: finalCrtAtt, crtPerformance: finalCrtPerf } },
      },
    });

    updatedStudentIds.push(student._id.toString());
    updatedCount++;
  }

  if (bulkOps.length > 0) {
    console.log(`Executing bulk update for ${bulkOps.length} student academic records...`);
    await Academic.bulkWrite(bulkOps);
    console.log('Bulk academic update finished.');
  }

  console.log(`Recalculating overall scores for ${updatedStudentIds.length} students in parallel batches...`);
  const batchSize = 50;
  for (let i = 0; i < updatedStudentIds.length; i += batchSize) {
    const batch = updatedStudentIds.slice(i, i + batchSize);
    await Promise.all(batch.map(id => calculateOverallScore(id).catch(() => {})));
  }
  console.log('Overall scores recalculation finished.');

  console.log(`\n=======================================================`);
  console.log(`  UPDATE SUMMARY`);
  console.log(`=======================================================`);
  console.log(`Total 4th Year Students Processed: ${year4Students.length}`);
  console.log(`Successfully Updated Records: ${updatedCount}`);
  console.log(`Students Not Found in Excel: ${missingCount}`);
  if (updatedCount > 0) {
    console.log(`Average 4th Year CRT Attendance: ${(totalAttSum / updatedCount).toFixed(1)}%`);
    console.log(`Average 4th Year CRT Performance: ${(totalPerfSum / updatedCount).toFixed(1)} / 100`);
  }
  console.log(`=======================================================\n`);

  await mongoose.disconnect();
  console.log('MongoDB connection closed.');
}

updateCrtData().catch(err => {
  console.error('Error running CRT update script:', err);
  process.exit(1);
});
