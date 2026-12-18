'use strict';
process.env.NODE_ENV='test';process.env.DATABASE_DRIVER='postgres';process.env.APP_ALLOW_WRITES='';process.env.REDIS_DISABLED='true';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const db=require('../database/pool');
const {ObjectId,hash,plain,EJSON}=require('../database/codec');
const {load,catalog}=require('../database/catalog');
const {schemaSQL}=require('../database/schema');
const {ensureRun,copyCollection,validate}=require('../scripts/migration/engine');
const profile=require('../database/server-migration-profile');
function source(documents){return {collection(name){return {find(filter={}){
  const rows=(documents[name]||[]).filter(d=>!filter._id?.$gt||String(d._id)>String(filter._id.$gt));
  return {sort(){return this;},batchSize(){return this;},async close(){},async *[Symbol.asyncIterator](){yield* rows;}};
}};}};}
test('legacy assignments preserve IDs, BSON, duplicate order and recovery; strict defaults, resumability and runtime writes remain protected',async()=>{
  load();const pg=new PGlite();
  db.useTestPool({query:(sql,args)=>pg.query(sql,args),connect:async()=>({query:(sql,args)=>pg.query(sql,args),release(){}}),end:()=>pg.close()},{engine:pg});
  const saved={active:profile.active,assert:profile.assertEnvironment};
  const root=require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'legacy-counsellor-'));
  try {
    await pg.exec(schemaSQL());
    const user=new ObjectId(),counsellorUser=new ObjectId(),student=new ObjectId(),counsellor=new ObjectId(),missing=new ObjectId();
    const documents={
      users:[{_id:user,name:'Synthetic student',email:'student@fixture.test',password:'fixture',role:'STUDENT'},
        {_id:counsellorUser,name:'Synthetic counsellor',email:'counsellor@fixture.test',password:'fixture',role:'COUNSELLOR'}],
      students:[{_id:student,userId:user,rollNumber:'TEST001',branch:'CSE',department:'CSE',year:1,section:'A'}],
      counsellors:[{_id:counsellor,userId:counsellorUser,empCode:'EMP001',name:'Synthetic counsellor',phone:'0000000000',
        assignedStudentIds:[missing,student,missing],assignedRollNumbers:['TEST001','UNKNOWN','TEST001']}]
    };
    const src=source(documents),run='legacy-fixture';
    await ensureRun(run,'synthetic-identity');
    await db.query('UPDATE migration.runs SET source_manifest=$2::jsonb WHERE id=$1',[run,JSON.stringify(Object.keys(documents))]);
    for(const name of ['users','students'])await copyCollection(src,run,name,{batchSize:1});
    // Default remains strict and the entire rejected counsellor is archived atomically.
    await assert.rejects(()=>copyCollection(src,run,'counsellors',{batchSize:1}),e=>e.code==='23503');
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.counsellors')).rows[0].n),0);
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM migration.failures WHERE NOT resolved')).rows[0].n),1);
    profile.active=()=>true;profile.assertEnvironment=()=>({preserveLegacyCounsellorOrphans:true});
    await assert.rejects(()=>copyCollection(src,run,'counsellors',{batchSize:1,onProgress:()=>{throw Error('Synthetic interruption after checkpoint');}}),/interruption/);
    await copyCollection(src,run,'counsellors',{batchSize:1});
    await copyCollection(src,run,'counsellors',{batchSize:1});
    const assignments=(await db.query("SELECT student_id,legacy_student_id FROM app.counsellor_assignments WHERE kind='assignedStudentIds' ORDER BY ordinal")).rows;
    assert.deepEqual(assignments,[{student_id:null,legacy_student_id:String(missing)},{student_id:String(student),legacy_student_id:null},{student_id:null,legacy_student_id:String(missing)}]);
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.students')).rows[0].n),1); // No invented parents.
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM migration.failures WHERE NOT resolved')).rows[0].n),0);
    const read=async()=>(await db.query('SELECT document FROM app.counsellors_documents')).rows[0].document;
    assert.equal(hash(await read()),hash(plain(documents.counsellors[0])));
    const {find}=require('../database/collection');
    assert.equal(hash((await find(catalog.get('counsellors'),{_id:counsellor}))[0]),hash(plain(documents.counsellors[0])));
    // A real FK still rejects arbitrary unresolved values in the relational column.
    await assert.rejects(()=>db.transaction(()=>db.query("UPDATE app.counsellor_assignments SET student_id=$1 WHERE kind='assignedStudentIds' AND ordinal=1",[String(new ObjectId())])),e=>e.code==='23503');
    const report=await validate(src,run,Object.keys(documents));
    assert.equal(report.success,false);assert.equal(report.dataIntegrityPassed,true);assert.equal(report.relationshipsPassed,false);
    assert.equal(report.acceptedWithLegacyReferences,true);assert.equal(report.unresolvedLegacyReferences,2);assert.equal(report.distinctUnresolvedStudentIds,1);
    assert(report.collections.every(r=>r.status==='PASS'));
    assert.equal((await db.query('SELECT status FROM migration.runs')).rows[0].status,'validated_with_legacy_references');
    // A corrupt legacy ID cannot be accepted merely because exception mode is active.
    await db.query("UPDATE app.counsellor_assignments SET legacy_student_id=$1 WHERE kind='assignedStudentIds' AND ordinal=0",[String(new ObjectId())]);
    const corrupt=await validate(src,run,Object.keys(documents));
    assert.equal(corrupt.dataIntegrityPassed,false);assert.equal(corrupt.acceptedWithLegacyReferences,false);
    await db.query("UPDATE app.counsellor_assignments SET legacy_student_id=$1 WHERE kind='assignedStudentIds' AND ordinal=0",[String(missing)]);
    assert.equal((await validate(src,run,Object.keys(documents))).acceptedWithLegacyReferences,true);
    const {exportRecovery}=require('../scripts/migration/export-recovery');
    const dest=require('node:path').join(root,'recovery');
    const manifest=await exportRecovery(dest,run);
    assert.equal(manifest.unresolvedLegacyReferences,2);assert.equal(manifest.validationStatus,'validated_with_legacy_references');
    const recovered=EJSON.parse(require('node:fs').readFileSync(require('node:path').join(dest,manifest.files.counsellors),'utf8').trim(),{relaxed:false});
    assert.equal(hash(recovered),hash(documents.counsellors[0]));
    profile.assertEnvironment=()=>({preserveLegacyCounsellorOrphans:false});
    await assert.rejects(()=>exportRecovery(require('node:path').join(root,'not-approved'),run),/explicit preservation/);
    const strict=await validate(src,run,Object.keys(documents));
    assert.equal(strict.success,false);assert.equal(strict.acceptedWithLegacyReferences,false);
    // Runtime can retain existing legacy IDs, but cannot introduce new orphan IDs or extra duplicates.
    const {write}=require('../database/storage');
    await db.transaction(()=>write(catalog.get('counsellors'),documents.counsellors[0],{journal:false}));
    assert.equal(hash(await read()),hash(plain(documents.counsellors[0])));
    for(const assignedStudentIds of [[new ObjectId()],[missing,missing,missing]]) {
      await assert.rejects(()=>db.transaction(()=>write(catalog.get('counsellors'),{...documents.counsellors[0],assignedStudentIds},{journal:false})),e=>e.code==='23503');
      assert.equal(hash(await read()),hash(plain(documents.counsellors[0])));
    }
    // The exception never applies to other parent relationships.
    await assert.rejects(()=>db.transaction(()=>write(catalog.get('counsellors'),{...documents.counsellors[0],userId:new ObjectId()},{journal:false})),e=>e.code==='23503');
    const args=require('../scripts/migration/server').argumentsFor;
    assert.equal(args(['migrate']).preserveLegacyCounsellorOrphans,false);
    assert.equal(args(['migrate','--preserve-legacy-counsellor-orphans']).preserveLegacyCounsellorOrphans,true);
  }finally{profile.active=saved.active;profile.assertEnvironment=saved.assert;await db.close();}
});
