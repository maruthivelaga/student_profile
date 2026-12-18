#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
require('../../database/environment').loadEnvironment();
// Loading schema definitions must never establish a MongoDB connection.
process.env.DATABASE_DRIVER = 'postgres';
const db = require('../../database/pool');
const { load,catalog } = require('../../database/catalog');
const { schemaSQL } = require('../../database/schema');
const { integer } = require('../../database/config');
const { openSource } = require('./source');
const { mappingVersion,ensureRun,collectionOrder,copyCollection,validate } = require('./engine');
const { plain,canonical } = require('../../database/codec');
const rehearsal=require('../../database/rehearsal-profile');
const {withMigrationLock}=require('../../database/migration-lock');

function output(name,value) {
  const directory = process.env.MIGRATION_OUTPUT_DIR;
  if (!directory || !path.isAbsolute(directory)) throw new Error('MIGRATION_OUTPUT_DIR must be an explicit absolute path outside production data and uploads');
  const uploads = path.resolve(__dirname,'../../uploads');
  if (path.resolve(directory) === uploads || path.resolve(directory).startsWith(uploads + path.sep)) throw new Error('Migration reports cannot be stored in uploads');
  fs.mkdirSync(directory,{ recursive:true,mode:0o700 });
  const filename = path.join(directory,`${name}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`);
  fs.writeFileSync(filename,JSON.stringify(value,null,2)+'\n',{ flag:'wx',mode:0o600 });
  console.log(`${name}: report saved`);
}
function freezeRequired() {
  if (process.env.MIGRATION_WRITES_FROZEN !== 'I_CONFIRM_ALL_WRITERS_ARE_BLOCKED') throw new Error('A verified source write freeze is required');
}
async function main() {
  const command = process.argv[2];
  load();
  if (command === 'schema:print') { process.stdout.write(schemaSQL()+'\n');return; }
  if (command === 'catalog') {
    output('catalog',[...catalog.values()]);return;
  }
  if (command === 'schema') {
    if(rehearsal.active()) {
      rehearsal.assertPurpose('setup');
      await require('./neon-preflight').assertFreshDestination();
    }
    if (process.env.MIGRATION_ALLOW_SCHEMA_SETUP !== 'yes') throw new Error('Set MIGRATION_ALLOW_SCHEMA_SETUP=yes for explicit additive setup');
    await db.transaction(async () => { await db.query('SELECT pg_advisory_xact_lock(728191)');await db.query(schemaSQL()); });
    console.log('Additive PostgreSQL schema setup completed');return;
  }
  const id = process.env.MIGRATION_RUN_ID;
  if (!id || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('MIGRATION_RUN_ID is required (letters, numbers, underscore, hyphen)');
  if (command === 'approve') {
    if(rehearsal.active()) throw new Error('Rehearsal uses read-only validated-run smoke testing; application approval is disabled');
    freezeRequired();
    if (process.env.MIGRATION_APPROVE !== id) throw new Error('MIGRATION_APPROVE must equal the reviewed run ID');
    await db.transaction(async () => {
      const acquired=(await db.query('SELECT pg_try_advisory_xact_lock(728192) AS acquired')).rows[0].acquired;
      if(!acquired) throw new Error('Migration or validation is still running');
      const run = (await db.query('SELECT * FROM migration.runs WHERE id=$1 FOR UPDATE',[id])).rows[0];
      if (run?.status !== 'validated') throw new Error('Only a successfully validated run may be approved');
      if (Date.now()-new Date(run.validated_at).getTime()>15*60*1000) throw new Error('Validation is older than 15 minutes; validate again under write freeze');
      await db.query('INSERT INTO migration.approvals(singleton,run_id) VALUES(true,$1) ON CONFLICT(singleton) DO UPDATE SET run_id=EXCLUDED.run_id,approved_at=now()',[id]);
      await db.query('UPDATE migration.runs SET status=\'approved\' WHERE id=$1',[id]);
    });
    console.log('Run approved for manual application startup; no deployment performed');return;
  }
  if (!['inspect','dry-run','execute','validate'].includes(command)) throw new Error('Unknown migration command');
  if(rehearsal.active()) {
    rehearsal.assertPurpose('migration');
    if(command==='execute' && process.env.REHEARSAL_EXECUTE_APPROVED!=='I_APPROVE_TEST_DATA_COPY') throw new Error('Separate test data-copy approval is required');
  }
  if (command === 'execute' || command === 'validate') freezeRequired();
  // Validate output location before any database work.
  if (!process.env.MIGRATION_OUTPUT_DIR || !path.isAbsolute(process.env.MIGRATION_OUTPUT_DIR)) throw new Error('Absolute MIGRATION_OUTPUT_DIR is required');
  const source = await openSource();
  try {
    output('source-permission',source.sourcePermission);
    const descriptors = await source.database.listCollections({}, { nameOnly:false }).toArray();
    if (descriptors.some(c => c.type !== 'collection' || c.name.startsWith('system.'))) throw new Error('Views, special or system collections require an explicit migration mapping');
    const names = descriptors.map(c => c.name);
    const batchSize = integer('MIGRATION_BATCH_SIZE',100,1,1000);
    if (command === 'inspect' || command === 'dry-run') {
      const collections=[];
      for (const name of collectionOrder(names)) {
        const collection = source.database.collection(name);
        const fields = {};
        let count=0,bytes=0,mappingErrors=0;
        const dateIssues=new Map();
        for await (const document of collection.find({}).batchSize(batchSize)) {
          count++;bytes+=Buffer.byteLength(canonical(document));
          for (const [key,value] of Object.entries(document)) {
            const type = value === null ? 'null' : value?._bsontype || (Array.isArray(value) ? 'array' : value instanceof Date ? 'date' : typeof value);
            (fields[key] ||= {})[type] = ((fields[key] || {})[type] || 0)+1;
          }
          try {
            if(catalog.has(name)) require('../../database/storage').checkDocument(catalog.get(name),document,{source:true});
            else plain(document);
          } catch(error) {
            mappingErrors++;
            if(/^DATE_[A-Z_]+$/.test(error.code||'') && catalog.get(name)?.fields[error.field]?.type==='Date') {
              const key=error.field+':'+error.code;
              dateIssues.set(key,{field:error.field,code:error.code,count:(dateIssues.get(key)?.count||0)+1});
            }
          }
        }
        const indexes=await collection.indexes();
        const duplicates=await require('./duplicates').inspectSourceDuplicates(collection,indexes);
        collections.push({ name,count,canonicalBytes:bytes,fields,indexes,duplicates,mapped:catalog.has(name),mappingErrors,dateIssues:[...dateIssues.values()] });
      }
      // Read-only database stats may be unavailable even for some read roles; report that explicitly.
      let stats;
      try { const s=await source.database.command({dbStats:1,scale:1});stats={ dataSize:s.dataSize,storageSize:s.storageSize,indexSize:s.indexSize }; }
      catch { stats={ unavailable:'Existing account lacks dbStats permission' }; }
      output(command,{ topology:source.topology,sourceIdentity:source.identity,sourcePermission:source.sourcePermission,mappingVersion:mappingVersion(),collections,stats,
        note:command === 'dry-run' ? 'Read-only BSON/type/required-field/embedded-shape preflight; uniqueness, foreign keys and API behavior require a rehearsal destination' : undefined });
      if (collections.some(c => !c.mapped || c.mappingErrors || c.duplicates.some(d=>d.status!=='MEASURED'||d.duplicateRecords))) process.exitCode=1;
      return;
    }
    if (integer('PG_POOL_MAX',5,1,30)<2) throw new Error('Migration requires PG_POOL_MAX of at least 2');
    for (const descriptor of descriptors) {
      if(descriptor.options?.capped || descriptor.options?.timeseries || descriptor.options?.clusteredIndex) throw new Error('Special collection options require explicit mapping');
      const indexes=await source.database.collection(descriptor.name).indexes();
      for (const index of indexes) {
        if(index.expireAfterSeconds!==undefined) throw new Error('TTL source requires an independent frozen snapshot; do not reconfigure original MongoDB');
        if(index.unique && index.name!=='_id_') {
          const mapped=catalog.get(descriptor.name)?.indexes.some(([fields,options])=>options.unique && JSON.stringify(Object.keys(fields))===JSON.stringify(Object.keys(index.key)));
          if(!mapped || index.sparse || index.partialFilterExpression || index.collation) throw new Error('Unmapped source unique-index semantics require explicit review');
        }
      }
    }
    await withMigrationLock(async()=>{
    await ensureRun(id,source.identity);
    const progress = value => console.log(JSON.stringify(value));
    if (command === 'execute') {
      const run = (await db.query('SELECT source_manifest FROM migration.runs WHERE id=$1',[id])).rows[0];
      const manifest = names.slice().sort();
      if (Array.isArray(run.source_manifest) && JSON.stringify(run.source_manifest) !== JSON.stringify(manifest)) throw new Error('Source collection inventory changed; use a fresh snapshot');
      await db.query('UPDATE migration.runs SET source_manifest=$2::jsonb,status=\'copying\',validated_at=NULL WHERE id=$1',[id,JSON.stringify(manifest)]);
      const journal = await db.query('SELECT 1 FROM app.change_journal LIMIT 1');
      if (journal.rows.length) throw new Error('Destination has application writes; migration refuses to alter it');
      for (const name of collectionOrder(names)) await copyCollection(source.database,id,name,{batchSize,onProgress:progress});
      console.log('Copy complete; independent validation is still required');
    } else {
      const manifest = (await db.query('SELECT source_manifest FROM migration.runs WHERE id=$1',[id])).rows[0].source_manifest;
      const report = await validate(source.database,id,[...new Set([...names,...(Array.isArray(manifest)?manifest:[])])],{batchSize,onProgress:progress});
      output('validation',{...report,sourcePermission:source.sourcePermission});
      if (!report.success&&!report.acceptedWithLegacyReferences) process.exitCode=1;
    }
    });
  } finally {
    await source.client.close();
  }
}
if (require.main === module) main().catch(error => {
  // Database errors can contain document values, SQL parameters, passwords or full URIs.
  console.error(JSON.stringify({ status:'FAILED',code:/^[A-Z0-9_]{2,40}$/.test(String(error.code))?error.code:'SAFE_FAILURE',
    message: error.name === 'Error' && !error.code && !/mongodb|postgres(?:ql)?:\/\/|password|credential/i.test(error.message) ? error.message : 'Operation failed. Check prerequisites and permissions; raw database error suppressed.' }));
  process.exitCode=1;
}).finally(() => db.close());
module.exports = { main,freezeRequired };
