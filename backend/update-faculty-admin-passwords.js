if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const dns = require('dns');
require('dotenv').config();

// Override DNS servers with public DNS to avoid queryTxt lookup timeouts
dns.setServers(['8.8.8.8', '1.1.1.1']);

const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://231fa04864:Maruthi%4021@cluster0.i4pxc52.mongodb.net/edupulse?retryWrites=true&w=majority&appName=Cluster0';
const NEW_PASSWORD = 'Naidu@akash867';

async function updatePasswords() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB successfully.');

    const db = mongoose.connection.db;
    const usersCol = db.collection('users');

    // Hash the new password with bcrypt salt factor 10
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(NEW_PASSWORD, salt);

    // Target roles: FACULTY and ADMIN
    const targetRoles = ['FACULTY', 'ADMIN'];
    const filter = {
      role: { $in: targetRoles }
    };

    const targetUsers = await usersCol.find(filter).toArray();
    console.log(`Found ${targetUsers.length} user(s) matching roles [${targetRoles.join(', ')}].`);

    if (targetUsers.length === 0) {
      console.log('No matching users found.');
    } else {
      for (const u of targetUsers) {
        console.log(`- Updating User: ${u.email} (Name: ${u.name}, Role: ${u.role})`);
      }

      const result = await usersCol.updateMany(filter, {
        $set: { password: hashedPassword }
      });

      console.log(`\nSuccessfully updated ${result.modifiedCount} user password(s) to "${NEW_PASSWORD}".`);
    }
  } catch (error) {
    console.error('Error updating passwords:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

updatePasswords();
