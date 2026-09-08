import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import Student from '../models/Student';
import Academic from '../models/Academic';
import Attendance from '../models/Attendance';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const connString = process.env.MONGO_URI || 'mongodb://localhost:27017/edupulse';

async function run() {
  await mongoose.connect(connString);
  console.log('Connected to MongoDB successfully.\n');

  const students = await Student.find({}).lean();
  const academics = await Academic.find({}).lean();
  const attendances = await Attendance.find({}).lean();

  console.log(`Total Students in DB: ${students.length}`);
  console.log(`Total Academic Records in DB: ${academics.length}`);
  console.log(`Total Attendance Records in DB: ${attendances.length}\n`);

  // Map student ObjectId -> Student
  const studentMap = new Map<string, any>();
  students.forEach(s => studentMap.set(s._id.toString(), s));

  // Years to analyze
  const yearFilters = [
    { name: '1st Year', yearNum: 1 },
    { name: '2nd Year', yearNum: 2 },
    { name: '3rd Year', yearNum: 3 },
    { name: '4th Year (Final Year)', yearNum: 4 },
    { name: 'All Years (Overall)', yearNum: null },
  ];

  for (const yf of yearFilters) {
    console.log(`=======================================================`);
    console.log(`  CALCULATING EXACT REAL METRICS FOR: ${yf.name}`);
    console.log(`=======================================================`);

    const yearStudents = yf.yearNum === null 
      ? students 
      : students.filter(s => s.year === yf.yearNum);

    const yearStudentIds = new Set(yearStudents.map(s => s._id.toString()));

    // Academics for these students
    const yearAcademics = academics.filter(a => yearStudentIds.has(a.studentId.toString()));
    const yearAttendances = attendances.filter(a => yearStudentIds.has(a.studentId.toString()));

    // Semesters to evaluate (up to 6)
    const semMap = new Map<number, {
      sgpas: number[];
      backlogs: number[];
      attended: number;
      totalClasses: number;
      excellentCount: number;
      moderateCount: number;
      strugglingCount: number;
    }>();

    for (let sem = 1; sem <= 6; sem++) {
      semMap.set(sem, {
        sgpas: [],
        backlogs: [],
        attended: 0,
        totalClasses: 0,
        excellentCount: 0,
        moderateCount: 0,
        strugglingCount: 0,
      });
    }

    // Process Academic Records per semester
    yearAcademics.forEach(ac => {
      const sem = Number(ac.semester);
      if (sem >= 1 && sem <= 6 && semMap.has(sem)) {
        const target = semMap.get(sem)!;
        const sgpa = Number(ac.sgpa || 0);
        const backlogs = Number(ac.activeBacklogs || 0);

        if (sgpa > 0) {
          target.sgpas.push(sgpa);
          target.backlogs.push(backlogs);

          if (sgpa >= 8.5) {
            target.excellentCount++;
          } else if (sgpa >= 5.0 && backlogs === 0) {
            target.moderateCount++;
          } else {
            target.strugglingCount++;
          }
        }
      }
    });

    // Process Attendance Records per semester
    yearAttendances.forEach(att => {
      const sem = Number(att.semester);
      if (sem >= 1 && sem <= 6 && semMap.has(sem)) {
        const target = semMap.get(sem)!;
        target.attended += Number(att.attended || 0);
        target.totalClasses += Number(att.total || 0);
      }
    });

    const summaryTable: any[] = [];

    for (let sem = 1; sem <= 6; sem++) {
      const data = semMap.get(sem)!;
      const count = data.sgpas.length;
      if (count === 0 && data.totalClasses === 0) {
        continue;
      }

      const avgCgpa = count > 0 ? Number((data.sgpas.reduce((a, b) => a + b, 0) / count).toFixed(2)) : 0;
      const avgAttendance = data.totalClasses > 0 ? Number(((data.attended / data.totalClasses) * 100).toFixed(1)) : 0;
      const totalBacklogs = data.backlogs.reduce((a, b) => a + b, 0);

      const excellentPct = count > 0 ? Number(((data.excellentCount / count) * 100).toFixed(1)) : 0;
      const moderatePct = count > 0 ? Number(((data.moderateCount / count) * 100).toFixed(1)) : 0;
      const strugglingPct = count > 0 ? Number(((data.strugglingCount / count) * 100).toFixed(1)) : 0;

      summaryTable.push({
        Semester: `Sem ${sem}`,
        'Student Count': count,
        'Avg CGPA': avgCgpa,
        'Avg Attendance %': `${avgAttendance}%`,
        'Total Active Backlogs': totalBacklogs,
        'Excellent (≥8.5)': `${excellentPct}%`,
        'Moderate (5-8.49)': `${moderatePct}%`,
        'Struggling (<5)': `${strugglingPct}%`,
      });
    }

    if (summaryTable.length === 0) {
      console.log(`No academic or attendance semester data found for ${yf.name}.\n`);
    } else {
      console.table(summaryTable);
      console.log('\n');
    }
  }

  await mongoose.disconnect();
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
