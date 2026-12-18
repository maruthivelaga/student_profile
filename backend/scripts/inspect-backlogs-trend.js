if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const dotenv = require('dotenv');
const dns = require('dns');
const mongoose = require('mongoose');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

async function inspectTrend() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (mongoUri && mongoUri.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;

  const academics = await db.collection('academics').find({}).toArray();

  console.log('Total academics in DB:', academics.length);

  for (let sem = 1; sem <= 6; sem++) {
    const semAcs = academics.filter(a => Number(a.semester) === sem);
    const totalBacklogs = semAcs.reduce((acc, a) => acc + (Number(a.activeBacklogs) || 0), 0);
    const totalRGrades = semAcs.reduce((acc, a) => acc + (Number(a.rGradeCount) || 0), 0);
    const totalIGrades = semAcs.reduce((acc, a) => acc + (Number(a.iGradeCount) || 0), 0);
    const studentsWithBacklogs = semAcs.filter(a => Number(a.activeBacklogs) > 0).length;
    const countWithSgpa = semAcs.filter(a => Number(a.sgpa) > 0).length;
    const avgSgpa = countWithSgpa > 0 ? (semAcs.filter(a => Number(a.sgpa) > 0).reduce((acc, a) => acc + Number(a.sgpa), 0) / countWithSgpa).toFixed(2) : 0;
    
    console.log(`Sem ${sem}: Records = ${semAcs.length}, Total Backlogs = ${totalBacklogs} (R: ${totalRGrades}, I: ${totalIGrades}), StudentsWithBacklogs = ${studentsWithBacklogs}, Avg SGPA = ${avgSgpa}`);
  }

  await mongoose.disconnect();
}

inspectTrend().catch(console.error);
