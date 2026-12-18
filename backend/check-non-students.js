if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
const uri = process.env.MONGO_URI || 'mongodb+srv://231fa04864:Maruthi%4021@cluster0.i4pxc52.mongodb.net/edupulse?retryWrites=true&w=majority&appName=Cluster0';

mongoose.connect(uri).then(async () => {
  const db = mongoose.connection.db;
  const users = await db.collection('users').find({ role: { $ne: 'STUDENT' } }).toArray();
  console.log('Non-student users count:', users.length);
  users.forEach(u => console.log(`- Email: ${u.email} | Name: ${u.name} | Role: ${u.role} | AssignedYear: ${u.assignedYear}`));
  mongoose.disconnect();
}).catch(e => console.error(e));
