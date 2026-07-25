import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import XLSX from 'xlsx';

import Student from '../models/Student';
import Attendance from '../models/Attendance';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';

const excelFiles = [
  {
    yearLabel: '2nd Year (II B.Tech)',
    yearNum: 2,
    semester: 3,
    filePaths: [
      'c:\\Users\\banda\\Desktop\\student_profile\\II B.Tech attendance.xls',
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
      'c:\\Users\\banda\\Desktop\\student_profile\\III B.Tech attendance.xls',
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
      'c:\\Users\\banda\\Desktop\\student_profile\\IV B.Tech Attendance.xls',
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

const updateAttendance = async () => {
  try {
    console.log('==================================================');
    console.log('🚀 Starting Attendance & Subjects Update Script');
    console.log('==================================================');
    console.log(`Connecting to MongoDB: ${MONGO_URI}...`);
    
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB successfully.\n');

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

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
        if (!data || data.length < 4) continue;

        const row0 = data[0] || [];
        const row1 = data[1] || [];
        const row2 = data[2] || [];

        // Identify subject columns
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

        // Process student rows
        for (let r = 3; r < data.length; r++) {
          const row = data[r];
          if (!row || !row[1]) continue;

          const rollNumber = String(row[1] || '').trim().toUpperCase();
          if (!rollNumber || !rollNumber.match(/^[0-9]{2}[0-9A-Z]+/i)) continue;

          // Find student in DB
          const student = await Student.findOne({
            rollNumber: { $regex: new RegExp(`^${rollNumber}$`, 'i') }
          });

          if (!student) {
            continue;
          }

          // Build attendance records for this student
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
            // Remove previous attendance for this student for this semester
            await Attendance.deleteMany({
              studentId: student._id,
              semester: yearConfig.semester
            });

            // Insert new attendance records
            await Attendance.insertMany(newAttendanceRecords);
            yearStudentCount++;
            yearAttendanceCount += newAttendanceRecords.length;
          }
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

    process.exit(0);
  } catch (error: any) {
    console.error('❌ Error updating attendance:', error.message);
    process.exit(1);
  }
};

void updateAttendance();
