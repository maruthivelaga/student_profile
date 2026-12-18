if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import dns from 'dns';
import XLSX from 'xlsx';

import Student from '../models/Student';
import Attendance from '../models/Attendance';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';
if (MONGO_URI.startsWith('mongodb+srv://')) {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

const excelFiles = [
  {
    yearLabel: '2nd Year (II B.Tech)',
    yearNum: 2,
    semester: 3,
    filePaths: [
      path.join(process.cwd(), '2nd Year Attendance-Analysis-Report(1).xls'),
      path.join(process.cwd(), '..', '2nd Year Attendance-Analysis-Report(1).xls'),
      path.join(__dirname, '../../../2nd Year Attendance-Analysis-Report(1).xls'),
      '/app/project_root/2nd Year Attendance-Analysis-Report(1).xls',
      path.join(process.cwd(), '2nd Year - Attendance-Analysis-Report.xls'),
      path.join(process.cwd(), '..', '2nd Year - Attendance-Analysis-Report.xls'),
      path.join(__dirname, '../../../2nd Year - Attendance-Analysis-Report.xls'),
      '/app/project_root/2nd Year - Attendance-Analysis-Report.xls',
      path.join(process.cwd(), 'II B.Tech attendance.xls'),
      path.join(process.cwd(), '..', 'II B.Tech attendance.xls'),
      path.join(__dirname, '../../../II B.Tech attendance.xls'),
    ]
  },
  {
    yearLabel: '3rd Year (III B.Tech)',
    yearNum: 3,
    semester: 5,
    filePaths: [
      path.join(process.cwd(), '3rd Year Attendance-Analysis-Report(1).xls'),
      path.join(process.cwd(), '..', '3rd Year Attendance-Analysis-Report(1).xls'),
      path.join(__dirname, '../../../3rd Year Attendance-Analysis-Report(1).xls'),
      '/app/project_root/3rd Year Attendance-Analysis-Report(1).xls',
      path.join(process.cwd(), '3rd Year - Attendance-Analysis-Report.xls'),
      path.join(process.cwd(), '..', '3rd Year - Attendance-Analysis-Report.xls'),
      path.join(__dirname, '../../../3rd Year - Attendance-Analysis-Report.xls'),
      '/app/project_root/3rd Year - Attendance-Analysis-Report.xls',
      path.join(process.cwd(), 'III B.Tech attendance.xls'),
      path.join(process.cwd(), '..', 'III B.Tech attendance.xls'),
      path.join(__dirname, '../../../III B.Tech attendance.xls'),
    ]
  },
  {
    yearLabel: '4th Year (IV B.Tech)',
    yearNum: 4,
    semester: 7,
    filePaths: [
      path.join(process.cwd(), '4th Year Attendance-Analysis-Report(1).xls'),
      path.join(process.cwd(), '..', '4th Year Attendance-Analysis-Report(1).xls'),
      path.join(__dirname, '../../../4th Year Attendance-Analysis-Report(1).xls'),
      '/app/project_root/4th Year Attendance-Analysis-Report(1).xls',
      path.join(process.cwd(), '4th Year - Attendance-Analysis-Report.xls'),
      path.join(process.cwd(), '..', '4th Year - Attendance-Analysis-Report.xls'),
      path.join(__dirname, '../../../4th Year - Attendance-Analysis-Report.xls'),
      '/app/project_root/4th Year - Attendance-Analysis-Report.xls',
      path.join(process.cwd(), 'IV B.Tech Attendance.xls'),
      path.join(process.cwd(), '..', 'IV B.Tech Attendance.xls'),
      path.join(__dirname, '../../../IV B.Tech Attendance.xls'),
    ]
  }
];

function findExistingFile(paths: string[]): string | null {
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export const updateAttendance = async (isDirectRun = true) => {
  try {
    console.log('==================================================');
    console.log('🚀 Starting Attendance & Subjects Update Script');
    console.log('==================================================');
    
    if (mongoose.connection.readyState !== 1) {
      console.log(`Connecting to MongoDB: ${MONGO_URI}...`);
      await mongoose.connect(MONGO_URI);
      console.log('✅ Connected to MongoDB successfully.\n');
    }

    console.log('Fetching all student records for fast local matching...');
    const allStudents = await Student.find({}, { _id: 1, rollNumber: 1 }).lean();
    const studentMapByRoll = new Map<string, any>();
    allStudents.forEach(s => {
      if (s.rollNumber) {
        studentMapByRoll.set(s.rollNumber.trim().toUpperCase(), s);
      }
    });
    console.log(`✅ Loaded ${studentMapByRoll.size} student records in memory.\n`);

    let totalAttendanceInserted = 0;
    let totalStudentsUpdated = 0;

    for (const yearConfig of excelFiles) {
      const filePath = findExistingFile(yearConfig.filePaths);
      if (!filePath) {
        console.warn(`⚠️ Could not find Excel file for ${yearConfig.yearLabel}. Skipping...`);
        continue;
      }

      console.log(`\n--------------------------------------------------`);
      console.log(`📁 Processing ${yearConfig.yearLabel} (Sem ${yearConfig.semester})`);
      console.log(`📄 File: ${filePath}`);

      const workbook = XLSX.readFile(filePath);
      console.log(`📊 Found ${workbook.SheetNames.length} sheets in workbook.`);

      let yearStudentCount = 0;
      let yearAttendanceCount = 0;

      const sheet = workbook.Sheets['Sheet1'] || workbook.Sheets[workbook.SheetNames[0]];
      const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      if (!data || data.length === 0) continue;

      const headerRowStr = String(data[0] ? data[0][0] : '').toUpperCase();
      const isVerticalReport = headerRowStr.includes('REGISTERNO') || headerRowStr.includes('S.NO') || filePath.includes('Attendance-Analysis-Report');

      if (isVerticalReport) {
        console.log(`ℹ️ Parsing vertical report structure...`);
        const studentAttendanceMap = new Map<string, Array<{ subjectCode: string; subjectName: string; attended: number; total: number }>>();
        let currentRoll: string | null = null;

        for (let r = 0; r < data.length; r++) {
          const row = data[r];
          if (!row || row.length === 0) continue;

          const potentialRoll = row[1] ? String(row[1]).trim().toUpperCase() : '';
          if (potentialRoll && potentialRoll.match(/^[0-9]{2}[0-9A-Z]+/i) && potentialRoll !== 'REGISTERNO') {
            currentRoll = potentialRoll;
            if (!studentAttendanceMap.has(currentRoll)) {
              studentAttendanceMap.set(currentRoll, []);
            }
          }

          if (currentRoll) {
            let subjCode = '';
            let subjName = '';
            let conducted = NaN;
            let attended = NaN;

            if (row[9] && String(row[9]).trim() !== '' && String(row[9]).trim().toUpperCase() !== 'SUBJ CODE') {
              subjCode = String(row[9]).trim().toUpperCase();
              subjName = String(row[10] || '').trim();
              conducted = Number(row[11]);
              attended = Number(row[12]);
            } else if (row[8] && String(row[8]).trim() !== '' && String(row[8]).trim().toUpperCase() !== 'SUBJ CODE') {
              subjCode = String(row[8]).trim().toUpperCase();
              subjName = String(row[9] || '').trim();
              conducted = Number(row[10]);
              attended = Number(row[11]);
            }

            if (subjCode && !isNaN(conducted) && conducted > 0 && !isNaN(attended)) {
              studentAttendanceMap.get(currentRoll)!.push({
                subjectCode: subjCode,
                subjectName: subjName || subjCode,
                attended,
                total: conducted,
              });
            }
          }
        }

        const matchedStudentIds: mongoose.Types.ObjectId[] = [];
        const allDocsToInsert: any[] = [];

        for (const [rollNumber, records] of studentAttendanceMap.entries()) {
          const student = studentMapByRoll.get(rollNumber);
          if (!student || records.length === 0) continue;

          matchedStudentIds.push(student._id);
          for (const r of records) {
            allDocsToInsert.push({
              studentId: student._id,
              semester: yearConfig.semester,
              subjectCode: r.subjectCode,
              subjectName: r.subjectName,
              attended: r.attended,
              total: r.total,
            });
          }
        }

        if (matchedStudentIds.length > 0) {
          console.log(`Deleting previous records for ${matchedStudentIds.length} students in Sem ${yearConfig.semester}...`);
          await Attendance.deleteMany({
            studentId: { $in: matchedStudentIds },
            semester: yearConfig.semester
          });

          console.log(`Bulk inserting ${allDocsToInsert.length} records...`);
          const chunkSize = 2500;
          for (let i = 0; i < allDocsToInsert.length; i += chunkSize) {
            const chunk = allDocsToInsert.slice(i, i + chunkSize);
            await Attendance.insertMany(chunk, { ordered: false });
          }

          yearStudentCount = matchedStudentIds.length;
          yearAttendanceCount = allDocsToInsert.length;
        }

      } else {
        console.log(`ℹ️ Parsing horizontal matrix structure...`);
        const matchedStudentIdsSet = new Set<string>();
        const studentDocsMap = new Map<string, any[]>();

        for (const sheetName of workbook.SheetNames) {
          const s = workbook.Sheets[sheetName];
          const sheetData: any[][] = XLSX.utils.sheet_to_json(s, { header: 1 });
          if (!sheetData || sheetData.length < 4) continue;

          const row0 = sheetData[0] || [];
          const row1 = sheetData[1] || [];
          const row2 = sheetData[2] || [];

          const subjectCols: Array<{ colIdx: number; name: string; code: string; conducted: number }> = [];
          for (let c = 3; c < row0.length; c++) {
            const name = String(row0[c] || '').trim();
            const code = String(row1[c] || '').trim();
            const hours = Number(row2[c]);

            if (name && !['TOTAL %', 'SL', 'REGD.NO', 'NAME'].includes(name.toUpperCase())) {
              const conducted = (!isNaN(hours) && hours > 0) ? hours : 10;
              subjectCols.push({
                colIdx: c,
                name,
                code: code || name,
                conducted
              });
            }
          }

          for (let r = 3; r < sheetData.length; r++) {
            const row = sheetData[r];
            if (!row || !row[1]) continue;

            const rollNumber = String(row[1] || '').trim().toUpperCase();
            if (!rollNumber || !rollNumber.match(/^[0-9]{2}[0-9A-Z]+/i)) continue;

            const student = studentMapByRoll.get(rollNumber);
            if (!student) continue;

            const newAttendanceRecords: any[] = [];
            for (const col of subjectCols) {
              const cellVal = row[col.colIdx];
              if (cellVal !== undefined && cellVal !== null && cellVal !== '' && cellVal !== '-') {
                const ratio = Number(cellVal);
                if (!isNaN(ratio)) {
                  const attended = Math.round(ratio * col.conducted);
                  const total = col.conducted;

                  newAttendanceRecords.push({
                    studentId: student._id,
                    semester: yearConfig.semester,
                    subjectCode: col.code.toUpperCase(),
                    subjectName: col.name,
                    attended,
                    total,
                  });
                }
              }
            }

            if (newAttendanceRecords.length > 0) {
              matchedStudentIdsSet.add(String(student._id));
              if (!studentDocsMap.has(String(student._id))) {
                studentDocsMap.set(String(student._id), []);
              }
              studentDocsMap.get(String(student._id))!.push(...newAttendanceRecords);
            }
          }
        }

        const matchedStudentIds = Array.from(matchedStudentIdsSet).map(id => new mongoose.Types.ObjectId(id));
        const allDocsToInsert: any[] = [];
        studentDocsMap.forEach(docs => allDocsToInsert.push(...docs));

        if (matchedStudentIds.length > 0) {
          console.log(`Deleting previous records for ${matchedStudentIds.length} students in Sem ${yearConfig.semester}...`);
          await Attendance.deleteMany({
            studentId: { $in: matchedStudentIds },
            semester: yearConfig.semester
          });

          console.log(`Bulk inserting ${allDocsToInsert.length} records...`);
          const chunkSize = 2500;
          for (let i = 0; i < allDocsToInsert.length; i += chunkSize) {
            const chunk = allDocsToInsert.slice(i, i + chunkSize);
            await Attendance.insertMany(chunk, { ordered: false });
          }

          yearStudentCount = matchedStudentIds.length;
          yearAttendanceCount = allDocsToInsert.length;
        }
      }

      console.log(`✅ ${yearConfig.yearLabel} Finished: ${yearStudentCount} Students Updated, ${yearAttendanceCount} Attendance Records Inserted.`);
      totalStudentsUpdated += yearStudentCount;
      totalAttendanceInserted += yearAttendanceCount;
    }

    console.log('\n==================================================');
    console.log(`🎉 SUCCESS: Update Completed!`);
    console.log(`👥 Total Students Updated: ${totalStudentsUpdated}`);
    console.log(`📚 Total Attendance Records Inserted: ${totalAttendanceInserted}`);
    console.log('==================================================');

    if (isDirectRun) {
      process.exit(0);
    }
    return { totalStudentsUpdated, totalAttendanceInserted };
  } catch (error: any) {
    console.error('❌ Error updating attendance:', error.message);
    if (isDirectRun) {
      process.exit(1);
    }
    throw error;
  }
};

if (require.main === module) {
  void updateAttendance(true);
}

export default updateAttendance;
