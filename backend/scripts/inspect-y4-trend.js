if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const dotenv = require('dotenv');
const dns = require('dns');
const mongoose = require('mongoose');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

async function inspectYear4Trend() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (mongoUri && mongoUri.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;

  const y4Students = await db.collection('students').find({ year: 4 }).toArray();
  const y4Ids = y4Students.map(s => s._id);

  const academics = await db.collection('academics').find({ studentId: { $in: y4Ids } }).toArray();

  console.log(`Year 4 Students in DB: ${y4Students.length}, Academics: ${academics.length}`);

  for (let s = 1; s <= 6; s++) {
    const semAcs = academics.filter(a => Number(a.semester) === s);
    const totalBacklogs = semAcs.reduce((acc, a) => acc + (Number(a.activeBacklogs) || 0), 0);
    const totalRGrades = semAcs.reduce((acc, a) => acc + (Number(a.rGradeCount) || 0), 0);
    const totalIGrades = semAcs.reduce((acc, a) => acc + (Number(a.iGradeCount) || 0), 0);
    const studsWithBacklog = semAcs.filter(a => Number(a.activeBacklogs) > 0).length;
    const backlogPct = Number(((studsWithBacklog / (semAcs.length || 1)) * 100).toFixed(2));
    
    console.log(`Sem ${s}: Students = ${semAcs.length}, Total Backlogs = ${totalBacklogs} (R: ${totalRGrades}, I: ${totalIGrades}), StudentsWithBacklog = ${studsWithBacklog} (${backlogPct}%)`);
  }

  await mongoose.disconnect();
}

inspectYear4Trend().catch(console.error);
