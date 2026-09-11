/**
 * atlas-backup-scheduler.js
 * Automatically backs up the main production database to MongoDB Atlas
 * on a recurring schedule (every 6 hours by default).
 */

const { runSync } = require('./sync-server-to-atlas');

const INTERVAL_HOURS = parseFloat(process.env.BACKUP_INTERVAL_HOURS || '6');
const INTERVAL_MS = INTERVAL_HOURS * 60 * 60 * 1000;

let isRunning = false;

function formatNextRun(ms) {
  const next = new Date(Date.now() + ms);
  return next.toISOString().replace('T', ' ').replace('Z', ' UTC');
}

async function executeBackup() {
  if (isRunning) {
    console.log(`[${new Date().toISOString()}] ⚠️ A backup is already in progress, skipping this tick.`);
    return;
  }

  isRunning = true;
  console.log(`\n------------------------------------------------------------`);
  console.log(`[${new Date().toISOString()}] ⏰ Triggering scheduled database backup to Atlas...`);
  console.log(`------------------------------------------------------------`);

  try {
    const result = await runSync();
    console.log(`[${new Date().toISOString()}] ✅ Backup finished: ${result.totalDocuments.toLocaleString()} documents backed up in ${result.duration}s.`);
  } catch (err) {
    console.error(`[${new Date().toISOString()}] ❌ Backup failed:`, err.message);
  } finally {
    isRunning = false;
    console.log(`[${new Date().toISOString()}] ⏳ Next backup scheduled in ${INTERVAL_HOURS} hours (${formatNextRun(INTERVAL_MS)})\n`);
  }
}

async function startScheduler() {
  console.log('============================================================');
  console.log('🛡️  MongoDB Atlas Automated Backup Scheduler Service');
  console.log(`⏱️  Frequency: Every ${INTERVAL_HOURS} hours`);
  console.log('============================================================\n');

  // Run immediately on boot
  await executeBackup();

  // Schedule recurring interval
  setInterval(executeBackup, INTERVAL_MS);
}

process.on('SIGINT', () => {
  console.log('\n🛑 Backup scheduler stopped gracefully (SIGINT).');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Backup scheduler stopped gracefully (SIGTERM).');
  process.exit(0);
});

startScheduler();
