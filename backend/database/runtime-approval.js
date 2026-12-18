'use strict';
const db=require('./pool');
function fail(code,message){throw Object.assign(new Error(message),{code});}
async function assertRuntimeApproval(id,version,env=process.env){
  if(!id)fail('PG_APPROVAL_REQUIRED','An approved PostgreSQL run ID is required');
  const run=(await db.query(`SELECT r.status FROM migration.approvals a JOIN migration.runs r ON r.id=a.run_id
    WHERE a.singleton AND a.run_id=$1 AND r.mapping_version=$2`,[id,version])).rows[0];
  if(run?.status==='approved'){
    if((await require('./legacy-references').summary(db.query)).unresolvedLegacyReferences)fail('PG_LEGACY_ACCEPTANCE_REQUIRED','Legacy references require explicit exception approval');
    return {legacyExceptions:false};
  }
  if(run?.status!=='approved_with_legacy_references')fail('PG_APPROVAL_REQUIRED','PostgreSQL migration is not approved');
  const value=env.PG_ACCEPTED_LEGACY_REFERENCE_COUNT;
  if(!/^[1-9][0-9]*$/.test(value||'')||!Number.isSafeInteger(Number(value)))fail('PG_LEGACY_ACCEPTANCE_REQUIRED','Explicit accepted legacy-reference count required for this approved exception run');
  const counts=await require('./legacy-references').summary(db.query);
  if(counts.unresolvedLegacyReferences>Number(value))fail('PG_LEGACY_COUNT_EXCEEDED','Current unresolved references exceed runtime acceptance');
  return {legacyExceptions:true,...counts};
}
module.exports={assertRuntimeApproval};
