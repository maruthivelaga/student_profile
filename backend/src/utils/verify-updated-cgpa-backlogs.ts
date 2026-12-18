if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import Student from '../models/Student';
import Academic from '../models/Academic';

dotenv.config({ path: path.join(__dirname, '../../.env') });
const MONGODB_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';

async function verify() {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB');

  const testRolls = ['251FA04017', '241FA04675', '231FA04245'];

  for (const roll of testRolls) {
    const student = await Student.findOne({ rollNumber: roll }).lean();
    if (!student) {
      console.log(`Student ${roll} not found`);
      continue;
    }

    const academics = await Academic.find({ studentId: student._id }).sort({ semester: 1 }).lean();
    const cgpa = academics.reduce((acc, curr) => acc + curr.sgpa, 0) / academics.length;
    const activeBacklogs = academics.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
    const rGradeCount = academics.reduce((acc, curr) => acc + (curr.rGradeCount || 0), 0);
    const iGradeCount = academics.reduce((acc, curr) => acc + (curr.iGradeCount || 0), 0);

    console.log(`\n========================================`);
    console.log(`Student: ${student.rollNumber} (Year ${student.year}, Sec ${student.section})`);
    console.log(`Counselor: ${student.counselorName}`);
    console.log(`Hosteler: ${student.hostelerStatus}, Gender: ${student.gender}, Inter%: ${student.intermediatePercentage}`);
    console.log(`Calculated CGPA: ${cgpa.toFixed(2)}`);
    console.log(`Active Backlogs : ${activeBacklogs}`);
    console.log(`R-Grade Count   : ${rGradeCount}`);
    console.log(`I-Grade Count   : ${iGradeCount}`);
    console.log(`Semesters:`);
    academics.forEach(a => {
      console.log(`  Sem ${a.semester}: SGPA=${a.sgpa}, Backlogs=${a.activeBacklogs}, R=${a.rGradeCount}, I=${a.iGradeCount}`);
    });
  }

  await mongoose.disconnect();
}

verify().catch(err => console.error(err));
