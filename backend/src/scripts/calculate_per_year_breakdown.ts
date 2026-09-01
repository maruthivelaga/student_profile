import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import Student from '../models/Student';
import Academic from '../models/Academic';
import Certification from '../models/Certification';

dotenv.config({ path: path.join(__dirname, '../../.env') });

async function run() {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/edupulse');
  
  const students = await Student.find({}).lean();
  const academics = await Academic.find({}).lean();
  const certs = await Certification.find({}).lean();

  const studentMap = new Map<string, any>();
  students.forEach(s => studentMap.set(s._id.toString(), s));

  const yearData: Record<number, any> = {
    1: { iGrades: 0, rGrades: 0, backlogs: 0, crtSum: 0, crtCount: 0, certs: 0, profileSum: 0, studentCount: 0 },
    2: { iGrades: 0, rGrades: 0, backlogs: 0, crtSum: 0, crtCount: 0, certs: 0, profileSum: 0, studentCount: 0 },
    3: { iGrades: 0, rGrades: 0, backlogs: 0, crtSum: 0, crtCount: 0, certs: 0, profileSum: 0, studentCount: 0 },
    4: { iGrades: 0, rGrades: 0, backlogs: 0, crtSum: 0, crtCount: 0, certs: 0, profileSum: 0, studentCount: 0 },
  };

  students.forEach(s => {
    const yr = s.year;
    if (yearData[yr]) {
      yearData[yr].studentCount++;
      yearData[yr].profileSum += Number(s.overallScore || 0);
    }
  });

  academics.forEach(ac => {
    const s = studentMap.get(ac.studentId.toString());
    if (s && yearData[s.year]) {
      const yr = s.year;
      yearData[yr].iGrades += Number(ac.iGradeCount || 0);
      yearData[yr].rGrades += Number(ac.rGradeCount || 0);
      yearData[yr].backlogs += Number(ac.activeBacklogs || 0);
      if (ac.crtPerformance && ac.crtPerformance > 0) {
        yearData[yr].crtSum += Number(ac.crtPerformance);
        yearData[yr].crtCount++;
      }
    }
  });

  certs.forEach(c => {
    const s = studentMap.get(c.studentId.toString());
    if (s && yearData[s.year] && ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase())) {
      yearData[s.year].certs++;
    }
  });

  console.log('=======================================================');
  console.log('  EXACT REAL METRICS PER YEAR FROM MONGODB');
  console.log('=======================================================');
  const tableData: any[] = [];
  [1, 2, 3, 4].forEach(yr => {
    const d = yearData[yr];
    const avgProfile = d.studentCount > 0 ? Number((d.profileSum / d.studentCount).toFixed(1)) : 0;
    const avgCrt = d.crtCount > 0 ? Number((d.crtSum / d.crtCount).toFixed(1)) : 0;
    tableData.push({
      Year: `${yr}${yr === 1 ? 'st' : yr === 2 ? 'nd' : yr === 3 ? 'rd' : 'th'} Year`,
      'Student Count': d.studentCount,
      'I-Grades': d.iGrades,
      'R-Grades': d.rGrades,
      'Active Backlogs': d.backlogs,
      'Avg Profile Score': avgProfile,
      'Avg CRT Performance': avgCrt,
      'Total Certifications': d.certs,
    });
  });
  console.table(tableData);

  await mongoose.disconnect();
}
run();
