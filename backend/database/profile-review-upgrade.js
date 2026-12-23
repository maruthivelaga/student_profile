'use strict';
const db = require('./pool');
const { get, q } = require('./catalog');
const { documentExpression } = require('./storage');

// Pinned to the last approved mapping before profile reviews, and the exact
// additive feature mapping. Unrelated mapping changes require their own upgrade.
const FROM_VERSION = 'student-profile-relational-v4-legacy-profile-references:e810b8490716b2050187d5c75a4d2afa75586328d79cb60040c3b5d69d2075a8';
const TO_VERSION = 'student-profile-relational-v4-legacy-profile-references:6fa508eda69b3446bcbc45599e7e892f0176add8ebd71be7d5517afb123cfa68';
const FEATURE = 'profile-document-reviews-v1';
const registrySQL = `CREATE TABLE IF NOT EXISTS migration.schema_upgrades (
  run_id text NOT NULL REFERENCES migration.runs(id), feature text NOT NULL,
  from_mapping_version text NOT NULL, to_mapping_version text NOT NULL,
  profile_count bigint NOT NULL, approved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(run_id,feature), UNIQUE(run_id,to_mapping_version))`;
const fail = message => { throw Object.assign(new Error(message), { code: 'PROFILE_REVIEW_UPGRADE_REQUIRED' }); };

function profileViewSQL() {
  const entry = get('profiles');
  const columns = ['t._present', 't._extra', 't._deleted', 't.legacy_student_id',
    ...Object.keys(entry.fields).filter(key => key !== 'profileDocumentReviews').map(key =>
      key === 'studentId' ? 'COALESCE(t."studentId",t.legacy_student_id) AS "studentId"' : `t.${q(key)}`)];
  return `CREATE OR REPLACE VIEW app.profiles_documents AS SELECT ${columns.join(',')},
    ${documentExpression(entry)} AS document, t."profileDocumentReviews"
    FROM app.profiles t WHERE NOT t._deleted`;
}

async function inspect(runId, env = process.env) {
  if (require('../scripts/migration/engine').mappingVersion() !== TO_VERSION) fail('This build is not the pinned profile-review mapping. Build the current backend first.');
  const run = (await db.query(`SELECT r.status,r.mapping_version FROM migration.approvals a
    JOIN migration.runs r ON r.id=a.run_id WHERE a.singleton AND a.run_id=$1`, [runId])).rows[0];
  if (!run || !['approved', 'approved_with_legacy_references'].includes(run.status)) fail('The configured migration run must already be approved.');
  if (![FROM_VERSION, TO_VERSION].includes(run.mapping_version)) fail('The installed mapping is not a supported predecessor. No changes were made.');
  await require('./runtime-approval').assertRuntimeApproval(runId, run.mapping_version, env);
  const column = (await db.query(`SELECT data_type FROM information_schema.columns
    WHERE table_schema='app' AND table_name='profiles' AND column_name='profileDocumentReviews'`)).rows[0];
  if (column && column.data_type !== 'jsonb') fail('The existing review column has an unexpected type.');
  const viewColumn = (await db.query(`SELECT column_name FROM information_schema.columns
    WHERE table_schema='app' AND table_name='profiles_documents' AND column_name='profileDocumentReviews'`)).rows[0];
  const registry = (await db.query("SELECT to_regclass('migration.schema_upgrades') AS name")).rows[0].name;
  const audit = registry && (await db.query(`SELECT from_mapping_version,to_mapping_version FROM migration.schema_upgrades
    WHERE run_id=$1 AND feature=$2`, [runId, FEATURE])).rows[0];
  if (audit && (audit.from_mapping_version !== FROM_VERSION || audit.to_mapping_version !== TO_VERSION)) fail('A different schema upgrade is recorded for this feature.');
  return {
    status: column && viewColumn && (run.mapping_version === TO_VERSION || audit) ? 'ALREADY_APPLIED' : 'READY',
    reviewColumnPresent: Boolean(column), reviewViewUpdated: Boolean(viewColumn),
    runtimeMappingApproved: Boolean(column && viewColumn && (run.mapping_version === TO_VERSION || audit)),
    profileCount: Number((await db.query('SELECT count(*) AS n FROM app.profiles WHERE NOT _deleted')).rows[0].n),
    originalApprovalPreserved: true,
  };
}

async function upgrade({ runId, apply = false, confirmBackup = false, writersPaused = false, env = process.env }) {
  if (!runId) fail('PG_APPROVED_RUN_ID must identify the existing approved run.');
  if (!apply) return db.transaction(async () => {
    await db.query('SET TRANSACTION READ ONLY');
    return inspect(runId, env);
  });
  if (!confirmBackup || !writersPaused) fail('Applying this schema upgrade requires --confirm-backup and --writers-paused.');
  return db.transaction(async () => {
    await db.query("SET LOCAL lock_timeout='10s'");
    await db.query('SELECT pg_advisory_xact_lock(728192)');
    await db.query('LOCK TABLE migration.runs,migration.approvals IN SHARE MODE');
    await db.query('LOCK TABLE app.profiles IN ACCESS EXCLUSIVE MODE');
    const plan = await inspect(runId, env);
    if (plan.status === 'ALREADY_APPLIED') return plan;
    // Compare the complete reconstructed documents before and after the DDL.
    // Do not rewrite profiles, migration archives, run fingerprints or approvals.
    await db.query('CREATE TEMP TABLE profile_review_before ON COMMIT DROP AS SELECT "_id",document FROM app.profiles_documents');
    await db.query('ALTER TABLE app.profiles ADD COLUMN IF NOT EXISTS "profileDocumentReviews" jsonb');
    await db.query(profileViewSQL());
    const changed = (await db.query(`SELECT count(*) AS n FROM (
      (SELECT "_id",document FROM profile_review_before EXCEPT SELECT "_id",document FROM app.profiles_documents)
      UNION ALL
      (SELECT "_id",document FROM app.profiles_documents EXCEPT SELECT "_id",document FROM profile_review_before)
    ) differences`)).rows[0].n;
    if (Number(changed)) fail('Profile contents changed during schema upgrade; all changes rolled back.');
    await db.query(registrySQL);
    // Give the same explicit approval readers access to this audit, without
    // granting application roles schema ownership or permission to approve it.
    const readers = (await db.query(`SELECT DISTINCT grantee FROM information_schema.role_table_grants
      WHERE table_schema='migration' AND table_name='approvals' AND privilege_type='SELECT'
        AND grantee<>current_user AND grantee<>'PUBLIC'`)).rows;
    for (const { grantee } of readers) {
      await db.query(`GRANT SELECT ON migration.schema_upgrades TO ${q(grantee)}`);
    }
    await db.query(`INSERT INTO migration.schema_upgrades(run_id,feature,from_mapping_version,to_mapping_version,profile_count)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(run_id,feature) DO NOTHING`, [runId, FEATURE, FROM_VERSION, TO_VERSION, plan.profileCount]);
    await require('./runtime-approval').assertRuntimeApproval(runId, TO_VERSION, env);
    return { ...plan, status: 'APPLIED', reviewColumnPresent: true, reviewViewUpdated: true, runtimeMappingApproved: true, existingProfilesUnchanged: true };
  });
}

module.exports = { FROM_VERSION, TO_VERSION, FEATURE, upgrade, profileViewSQL };
