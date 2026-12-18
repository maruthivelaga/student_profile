if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');

const uri = 'mongodb://localhost:27017/vfstr_aeps';

mongoose.connect(uri).then(async () => {
  console.log('Connected to local MongoDB successfully.');
  const db = mongoose.connection.db;

  const usersCol = db.collection('users');
  const studentsCol = db.collection('students');

  try {
    const users = await usersCol.find({}).toArray();
    console.log(`Total users in local DB: ${users.length}`);
    for (const u of users) {
      console.log(`User: ID=${u._id} | Name=${u.name} | Email=${u.email} | Role=${u.role}`);
    }
  } catch (err) {
    console.log('Error querying users collection:', err.message);
  }

  mongoose.disconnect();
}).catch(e => console.error('Connection to local MongoDB failed:', e.message));
