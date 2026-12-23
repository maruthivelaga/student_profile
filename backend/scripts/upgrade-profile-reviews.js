#!/usr/bin/env node
'use strict';
async function main(argv = process.argv.slice(2)) {
  const permitted = new Set(['--apply', '--confirm-backup', '--writers-paused']);
  if (argv.some(arg => !permitted.has(arg))) throw Error('Usage: node scripts/upgrade-profile-reviews.js [--apply --confirm-backup --writers-paused]');
  require('../database/environment').loadEnvironment();
  if (process.env.DATABASE_DRIVER !== 'postgres' || process.env.SERVER_MIGRATION_MODE || process.env.REHEARSAL_MODE) {
    throw Error('Use the existing approved PostgreSQL application environment.');
  }
  require('../database/catalog').load();
  const result = await require('../database/profile-review-upgrade').upgrade({
    runId: process.env.PG_APPROVED_RUN_ID, apply: argv.includes('--apply'),
    confirmBackup: argv.includes('--confirm-backup'), writersPaused: argv.includes('--writers-paused'),
  });
  console.log(JSON.stringify(result));
}
if (require.main === module) main().catch(error => {
  const allowed = new Set(['42501', '55P03', 'PROFILE_REVIEW_UPGRADE_REQUIRED']);
  console.error(JSON.stringify({ status: 'UPGRADE_BLOCKED', code: allowed.has(error.code) ? error.code : 'UPGRADE_CHECK_FAILED',
    ...(error.code === 'PROFILE_REVIEW_UPGRADE_REQUIRED' ? { message: error.message } : {}) }));
  process.exitCode = 1;
}).finally(() => require('../database/pool').close());
module.exports = { main };
