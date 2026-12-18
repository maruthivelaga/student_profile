'use strict';
const db = require('../../database/pool');
const { catalog,q } = require('../../database/catalog');
const { canonical,hash,sourceKey,plain,EJSON } = require('../../database/codec');
const { hydrate } = require('../../database/storage');
const VERSION = 'student-profile-relational-v3-legacy-counsellor-references';
function mappingVersion({readFile=require('node:fs').readFileSync}={}) {
  const path=require('node:path');
  const mappingFiles=['database/schema.js','database/storage.js','database/codec.js','database/catalog.js',
    'database/timestamps.js','database/counsellor-references.js','scripts/migration/batch-storage.js'];
  return VERSION+':'+hash({catalog:[...catalog.values()].sort((a,b)=>a.collection.localeCompare(b.collection)),
    code:mappingFiles.map(name=>({file:name,source:readFile(path.join(__dirname,'../..',name),'utf8').replaceAll('\r\n','\n')}))});
}

async function ensureRun(id,identity) {
  const version=mappingVersion();
  const others = await db.query('SELECT id FROM migration.runs WHERE id<>$1 LIMIT 1',[id]);
  if (others.rows.length) throw new Error('Use a fresh PostgreSQL database for a different migration run');
  await db.query('INSERT INTO migration.runs(id,source_identity,mapping_version) VALUES($1,$2,$3) ON CONFLICT(id) DO NOTHING',[id,identity,version]);
  const run = (await db.query('SELECT * FROM migration.runs WHERE id=$1',[id])).rows[0];
  if (run.source_identity !== identity || run.mapping_version !== version) throw new Error('Run source or mapping version differs');
  if (run.status === 'approved') throw new Error('An approved run is immutable');
  // A destination database belongs to one source/run. New source snapshots require a fresh database.
  return run;
}
async function archive(id,collection,document) {
  const key = sourceKey(document._id);
  const digest = hash(document);
  const result = await db.query(`INSERT INTO migration.source_documents(run_id,collection,source_key,legacy_id,document,source_hash)
    VALUES($1,$2,$3,$4,$5::jsonb,$6) ON CONFLICT(run_id,collection,source_key) DO NOTHING RETURNING source_key`,
  [id,collection,key,document._id?._bsontype === 'ObjectId' ? document._id.toHexString() : null,canonical(document),digest]);
  if (!result.rows.length) {
    const old = (await db.query('SELECT source_hash FROM migration.source_documents WHERE run_id=$1 AND collection=$2 AND source_key=$3',[id,collection,key])).rows[0];
    if (old.source_hash !== digest) throw new Error('Source changed after checkpoint; use a fresh destination snapshot');
  }
  return result.rows.length > 0;
}
function collectionOrder(names) {
  const priority = name => name === 'users' ? 0 : name === 'students' ? 1 : name === 'auditlogs' ? 3 : 2;
  return names.sort((a,b) => priority(a)-priority(b) || a.localeCompare(b));
}
async function copyCollection(source,id,name,{ batchSize=100,batchBytes=4*1024*1024,onProgress=()=>{} } = {}) {
  const checkpoint = (await db.query('SELECT * FROM migration.checkpoints WHERE run_id=$1 AND collection=$2',[id,name])).rows[0];
  if (checkpoint?.complete) return;
  const after = checkpoint?.last_key ? EJSON.deserialize(checkpoint.last_key,{ relaxed:false }) : undefined;
  const cursor = source.collection(name).find(after === undefined ? {} : { _id:{ $gt:after } }).sort({ _id:1 }).batchSize(batchSize);
  let batch = [],bytes = 0;
  async function flush() {
    if (!batch.length) return;
    const started=performance.now();
    try {
      await db.transaction(async () => {
        await require('./batch-storage').copyBatch(id,name,batch);
        await db.query(`INSERT INTO migration.checkpoints(run_id,collection,last_key,copied) VALUES($1,$2,$3::jsonb,$4)
          ON CONFLICT(run_id,collection) DO UPDATE SET last_key=EXCLUDED.last_key,copied=migration.checkpoints.copied+EXCLUDED.copied`,
        [id,name,canonical(batch.at(-1)._id),batch.length]);
      });
    } catch (error) {
      // Keep the entire rejected batch recoverable without advancing its checkpoint.
      await db.transaction(async () => {
        for (const document of batch) {
          await archive(id,name,document);
          await db.query(`INSERT INTO migration.failures(run_id,collection,source_key,error_code) VALUES($1,$2,$3,$4)
            ON CONFLICT(run_id,collection,source_key) DO NOTHING`,[id,name,sourceKey(document._id),String(error.code || 'MAPPING_OR_CONFLICT')]);
        }
      });
      throw error;
    }
    const progress={ collection:name,copied:batch.length,canonicalBytes:bytes,durationMs:Number((performance.now()-started).toFixed(2)) };
    batch=[]; bytes=0;
    // Post-commit monitoring must not label an already committed batch as rejected.
    await onProgress(progress);
  }
  try {
    for await (const document of cursor) {
      const size = Buffer.byteLength(canonical(document));
      if (batch.length && (batch.length >= batchSize || bytes+size > batchBytes)) await flush();
      batch.push(document);bytes+=size;
    }
    await flush();
    await db.query(`INSERT INTO migration.checkpoints(run_id,collection,complete) VALUES($1,$2,true)
      ON CONFLICT(run_id,collection) DO UPDATE SET complete=true`,[id,name]);
  } finally { await cursor.close(); }
}
async function validate(source,id,names,{ batchSize=100,onProgress=()=>{} } = {}) {
  const currentRun=(await db.query('SELECT mapping_version FROM migration.runs WHERE id=$1',[id])).rows[0];
  if(currentRun?.mapping_version!==mappingVersion())throw new Error('Validation mapping differs; use a fresh destination for a changed mapping');
  const report = [];
  const validationId=require('node:crypto').randomUUID();
  await db.query('UPDATE migration.runs SET status=\'validating\',validated_at=NULL WHERE id=$1',[id]);
  for (const name of collectionOrder([...new Set([...names,...catalog.keys()])])) {
    const started=performance.now();
    const duplicates=require('./duplicates').duplicateCollector(catalog.get(name),validationId,name,{batchSize});
    const row = { sourceCollection:name,destinationTable:catalog.has(name) ? 'app.'+name : null,
      sourceCount:0,destinationCount:0,matchingRecords:0,missingRecords:0,duplicateRecords:0,mismatchedRecords:0,failedRecords:0,extraRecords:0,status:'FAIL' };
    const exists = names.includes(name);
    const issue=async(document,code)=>db.query(`INSERT INTO migration.validation_issues(validation_id,run_id,collection,source_key,issue_code)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,[validationId,id,name,sourceKey(document._id),code]);
    const cursor = exists ? source.collection(name).find({}).sort({ _id:1 }).batchSize(batchSize) : null;
    let pending=[],pendingBytes=0;
    async function checkBatch() {
      if(!pending.length)return;
      const documents=pending;pending=[];pendingBytes=0;
      await db.transaction(async()=>{
      const keys=documents.map(d=>sourceKey(d._id));
      await db.query(`INSERT INTO migration.validation_seen(validation_id,collection,source_key)
        SELECT $1,$2,value FROM jsonb_array_elements_text($3::jsonb)`,[validationId,name,JSON.stringify(keys)]);
      const archives=(await db.query(`SELECT source_key,source_hash,document FROM migration.source_documents
        WHERE run_id=$1 AND collection=$2 AND source_key=ANY($3::text[])`,[id,name,keys])).rows;
      const archivedByKey=new Map(archives.map(r=>[r.source_key,r]));
      const projectedRows=catalog.has(name)?(await db.query(`SELECT "_id",document FROM app.${q(name+'_documents')}
        WHERE "_id"=ANY($1::text[])`,[documents.map(d=>plain(d._id))])).rows:[];
      const projectedById=new Map(projectedRows.map(r=>[r._id,r.document]));
      for(const document of documents) {
        row.sourceCount++;
        await duplicates.add(document);
        const archived=archivedByKey.get(sourceKey(document._id));
        if(!archived){row.missingRecords++;await issue(document,'ARCHIVE_MISSING');continue;}
        if(archived.source_hash!==hash(document)||hash(EJSON.deserialize(archived.document,{relaxed:false}))!==hash(document)) {row.mismatchedRecords++;await issue(document,'ARCHIVE_CONTENT_MISMATCH');continue;}
        if(!catalog.has(name)){row.failedRecords++;await issue(document,'UNMAPPED_COLLECTION');continue;}
        const projected=projectedById.get(plain(document._id));
        if(!projected){row.missingRecords++;await issue(document,'APPLICATION_RECORD_MISSING');}
        else if(hash(plain(document))!==hash(plain(hydrate(catalog.get(name),projected)))) {row.mismatchedRecords++;await issue(document,'APPLICATION_CONTENT_MISMATCH');}
        else row.matchingRecords++;
      }
      });
    }
    try {
      if (cursor) for await (const document of cursor) {
        const size=Buffer.byteLength(canonical(document));
        if(pending.length&&(pending.length>=batchSize||pendingBytes+size>4*1024*1024))await checkBatch();
        pending.push(document);pendingBytes+=size;
      }
      await checkBatch();
    } finally { if (cursor) await cursor.close(); }
    await db.transaction(async()=>{
    Object.assign(row,await duplicates.finish());
    row.duplicateRecords=row.sourceDuplicateRecords+row.destinationDuplicateRecords;
    row.destinationCount = catalog.has(name) ? Number((await db.query(`SELECT count(*) AS count FROM app.${q(name+'_documents')}`)).rows[0].count) : 0;
    const extraArchives=await db.query(`INSERT INTO migration.validation_issues(validation_id,run_id,collection,source_key,issue_code)
      SELECT $3,s.run_id,s.collection,s.source_key,'ARCHIVE_EXTRA' FROM migration.source_documents s
      WHERE s.run_id=$1 AND s.collection=$2 AND NOT EXISTS(SELECT 1 FROM migration.validation_seen v
      WHERE v.validation_id=$3 AND v.collection=s.collection AND v.source_key=s.source_key)`,[id,name,validationId]);
    row.extraArchiveRecords=Number((await db.query('SELECT count(*) AS count FROM migration.validation_issues WHERE validation_id=$1 AND collection=$2 AND issue_code=\'ARCHIVE_EXTRA\'',[validationId,name])).rows[0].count);
    row.extraDestinationRecords=catalog.has(name)?Number((await db.query(`SELECT count(*) AS count FROM app.${q(name+'_documents')} t
      WHERE NOT EXISTS(SELECT 1 FROM migration.source_documents s JOIN migration.validation_seen v ON v.source_key=s.source_key AND v.collection=s.collection
        AND v.validation_id=$3 WHERE s.run_id=$1 AND s.collection=$2 AND s.legacy_id=t."_id")`,[id,name,validationId])).rows[0].count):0;
    row.extraRecords=row.extraArchiveRecords+row.extraDestinationRecords;
    row.failedRecords += Number((await db.query('SELECT count(*) AS count FROM migration.failures WHERE run_id=$1 AND collection=$2 AND NOT resolved',[id,name])).rows[0].count);
    row.status = catalog.has(name) && row.sourceCount === row.destinationCount && row.matchingRecords === row.sourceCount &&
      !row.missingRecords && !row.mismatchedRecords && !row.failedRecords && !row.extraRecords && !row.duplicateRecords ? 'PASS' : 'FAIL';
    row.durationMs=Number((performance.now()-started).toFixed(2));
    });
    report.push(row);await onProgress({ collection:name,status:row.status });
  }
  // AuditLog's polymorphic reference cannot use an ordinary FK. Validate model + identifier together.
  let orphanAuditReferences = 0;
  const audits = await db.query('SELECT DISTINCT "achievementModel" AS model FROM app.auditlogs WHERE NOT _deleted');
  for (const { model } of audits.rows) {
    const target = [...catalog.values()].find(e => e.name === model);
    if (!target) {
      orphanAuditReferences+=Number((await db.query('SELECT count(*) AS count FROM app.auditlogs WHERE NOT _deleted AND "achievementModel"=$1',[model])).rows[0].count);
      continue;
    }
    const result = await db.query(`SELECT count(*) AS count FROM app.auditlogs a LEFT JOIN app.${q(target.collection)} t
      ON t."_id"=a."achievementId" AND NOT t._deleted WHERE NOT a._deleted AND a."achievementModel"=$1 AND t."_id" IS NULL`,[model]);
    orphanAuditReferences += Number(result.rows[0].count);
  }
  const journalWrites = Number((await db.query('SELECT count(*) AS count FROM app.change_journal')).rows[0].count);
  const legacy=(await db.query(`SELECT count(*)::int AS occurrences,count(DISTINCT legacy_student_id)::int AS distinct_ids
    FROM app.counsellor_assignments WHERE active AND legacy_student_id IS NOT NULL`)).rows[0];
  const unresolvedLegacyReferences=Number(legacy.occurrences),distinctUnresolvedStudentIds=Number(legacy.distinct_ids);
  const dataIntegrityPassed=report.every(r => r.status === 'PASS') && !orphanAuditReferences && !journalWrites;
  const relationshipsPassed=!orphanAuditReferences&&!unresolvedLegacyReferences;
  const success=dataIntegrityPassed&&relationshipsPassed;
  const acceptedWithLegacyReferences=dataIntegrityPassed&&!!unresolvedLegacyReferences&&require('../../database/counsellor-references').preservationAllowed();
  const status=success?'validated':acceptedWithLegacyReferences?'validated_with_legacy_references':'validation_failed';
  await db.query('UPDATE migration.runs SET status=$2,validated_at=CASE WHEN $2 IN (\'validated\',\'validated_with_legacy_references\') THEN now() ELSE NULL END WHERE id=$1',[id,status]);
  return { runId:id,validationId,mappingVersion:mappingVersion(),success,dataIntegrityPassed,relationshipsPassed,acceptedWithLegacyReferences,
    unresolvedLegacyReferences,distinctUnresolvedStudentIds,orphanAuditReferences,journalWrites,collections:report,validatedAt:new Date().toISOString() };
}
module.exports = { VERSION,mappingVersion,ensureRun,archive,collectionOrder,copyCollection,validate };
