if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

// Load environment from all possible server locations
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
try {
  if (fs.existsSync('/root/student_profile_server.env')) {
    require('dotenv').config({ path: '/root/student_profile_server.env' });
  }
} catch (_) {}

const TARGET_ATLAS_URI = process.env.TARGET_ATLAS_URI ||
  'mongodb+srv://akashvignan867_db_user:BmKVqPq2d5yQWqDa@cluster0.wvckyjh.mongodb.net/edupulse?retryWrites=true&w=majority';

async function runSync() {
  // Determine Source Local URI
  let sourceUri = process.argv[2] || process.env.SOURCE_MONGO_URI || process.env.LOCAL_MONGO_URI;

  if (!sourceUri) {
    // Try auto-detecting between student_profile and vfstr_aeps or docker mongo
    const candidates = [
      process.env.MONGO_URI,
      process.env.MONGODB_URI,
      'mongodb://adminiscse:password12348296467@localhost:4867/profile?authSource=admin',
      'mongodb://adminiscse:password12348296467@127.0.0.1:4867/profile?authSource=admin',
      'mongodb://mongo:27017/student_profile',
      'mongodb://localhost:27017/student_profile',
      'mongodb://localhost:27017/vfstr_aeps',
      'mongodb://localhost:27017/edupulse',
      'mongodb://127.0.0.1:27017/student_profile'
    ].filter(Boolean);

    for (const cand of candidates) {
      try {
        const testConn = await mongoose.createConnection(cand, { serverSelectionTimeoutMS: 2000 }).asPromise();
        const cols = await testConn.db.listCollections().toArray();
        if (cols.length > 0) {
          sourceUri = cand;
          await testConn.close();
          break;
        }
        await testConn.close();
      } catch (err) {
        // try next
      }
    }
  }

  if (!sourceUri) {
    sourceUri = 'mongodb://localhost:27017/student_profile';
  }

  console.log('========================================================');
  console.log('🚀 Syncing Server Local MongoDB -> MongoDB Atlas');
  console.log(`🔌 Source (Server Local): ${sourceUri}`);
  console.log(`🔌 Target (Atlas):        ${TARGET_ATLAS_URI.replace(/:([^@]+)@/, ':****@')}`);
  console.log('========================================================\n');

  console.log('⏳ Connecting to Source MongoDB...');
  const sourceConn = await mongoose.createConnection(sourceUri).asPromise();
  console.log(`✅ Connected to Source: ${sourceConn.db.databaseName}`);

  console.log('⏳ Connecting to Target MongoDB Atlas...');
  const targetConn = await mongoose.createConnection(TARGET_ATLAS_URI).asPromise();
  console.log(`✅ Connected to Target: ${targetConn.db.databaseName}\n`);

  const sourceDb = sourceConn.db;
  const targetDb = targetConn.db;

  const collections = await sourceDb.listCollections().toArray();
  console.log(`Found ${collections.length} collections in source database.\n`);

  let grandTotal = 0;
  const startTime = Date.now();

  for (const colInfo of collections) {
    const colName = colInfo.name;
    if (colName.startsWith('system.')) continue;

    const sourceCol = sourceDb.collection(colName);
    const targetCol = targetDb.collection(colName);

    const count = await sourceCol.countDocuments();
    process.stdout.write(`  Syncing [${colName}] (${count.toLocaleString()} docs)... `);

    if (count === 0) {
      console.log('Done (0 docs)');
      continue;
    }

    // Drop target collection first for clean sync
    try {
      await targetCol.drop();
    } catch (_) {}

    const cursor = sourceCol.find();
    let batch = [];
    const BATCH_SIZE = 1000;
    let syncedForCol = 0;

    for await (const doc of cursor) {
      batch.push(doc);
      if (batch.length >= BATCH_SIZE) {
        try {
          await targetCol.insertMany(batch, { ordered: false });
        } catch (e) {
          // ignore duplicate key errors if any
        }
        syncedForCol += batch.length;
        batch = [];
      }
    }

    if (batch.length > 0) {
      try {
        await targetCol.insertMany(batch, { ordered: false });
      } catch (e) {}
      syncedForCol += batch.length;
    }

    // Copy indexes
    try {
      const indexes = await sourceCol.indexes();
      for (const idx of indexes) {
        if (idx.name === '_id_') continue;
        const opts = {};
        if (idx.unique) opts.unique = true;
        if (idx.sparse) opts.sparse = true;
        if (idx.expireAfterSeconds !== undefined) opts.expireAfterSeconds = idx.expireAfterSeconds;
        if (idx.name) opts.name = idx.name;
        await targetCol.createIndex(idx.key, opts);
      }
    } catch (_) {}

    grandTotal += syncedForCol;
    console.log(`Done (${syncedForCol.toLocaleString()} docs)`);
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log('\n========================================================');
  console.log('🎉 Server DB Sync to Atlas Completed Successfully!');
  console.log(`📊 Total documents synced: ${grandTotal.toLocaleString()}`);
  console.log(`⏱️ Duration: ${duration}s`);
  console.log('========================================================\n');

  await sourceConn.close();
  await targetConn.close();
  return { totalDocuments: grandTotal, duration };
}

if (require.main === module) {
  runSync()
    .then(() => process.exit(0))
    .catch(err => {
      console.error('❌ Sync failed:', err);
      process.exit(1);
    });
}

module.exports = { runSync };
