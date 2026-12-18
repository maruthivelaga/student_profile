if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
/**
 * sync-atlas-academics-to-server.js
 * Directly maps and syncs CGPA, SGPA, and Backlog records (Academics)
 * from MongoDB Atlas to the Server / Local database.
 */

'use strict';

const mongoose = require('mongoose');
const path = require('path');
const dns = require('dns');
const fs = require('fs');

// Load environment from all possible locations
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '../.env') });
try {
  if (fs.existsSync('/root/student_profile_server.env')) {
    require('dotenv').config({ path: '/root/student_profile_server.env' });
  }
} catch (_) {}

const DEFAULT_ATLAS_URI = 'mongodb+srv://231fa04864:Maruthi%4021@cluster0.i4pxc52.mongodb.net/edupulse?retryWrites=true&w=majority&appName=Cluster0';
const ATLAS_URI = process.env.ATLAS_MONGO_URI || DEFAULT_ATLAS_URI;

// Check what the server backend is actually configured to use
const serverConfiguredUri = process.env.DEST_MONGO_URI || process.env.SERVER_MONGO_URI || process.env.MONGO_URI || process.env.MONGODB_URI;

async function syncAcademics() {
  // If the server backend is already using Atlas, no local sync is necessary
  if (!process.argv[2] && (!serverConfiguredUri || serverConfiguredUri.includes('mongodb.net') || serverConfiguredUri.startsWith('mongodb+srv://'))) {
    console.log('ℹ️ Server database is already configured to point directly to MongoDB Atlas (' + (serverConfiguredUri || ATLAS_URI).replace(/:([^@]+)@/, ':****@') + ').');
    console.log('✅ Server connects directly to Atlas DB. No local DB sync required.');
    process.exit(0);
  }

  const SERVER_URI = process.argv[2] || serverConfiguredUri || 'mongodb://localhost:27017/student_profile';

  if (ATLAS_URI === SERVER_URI) {
    console.log('ℹ️ Source Atlas URI and Destination Server URI are identical. Server is directly connected to Atlas DB. No migration needed.');
    process.exit(0);
  }

  console.log('🚀 Starting Academic (CGPA, SGPA, Backlogs) Migration');
  console.log(`🔌 Source (Atlas):  ${ATLAS_URI.replace(/:([^@]+)@/, ':****@')}`);
  console.log(`🔌 Dest   (Server): ${SERVER_URI.replace(/:([^@]+)@/, ':****@')}`);

  if (ATLAS_URI.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }

  console.log('\n⏳ Connecting to Source MongoDB (Atlas)...');
  const sourceConn = await mongoose.createConnection(ATLAS_URI).asPromise();
  console.log('✅ Connected to Source MongoDB.');

  console.log('⏳ Connecting to Destination MongoDB (Server)...');
  let destConn;
  try {
    destConn = await mongoose.createConnection(SERVER_URI, { serverSelectionTimeoutMS: 5000 }).asPromise();
    console.log('✅ Connected to Destination MongoDB.');
  } catch (err) {
    console.warn(`⚠️ Warning: Could not connect to local destination MongoDB (${SERVER_URI.replace(/:([^@]+)@/, ':****@')}): ${err.message}`);
    console.log('ℹ️ If your server uses MongoDB Atlas directly, this step is optional.');
    await sourceConn.close();
    process.exit(0);
  }

  const sourceStudentsCol = sourceConn.collection('students');
  const sourceAcademicsCol = sourceConn.collection('academics');

  const destStudentsCol = destConn.collection('students');
  const destAcademicsCol = destConn.collection('academics');

  console.log('\n🔍 Indexing students by Roll Number...');
  const [sourceStudents, destStudents] = await Promise.all([
    sourceStudentsCol.find({}, { projection: { _id: 1, rollNumber: 1, overallScore: 1, yearScores: 1 } }).toArray(),
    destStudentsCol.find({}, { projection: { _id: 1, rollNumber: 1 } }).toArray(),
  ]);

  console.log(`  📊 Atlas students:  ${sourceStudents.length}`);
  console.log(`  📊 Server students: ${destStudents.length}`);

  const sourceIdToRoll = new Map();
  for (const s of sourceStudents) {
    if (s.rollNumber) {
      sourceIdToRoll.set(s._id.toString(), String(s.rollNumber).trim().toUpperCase());
    }
  }

  const rollToDestStudent = new Map();
  for (const s of destStudents) {
    if (s.rollNumber) {
      rollToDestStudent.set(String(s.rollNumber).trim().toUpperCase(), s);
    }
  }

  console.log('\n📖 Fetching all Academic records from Atlas...');
  const sourceAcademics = await sourceAcademicsCol.find({}).toArray();
  console.log(`  📑 Total Atlas academic records: ${sourceAcademics.length}`);

  const academicBulkOps = [];
  let matchedCount = 0;
  let skippedCount = 0;

  for (const ac of sourceAcademics) {
    const sourceStudentIdStr = ac.studentId ? ac.studentId.toString() : null;
    const roll = sourceStudentIdStr ? sourceIdToRoll.get(sourceStudentIdStr) : null;
    const destStudent = roll ? rollToDestStudent.get(roll) : null;

    if (!destStudent) {
      skippedCount++;
      continue;
    }

    matchedCount++;
    const destStudentId = destStudent._id;

    academicBulkOps.push({
      updateOne: {
        filter: {
          studentId: destStudentId,
          semester: Number(ac.semester)
        },
        update: {
          $set: {
            studentId: destStudentId,
            semester: Number(ac.semester),
            sgpa: ac.sgpa !== undefined && ac.sgpa !== null ? Number(ac.sgpa) : 0,
            activeBacklogs: ac.activeBacklogs || 0,
            clearedBacklogs: ac.clearedBacklogs || 0,
            rGradeCount: ac.rGradeCount || 0,
            iGradeCount: ac.iGradeCount || 0,
            crtAttendance: ac.crtAttendance || 0,
            crtPerformance: ac.crtPerformance || 0,
            subjects: Array.isArray(ac.subjects) ? ac.subjects : []
          }
        },
        upsert: true
      }
    });
  }

  console.log(`\n💾 Executing bulk academic update on Server DB (${academicBulkOps.length} ops)...`);
  const BATCH_SIZE = 1000;
  let written = 0;

  for (let i = 0; i < academicBulkOps.length; i += BATCH_SIZE) {
    const slice = academicBulkOps.slice(i, i + BATCH_SIZE);
    await destAcademicsCol.bulkWrite(slice, { ordered: false });
    written += slice.length;
    console.log(`  📥 Synced: ${written} / ${academicBulkOps.length} records`);
  }

  // Also sync overallScore and yearScores for students so profile metrics match
  console.log('\n📊 Syncing student overall scores and year scores...');
  const studentBulkOps = [];
  for (const s of sourceStudents) {
    const roll = s.rollNumber ? String(s.rollNumber).trim().toUpperCase() : null;
    const destStudent = roll ? rollToDestStudent.get(roll) : null;
    if (destStudent && (s.overallScore !== undefined || s.yearScores !== undefined)) {
      studentBulkOps.push({
        updateOne: {
          filter: { _id: destStudent._id },
          update: {
            $set: {
              ...(s.overallScore !== undefined ? { overallScore: s.overallScore } : {}),
              ...(s.yearScores !== undefined ? { yearScores: s.yearScores } : {})
            }
          }
        }
      });
    }
  }

  if (studentBulkOps.length > 0) {
    for (let i = 0; i < studentBulkOps.length; i += BATCH_SIZE) {
      const slice = studentBulkOps.slice(i, i + BATCH_SIZE);
      await destStudentsCol.bulkWrite(slice, { ordered: false });
    }
    console.log(`  ✅ Synced scores for ${studentBulkOps.length} students.`);
  }

  console.log('\n✨ Academic Sync Complete!');
  console.log(`  🎯 Matched & Synced: ${matchedCount} academic records`);
  console.log(`  ⏭️ Skipped:          ${skippedCount} unlinked records`);

  // Verification queries
  const destAcCount = await destAcademicsCol.countDocuments();
  const destBacklogSum = await destAcademicsCol.aggregate([
    { $group: { _id: null, totalActive: { $sum: '$activeBacklogs' }, totalI: { $sum: '$iGradeCount' }, totalR: { $sum: '$rGradeCount' } } }
  ]).toArray();

  console.log(`\n🔍 Server DB Verification:`);
  console.log(`  Total Academics in Server DB: ${destAcCount}`);
  if (destBacklogSum.length > 0) {
    console.log(`  Total Active Backlogs: ${destBacklogSum[0].totalActive}`);
    console.log(`  Total I-Grades:        ${destBacklogSum[0].totalI}`);
    console.log(`  Total R-Grades:        ${destBacklogSum[0].totalR}`);
  }

  await sourceConn.close();
  await destConn.close();
  process.exit(0);
}

syncAcademics().catch((err) => {
  console.error('❌ Sync failed:', err);
  process.exit(1);
});
