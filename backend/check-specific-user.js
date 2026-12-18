if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');
const dns = require('dns');

dns.setServers(['8.8.8.8', '1.1.1.1']);

const uri = 'mongodb+srv://231fa04864:Maruthi%4021@cluster0.i4pxc52.mongodb.net/edupulse?retryWrites=true&w=majority&appName=Cluster0';

mongoose.connect(uri).then(async () => {
  const db = mongoose.connection.db;

  const usersCol = db.collection('users');
  const studentsCol = db.collection('students');

  console.log('Searching for users matching "864" or "231fa04864":');
  const matchedUsers = await usersCol.find({
    $or: [
      { email: /864/i },
      { name: /864/i }
    ]
  }).toArray();

  for (const u of matchedUsers) {
    console.log(`User: ID=${u._id} | Name=${u.name} | Email=${u.email} | Role=${u.role} | PasswordHash=${u.password}`);
    // Check corresponding student info
    const s = await studentsCol.findOne({ userId: u._id });
    if (s) {
      console.log(`  Student: ID=${s._id} | Roll=${s.rollNumber} | Status=${s.status || 'N/A'}`);
    } else {
      console.log(`  No student record for this user.`);
    }
  }

  console.log('\nSearching for students with roll matching "864":');
  const matchedStudents = await studentsCol.find({
    rollNumber: /864/i
  }).toArray();
  for (const s of matchedStudents) {
    console.log(`Student: ID=${s._id} | Roll=${s.rollNumber} | UserID=${s.userId} | Status=${s.status || 'N/A'}`);
    const u = await usersCol.findOne({ _id: s.userId });
    if (u) {
      console.log(`  User: Name=${u.name} | Email=${u.email} | Role=${u.role}`);
    } else {
      console.log(`  No user record found for this student.`);
    }
  }

  mongoose.disconnect();
}).catch(e => console.error('Connection error:', e.message));
