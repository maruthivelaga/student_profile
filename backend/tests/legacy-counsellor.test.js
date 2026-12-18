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
test('legacy counsellor and profile references preserve IDs, BSON, API reads and recovery; defaults, resumability and writes remain protected',async()=>{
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
      profiles:[{_id:new ObjectId(),studentId:student},{_id:new ObjectId(),studentId:missing,skills:{technical:['SQL']},legacy_student_id:'original-extra-field'}],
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
    // Counsellor acceptance never implicitly enables the profile exception.
    await assert.rejects(()=>copyCollection(src,run,'profiles',{batchSize:1}),e=>e.code==='23503');
    profile.assertEnvironment=()=>({preserveLegacyCounsellorOrphans:true,preserveLegacyProfileOrphans:true});
    await copyCollection(src,run,'profiles',{batchSize:1});
    await copyCollection(src,run,'profiles',{batchSize:1});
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
    assert.equal(report.acceptedWithLegacyReferences,true);assert.equal(report.unresolvedLegacyReferences,3);assert.equal(report.distinctUnresolvedStudentIds,1);
    assert.equal(report.unresolvedLegacyCounsellorReferences,2);assert.equal(report.unresolvedLegacyProfileReferences,1);
    assert(report.collections.every(r=>r.status==='PASS'));
    assert.equal((await db.query('SELECT status FROM migration.runs')).rows[0].status,'validated_with_legacy_references');
    // Data-only acceptance does not grant application startup approval.
    const priorArg=process.argv[2],priorEnv={MIGRATION_RUN_ID:process.env.MIGRATION_RUN_ID,MIGRATION_APPROVE:process.env.MIGRATION_APPROVE,MIGRATION_WRITES_FROZEN:process.env.MIGRATION_WRITES_FROZEN};
    try {
      process.argv[2]='approve';Object.assign(process.env,{MIGRATION_RUN_ID:run,MIGRATION_APPROVE:run,MIGRATION_WRITES_FROZEN:'I_CONFIRM_ALL_WRITERS_ARE_BLOCKED'});
      await assert.rejects(()=>require('../scripts/migration/cli').main(),/Only a successfully validated run/);
    }finally{
      process.argv[2]=priorArg;
      for(const [key,value] of Object.entries(priorEnv)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
    }
    // A corrupt legacy ID cannot be accepted merely because exception mode is active.
    await db.query("UPDATE app.counsellor_assignments SET legacy_student_id=$1 WHERE kind='assignedStudentIds' AND ordinal=0",[String(new ObjectId())]);
    const corrupt=await validate(src,run,Object.keys(documents));
    assert.equal(corrupt.dataIntegrityPassed,false);assert.equal(corrupt.acceptedWithLegacyReferences,false);
    await db.query("UPDATE app.counsellor_assignments SET legacy_student_id=$1 WHERE kind='assignedStudentIds' AND ordinal=0",[String(missing)]);
    assert.equal((await validate(src,run,Object.keys(documents))).acceptedWithLegacyReferences,true);
    const {exportRecovery}=require('../scripts/migration/export-recovery');
    const dest=require('node:path').join(root,'recovery');
    const manifest=await exportRecovery(dest,run);
    assert.equal(manifest.unresolvedLegacyReferences,3);assert.equal(manifest.validationStatus,'validated_with_legacy_references');
    const recovered=EJSON.parse(require('node:fs').readFileSync(require('node:path').join(dest,manifest.files.counsellors),'utf8').trim(),{relaxed:false});
    assert.equal(hash(recovered),hash(documents.counsellors[0]));
    profile.assertEnvironment=()=>({preserveLegacyCounsellorOrphans:true,preserveLegacyProfileOrphans:false});
    await assert.rejects(()=>exportRecovery(require('node:path').join(root,'profile-not-accepted'),run),/explicit preservation/);
    profile.assertEnvironment=()=>({preserveLegacyCounsellorOrphans:false,preserveLegacyProfileOrphans:true});
    await assert.rejects(()=>exportRecovery(require('node:path').join(root,'counsellor-not-accepted'),run),/explicit preservation/);
    profile.assertEnvironment=()=>({preserveLegacyCounsellorOrphans:true,preserveLegacyProfileOrphans:true});
    const recoveredProfiles=require('node:fs').readFileSync(require('node:path').join(dest,manifest.files.profiles),'utf8').trim().split('\n').map(line=>EJSON.parse(line,{relaxed:false}));
    assert.equal(hash(recoveredProfiles.find(p=>String(p._id)===String(documents.profiles[1]._id))),hash(documents.profiles[1]));
    const readProfile=async()=>(await find(catalog.get('profiles'),{studentId:missing}))[0];
    assert.equal(hash(await readProfile()),hash(plain(documents.profiles[1])));
    const projected=await find(catalog.get('profiles'),{studentId:missing},{projection:{studentId:1}});
    assert.equal(projected[0].studentId,String(missing));
    const grouped=await require('../database/collection').aggregate(catalog.get('profiles'),[{$match:{studentId:missing}},{$group:{_id:'$studentId',count:{$sum:1}}}]);
    assert.equal(grouped[0]._id,String(missing));assert.equal(grouped[0].count,1);
    // Required identity, unique identity and valid relationships remain enforced.
    await assert.rejects(()=>db.transaction(()=>db.query('INSERT INTO app.profiles("_id",legacy_student_id,_present) VALUES($1,$2,ARRAY[\'_id\',\'studentId\'])',[String(new ObjectId()),String(missing)])),e=>e.code==='23505');
    await assert.rejects(()=>db.transaction(()=>db.query('UPDATE app.profiles SET "studentId"=$1 WHERE "_id"=$2',[String(new ObjectId()),String(documents.profiles[0]._id)])),e=>e.code==='23503');
    profile.assertEnvironment=()=>({preserveLegacyCounsellorOrphans:false});
    await assert.rejects(()=>exportRecovery(require('node:path').join(root,'not-approved'),run),/explicit preservation/);
    const strict=await validate(src,run,Object.keys(documents));
    assert.equal(strict.success,false);assert.equal(strict.acceptedWithLegacyReferences,false);
    // Runtime can retain existing legacy IDs, but cannot introduce new orphan IDs or extra duplicates.
    const {write}=require('../database/storage');
    await db.transaction(()=>write(catalog.get('profiles'),documents.profiles[1],{journal:false}));
    assert.equal(hash(await readProfile()),hash(plain(documents.profiles[1])));
    await assert.rejects(()=>db.transaction(()=>write(catalog.get('profiles'),{...documents.profiles[1],studentId:new ObjectId()},{journal:false})),e=>e.code==='23503');
    assert.equal(hash(await readProfile()),hash(plain(documents.profiles[1])));
    await assert.rejects(()=>db.transaction(()=>write(catalog.get('profiles'),{...documents.profiles[1],studentId:null},{journal:false})),/Required/);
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
    assert.equal(args(['migrate']).preserveLegacyProfileOrphans,false);
    assert.equal(args(['migrate','--preserve-legacy-profile-orphans']).preserveLegacyProfileOrphans,true);
    // Explicit server approval revalidates, pins the run and exact count, and remains separate from runtime writes.
    const approval=require('../scripts/migration/approve-server'),runtime=require('../database/runtime-approval');
    const version=require('../scripts/migration/engine').mappingVersion(),options={runId:run,expectedLegacyCount:3,names:Object.keys(documents)};
    const approvedSource={identity:'synthetic-identity',database:src};
    const oldFreeze=process.env.MIGRATION_WRITES_FROZEN;
    try {
      await assert.rejects(()=>approval.approveRun(approvedSource,options,fn=>fn()),/frozen/);
      process.env.MIGRATION_WRITES_FROZEN='I_CONFIRM_ALL_WRITERS_ARE_BLOCKED';
      profile.assertEnvironment=()=>({preserveLegacyCounsellorOrphans:true,preserveLegacyProfileOrphans:true});
      await validate(src,run,Object.keys(documents));
      await assert.rejects(()=>runtime.assertRuntimeApproval(run,version,{PG_ACCEPTED_LEGACY_REFERENCE_COUNT:'3'}),e=>e.code==='PG_APPROVAL_REQUIRED');
      await assert.rejects(()=>approval.approveRun({...approvedSource,identity:'wrong'},options,fn=>fn()),/identity/);
      await assert.rejects(()=>approval.approveRun(approvedSource,{...options,expectedLegacyCount:4},fn=>fn()),/explicitly accepted count/);
      assert.equal(Number((await db.query('SELECT count(*) AS n FROM migration.approvals')).rows[0].n),0);
      const approved=await approval.approveRun(approvedSource,options,fn=>fn());
      assert.equal(approved.status,'RUN_APPROVED_WITH_LEGACY_REFERENCES');assert.equal(approved.applicationWritesEnabled,false);
      assert.equal((await db.query('SELECT status FROM migration.runs')).rows[0].status,'approved_with_legacy_references');
      for(const value of [undefined,'','true','-3','3.5','0'])await assert.rejects(()=>runtime.assertRuntimeApproval(run,version,{PG_ACCEPTED_LEGACY_REFERENCE_COUNT:value}),e=>e.code==='PG_LEGACY_ACCEPTANCE_REQUIRED');
      await assert.rejects(()=>runtime.assertRuntimeApproval(run,version,{PG_ACCEPTED_LEGACY_REFERENCE_COUNT:'2'}),e=>e.code==='PG_LEGACY_COUNT_EXCEEDED');
      assert.equal((await runtime.assertRuntimeApproval(run,version,{PG_ACCEPTED_LEGACY_REFERENCE_COUNT:'3'})).legacyExceptions,true);
      await assert.rejects(()=>runtime.assertRuntimeApproval('wrong',version,{PG_ACCEPTED_LEGACY_REFERENCE_COUNT:'3'}),e=>e.code==='PG_APPROVAL_REQUIRED');
      await assert.rejects(()=>runtime.assertRuntimeApproval(run,'wrong',{PG_ACCEPTED_LEGACY_REFERENCE_COUNT:'3'}),e=>e.code==='PG_APPROVAL_REQUIRED');
      await assert.rejects(()=>ensureRun(run,'synthetic-identity'),/immutable/);
      await assert.rejects(()=>validate(src,run,Object.keys(documents)),/immutable/);
      await assert.rejects(()=>approval.approveRun(approvedSource,options,fn=>fn()),/completed validated run/);
      const approvedExport=await exportRecovery(require('node:path').join(root,'approved-export'),run);
      assert.equal(approvedExport.validationStatus,'approved_with_legacy_references');
      assert.equal(process.env.APP_ALLOW_WRITES,'');
    }finally{if(oldFreeze===undefined)delete process.env.MIGRATION_WRITES_FROZEN;else process.env.MIGRATION_WRITES_FROZEN=oldFreeze;}
  }finally{profile.active=saved.active;profile.assertEnvironment=saved.assert;await db.close();}
});
