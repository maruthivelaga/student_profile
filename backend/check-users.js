if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');
const dns = require('dns');

// Overriding DNS servers with public DNS to avoid queryTxt lookup timeouts
dns.setServers(['8.8.8.8', '1.1.1.1']);

const uri = '';

mongoose.connect(uri).then(async () => {
  const db = mongoose.connection.db;

  const usersCol = db.collection('users');
  const studentsCol = db.collection('students');

  const users = await usersCol.find({}).toArray();
  console.log(`Total users in DB: ${users.length}`);

  for (const u of users) {
    console.log(`User: ID=${u._id} | Name=${u.name} | Email=${u.email} | Role=${u.role}`);
  }

  const students = await studentsCol.find({}).toArray();
  console.log(`\nTotal students in DB: ${students.length}`);
  for (const s of students) {
    console.log(`Student: ID=${s._id} | UserID=${s.userId} | Roll=${s.rollNumber} | Dept=${s.department}`);
  }

  mongoose.disconnect();
}).catch(e => console.error('Connection error:', e.message));
