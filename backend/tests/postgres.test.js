'use strict';
process.env.NODE_ENV='test';
process.env.DATABASE_DRIVER='postgres';
process.env.APP_ALLOW_WRITES='';
process.env.REDIS_DISABLED='true';
process.env.JWT_SECRET='local-test-access-secret';
process.env.JWT_REFRESH_SECRET='local-test-refresh-secret';
process.env.MONGO_URI='mongodb://127.0.0.1:1/disabled';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const { ObjectId } = require('mongoose').mongo.BSON;
const db = require('../database/pool');
const { load,catalog } = require('../database/catalog');
const { schemaSQL } = require('../database/schema');
const { hash,canonical,plain,EJSON } = require('../database/codec');
const { find,aggregate } = require('../database/collection');
const { assertReadOnly } = require('../scripts/migration/source');
const { ensureRun,copyCollection,validate } = require('../scripts/migration/engine');
let pg,User,Student,Profile,Academic,Attendance;
before(async () => {
  load();
  pg = new PGlite();
  let tail=Promise.resolve();
  const pool = {
    query:(sql,values) => pg.query(sql,values),
    async connect() {
      const previous=tail;let release;
      tail=new Promise(resolve => {release=resolve;});await previous;
      return { query:(sql,values) => pg.query(sql,values),release };
    },
    end:()=>pg.close(),
  };
  db.useTestPool(pool,{engine:pg});
  await pg.exec(schemaSQL());
  // Schema setup is additive and repeatable.
  await pg.exec(schemaSQL());
  User=require('../dist/models/User').default;
  Student=require('../dist/models/Student').default;
  Profile=require('../dist/models/Profile').default;
  Academic=require('../dist/models/Academic').default;
  Attendance=require('../dist/models/Attendance').default;
});
after(async()=>{await db.close();});

test('lossless BSON hashing keeps missing, null, ObjectId, numeric types and array order distinct',()=>{
  const document={_id:new ObjectId(),date:new Date('2024-01-01T00:00:00Z'),nested:{a:null},values:[2,1]};
  assert.equal(hash(document),hash(EJSON.parse(canonical(document),{relaxed:false})));
  assert.notEqual(hash({a:null}),hash({}));
  assert.notEqual(hash({v:[1,2]}),hash({v:[2,1]}));
});
test('migration account rejects unauthenticated and write-capable credentials',()=>{
  assert.throws(()=>assertReadOnly({authInfo:{authenticatedUsers:[]}}));
  const status={authInfo:{authenticatedUsers:[{user:'fixture'}],authenticatedUserPrivileges:[{actions:['find','listCollections','listIndexes','dbStats','collStats']}]}};
  assert.doesNotThrow(()=>assertReadOnly(status));
  status.authInfo.authenticatedUserPrivileges[0].actions.push('insert');
  assert.throws(()=>assertReadOnly(status));
});
test('dry-run mapping rejects missing required fields and invalid embedded records without writing',()=>{
  const {checkDocument}=require('../database/storage');
  assert.throws(()=>checkDocument(catalog.get('users'),{_id:new ObjectId().toString()},{source:true}),/Non-ObjectId source/);
  assert.throws(()=>checkDocument(catalog.get('users'),{_id:new ObjectId(),email:'fixture@example.test'}),/Required/);
  assert.throws(()=>checkDocument(catalog.get('academics'),{_id:new ObjectId(),studentId:new ObjectId(),semester:1,sgpa:8,subjects:[{}]}),/Required embedded/);
});
test('registration uses PostgreSQL with bcrypt, hydration, populate, projection, filtering and pagination',async()=>{
  let student,user;
  await db.transaction(async()=>{
    user=await User.create({name:'Fixture Student',email:'fixture@example.test',password:'secret',role:'STUDENT'});
    student=await Student.create({userId:user._id,rollNumber:'24test001',branch:'CSE',department:'CSE',year:2,section:'a'});
    await Profile.create({studentId:student._id,skills:{technical:['SQL'],soft:[]}});
  });
  assert.equal(student.rollNumber,'24TEST001');
  assert.equal(await user.comparePassword('secret'),true);
  assert.notEqual(user.password,'secret');
  const populated=await Student.findById(student._id).populate('userId','name email').lean();
  assert.equal(populated.userId.name,'Fixture Student');
  assert.equal(populated.userId.password,undefined);
  assert.equal((await Student.find({rollNumber:{$regex:'test', $options:'i'}}).skip(0).limit(1)).length,1);
  assert.deepEqual(Object.keys((await User.findById(user._id).select('_id').lean())),['_id']);
  assert.equal((await Student.distinct('year'))[0],2);
  assert.equal(await Student.countDocuments({year:{$gte:2},section:{$in:['A','B']}}),1);
  await assert.rejects(()=>User.create({name:'Duplicate',email:'fixture@example.test',password:'x',role:'STUDENT'}),/unique identifier/);
});
test('registration failure rolls back all related writes and journal records',async()=>{
  await assert.rejects(()=>db.transaction(async()=>{
    const user=await User.create({name:'Rollback',email:'rollback@example.test',password:'x',role:'STUDENT'});
    await Student.create({userId:user._id,rollNumber:'24TEST001',branch:'CSE',department:'CSE',year:1,section:'A'});
  }));
  assert.equal(await User.countDocuments({email:'rollback@example.test'}),0);
});
test('marks children and attendance updates preserve IDs, nulls, order and transaction rollback',async()=>{
  const student=await Student.findOne({rollNumber:'24TEST001'});
  const academic=await Academic.create({studentId:student._id,semester:1,sgpa:8,subjects:[{code:'CS1',name:'SQL',internalMarks:20,externalMarks:60,totalMarks:80,grade:'A'}]});
  const before=await Academic.findById(academic._id).lean();
  assert.equal(before.subjects[0].code,'CS1');
  assert.ok(before.subjects[0]._id);
  const updated=await Academic.findOneAndUpdate({_id:academic._id},{$set:{sgpa:9}},{returnDocument:'after'});
  assert.equal(updated.sgpa,9);
  assert.equal((await Academic.findById(academic._id)).subjects[0]._id.toString(),before.subjects[0]._id.toString());
  const attendance=await Attendance.findOneAndUpdate({studentId:student._id,semester:1,subjectCode:'CS1'},{subjectName:'SQL',attended:8,total:10},{upsert:true,returnDocument:'after'});
  assert.equal(attendance.attended,8);
  assert.equal(await Attendance.countDocuments({studentId:student._id}),1);
  await assert.rejects(()=>db.transaction(async()=>{await Attendance.updateOne({_id:attendance._id},{$set:{attended:9}});throw new Error('fixture failure');}));
  assert.equal((await Attendance.findById(attendance._id)).attended,8);
});
test('concurrent unique registrations create one complete student, without an orphan user',async()=>{
  const register=()=>db.transaction(async()=>{
    const user=await User.create({name:'Concurrent',email:'concurrent@example.test',password:'x',role:'STUDENT'});
    const student=await Student.create({userId:user._id,rollNumber:'24RACE001',branch:'CSE',department:'CSE',year:1,section:'A'});
    await Profile.create({studentId:student._id});
    return student;
  });
  const outcomes=await Promise.allSettled([register(),register()]);
  assert.equal(outcomes.filter(v=>v.status==='fulfilled').length,1);
  assert.equal(await User.countDocuments({email:'concurrent@example.test'}),1);
  assert.equal(await Student.countDocuments({rollNumber:'24RACE001'}),1);
});
test('foreign keys reject orphan references',async()=>{
  await assert.rejects(()=>Attendance.create({studentId:new ObjectId(),semester:1,subjectCode:'X',subjectName:'X',attended:1,total:1}));
});
test('application write gate blocks changes; deletes retain records and journal',async()=>{
  db.setSyntheticWrites(false);
  await assert.rejects(()=>Student.updateMany({},{$set:{year:4}}),/explicitly enabled/);
  db.setSyntheticWrites(true);
  const user=await User.create({name:'Retained',email:'retained@example.test',password:'x',role:'FACULTY'});
  await User.deleteOne({_id:user._id});
  assert.equal(await User.findById(user._id),null);
  assert.equal((await db.query('SELECT _deleted FROM app.users WHERE "_id"=$1',[user._id.toString()])).rows[0]._deleted,true);
});
test('SQL injection payload stays a bound value and does not alter schema',async()=>{
  assert.equal(await User.countDocuments({name:"'; DROP TABLE app.users; --"}),0);
  assert.ok(await User.countDocuments({}));
});
test('unsupported query operators fail closed',async()=>{
  await assert.rejects(()=>find(catalog.get('users'),{$where:'malicious'}),/Unsupported/);
});

test('HTTP registration, JWT refresh, authorization and failed registration remain compatible',async()=>{
  const app=require('../dist/server').default;
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}/mad`;
  const post=async(path,body,token)=>{
    const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
    return {status:response.status,body:await response.json()};
  };
  try {
    const registration=await post('/auth/register',{name:'HTTP Fixture',rollNumber:'24HTTP001',branch:'CSE',department:'CSE',year:1,section:'A'});
    assert.equal(registration.status,201);
    assert.equal(registration.body.studentInfo.rollNumber,'24HTTP001');
    assert.ok(registration.body.accessToken);
    const login=await post('/auth/login',{email:'24http001@gmail.com',password:'24http001'});
    assert.equal(login.status,200);
    const refresh=await post('/auth/refresh-token',{token:registration.body.refreshToken});
    assert.equal(refresh.status,200);
    const forbidden=await post('/auth/admin/create-user',{name:'Forbidden',email:'forbidden@example.test',password:'x',role:'ADMIN'},registration.body.accessToken);
    assert.equal(forbidden.status,403);
    const invalid=await post('/auth/register',{name:'Invalid',rollNumber:'24HTTPBAD'});
    assert.equal(invalid.status,500);
    assert.equal(await User.countDocuments({email:'24httpbad@gmail.com'}),0);
    const duplicate=await post('/auth/register',{name:'Duplicate',rollNumber:'24HTTP001',branch:'CSE',department:'CSE',year:1,section:'A'});
    assert.equal(duplicate.status,400);
    const staff=await User.create({name:'HTTP Faculty',email:'http-faculty@example.test',password:'faculty-secret',role:'FACULTY',assignedYear:1});
    const staffLogin=await post('/auth/login',{email:staff.email,password:'faculty-secret'});
    const Certification=require('../dist/models/Certification').default;
    const student=await Student.findOne({rollNumber:'24HTTP001'});
    const certification=await Certification.create({studentId:student._id,academicYear:2,certificateName:'SQL Fixture',provider:'Fixture',
      certificateCategory:'Normal Certificate',studentSelectedCategory:'Normal Certificate',calculatedScore:2,certificateFile:'/uploads/fixture.pdf'});
    const approve=await fetch(base+`/certifications/${certification._id}/approve`,{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+staffLogin.body.accessToken},body:JSON.stringify({facultyApprovedCategory:'Normal Certificate',remarks:'Fixture approval'})});
    const approvalBody=await approve.json();
    assert.equal(approve.status,200,JSON.stringify(approvalBody));
    assert.equal((await Certification.findById(certification._id)).status,'APPROVED');
    assert.ok(await require('../dist/models/Notification').default.findOne({userId:student.userId}));
    const coordinator=await fetch(base+'/analytics/year-coordinator',{headers:{Authorization:'Bearer '+staffLogin.body.accessToken}});
    const coordinatorBody=await coordinator.json();
    assert.equal(coordinator.status,200,JSON.stringify(coordinatorBody));
    const marks=await post('/academics/upload-marks',{marksRecords:[{rollNumber:'24HTTP001',semester:1,sgpa:8,subjects:[{code:'SQL1',name:'SQL',internalMarks:20,externalMarks:60,totalMarks:80,grade:'A'}]}]},staffLogin.body.accessToken);
    assert.equal(marks.status,200,JSON.stringify(marks.body));
    const attendance=await post('/academics/upload-attendance',{attendanceRecords:[{rollNumber:'24HTTP001',semester:1,subjectCode:'SQL1',subjectName:'SQL',attended:7,total:10}]},staffLogin.body.accessToken);
    assert.equal(attendance.status,200,JSON.stringify(attendance.body));
    const grouped=await Certification.aggregate([{$match:{studentId:{$in:[student._id]}}},{$group:{_id:'$studentId',count:{$sum:1}}}]);
    assert.equal(grouped[0].count,1);
    const pipeline=[{$match:{_id:student._id}},...['users','academics','attendances','profiles'].map(from=>({$lookup:{from}})),{$project:{_id:1}}];
    const joined=await Student.aggregate(pipeline);
    assert.equal(joined[0].user.name,'HTTP Fixture');
    assert.equal(joined[0].academics[0].sgpa,8);
    assert.equal(joined[0].attendances[0].attended,7);
    const counsellorUser=await User.create({name:'Synthetic Counsellor',email:'http-counsellor@example.test',password:'counsellor-secret',role:'COUNSELLOR',empCode:'HTTP001'});
    await require('../dist/models/Counsellor').default.create({userId:counsellorUser._id,empCode:'HTTP001',name:'Synthetic Counsellor',phone:'9123456789',assignedStudentIds:[student._id],assignedRollNumbers:[student.rollNumber]});
    const counsellorLogin=await post('/auth/login',{email:'HTTP001',password:'counsellor-secret'});assert.equal(counsellorLogin.status,200);
    const dashboardResponse=await fetch(base+'/counsellor/dashboard',{headers:{Authorization:'Bearer '+counsellorLogin.body.accessToken}});
    const dashboard=await dashboardResponse.json();assert.equal(dashboardResponse.status,200);
    const returned=dashboard.historyQueue.find(item=>String(item.id)===String(certification._id));assert(returned);
    assert.equal(returned.proofUrl,'/uploads/fixture.pdf');assert.equal(returned.studentName,'HTTP Fixture');assert.equal(returned.moduleType,'certifications');
    assert.equal(returned.rawItem.studentId.userId.password,undefined);
    const ui=require('./helpers/counsellor-ui').normalizeCounsellorDashboard(dashboard);
    const history=ui.historyQueue.find(item=>String(item._id)===String(certification._id));
    assert.equal(history.studentId.userId.name,'HTTP Fixture');assert.equal(history.studentId.rollNumber,'24HTTP001');
    assert.equal(require('./helpers/counsellor-ui').getItemFileUrl(history),'/uploads/fixture.pdf');assert.equal(history._moduleType,'certifications');
  } finally { server.closeAllConnections();await new Promise(resolve=>server.close(resolve)); }
});

function fixtureSource(documents,{interrupt=false}={}) {
  return { collection(name) {
    return { find(filter={}) {
      const rows=(documents[name]||[]).filter(doc=>!filter._id?.$gt || doc._id.toString()>filter._id.$gt.toString());
      const cursor={ sort(){return this;},batchSize(){return this;},async close(){},async *[Symbol.asyncIterator](){
        for (let i=0;i<rows.length;i++) { if(interrupt && i===2) throw new Error('Fixture interrupted');yield rows[i]; }
      }};
      return cursor;
    }};
  }};
}

test('all 30 models migrate losslessly; interruption, repeat execution, changed source and relationship validation',async()=>{
  await db.close();
  pg=new PGlite();
  let tail=Promise.resolve();
  db.useTestPool({query:(sql,args)=>pg.query(sql,args),async connect(){const previous=tail;let release;tail=new Promise(resolve=>release=resolve);await previous;return {query:(sql,args)=>pg.query(sql,args),release};},end:()=>pg.close()},{engine:pg});
  await pg.exec(schemaSQL());
  const mongoose=require('mongoose');
  const ids=Object.fromEntries([...catalog.values()].map(e=>[e.name,new ObjectId()]));
  const documents={};
  for (const entry of catalog.values()) {
    const Model=mongoose.model(entry.name);
    const data={_id:ids[entry.name],createdAt:new Date('2024-01-01Z'),updatedAt:new Date('2024-02-01Z')};
    for (const [key,field] of Object.entries(Model.schema.paths)) {
      if (key.includes('.') || key in data) continue;
      if (field.options.ref) data[key]=ids[field.options.ref];
      else if (field.isRequired) {
        data[key]=field.instance==='String' ? (field.enumValues?.[0] || 'fixture-'+key) : field.instance==='Number' ? Math.max(field.options.min||1,1) : field.instance==='Date' ? new Date('2024-01-01Z') : field.instance==='ObjectId' ? ids.Certification : undefined;
      }
    }
    if (entry.name==='Student') Object.assign(data,{rollNumber:'24MIG001',year:1,section:'A',yearScores:[{year:1,score:0,extra:null}],unknownPlacementField:{missingDistinct:null}});
    if (entry.name==='Academic') data.subjects=[{_id:new ObjectId(),code:'SQL',name:'SQL',internalMarks:20,externalMarks:60,totalMarks:80,maxMarks:100,grade:'A',extra:null}];
    if (entry.name==='CambridgeCertification') data.issueDate=new Date('+010000-01-02T03:04:05.006Z');
    if (entry.name==='Company') data.applicants=[{_id:new ObjectId(),studentId:ids.Student,status:'SELECTED'}];
    if (entry.name==='Counsellor') Object.assign(data,{assignedStudentIds:[ids.Student],assignedRollNumbers:['24MIG001','UNRESOLVED-ROLL']});
    if (entry.name==='AuditLog') Object.assign(data,{achievementId:ids.Certification,achievementModel:'Certification'});
    const doc=new Model(data).toObject({depopulate:true});
    // Raw MongoDB documents can contain fields beyond the current Mongoose schema.
    if (entry.name==='Student') doc.unknownPlacementField={missingDistinct:null};
    if (entry.name==='Academic') doc.subjects[0].extra=null;
    documents[entry.collection]=[doc];
  }
  // Three users exercise a committed checkpoint followed by interrupted streaming.
  documents.cambridgescoremaps=[]; // Empty collections must survive recovery export as explicit zero-count files.
  documents.users.push({...documents.users[0],_id:new ObjectId(),email:'migration-second@example.test'}, {...documents.users[0],_id:new ObjectId(),email:'migration-third@example.test'});
  documents.users.sort((a,b)=>a._id.toString().localeCompare(b._id.toString()));
  await ensureRun('fixture-run','fixture-identity');
  await db.query('UPDATE migration.runs SET source_manifest=$2::jsonb WHERE id=$1',['fixture-run',JSON.stringify(Object.keys(documents))]);
  await assert.rejects(()=>copyCollection(fixtureSource(documents,{interrupt:true}),'fixture-run','users',{batchSize:1}),/interrupted/);
  assert.equal(Number((await db.query('SELECT copied FROM migration.checkpoints WHERE collection=\'users\'')).rows[0].copied),1);
  const source=fixtureSource(documents);
  const {collectionOrder}=require('../scripts/migration/engine');
  for(const name of collectionOrder(Object.keys(documents))) await copyCollection(source,'fixture-run',name,{batchSize:2});
  for(const name of collectionOrder(Object.keys(documents))) await copyCollection(source,'fixture-run',name,{batchSize:1});
  let report=await validate(source,'fixture-run',Object.keys(documents));
  assert.equal(report.success,true,JSON.stringify(report.collections.filter(r=>r.status!=='PASS')));
  assert.equal(report.collections.length,30);
  const fs=require('node:fs');
  const os=require('node:os');
  const path=require('node:path');
  const {exportRecovery}=require('../scripts/migration/export-recovery');
  const recoveryRoot=fs.mkdtempSync(path.join(os.tmpdir(),'student-profile-recovery-'));
  const baselineDir=path.join(recoveryRoot,'baseline');
  let manifest=await exportRecovery(baselineDir,'fixture-run');
  assert.equal(manifest.complete,true);
  assert.equal(manifest.counts.cambridgescoremaps,0);
  assert.equal(fs.readFileSync(path.join(baselineDir,manifest.files.cambridgescoremaps),'utf8'),'');
  for(const [name,filename] of Object.entries(manifest.files)) {
    const text=fs.readFileSync(path.join(baselineDir,filename),'utf8').trim();
    const exported=text?text.split('\n').map(line=>EJSON.parse(line,{relaxed:false})):[];
    assert.deepEqual(exported.map(hash).sort(),documents[name].map(hash).sort());
  }
  await Student.updateOne({_id:ids.Student},{$set:{contactNumber:'postcutover'}});
  const insertedUser=await User.create({name:'After Cutover',email:'after-cutover@example.test',password:'x',role:'FACULTY'});
  const unusedUser=documents.users.find(user=>user._id.toString()!==ids.User.toString());
  await User.deleteOne({_id:unusedUser._id});
  const changedDir=path.join(recoveryRoot,'changed');
  manifest=await exportRecovery(changedDir,'fixture-run');
  const recoveredStudents=fs.readFileSync(path.join(changedDir,manifest.files.students),'utf8').trim().split('\n').map(line=>EJSON.parse(line,{relaxed:false}));
  assert.equal(recoveredStudents[0].contactNumber,'postcutover');
  assert.equal(recoveredStudents[0]._id.toString(),ids.Student.toString());
  const recoveredUsers=fs.readFileSync(path.join(changedDir,manifest.files.users),'utf8').trim().split('\n').map(line=>EJSON.parse(line,{relaxed:false}));
  assert.equal(recoveredUsers.some(user=>user._id.toString()===unusedUser._id.toString()),false);
  assert.equal(hash(recoveredUsers.find(user=>user.email==='after-cutover@example.test')),hash(insertedUser.toObject()));
  await assert.rejects(()=>exportRecovery(changedDir,'fixture-run'),/EEXIST/);
  documents.students[0].contactNumber='changed-after-copy';
  report=await validate(source,'fixture-run',Object.keys(documents));
  assert.equal(report.success,false);
  assert.equal(report.collections.find(r=>r.sourceCollection==='students').mismatchedRecords,1);
  await assert.rejects(()=>exportRecovery(path.join(recoveryRoot,'failed-validation'),'fixture-run'),/must be validated or approved/);
  delete documents.students[0].contactNumber;
  await assert.rejects(()=>ensureRun('fixture-run','different-source'),/differs/);
  const currentMapping=require('../scripts/migration/engine').mappingVersion();
  await db.query('UPDATE migration.runs SET mapping_version=$2 WHERE id=$1',['fixture-run','student-profile-relational-v1:legacy-fixture']);
  await assert.rejects(()=>ensureRun('fixture-run','fixture-identity'),/differs/);
  await db.query('UPDATE migration.runs SET mapping_version=$2 WHERE id=$1',['fixture-run',currentMapping]);
  await assert.rejects(()=>ensureRun('wrong-new-run','fixture-identity'),/fresh PostgreSQL database/);
  assert.equal((await db.query('SELECT count(*)::int AS count FROM migration.runs')).rows[0].count,1);
});

test('duplicate metrics measure source surplus rows and actual destination uniqueness',async()=>{
  const {duplicateCollector}=require('../scripts/migration/duplicates');
  const collector=duplicateCollector(catalog.get('users'),'duplicate-fixture','users');
  await collector.add({_id:new ObjectId(),email:'same@example.test'});
  await collector.add({_id:new ObjectId(),email:'same@example.test'});
  const result=await collector.finish();
  assert.equal(result.sourceDuplicateRecords,1);
  assert.equal(result.destinationDuplicateRecords,0);
  assert.equal(result.duplicateIndexes.find(index=>index.index==='email').sourceGroups,1);
});
test('bulk migration transport rolls back whole duplicate batch and refuses existing content changes',async()=>{
  const {copyBatch}=require('../scripts/migration/batch-storage');
  const first={_id:new ObjectId(),name:'Bulk fixture',email:'bulk-duplicate@example.test',password:'fixture',role:'STUDENT'};
  const second={...first,_id:new ObjectId()};
  const before=Number((await db.query('SELECT count(*) AS n FROM migration.source_documents')).rows[0].n);
  await assert.rejects(()=>db.transaction(()=>copyBatch('fixture-run','users',[first,second])),e=>e.code==='23505');
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM migration.source_documents')).rows[0].n),before);
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.users WHERE email=$1',[first.email])).rows[0].n),0);
  second.email='bulk-distinct@example.test';second.extra={quoted:"' ; SELECT 1",missing:null};
  await db.transaction(()=>copyBatch('fixture-run','users',[first,second]));
  await db.transaction(()=>copyBatch('fixture-run','users',[first,second]));
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM migration.source_documents')).rows[0].n),before+2);
  await assert.rejects(()=>db.transaction(()=>copyBatch('fixture-run','users',[{...first,name:'changed'}])),/Source changed/);
});

test('runtime dates support expanded years in writes, filters, projections, distinct and recovery',async()=>{
  const {write}=require('../database/storage'),{attach}=require('../database/collection');
  const date=new Date('+010000-01-02T03:04:05.006Z');
  const doc={_id:new ObjectId(),name:'Timestamp fixture',email:'timestamp-adapter@example.test',password:'fixture',role:'STUDENT',createdAt:date,updatedAt:null};
  await db.transaction(()=>write(catalog.get('users'),doc,{insertOnly:true,journal:false}));
  const found=await find(catalog.get('users'),{_id:doc._id,createdAt:{$eq:date}});
  assert.equal(found.length,1);assert.equal(hash(plain(found[0])),hash(plain(doc)));
  const projected=await find(catalog.get('users'),{_id:doc._id},{projection:{createdAt:1,updatedAt:1}});
  assert.equal(projected[0].createdAt.getTime(),date.getTime());assert.equal(projected[0].updatedAt,null);
  const collection={};attach(collection,catalog.get('users'));
  const distinct=await collection.distinct('createdAt',{_id:doc._id});
  assert.equal(distinct[0].getTime(),date.getTime());
  const {recoverDocument}=require('../scripts/migration/export-recovery');
  const recovered=recoverDocument(null,{_id:doc._id.toHexString(),createdAt:'10000-01-02T03:04:05.006+00:00'},catalog.get('users'));
  assert.equal(recovered.createdAt.getTime(),date.getTime());
  assert.equal(JSON.parse(JSON.stringify(found[0])).createdAt,date.toISOString());
  assert.equal(process.env.APP_ALLOW_WRITES,'');
});

test('post-commit storage monitor abort keeps the checkpoint and does not create false rejected records',async()=>{
  const run='fixture-run';
  const before=(await db.query("SELECT copied FROM migration.checkpoints WHERE run_id=$1 AND collection='users'",[run])).rows[0];
  const failures=Number((await db.query('SELECT count(*) AS n FROM migration.failures')).rows[0].n);
  const users=Number((await db.query('SELECT count(*) AS n FROM app.users')).rows[0].n);
  await db.query("UPDATE migration.checkpoints SET complete=false WHERE run_id=$1 AND collection='users'",[run]);
  const document={_id:new ObjectId(),name:'Monitor fixture',email:'storage-monitor@example.test',password:'fixture',role:'STUDENT'};
  const source=fixtureSource({users:[document]});
  await assert.rejects(()=>copyCollection(source,run,'users',{batchSize:1,onProgress:async()=>{throw Object.assign(Error('Budget monitor fixture'),{code:'STORAGE_BUDGET'});}}),e=>e.code==='STORAGE_BUDGET');
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.users')).rows[0].n),users+1);
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM migration.failures')).rows[0].n),failures);
  assert.equal(Number((await db.query("SELECT copied FROM migration.checkpoints WHERE run_id=$1 AND collection='users'",[run])).rows[0].copied),Number(before.copied)+1);
  await copyCollection(source,run,'users',{batchSize:1});
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.users')).rows[0].n),users+1);
});
