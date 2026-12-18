if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { EJSON } = mongoose.mongo.BSON;

async function runBackup() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error('❌ Error: MONGO_URI is not defined in backend/.env');
    process.exit(1);
  }

  // Parse custom output path if provided: node scripts/backup-db.js --out ./my-backup
  const outIndex = process.argv.indexOf('--out');
  let backupDir;
  if (outIndex !== -1 && process.argv[outIndex + 1]) {
    backupDir = path.resolve(process.argv[outIndex + 1]);
  } else {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    backupDir = path.join(__dirname, '..', 'backups', `backup-${timestamp}`);
  }

  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  console.log('🔄 Connecting to MongoDB...');
  const startTime = Date.now();
  await mongoose.connect(mongoUri);
  console.log('✅ Connected successfully!');

  const db = mongoose.connection.db;
  const dbName = db.databaseName;
  console.log(`📦 Database: ${dbName}`);
  console.log(`📁 Backup destination: ${backupDir}\n`);

  const collections = await db.listCollections().toArray();
  const summary = {
    database: dbName,
    createdAt: new Date().toISOString(),
    collections: {},
    totalDocuments: 0,
    durationMs: 0
  };

  for (const colInfo of collections) {
    const colName = colInfo.name;
    if (colName.startsWith('system.')) continue;

    const collection = db.collection(colName);
    const count = await collection.countDocuments();
    const filePath = path.join(backupDir, `${colName}.json`);
    const indexesPath = path.join(backupDir, `${colName}.indexes.json`);

    process.stdout.write(`  Exporting [${colName}] (${count.toLocaleString()} docs)... `);

    // Export indexes
    try {
      const indexes = await collection.indexes();
      fs.writeFileSync(indexesPath, JSON.stringify(indexes, null, 2), 'utf8');
    } catch (idxErr) {
      // Ignore index export errors if any
    }

    if (count === 0) {
      fs.writeFileSync(filePath, '[]\n', 'utf8');
      summary.collections[colName] = { count: 0, sizeBytes: 3 };
      console.log('Done (0 docs)');
      continue;
    }

    // Stream documents into a valid JSON array using EJSON
    await new Promise((resolve, reject) => {
      const writeStream = fs.createWriteStream(filePath, { encoding: 'utf8' });
      writeStream.write('[\n');

      const cursor = collection.find().stream();
      let isFirst = true;
      let written = 0;

      cursor.on('data', (doc) => {
        const json = EJSON.stringify(doc);
        const chunk = isFirst ? `  ${json}` : `,\n  ${json}`;
        isFirst = false;
        written++;
        if (!writeStream.write(chunk)) {
          cursor.pause();
          writeStream.once('drain', () => cursor.resume());
        }
      });

      cursor.on('error', (err) => {
        writeStream.end();
        reject(err);
      });

      cursor.on('end', () => {
        writeStream.write('\n]\n');
        writeStream.end();
      });

      writeStream.on('finish', () => {
        resolve();
      });

      writeStream.on('error', (err) => {
        reject(err);
      });
    });

    const fileStat = fs.statSync(filePath);
    summary.collections[colName] = {
      count,
      sizeBytes: fileStat.size,
      sizeFormatted: (fileStat.size / (1024 * 1024)).toFixed(2) + ' MB'
    };
    summary.totalDocuments += count;

    console.log(`Done (${(fileStat.size / (1024 * 1024)).toFixed(2)} MB)`);
  }

  summary.durationMs = Date.now() - startTime;
  fs.writeFileSync(
    path.join(backupDir, 'metadata.json'),
    JSON.stringify(summary, null, 2),
    'utf8'
  );

  console.log('\n========================================');
  console.log('🎉 Backup completed successfully!');
  console.log(`📊 Total documents: ${summary.totalDocuments.toLocaleString()}`);
  console.log(`⏱️ Duration: ${(summary.durationMs / 1000).toFixed(1)}s`);
  console.log(`📂 Location: ${backupDir}`);
  console.log('========================================\n');

  await mongoose.disconnect();
}

runBackup().catch((err) => {
  console.error('❌ Backup failed:', err);
  mongoose.disconnect().finally(() => process.exit(1));
});
