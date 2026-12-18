if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
/**
 * Script to delete all achievement and activity data from MongoDB
 * Usage:
 *   node delete-all-achievements.js
 */

const mongoose = require('mongoose');
const dns = require('dns');
const path = require('path');
const dotenv = require('dotenv');

// DNS fallback to prevent queryTxt lookup timeouts
if (dns.setServers) {
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  } catch (e) {
    // Ignore if not supported
  }
}

// Load env vars
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config({ path: path.join(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/edupulse';

const collectionsToDelete = [
  'achievements',
  'activitycertifications',
  'cambridgecertifications',
  'cambridges',
  'certifications',
  'cocurricularactivities',
  'codingchallenges',
  'extracurricularactivities',
  'leadershipactivities',
  'physicalfitnessactivities',
  'physicalfitnesses',
  'projects',
  'auditlogs',
  'activityscores',
  'certificationscores',
  'cocurricularscores',
  'codingchallengescores',
  'extracurricularscores',
  'leadershipscores',
  'physicalfitnessscores',
  'projectscores'
];

async function deleteAllAchievements() {
  console.log('Connecting to MongoDB...');
  console.log(`URI: ${MONGO_URI.replace(/:([^@]+)@/, ':****@')}`);
  
  try {
    await mongoose.connect(MONGO_URI);
    console.log('📡 Connected successfully to MongoDB.\n');
    const db = mongoose.connection.db;

    let totalDeleted = 0;

    for (const colName of collectionsToDelete) {
      try {
        const col = db.collection(colName);
        const countBefore = await col.countDocuments();
        if (countBefore > 0) {
          const res = await col.deleteMany({});
          console.log(`🗑️  Deleted ${res.deletedCount} documents from collection: "${colName}"`);
          totalDeleted += res.deletedCount;
        } else {
          console.log(`ℹ️  Collection "${colName}" is already empty.`);
        }
      } catch (err) {
        console.warn(`⚠️ Could not process collection "${colName}": ${err.message}`);
      }
    }

    console.log('\n----------------------------------------');
    console.log(`🎉 Total achievement/activity records deleted across all collections: ${totalDeleted}`);
    console.log('----------------------------------------\n');

  } catch (err) {
    console.error('❌ Error during deletion script:', err.message);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
    process.exit(0);
  }
}

deleteAllAchievements();
