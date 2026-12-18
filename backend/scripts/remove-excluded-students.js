if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const TARGET_ROLL_NUMBERS = [
  '231FA04551',
  '231FA04074'
];

async function removeStudents() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error('MONGO_URI is not defined in environment variables.');
    process.exit(1);
  }

  console.log(`Connecting to MongoDB...`);
  await mongoose.connect(mongoUri);
  console.log('Connected successfully.');

  const db = mongoose.connection.db;

  // Build case-insensitive regex list for the target roll numbers
  const rollRegexes = TARGET_ROLL_NUMBERS.map(r => new RegExp(`^${r.trim()}$`, 'i'));

  // 1. Find the target students
  const students = await db.collection('students').find({
    $or: [
      { rollNumber: { $in: TARGET_ROLL_NUMBERS } },
      { rollNumber: { $in: rollRegexes } },
      { registrationNumber: { $in: TARGET_ROLL_NUMBERS } },
      { registrationNumber: { $in: rollRegexes } }
    ]
  }).toArray();

  console.log(`Found ${students.length} matching student document(s) for roll numbers:`, TARGET_ROLL_NUMBERS);

  const studentIds = students.map(s => s._id);
  const userIds = students.map(s => s.userId).filter(Boolean);

  // Also look for users by email matching roll numbers
  const emailRegexes = TARGET_ROLL_NUMBERS.map(r => new RegExp(r.trim(), 'i'));
  const matchingUsers = await db.collection('users').find({
    $or: [
      { email: { $in: emailRegexes } },
      { _id: { $in: userIds } }
    ]
  }).toArray();
  const allUserIds = Array.from(new Set([...userIds.map(id => id.toString()), ...matchingUsers.map(u => u._id.toString())])).map(id => new mongoose.Types.ObjectId(id));

  console.log(`Total User IDs to remove: ${allUserIds.length}`);

  // List of collections having studentId
  const studentIdCollections = [
    'academics',
    'attendances',
    'achievements',
    'certifications',
    'projects',
    'cambridgecertifications',
    'cocurricularactivities',
    'extracurricularactivities',
    'physicalfitnessactivities',
    'codingchallenges',
    'leadershipactivities',
    'certificationscores',
    'codingchallengescores',
    'projectscores',
    'leadershipscores',
    'communicationscores',
    'cocurricularscores',
    'extracurricularscores',
    'physicalfitnessscores',
    'scorehistories',
    'scholarships'
  ];

  if (studentIds.length > 0) {
    for (const colName of studentIdCollections) {
      try {
        const res = await db.collection(colName).deleteMany({ studentId: { $in: studentIds } });
        if (res.deletedCount > 0) {
          console.log(`Deleted ${res.deletedCount} records from '${colName}'`);
        }
      } catch (err) {
        // Collection might not exist, ignore
      }
    }

    // Remove from companies applicants
    try {
      const compRes = await db.collection('companies').updateMany(
        { 'applicants.studentId': { $in: studentIds } },
        { $pull: { applicants: { studentId: { $in: studentIds } } } }
      );
      if (compRes.modifiedCount > 0) {
        console.log(`Updated ${compRes.modifiedCount} company records to remove applicants`);
      }
    } catch (err) {
      // Ignore
    }

    // Delete student records
    const delStudents = await db.collection('students').deleteMany({ _id: { $in: studentIds } });
    console.log(`Deleted ${delStudents.deletedCount} record(s) from 'students' collection.`);
  }

  if (allUserIds.length > 0) {
    const delUsers = await db.collection('users').deleteMany({ _id: { $in: allUserIds } });
    console.log(`Deleted ${delUsers.deletedCount} record(s) from 'users' collection.`);
  }

  // Also perform a final safety cleanup by roll number directly
  const finalStudentCleanup = await db.collection('students').deleteMany({
    rollNumber: { $in: rollRegexes }
  });
  if (finalStudentCleanup.deletedCount > 0) {
    console.log(`Final check deleted ${finalStudentCleanup.deletedCount} additional student record(s).`);
  }

  console.log('✅ Student removal completed successfully.');
  await mongoose.disconnect();
  process.exit(0);
}

removeStudents().catch(err => {
  console.error('Error removing students:', err);
  process.exit(1);
});
