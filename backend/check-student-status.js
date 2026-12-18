if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');
const dns = require('dns');

dns.setServers(['8.8.8.8', '1.1.1.1']);

const uri = 'mongodb+srv://231fa04864:Maruthi%4021@cluster0.i4pxc52.mongodb.net/edupulse?retryWrites=true&w=majority&appName=Cluster0';

mongoose.connect(uri).then(async () => {
  const db = mongoose.connection.db;

  const studentsCol = db.collection('students');
  const student = await studentsCol.findOne({ rollNumber: '231FA04864' });

  if (student) {
    console.log('Student account found in Atlas:');
    console.log(JSON.stringify(student, null, 2));
  } else {
    console.log('Student account NOT found in Atlas.');
  }

  mongoose.disconnect();
}).catch(e => console.error('Connection error:', e.message));
