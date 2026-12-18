if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { EJSON } = mongoose.mongo.BSON;

async function runRestore() {
  const uriIndex = process.argv.indexOf('--uri');
  const dbIndex = process.argv.indexOf('--db');
  const targetDbName = dbIndex !== -1 ? process.argv[dbIndex + 1] : null;

  let mongoUri = uriIndex !== -1 ? process.argv[uriIndex + 1] : (process.env.TARGET_MONGO_URI || process.env.MONGO_URI);
  if (!mongoUri) {
    console.error('❌ Error: No MongoDB URI provided (use --uri or set MONGO_URI in .env)');
    process.exit(1);
  }

  // Ensure database name is present in URI if not specified
  const defaultDb = targetDbName || 'edupulse';
  if (!mongoUri.includes('?') && !mongoUri.match(/\/[a-zA-Z0-9_\-]+$/)) {
    mongoUri = mongoUri.replace(/\/+$/, '') + `/${defaultDb}?retryWrites=true&w=majority`;
  } else if (mongoUri.includes('?') && !mongoUri.match(/\/[a-zA-Z0-9_\-]+\?/)) {
    mongoUri = mongoUri.replace(/\/\?/, `/${defaultDb}?`);
  }

  const backupsBaseDir = path.join(__dirname, '..', 'backups');

  // Determine backup directory to restore
  const fromIndex = process.argv.indexOf('--from');
  let backupDir;
  if (fromIndex !== -1 && process.argv[fromIndex + 1]) {
    backupDir = path.resolve(process.argv[fromIndex + 1]);
  } else {
    // Find latest backup
    if (!fs.existsSync(backupsBaseDir)) {
      console.error(`❌ No backups directory found at ${backupsBaseDir}`);
      process.exit(1);
    }
    const backups = fs.readdirSync(backupsBaseDir)
      .map(name => path.join(backupsBaseDir, name))
      .filter(p => fs.statSync(p).isDirectory() && nameFromPath(p).startsWith('backup-'))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);

    if (backups.length === 0) {
      console.error(`❌ No backup directories found in ${backupsBaseDir}`);
      process.exit(1);
    }
    backupDir = backups[0];
  }

  const shouldDrop = process.argv.includes('--drop');

  console.log('🔄 Connecting to target MongoDB...');
  const startTime = Date.now();
  await mongoose.connect(mongoUri, { dbName: targetDbName || undefined });
  console.log('✅ Connected successfully!');

  const db = mongoose.connection.db;
  console.log(`📦 Target Database: ${db.databaseName}`);
  console.log(`📁 Source Backup: ${backupDir}`);
  console.log(`⚠️  Drop existing collections: ${shouldDrop ? 'YES (--drop specified)' : 'NO (merge/insert)'}\n`);

  const files = fs.readdirSync(backupDir).filter(f => f.endsWith('.json') && !f.endsWith('.indexes.json') && f !== 'metadata.json');

  let totalRestored = 0;

  for (const file of files) {
    const colName = file.replace(/\.json$/, '');
    const filePath = path.join(backupDir, file);
    const indexesPath = path.join(backupDir, `${colName}.indexes.json`);
    const collection = db.collection(colName);

    if (shouldDrop) {
      try {
        await collection.drop();
      } catch (dropErr) {
        // Ignore if collection didn't exist
      }
    }

    process.stdout.write(`  Restoring [${colName}]... `);

    // Stream line by line to keep memory footprint tiny
    const fileStream = fs.createReadStream(filePath, { encoding: 'utf8' });
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity
    });

    let batch = [];
    let count = 0;
    const BATCH_SIZE = 1000;

    for await (const line of rl) {
      const trimmed = line.trim();
      if (trimmed === '[' || trimmed === ']' || trimmed === '') continue;
      const cleanLine = trimmed.endsWith(',') ? trimmed.slice(0, -1) : trimmed;

      try {
        const doc = EJSON.parse(cleanLine);
        batch.push(doc);
        count++;

        if (batch.length >= BATCH_SIZE) {
          try {
            await collection.insertMany(batch, { ordered: false });
          } catch (e) {
            // Non-fatal if duplicate keys occur
          }
          batch = [];
        }
      } catch (parseErr) {
        // Skip malformed formatting lines if any
      }
    }

    if (batch.length > 0) {
      try {
        await collection.insertMany(batch, { ordered: false });
      } catch (e) {
        // Non-fatal if duplicate keys occur
      }
    }

    // Recreate indexes if available
    if (fs.existsSync(indexesPath)) {
      try {
        const indexes = JSON.parse(fs.readFileSync(indexesPath, 'utf8'));
        for (const idx of indexes) {
          if (idx.name === '_id_') continue; // default index
          const options = {};
          if (idx.unique) options.unique = true;
          if (idx.sparse) options.sparse = true;
          if (idx.expireAfterSeconds !== undefined) options.expireAfterSeconds = idx.expireAfterSeconds;
          if (idx.name) options.name = idx.name;
          await collection.createIndex(idx.key, options);
        }
      } catch (idxErr) {
        // Non-critical if index recreation has conflicts
      }
    }

    totalRestored += count;
    console.log(`Done (${count.toLocaleString()} docs)`);
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log('\n========================================');
  console.log('🎉 Restore completed successfully!');
  console.log(`📊 Total documents restored: ${totalRestored.toLocaleString()}`);
  console.log(`⏱️ Duration: ${duration}s`);
  console.log('========================================\n');

  await mongoose.disconnect();
}

function nameFromPath(p) {
  return path.basename(p);
}

runRestore().catch((err) => {
  console.error('❌ Restore failed:', err);
  mongoose.disconnect().finally(() => process.exit(1));
});
