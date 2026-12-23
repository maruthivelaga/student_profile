'use strict';
Object.assign(process.env, { NODE_ENV: 'test', DATABASE_DRIVER: 'postgres', APP_ALLOW_WRITES: '', REDIS_DISABLED: 'true' });
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const db = require('../database/pool');
const { load } = require('../database/catalog');
const { schemaSQL } = require('../database/schema');
const upgrade = require('../database/profile-review-upgrade');
const { assertRuntimeApproval } = require('../database/runtime-approval');

async function fixture(fn) {
  load();
  const pg = new PGlite();
  let tail = Promise.resolve();
  db.useTestPool({ query: (sql, args) => pg.query(sql, args), async connect() {
    const previous = tail;
    let release;
    tail = new Promise(resolve => { release = resolve; });
    await previous;
    return { query: (sql, args) => pg.query(sql, args), release };
  }, end: () => pg.close() }, { engine: pg });
  try {
    await pg.exec(schemaSQL());
    const User = require('../dist/models/User').default;
    const Student = require('../dist/models/Student').default;
    const Profile = require('../dist/models/Profile').default;
    const user = await User.create({ name: 'Upgrade Fixture', email: 'upgrade@fixture.test', password: 'fixture', role: 'STUDENT' });
    const student = await Student.create({ userId: user._id, rollNumber: 'UPGRADE001', branch: 'CSE', department: 'CSE', year: 4, section: 'A' });
    await Profile.create({ studentId: student._id, tenthMarksImageUrl: '/uploads/existing-10th.png', interMarksImageUrl: '/uploads/existing-inter.png' });
    await db.query('UPDATE app.profiles SET _present=array_remove(_present,$1)', ['profileDocumentReviews']);
    await db.query('DROP VIEW app.profiles_documents');
    await db.query('ALTER TABLE app.profiles DROP COLUMN "profileDocumentReviews"');
    await db.query(upgrade.profileViewSQL().replace(', t."profileDocumentReviews"', ''));
    await db.query(`INSERT INTO migration.runs(id,source_identity,mapping_version,status) VALUES($1,$2,$3,$4)`,
      ['approved-fixture', 'synthetic-original-source', upgrade.FROM_VERSION, 'approved']);
    await db.query('INSERT INTO migration.approvals(singleton,run_id) VALUES(true,$1)', ['approved-fixture']);
    await fn();
  } finally { await db.close(); }
}
const options = { runId: 'approved-fixture', apply: true, confirmBackup: true, writersPaused: true };
const columnExists = async () => Boolean((await db.query(`SELECT column_name FROM information_schema.columns
  WHERE table_schema='app' AND table_name='profiles' AND column_name='profileDocumentReviews'`)).rows.length);

test('the targeted schema upgrade preserves existing photos, original approvals and runtime write gates', async () => fixture(async () => {
  assert.equal(require('../scripts/migration/engine').mappingVersion(), upgrade.TO_VERSION);
  const approvalBefore = (await db.query('SELECT * FROM migration.approvals')).rows;
  const runsBefore = (await db.query('SELECT * FROM migration.runs')).rows;
  const profilesBefore = (await db.query('SELECT document FROM app.profiles_documents ORDER BY "_id"')).rows;
  await db.query('CREATE ROLE profile_review_runtime');
  await db.query('GRANT USAGE ON SCHEMA migration TO profile_review_runtime');
  await db.query('GRANT SELECT ON migration.approvals TO profile_review_runtime');
  const plan = await upgrade.upgrade({ runId: options.runId });
  assert.equal(plan.status, 'READY');
  assert.equal(plan.profileCount, 1);
  assert.equal(plan.reviewColumnPresent, false);
  assert.equal(await columnExists(), false);
  await assert.rejects(() => assertRuntimeApproval(options.runId, upgrade.TO_VERSION), e => e.code === 'PG_APPROVAL_REQUIRED');
  await assert.rejects(() => upgrade.upgrade({ ...options, writersPaused: false }), /writers-paused/);
  const result = await upgrade.upgrade(options);
  assert.equal(result.status, 'APPLIED');
  assert.equal(result.existingProfilesUnchanged, true);
  assert.equal(await columnExists(), true);
  assert.deepEqual((await db.query('SELECT document FROM app.profiles_documents ORDER BY "_id"')).rows, profilesBefore);
  assert.deepEqual((await db.query('SELECT * FROM migration.approvals')).rows, approvalBefore);
  assert.deepEqual((await db.query('SELECT * FROM migration.runs')).rows, runsBefore);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM migration.schema_upgrades')).rows[0].n, 1);
  const privileges = (await db.query(`SELECT
    has_table_privilege('profile_review_runtime','migration.schema_upgrades','SELECT') AS can_read,
    has_table_privilege('profile_review_runtime','migration.schema_upgrades','INSERT') AS can_approve`)).rows[0];
  assert.equal(privileges.can_read, true);
  assert.equal(privileges.can_approve, false);
  assert.deepEqual(await assertRuntimeApproval(options.runId, upgrade.TO_VERSION), { legacyExceptions: false });
  assert.deepEqual(await assertRuntimeApproval(options.runId, upgrade.FROM_VERSION), { legacyExceptions: false });
  await assert.rejects(() => assertRuntimeApproval(options.runId, 'unrelated-mapping'), e => e.code === 'PG_APPROVAL_REQUIRED');
  await assert.rejects(() => assertRuntimeApproval('another-run', upgrade.TO_VERSION), e => e.code === 'PG_APPROVAL_REQUIRED');
  assert.equal((await upgrade.upgrade(options)).status, 'ALREADY_APPLIED');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM migration.schema_upgrades')).rows[0].n, 1);
  assert.equal(process.env.APP_ALLOW_WRITES, '');
  const profile = (await require('../dist/models/Profile').default.findOne({})).toObject();
  const documents = require('../dist/services/profileDocumentService').getProfileDocuments(profile);
  assert.equal(documents.length, 2);
  assert(documents.every(doc => doc.status === 'PENDING' && doc.proofUrl));
}));

test('a failed upgrade rolls back both schema changes and its audit entry', async () => fixture(async () => {
  const original = db.query;
  db.query = (sql, args) => {
    if (sql.includes('INSERT INTO migration.schema_upgrades')) throw Error('Synthetic audit failure');
    return original(sql, args);
  };
  try { await assert.rejects(() => upgrade.upgrade(options), /Synthetic audit failure/); }
  finally { db.query = original; }
  assert.equal(await columnExists(), false);
  assert.equal((await db.query("SELECT to_regclass('migration.schema_upgrades') AS name")).rows[0].name, null);
  assert.equal((await db.query('SELECT mapping_version FROM migration.runs')).rows[0].mapping_version, upgrade.FROM_VERSION);
}));

test('unknown predecessors and missing legacy acceptance cannot authorize the upgrade', async () => fixture(async () => {
  await db.query('UPDATE migration.runs SET mapping_version=$1', ['unrelated-approved-mapping']);
  await assert.rejects(() => upgrade.upgrade(options), /supported predecessor/);
  assert.equal(await columnExists(), false);
  await db.query('UPDATE migration.runs SET mapping_version=$1,status=$2', [upgrade.FROM_VERSION, 'approved_with_legacy_references']);
  await assert.rejects(() => upgrade.upgrade({ ...options, env: {} }), e => e.code === 'PG_LEGACY_ACCEPTANCE_REQUIRED');
  assert.equal(await columnExists(), false);
  assert.equal((await upgrade.upgrade({ ...options, env: { PG_ACCEPTED_LEGACY_REFERENCE_COUNT: '1' } })).status, 'APPLIED');
  await assert.rejects(() => assertRuntimeApproval(options.runId, upgrade.TO_VERSION, {}), e => e.code === 'PG_LEGACY_ACCEPTANCE_REQUIRED');
}));
