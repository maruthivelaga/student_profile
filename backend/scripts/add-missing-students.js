if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const XLSX = require('xlsx');
const path = require('path');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const MISSING_ROLLS = [
  { rollNumber: '241FA04273', name: 'CHILLARA TEJASRI', year: 2, section: '14', cgpa: 6.58, rCount: 1, iCount: 0, total: 1, hosteler: 'D', gender: 'F' },
  { rollNumber: '251FA04H96', name: 'TANGIRALA SIVA REDDY', year: 2, section: '19', cgpa: 6.88, rCount: 0, iCount: 0, total: 0, hosteler: 'D', gender: 'M' },
  { rollNumber: '231FA04639', name: 'BANDLAMUDI BHUVAN', year: 3, section: '2', cgpa: 6.44, rCount: 7, iCount: 2, total: 9, hosteler: 'D', gender: 'M' },
  { rollNumber: '221FA04467', name: 'CHINTALAPUDI SAMATHA', year: 4, section: '11', cgpa: 6.48, rCount: 7, iCount: 1, total: 8, hosteler: 'D', gender: 'F' }
];

const TARGET_SEM_BY_YEAR = {
  2: 2,
  3: 4,
  4: 6
};

async function addMissingStudents() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  console.log('Connecting to MongoDB...');
  await mongoose.connect(uri);

  const User = mongoose.model('User', new mongoose.Schema({
    name: String, email: String, password: String, role: String, department: String, isProfileSetup: Boolean
  }, { strict: false }), 'users');

  const Student = mongoose.model('Student', new mongoose.Schema({}, { strict: false }), 'students');
  const Academic = mongoose.model('Academic', new mongoose.Schema({}, { strict: false }), 'academics');

  const defaultPasswordHash = await bcrypt.hash('Student@123', 10);

  for (const stData of MISSING_ROLLS) {
    const roll = stData.rollNumber.toUpperCase();
    let existingStudent = await Student.findOne({ rollNumber: roll }).lean();
    if (existingStudent) {
      console.log(`Student ${roll} already exists.`);
      continue;
    }

    const email = `${roll.toLowerCase()}@vfstr.ac.in`;
    let user = await User.findOne({ email }).lean();
    if (!user) {
      user = await User.create({
        name: stData.name,
        email,
        password: defaultPasswordHash,
        role: 'STUDENT',
        department: 'CSE',
        isProfileSetup: true
      });
      console.log(`Created User for ${roll}: ${user._id}`);
    }

    const newStudent = await Student.create({
      userId: user._id,
      rollNumber: roll,
      branch: 'CSE',
      department: 'CSE',
      year: stData.year,
      section: stData.section,
      hostelerStatus: stData.hosteler,
      gender: stData.gender,
      overallScore: 0
    });
    console.log(`Created Student record for ${roll}: ${newStudent._id}`);

    const maxSem = stData.year * 2;
    const targetSem = TARGET_SEM_BY_YEAR[stData.year];

    for (let sem = 1; sem <= maxSem; sem++) {
      await Academic.create({
        studentId: newStudent._id,
        semester: sem,
        sgpa: sem <= targetSem ? stData.cgpa : 0,
        activeBacklogs: sem === targetSem ? stData.total : 0,
        rGradeCount: sem === targetSem ? stData.rCount : 0,
        iGradeCount: sem === targetSem ? stData.iCount : 0,
        clearedBacklogs: 0,
        crtAttendance: 0,
        crtPerformance: 0,
        subjects: []
      });
    }
    console.log(`Created Academic records (Sem 1..${maxSem}) for ${roll}`);
  }

  console.log('✅ Missing students handled successfully.');
  await mongoose.disconnect();
}

addMissingStudents().catch(console.error);
