if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import XLSX from 'xlsx';

import Student from '../models/Student';
import Attendance from '../models/Attendance';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';

interface FileConfig {
  label: string;
  semester: number;
  hasSubjectDetails: boolean;
  candidatePaths: string[];
}

const thirdYearPastFiles: FileConfig[] = [
  {
    label: '3rd Year 1st Sem (Semester 1)',
    semester: 1,
    hasSubjectDetails: true,
    candidatePaths: [
      'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 1st sem .xls',
      'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 1st sem.xls',
      path.join(process.cwd(), '3rd years 1st sem .xls'),
      path.join(process.cwd(), '3rd years 1st sem.xls'),
      path.join(process.cwd(), '..', '3rd years 1st sem .xls'),
      path.join(__dirname, '../../../3rd years 1st sem .xls'),
    ]
  },
  {
    label: '3rd Year 2nd Sem (Semester 2)',
    semester: 2,
    hasSubjectDetails: true,
    candidatePaths: [
      'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 2nd sem .xls',
      'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 2nd sem.xls',
      path.join(process.cwd(), '3rd years 2nd sem .xls'),
      path.join(process.cwd(), '3rd years 2nd sem.xls'),
      path.join(process.cwd(), '..', '3rd years 2nd sem .xls'),
      path.join(__dirname, '../../../3rd years 2nd sem .xls'),
    ]
  },
  {
    label: '3rd Year 3rd Sem (Semester 3)',
    semester: 3,
    hasSubjectDetails: true,
    candidatePaths: [
      'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 3rd sem .xls',
      'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 3rd sem.xls',
      path.join(process.cwd(), '3rd years 3rd sem .xls'),
      path.join(process.cwd(), '3rd years 3rd sem.xls'),
      path.join(process.cwd(), '..', '3rd years 3rd sem .xls'),
      path.join(__dirname, '../../../3rd years 3rd sem .xls'),
    ]
  },
  {
    label: '3rd Year 4th Sem (Semester 4)',
    semester: 4,
    hasSubjectDetails: false, // Summary file with total percentage
    candidatePaths: [
      'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 4th sem.xls',
      'c:\\Users\\banda\\Desktop\\student_profile\\3rd years 4th sem .xls',
      path.join(process.cwd(), '3rd years 4th sem.xls'),
      path.join(process.cwd(), '3rd years 4th sem .xls'),
      path.join(process.cwd(), '..', '3rd years 4th sem.xls'),
      path.join(__dirname, '../../../3rd years 4th sem.xls'),
    ]
  }
];

function findFile(paths: string[]): string | null {
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const import3rdYearPastAttendance = async () => {
  try {
    console.log('==================================================');
    console.log('🚀 Starting 3rd Year Past Semesters Attendance Update Script');
    console.log('==================================================');
    console.log(`Connecting to MongoDB: ${MONGO_URI}...`);

    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB successfully.\n');

    console.log('Fetching all student records for fast local matching...');
    const allStudents = await Student.find({}, { _id: 1, rollNumber: 1 }).lean();
    const studentMapByRoll = new Map<string, any>();
    allStudents.forEach(s => {
      if (s.rollNumber) {
        studentMapByRoll.set(s.rollNumber.trim().toUpperCase(), s);
      }
    });
    console.log(`✅ Loaded ${studentMapByRoll.size} student records in memory.\n`);

    let totalStudentsUpdatedOverall = 0;
    let totalRecordsInsertedOverall = 0;

    for (const config of thirdYearPastFiles) {
      const filePath = findFile(config.candidatePaths);
      if (!filePath) {
        console.warn(`⚠️ Could not find Excel file for ${config.label}. Skipping for now...`);
        continue;
      }

      console.log(`\n--------------------------------------------------`);
      console.log(`📁 Processing ${config.label} [Semester ${config.semester}]`);
      console.log(`📄 Path: ${filePath}`);

      const workbook = XLSX.readFile(filePath);
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      if (!data || data.length === 0) continue;

      const studentAttendanceMap = new Map<string, Array<{ subjectCode: string; subjectName: string; attended: number; total: number }>>();

      if (config.hasSubjectDetails) {
        // Detailed file: Header at Row 6
        // Header: ["S.No","Registerno","Name","Course","Branch","Year","Section","Count","Subj Code","Subj Name","Conducted","Attended","Perc"]
        for (let r = 7; r < data.length; r++) {
          const row = data[r];
          if (!row || !row[1]) continue;

          const rollNumber = String(row[1]).trim().toUpperCase();
          if (!rollNumber || !rollNumber.match(/^[0-9]{2}[0-9A-Z]+/i)) continue;

          const subjectCode = String(row[8] || '').trim().toUpperCase();
          const subjectName = String(row[9] || '').trim();
          const conducted = Number(row[10]);
          const attended = Number(row[11]);

          if (!subjectCode || isNaN(conducted) || conducted <= 0 || isNaN(attended)) continue;

          if (!studentAttendanceMap.has(rollNumber)) {
            studentAttendanceMap.set(rollNumber, []);
          }

          studentAttendanceMap.get(rollNumber)!.push({
            subjectCode,
            subjectName: subjectName || subjectCode,
            attended,
            total: conducted
          });
        }
      } else {
        // Summary file: Header at Row 5
        // Header: ["SL.No","Registerno","Name","Section","Counseller Name","Father Phoneno","Percentage"]
        for (let r = 6; r < data.length; r++) {
          const row = data[r];
          if (!row || !row[1]) continue;

          const rollNumber = String(row[1]).trim().toUpperCase();
          if (!rollNumber || !rollNumber.match(/^[0-9]{2}[0-9A-Z]+/i)) continue;

          const pct = Number(row[6]);
          if (isNaN(pct)) continue;

          if (!studentAttendanceMap.has(rollNumber)) {
            studentAttendanceMap.set(rollNumber, []);
          }

          studentAttendanceMap.get(rollNumber)!.push({
            subjectCode: 'OVERALL',
            subjectName: 'Semester 4 Overall Attendance',
            attended: Math.round(pct),
            total: 100
          });
        }
      }

      console.log(`📊 Found ${studentAttendanceMap.size} unique student attendance entries in ${config.label}.`);

      const matchedStudentIdsSet = new Set<string>();
      const docsToInsert: any[] = [];

      for (const [rollNumber, subjectRecords] of studentAttendanceMap.entries()) {
        const student = studentMapByRoll.get(rollNumber);
        if (!student) continue;

        matchedStudentIdsSet.add(student._id.toString());

        for (const rec of subjectRecords) {
          docsToInsert.push({
            studentId: student._id,
            semester: config.semester,
            subjectCode: rec.subjectCode,
            subjectName: rec.subjectName,
            attended: rec.attended,
            total: rec.total,
          });
        }
      }

      const matchedStudentIds = Array.from(matchedStudentIdsSet).map(id => new mongoose.Types.ObjectId(id));

      if (matchedStudentIds.length > 0) {
        // Bulk delete existing semester attendance for matched students
        await Attendance.deleteMany({
          studentId: { $in: matchedStudentIds },
          semester: config.semester
        });

        // Bulk insert in chunks of 2000
        const chunkSize = 2000;
        for (let i = 0; i < docsToInsert.length; i += chunkSize) {
          const chunk = docsToInsert.slice(i, i + chunkSize);
          await Attendance.insertMany(chunk, { ordered: false });
        }
      }

      console.log(`✅ ${config.label} Finished: Matched ${matchedStudentIds.length} Students, Inserted ${docsToInsert.length} Attendance Records.`);
      totalStudentsUpdatedOverall += matchedStudentIds.length;
      totalRecordsInsertedOverall += docsToInsert.length;
    }

    console.log('\n==================================================');
    console.log(`🎉 SUCCESS: 3rd Year Past Attendance Update Completed!`);
    console.log(`👥 Total Matched Students Updated: ${totalStudentsUpdatedOverall}`);
    console.log(`📚 Total Attendance Records Inserted: ${totalRecordsInsertedOverall}`);
    console.log('==================================================');

    process.exit(0);
  } catch (error: any) {
    console.error('❌ Error updating 3rd year past attendance:', error.message);
    process.exit(1);
  }
};

void import3rdYearPastAttendance();
