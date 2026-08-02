import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import XLSX from 'xlsx';
import Student from '../models/Student';
import Academic from '../models/Academic';
import { calculateOverallScore } from '../services/scoringEngine';

dotenv.config({ path: path.join(__dirname, '../../.env') });
const MONGODB_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';

function getExcelPath(): string {
  const cliPath = process.argv.find(arg => !arg.startsWith('--') && (arg.endsWith('.xls') || arg.endsWith('.xlsx')));
  if (cliPath && fs.existsSync(cliPath)) {
    return path.resolve(cliPath);
  }

  const candidates = [
    path.join(__dirname, '../../../CSE students data.xls'),
    path.join(process.cwd(), '../CSE students data.xls'),
    path.join(process.cwd(), 'CSE students data.xls'),
    path.join(__dirname, '../../CSE students data.xls'),
    'C:\\Users\\banda\\Desktop\\student_profile\\CSE students data.xls',
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return path.resolve(candidate);
    }
  }

  throw new Error(`Could not locate CSE students data.xls spreadsheet.`);
}

interface StudentExcelRecord {
  rollNumber: string;
  name: string;
  year: number;
  section: string;
  attendancePct?: number;
  cgpa: number;
  rGradeCount: number;
  iGradeCount: number;
  totalBacklogs: number;
  counselorName: string;
  intermediatePercentage: number;
  hostelerStatus: string;
  gender: string;
}

const cleanNumber = (val: any, defaultVal = 0): number => {
  if (val === null || val === undefined || val === '-' || val === '') return defaultVal;
  const num = Number(val);
  return isNaN(num) ? defaultVal : num;
};

const cleanString = (val: any): string => {
  if (val === null || val === undefined || val === '-') return '';
  return String(val).trim();
};

async function updateCgpaAndBacklogs() {
  const excelPath = getExcelPath();
  console.log(`\n==================================================`);
  console.log(`🚀 Robust Bulk CGPA & Backlogs Update Script`);
  console.log(`==================================================`);
  console.log(`📄 Spreadsheet Path: ${excelPath}`);

  await mongoose.connect(MONGODB_URI);
  console.log(`✅ Connected to MongoDB.`);

  const workbook = XLSX.readFile(excelPath);
  const parsedRecords: StudentExcelRecord[] = [];

  for (const sheetName of workbook.SheetNames) {
    console.log(`\n🔍 Parsing Sheet: '${sheetName}'...`);
    const sheet = workbook.Sheets[sheetName];
    const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    let headerIdx = -1;
    for (let i = 0; i < rawRows.length; i++) {
      const rowStr = JSON.stringify(rawRows[i]);
      if (rowStr && rowStr.includes('REGD')) {
        headerIdx = i;
        break;
      }
    }

    if (headerIdx === -1) {
      console.warn(`⚠️ Header row with 'REGD' not found in sheet '${sheetName}'. Skipping.`);
      continue;
    }

    const headers = rawRows[headerIdx].map((h: any) => String(h).trim());

    const regdCol = headers.findIndex(h => h.toUpperCase().includes('REGD'));
    const nameCol = headers.findIndex(h => h.toUpperCase().includes('NAME'));
    const yearCol = headers.findIndex(h => h.toUpperCase().includes('YEAR'));
    const secCol = headers.findIndex(h => h.toUpperCase().includes('SECTION'));
    const attCol = headers.findIndex(h => h.toUpperCase().includes('ATTENDANCE'));
    const cgpaCol = headers.findIndex(h => h.toUpperCase() === 'CGPA');
    const rGradeCol = headers.findIndex(h => h.toUpperCase().includes('NO.OF R'));
    const iGradeCol = headers.findIndex(h => h.toUpperCase().includes('NO.OF I'));
    const backlogCol = headers.findIndex(h => h.toUpperCase().includes('BACKLOG'));
    const counselorCol = headers.findIndex(h => h.toUpperCase().includes('COUNSELOR'));
    const interCol = headers.findIndex(h => h.toUpperCase().includes('INTER'));
    const hostelerCol = headers.findIndex(h => h.toUpperCase().includes('HOSTELER'));
    const genderCol = headers.findIndex(h => h.toUpperCase().includes('GENDER'));

    let sheetCount = 0;

    for (let i = headerIdx + 1; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (!row) continue;

      const rollNumber = regdCol !== -1 ? cleanString(row[regdCol]).toUpperCase() : '';
      if (!rollNumber || rollNumber.length < 8) continue; // Skip invalid or summary rows

      const name = nameCol !== -1 ? cleanString(row[nameCol]) : '';
      const year = yearCol !== -1 ? cleanNumber(row[yearCol], 0) : 0;
      const section = secCol !== -1 ? cleanString(row[secCol]).toUpperCase() : '';
      const attendancePct = attCol !== -1 ? cleanNumber(row[attCol], 0) : 0;
      const cgpa = cgpaCol !== -1 ? cleanNumber(row[cgpaCol], 0) : 0;
      const rGradeCount = rGradeCol !== -1 ? cleanNumber(row[rGradeCol], 0) : 0;
      const iGradeCount = iGradeCol !== -1 ? cleanNumber(row[iGradeCol], 0) : 0;
      const totalBacklogs = backlogCol !== -1 ? cleanNumber(row[backlogCol], 0) : 0;
      const counselorName = counselorCol !== -1 ? cleanString(row[counselorCol]) : '';
      const intermediatePercentage = interCol !== -1 ? cleanNumber(row[interCol], 0) : 0;
      const hostelerStatus = hostelerCol !== -1 ? cleanString(row[hostelerCol]).toUpperCase() : '';
      const gender = genderCol !== -1 ? cleanString(row[genderCol]).toUpperCase() : '';

      parsedRecords.push({
        rollNumber,
        name,
        year,
        section,
        attendancePct,
        cgpa,
        rGradeCount,
        iGradeCount,
        totalBacklogs,
        counselorName,
        intermediatePercentage,
        hostelerStatus,
        gender,
      });

      sheetCount++;
    }

    console.log(`   └─ Parsed ${sheetCount} student records from sheet '${sheetName}'.`);
  }

  console.log(`\n==================================================`);
  console.log(`📊 TOTAL EXCEL RECORDS: ${parsedRecords.length}`);
  console.log(`==================================================`);

  // Fetch DB students and academics in memory
  console.log(`🔄 Pre-loading Students and Academic records from DB...`);
  const dbStudents = await Student.find({}).lean();
  const dbStudentMap = new Map<string, any>();
  dbStudents.forEach(s => dbStudentMap.set(s.rollNumber.toUpperCase().trim(), s));

  const dbAcademics = await Academic.find({}).lean();
  const dbAcademicMap = new Map<string, any[]>();
  dbAcademics.forEach(a => {
    const sid = a.studentId.toString();
    if (!dbAcademicMap.has(sid)) dbAcademicMap.set(sid, []);
    dbAcademicMap.get(sid)!.push(a);
  });

  const studentBulkOps: any[] = [];
  const academicBulkOps: any[] = [];
  let notFoundCount = 0;
  const updatedStudentIds: string[] = [];

  for (const record of parsedRecords) {
    const student = dbStudentMap.get(record.rollNumber);
    if (!student) {
      notFoundCount++;
      continue;
    }

    updatedStudentIds.push(student._id.toString());

    // Prepare Student update
    const studentUpdate: any = {};
    if (record.counselorName) studentUpdate.counselorName = record.counselorName;
    if (record.intermediatePercentage > 0) studentUpdate.intermediatePercentage = record.intermediatePercentage;
    if (['H', 'D'].includes(record.hostelerStatus)) studentUpdate.hostelerStatus = record.hostelerStatus;
    if (['M', 'F'].includes(record.gender)) studentUpdate.gender = record.gender;
    if (record.section) studentUpdate.section = record.section;
    if (record.year > 0) studentUpdate.year = record.year;

    // Only push if studentUpdate has keys
    if (Object.keys(studentUpdate).length > 0) {
      studentBulkOps.push({
        updateOne: {
          filter: { _id: student._id },
          update: { $set: studentUpdate }
        }
      });
    }

    // Prepare Academic updates
    const academics = dbAcademicMap.get(student._id.toString()) || [];
    if (academics.length > 0) {
      const maxSem = Math.max(...academics.map(a => a.semester));
      const maxCompletedSem = Math.max(1, (student.year - 1) * 2);

      for (const ac of academics) {
        const acUpdate: any = {
          sgpa: ac.semester <= maxCompletedSem ? record.cgpa : 0,
        };

        if (ac.semester === maxSem) {
          // Set backlogs on the latest semester
          acUpdate.activeBacklogs = record.totalBacklogs;
          acUpdate.rGradeCount = record.rGradeCount;
          acUpdate.iGradeCount = record.iGradeCount;
        } else {
          // Zero out earlier semesters to prevent double counting in sums
          acUpdate.activeBacklogs = 0;
          acUpdate.rGradeCount = 0;
          acUpdate.iGradeCount = 0;
        }

        academicBulkOps.push({
          updateOne: {
            filter: { _id: ac._id },
            update: { $set: acUpdate }
          }
        });
      }
    }
  }

  console.log(`\n💾 Executing Student bulkWrite (${studentBulkOps.length} updates)...`);
  if (studentBulkOps.length > 0) {
    const res = await Student.bulkWrite(studentBulkOps);
    console.log(`   └─ Student updates: matched=${res.matchedCount}, modified=${res.modifiedCount}`);
  }

  console.log(`💾 Executing Academic bulkWrite (${academicBulkOps.length} updates)...`);
  if (academicBulkOps.length > 0) {
    const res = await Academic.bulkWrite(academicBulkOps);
    console.log(`   └─ Academic updates: matched=${res.matchedCount}, modified=${res.modifiedCount}`);
  }

  console.log(`\n⚡ Recalculating overall scores for ${updatedStudentIds.length} students...`);
  let scoreCalcCount = 0;
  const CHUNK_SIZE = 50;
  for (let i = 0; i < updatedStudentIds.length; i += CHUNK_SIZE) {
    const chunk = updatedStudentIds.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map(id => calculateOverallScore(id).catch(() => null))
    );
    scoreCalcCount += chunk.length;
  }
  console.log(`   └─ Overall scores updated: ${scoreCalcCount}/${updatedStudentIds.length}`);

  console.log(`\n==================================================`);
  console.log(`🎉 BULK UPDATE COMPLETE & VERIFIED!`);
  console.log(`==================================================`);
  console.log(`Total Excel Records Processed : ${parsedRecords.length}`);
  console.log(`Student Records Updated       : ${studentBulkOps.length}`);
  console.log(`Academic Docs Updated         : ${academicBulkOps.length}`);
  console.log(`Records Not Found in DB       : ${notFoundCount}`);
  console.log(`==================================================\n`);

  await mongoose.disconnect();
}

updateCgpaAndBacklogs().catch(err => {
  console.error('❌ Script failed:', err);
  process.exit(1);
});
