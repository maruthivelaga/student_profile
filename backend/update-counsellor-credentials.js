const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const dns = require('dns');
require('dotenv').config();

dns.setServers(['8.8.8.8', '1.1.1.1']);

const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://231fa04864:Maruthi%4021@cluster0.i4pxc52.mongodb.net/edupulse?retryWrites=true&w=majority&appName=Cluster0';

/**
 * BATCH UPDATE ARRAY FOR SERVER EXECUTION
 * 
 * Fill in your list of counsellor updates here.
 * You ONLY need oldEmpCode (or oldEmail), newEmpCode, and newPassword.
 * (newEmail is optional — it automatically updates to counsellor.NEW_EMP_CODE@vignan.ac.in)
 */
const COUNSELLOR_UPDATES = [
  { oldEmpCode: '30727', newEmpCode: '3366', newPassword: '7801017820' },
  { oldEmpCode: '30716', newEmpCode: '3369', newPassword: '7989366515' },
  { oldEmpCode: '30911', newEmpCode: '3347', newPassword: '9182743520' },
];

/**
 * CLI Argument Parser
 */

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {};

  args.forEach(arg => {
    if (arg === '--list') {
      options.list = true;
    } else if (arg === '--all') {
      options.all = true;
    } else if (arg.startsWith('--oldEmpCode=')) {
      options.oldEmpCode = arg.split('=')[1].trim();
    } else if (arg.startsWith('--oldEmail=')) {
      options.oldEmail = arg.split('=')[1].trim().toLowerCase();
    } else if (arg.startsWith('--empCode=')) {
      // Convenience alias: if oldEmpCode not provided, treat --empCode as both target lookup and new value unless --newEmpCode is specified
      options.empCode = arg.split('=')[1].trim();
    } else if (arg.startsWith('--newEmpCode=')) {
      options.newEmpCode = arg.split('=')[1].trim();
    } else if (arg.startsWith('--email=')) {
      options.email = arg.split('=')[1].trim().toLowerCase();
    } else if (arg.startsWith('--newEmail=')) {
      options.newEmail = arg.split('=')[1].trim().toLowerCase();
    } else if (arg.startsWith('--password=') || arg.startsWith('--newPassword=')) {
      options.newPassword = arg.split('=')[1].trim();
    } else if (arg.startsWith('--newName=')) {
      options.newName = arg.split('=')[1].trim();
    }
  });

  return options;
}

/**
 * Core function to update a single counsellor's credentials & linked references
 */
async function updateCounsellorRecord(db, { oldEmpCode, oldEmail, newEmpCode, newPassword, newEmail, newName }) {
  const usersCol = db.collection('users');
  const counsellorsCol = db.collection('counsellors');
  const studentsCol = db.collection('students');

  // Build lookup filter to find existing user
  const userFilter = { role: 'COUNSELLOR' };
  if (oldEmpCode) {
    userFilter.$or = [{ empCode: oldEmpCode }, { email: `counsellor.${oldEmpCode}@vignan.ac.in` }];
  } else if (oldEmail) {
    userFilter.email = oldEmail;
  } else {
    return { success: false, reason: 'No oldEmpCode or oldEmail provided for lookup' };
  }

  const existingUser = await usersCol.findOne(userFilter);
  if (!existingUser) {
    return { success: false, reason: `Counsellor not found with filter: ${JSON.stringify(userFilter)}` };
  }

  const effectiveOldEmpCode = existingUser.empCode || oldEmpCode;
  const targetEmpCode = newEmpCode || effectiveOldEmpCode;
  const targetEmail = newEmail || (newEmpCode ? `counsellor.${newEmpCode}@vignan.ac.in` : existingUser.email);
  const targetName = newName || existingUser.name;

  // Verify collision if empCode or email is changing
  if (targetEmpCode !== existingUser.empCode) {
    const codeCollision = await usersCol.findOne({ empCode: targetEmpCode, _id: { $ne: existingUser._id } });
    if (codeCollision) {
      return { success: false, reason: `Cannot update empCode to "${targetEmpCode}". Another user already uses this empCode.` };
    }
  }
  if (targetEmail !== existingUser.email) {
    const emailCollision = await usersCol.findOne({ email: targetEmail, _id: { $ne: existingUser._id } });
    if (emailCollision) {
      return { success: false, reason: `Cannot update email to "${targetEmail}". Another user already uses this email.` };
    }
  }

  // Build updates for User document
  const userUpdates = {
    empCode: targetEmpCode,
    email: targetEmail,
    name: targetName,
  };

  if (newPassword) {
    const salt = await bcrypt.genSalt(10);
    userUpdates.password = await bcrypt.hash(newPassword, salt);
  }

  // 1. Update User document
  await usersCol.updateOne({ _id: existingUser._id }, { $set: userUpdates });

  // 2. Update Counsellor document
  const counsellorUpdates = {
    empCode: targetEmpCode,
    name: targetName,
  };

  const counsellorRes = await counsellorsCol.updateOne(
    { $or: [{ userId: existingUser._id }, { empCode: effectiveOldEmpCode }] },
    { $set: counsellorUpdates }
  );

  // 3. Update assigned Students (re-link counselorEmpCode and counselorName)
  let updatedStudentsCount = 0;
  if (effectiveOldEmpCode) {
    const studentSet = { counselorEmpCode: targetEmpCode };
    if (newName) studentSet.counselorName = targetName;

    const studentRes = await studentsCol.updateMany(
      { counselorEmpCode: effectiveOldEmpCode },
      { $set: studentSet }
    );
    updatedStudentsCount = studentRes.modifiedCount;
  }

  return {
    success: true,
    user: {
      id: existingUser._id,
      oldEmpCode: effectiveOldEmpCode,
      newEmpCode: targetEmpCode,
      oldEmail: existingUser.email,
      newEmail: targetEmail,
      name: targetName,
      passwordUpdated: !!newPassword,
      studentsRelinked: updatedStudentsCount,
    }
  };
}

async function run() {
  const options = parseArgs();

  try {
    console.log(' Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log(' Connected to MongoDB successfully.');

    const db = mongoose.connection.db;
    const usersCol = db.collection('users');
    const counsellorsCol = db.collection('counsellors');

    // 1. LIST COUNSELLORS MODE
    if (options.list) {
      console.log('\n---  ALL COUNSELLORS IN DB ---');
      const counsellors = await usersCol.find({ role: 'COUNSELLOR' }).toArray();
      console.log(`Found ${counsellors.length} counsellor user(s):\n`);

      for (const [index, c] of counsellors.entries()) {
        const details = await counsellorsCol.findOne({ empCode: c.empCode });
        console.log(`${index + 1}. Name: ${c.name}`);
        console.log(`   EmpCode: ${c.empCode || 'N/A'}`);
        console.log(`   Email: ${c.email}`);
        console.log(`   Phone: ${details ? details.phone : 'N/A'}`);
        console.log(`   ID: ${c._id}`);
        console.log('---');
      }

      await mongoose.disconnect();
      console.log(' Disconnected from MongoDB.');
      return;
    }

    // 2. BULK RESET ALL PASSWORDS (--all --password=...)
    if (options.all) {
      if (!options.newPassword) {
        console.error(' Error: --password=... is required when using --all');
        process.exit(1);
      }

      console.log(`\n Resetting password for ALL counsellors...`);
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(options.newPassword, salt);

      const result = await usersCol.updateMany(
        { role: 'COUNSELLOR' },
        { $set: { password: hashedPassword } }
      );

      console.log(` Successfully updated passwords for ${result.modifiedCount} counsellor(s) to "${options.newPassword}".`);
      await mongoose.disconnect();
      console.log(' Disconnected from MongoDB.');
      return;
    }

    // 3. SINGLE CLI ARGUMENT UPDATE MODE
    const lookupEmpCode = options.oldEmpCode || options.empCode;
    const lookupEmail = options.oldEmail || options.email;

    if (lookupEmpCode || lookupEmail) {
      console.log('\n Executing single counsellor update from CLI args...');
      const res = await updateCounsellorRecord(db, {
        oldEmpCode: lookupEmpCode,
        oldEmail: lookupEmail,
        newEmpCode: options.newEmpCode || (options.oldEmpCode ? options.empCode : undefined),
        newPassword: options.newPassword,
        newEmail: options.newEmail,
        newName: options.newName,
      });

      if (res.success) {
        console.log(`\n Successfully updated counsellor:`);
        console.log(`   Name: ${res.user.name}`);
        console.log(`   EmpCode: ${res.user.oldEmpCode} -> ${res.user.newEmpCode}`);
        console.log(`   Email: ${res.user.oldEmail} -> ${res.user.newEmail}`);
        console.log(`   Password Updated: ${res.user.passwordUpdated ? 'Yes' : 'No'}`);
        console.log(`   Assigned Students Relinked: ${res.user.studentsRelinked}`);
      } else {
        console.error(`❌ Update Failed: ${res.reason}`);
      }

      await mongoose.disconnect();
      console.log(' Disconnected from MongoDB.');
      return;
    }

    // 4. BATCH ARRAY MODE (From COUNSELLOR_UPDATES array in file)
    if (COUNSELLOR_UPDATES.length > 0) {
      console.log(`\n Processing ${COUNSELLOR_UPDATES.length} batch update(s) from COUNSELLOR_UPDATES array...`);
      let successCount = 0;
      let failCount = 0;

      for (const item of COUNSELLOR_UPDATES) {
        const res = await updateCounsellorRecord(db, item);
        if (res.success) {
          console.log(` Updated ${res.user.name}:`);
          console.log(`   - EmpCode: ${res.user.oldEmpCode} -> ${res.user.newEmpCode}`);
          console.log(`   - Email: ${res.user.oldEmail} -> ${res.user.newEmail}`);
          console.log(`   - Password Updated: ${res.user.passwordUpdated ? 'Yes' : 'No'}`);
          console.log(`   - Students Relinked: ${res.user.studentsRelinked}`);
          successCount++;
        } else {
          console.error(`❌ Failed item ${JSON.stringify(item)}: ${res.reason}`);
          failCount++;
        }
      }

      console.log(`\n Batch Update Summary:`);
      console.log(`   - Successful: ${successCount}`);
      console.log(`   - Failed: ${failCount}`);

      await mongoose.disconnect();
      console.log(' Disconnected from MongoDB.');
      return;
    }

    // 5. HELP SCREEN
    console.log('\n No valid options or batch updates provided.');
    console.log('\nUsage Examples:');
    console.log(' 1. List all counsellors:');
    console.log('    node update-counsellor-credentials.js --list\n');
    console.log(' 2. Update counsellor EmpCode & Password:');
    console.log('    node update-counsellor-credentials.js --oldEmpCode=1234 --newEmpCode=5678 --password=NewPass123!\n');
    console.log(' 3. Update counsellor Password only for existing EmpCode:');
    console.log('    node update-counsellor-credentials.js --empCode=5678 --password=NewPass123!\n');
    console.log(' 4. Or edit COUNSELLOR_UPDATES array inside update-counsellor-credentials.js with old & new credentials:');
    console.log('    node update-counsellor-credentials.js\n');

  } catch (error) {
    console.error(' Error during operation:', error);
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
      console.log(' Disconnected from MongoDB.');
    }
  }
}

run();
