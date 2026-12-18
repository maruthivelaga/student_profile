'use strict';
const db=require('../../database/pool');
function fail(message){throw Object.assign(new Error(message),{code:'SERVER_MIGRATION_CHECK'});}
async function approveRun(source,{runId,expectedLegacyCount,names,onProgress},withLock=require('../../database/migration-lock').withMigrationLock){
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(runId||'')||!Number.isSafeInteger(expectedLegacyCount)||expectedLegacyCount<0)fail('Explicit approval run ID and nonnegative accepted legacy-reference count required');
  if(process.env.APP_ALLOW_WRITES||process.env.MIGRATION_WRITES_FROZEN!=='I_CONFIRM_ALL_WRITERS_ARE_BLOCKED')fail('Approval requires application writes disabled and all source/destination writers frozen');
  return withLock(async()=>{
    const engine=require('./engine');
    const run=(await db.query('SELECT * FROM migration.runs WHERE id=$1',[runId])).rows[0];
    if(!run||!['validated','validated_with_legacy_references'].includes(run.status))fail('Only a completed validated run can be approved; approved runs cannot be recopied');
    if(run.source_identity!==source.identity||run.mapping_version!==engine.mappingVersion())fail('Approval source identity or mapping differs');
    if(!Array.isArray(run.source_manifest)||JSON.stringify([...names].sort())!==JSON.stringify([...run.source_manifest].sort()))fail('Approval source collection inventory differs');
    // Revalidate every record under the same session fence; no status-only bypass.
    const report=await engine.validate(source.database,runId,names,{onProgress});
    if(!report.dataIntegrityPassed||(!report.success&&!report.acceptedWithLegacyReferences))fail('Full data validation or explicit legacy acceptance failed');
    if(report.unresolvedLegacyReferences!==expectedLegacyCount)fail('Actual unresolved-reference count differs from the explicitly accepted count');
    const status=expectedLegacyCount?'approved_with_legacy_references':'approved';
    await db.transaction(async()=>{
      const current=(await db.query('SELECT * FROM migration.runs WHERE id=$1 FOR UPDATE',[runId])).rows[0];
      if(!['validated','validated_with_legacy_references'].includes(current?.status)||current.mapping_version!==engine.mappingVersion())fail('Run changed during approval');
      const counts=await require('../../database/legacy-references').summary(db.query);
      if(counts.unresolvedLegacyReferences!==expectedLegacyCount)fail('Unresolved-reference count changed during approval');
      if(Number((await db.query('SELECT count(*) AS n FROM app.change_journal')).rows[0].n))fail('Application writes occurred before approval');
      await db.query(`INSERT INTO migration.approvals(singleton,run_id) VALUES(true,$1)
        ON CONFLICT(singleton) DO UPDATE SET run_id=EXCLUDED.run_id,approved_at=now()`,[runId]);
      await db.query('UPDATE migration.runs SET status=$2 WHERE id=$1',[runId,status]);
    });
    return {...report,status:expectedLegacyCount?'RUN_APPROVED_WITH_LEGACY_REFERENCES':'RUN_APPROVED',approvalRunId:runId,
      acceptedLegacyReferenceCount:expectedLegacyCount,applicationWritesEnabled:false,cutoverPerformed:false};
  });
}
module.exports={approveRun};
