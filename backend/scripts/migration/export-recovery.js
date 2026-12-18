#!/usr/bin/env node
'use strict';
// PostgreSQL -> private Extended JSON files only. This utility never connects to MongoDB.
const fs=require('node:fs');
const path=require('node:path');
require('../../database/environment').loadEnvironment();
process.env.DATABASE_DRIVER='postgres';
const db=require('../../database/pool');
const {load,catalog}=require('../../database/catalog');
const {plain,canonical,EJSON,ObjectId}=require('../../database/codec');
const {fromPgTimestamp}=require('../../database/timestamps');

function recoverDocument(original,after,entry) {
  const result={};
  for(const [key,value] of Object.entries(after)) {
    if(original && key in original && canonical(plain(original[key]))===canonical(value)) {result[key]=original[key];continue;}
    const field=entry?.fields[key];
    if(value!==null && (key==='_id' || field?.type==='ObjectId' || field?.ref)) result[key]=new ObjectId(value);
    else if(value!==null && field?.type==='Date') result[key]=fromPgTimestamp(value,{field:key});
    else if(['subjects','applicants'].includes(key) && Array.isArray(value)) {
      result[key]=value.map((child,index)=>recoverDocument(original?.[key]?.[index],child,
        {fields:{_id:{type:'ObjectId'},studentId:{type:'ObjectId'}}}));
    } else if(key==='assignedStudentIds' && Array.isArray(value)) result[key]=value.map(v=>new ObjectId(v));
    else result[key]=value;
  }
  return result;
}
async function exportRecovery(directory,id) {
  const batchSize=require('../../database/config').integer('RECOVERY_BATCH_SIZE',100,1,1000);
  if(require('../../database/rehearsal-profile').active()) require('../../database/rehearsal-profile').assertPurpose('recovery');
  if(!directory || !path.isAbsolute(directory)) throw new Error('RECOVERY_OUTPUT_DIR must be an absolute, private, new directory');
  const root=path.resolve(__dirname,'../../..');
  if(path.resolve(directory)===root || path.resolve(directory).startsWith(root+path.sep)) throw new Error('Recovery exports must be outside the repository and uploads');
  // Require a new directory: never overwrite an existing backup/export.
  fs.mkdirSync(directory,{mode:0o700});
  const handles=new Map();
  const counts={};
  const files={};
  function ensureCollection(collection) {
    if(!handles.has(collection)) {
      const name='collection-'+Buffer.from(collection).toString('hex')+'.ejsonl';
      handles.set(collection,fs.openSync(path.join(directory,name),'wx',0o600));files[collection]=name;counts[collection]=0;
    }
  }
  function append(collection,document) {
    ensureCollection(collection);
    fs.writeSync(handles.get(collection),canonical(document)+'\n');
    counts[collection]=(counts[collection]||0)+1;
  }
  const client=await db.getPool().connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const run=(await client.query('SELECT source_manifest,status,mapping_version FROM migration.runs WHERE id=$1',[id])).rows[0];
    if(!run) throw new Error('Unknown recovery run');
    const legacyAccepted=run.status==='validated_with_legacy_references'&&require('../../database/counsellor-references').preservationAllowed();
    if(!['validated','approved'].includes(run.status)&&!legacyAccepted) throw new Error('Recovery run must be validated or approved; legacy-reference runs require explicit preservation and partial archives cannot be exported as complete');
    if(run.mapping_version!==require('./engine').mappingVersion()) throw new Error('Recovery mapping differs from the validated run');
    const legacy=(await client.query(`SELECT count(*)::int AS occurrences,count(DISTINCT legacy_student_id)::int AS distinct_ids
      FROM app.counsellor_assignments WHERE active AND legacy_student_id IS NOT NULL`)).rows[0];
    const maxSequence=(await client.query('SELECT COALESCE(max(sequence),0)::text AS value FROM app.change_journal')).rows[0].value;
    const collections=[...new Set([...(Array.isArray(run.source_manifest)?run.source_manifest:[]),
      ...(await client.query('SELECT DISTINCT collection FROM migration.source_documents WHERE run_id=$1 UNION SELECT DISTINCT collection FROM app.change_journal',[id])).rows.map(r=>r.collection)])].sort();
    for(const collection of collections) {
      ensureCollection(collection);
      let key='';
      for(;;) {
        const rows=(await client.query(`SELECT s.source_key,s.document,j.operation,j.after_record FROM migration.source_documents s
          LEFT JOIN LATERAL (SELECT operation,after_record FROM app.change_journal j WHERE j.collection=s.collection AND j.legacy_id=s.legacy_id ORDER BY sequence DESC LIMIT 1) j ON true
          WHERE s.run_id=$1 AND s.collection=$2 AND s.source_key>$3 ORDER BY s.source_key LIMIT $4`,[id,collection,key,batchSize])).rows;
        if(!rows.length) break;
        for(const row of rows) {
          if(row.operation==='delete') continue;
          const original=EJSON.deserialize(row.document,{relaxed:false});
          append(collection,row.after_record?recoverDocument(original,row.after_record,catalog.get(collection)):original);
        }
        key=rows.at(-1).source_key;
      }
    }
    let sequence='0';
    for(;;) {
      const rows=(await client.query(`SELECT latest.* FROM (
        SELECT DISTINCT ON(collection,legacy_id) collection,legacy_id,sequence,operation,after_record
        FROM app.change_journal ORDER BY collection,legacy_id,sequence DESC) latest
        WHERE sequence>$1::bigint AND NOT EXISTS(SELECT 1 FROM migration.source_documents s
          WHERE s.run_id=$2 AND s.collection=latest.collection AND s.legacy_id=latest.legacy_id)
        ORDER BY sequence LIMIT $3`,[sequence,id,batchSize])).rows;
      if(!rows.length) break;
      for(const row of rows) if(row.operation!=='delete') append(row.collection,recoverDocument(null,row.after_record,catalog.get(row.collection)));
      sequence=rows.at(-1).sequence;
    }
    await client.query('COMMIT');
    for(const handle of handles.values()) fs.fsyncSync(handle);
    const {createHash}=require('node:crypto');
    const checksums={};
    // Stream files, rather than loading a backup into memory.
    for(const [collection,name] of Object.entries(files)) {
      const digest=createHash('sha256');
      for await(const chunk of fs.createReadStream(path.join(directory,name))) digest.update(chunk);
      checksums[collection]=digest.digest('hex');
    }
    const manifest={runId:id,validationStatus:run.status,unresolvedLegacyReferences:Number(legacy.occurrences),distinctUnresolvedStudentIds:Number(legacy.distinct_ids),
      maxJournalSequence:maxSequence,counts,files,checksums,complete:true,createdAt:new Date().toISOString(),
      restore:'Use the documented isolated recovery importer. Never restore into the original MongoDB database.'};
    fs.writeFileSync(path.join(directory,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
    return manifest;
  } catch(error) {try {await client.query('ROLLBACK');} catch {client._recoveryBroken=true;}throw error;}
  finally {for(const handle of handles.values()) fs.closeSync(handle);client.release(client._recoveryBroken?true:undefined);}
}
if(require.main===module) {
  load();
  if(process.env.RECOVERY_WRITES_FROZEN!=='I_CONFIRM_POSTGRES_WRITERS_ARE_BLOCKED') throw new Error('Freeze all PostgreSQL writers before recovery export');
  exportRecovery(process.env.RECOVERY_OUTPUT_DIR,process.env.MIGRATION_RUN_ID)
    .then(()=>console.log('Recovery export complete; private files and checksums written'))
    .catch(()=>{console.error('Recovery export failed; incomplete exports have no complete manifest');process.exitCode=1;})
    .finally(()=>db.close());
}
module.exports={recoverDocument,exportRecovery};
