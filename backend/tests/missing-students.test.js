'use strict';
process.env.NODE_ENV='test';process.env.DATABASE_DRIVER='postgres';process.env.APP_ALLOW_WRITES='';
const {test}=require('node:test'),assert=require('node:assert/strict'),xlsx=require('xlsx');
const engine=require('../scripts/counsellors/missing-students');
const {parseWorkbook}=require('../scripts/counsellors/workbook');
function fixture(){
  const w=xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(w,xlsx.utils.aoa_to_sheet([['Private ignored roster']]),'Sheet1');
  xlsx.utils.book_append_sheet(w,xlsx.utils.aoa_to_sheet([
    ['Registerno','Name of the Student','Section','Student mobile','Counsellor Name','Emp ID','Faculty Mobile'],
    ['NEW001','Synthetic Student','A','9234567890','Synthetic Counsellor','00001','9123456789'],
    ['NEW002','Another Synthetic','B','9345678901','Synthetic Counsellor','00001','9123456789']]),'II B.TECH');
  const report={status:'LOOKUP_COMPLETE',workbookHash:'fixture',checked:2,notFoundInMongo:2,foundInMongo:0,ambiguousInMongo:0,
    invalidRollRecords:0,sourceStudentRecordsScanned:10,postgresConnectionsOpened:0,databaseWritesPerformed:0,
    rows:[2,3].map(row=>({sheet:'II B.TECH',row,status:'NOT_FOUND'}))};
  return {w,report};
}
const context={workbookHash:'fixture',identity:{database:'synthetic',runId:'synthetic'},options:{branch:'CSE',department:'CSE',evidenceHash:'synthetic'}};
test('extraction pins lookup evidence to original workbook and ignores Sheet1; invalid fields and formulas cannot pass',()=>{
  const {w,report}=fixture(),parsed=parseWorkbook(w),get=()=>engine.extract(w,parsed,report,'fixture',2);
  const r=get();assert.equal(r.students.length,2);assert.equal(r.students[0].year,2);assert.equal(r.students[0].section,'A');assert.equal(r.issues.length,0);
  for(const change of [{workbookHash:'different'},{checked:3},{databaseWritesPerformed:1},{foundInMongo:1},{invalidRollRecords:1},{status:'PENDING'}])assert.throws(()=>engine.extract(w,parsed,{...report,...change},'fixture',2));
  assert.throws(()=>engine.extract(w,parsed,{...report,rows:[report.rows[0],report.rows[0]]},'fixture',2),/ambiguous/);
  w.Sheets['II B.TECH'].B2.f='1+1';assert.throws(get,/Formula/);delete w.Sheets['II B.TECH'].B2.f;
  w.Sheets['II B.TECH'].D2.v='invalid';assert.equal(get().issues[0].kind,'INVALID_STUDENT_DETAILS');
});
test('CLI requires explicit apply approval, backup, paused writers, and department/branch',()=>{
  const {args}=require('../scripts/create-missing-students');
  const base=['--file','fixture.xlsx','--from-report','lookup.json','--department','CSE','--branch','CSE'];
  assert.throws(()=>args(['apply',...base]));assert.throws(()=>args(['dry-run','--file','fixture.xlsx','--from-report','lookup.json']));
  assert.equal(args(['dry-run',...base]).expectedCount,34);
  assert.throws(()=>args(['dry-run',...base,'--expected-count','101']));
  assert.equal(args(['apply',...base,'--approve-plan','a'.repeat(64),'--confirm-backup','--writers-paused']).command,'apply');
  assert.deepEqual(args(['dry-run',...base,'--reassign-roll-from','II B.TECH:1213']).reassignRollFrom,{sheet:'II B.TECH',row:1213});
  assert.throws(()=>args(['dry-run',...base,'--reassign-roll-from','Sheet1:2']));
});
test('CLI inspection opens no sockets and writes only redacted row/count reports',()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'missing-students-offline-'));
  const file=path.join(temp,'synthetic.xlsx'),evidence=path.join(temp,'lookup.json'),output=path.join(temp,'inspection.json');
  try{
    const {w,report}=fixture();xlsx.writeFile(w,file);
    report.workbookHash=require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    fs.writeFileSync(evidence,JSON.stringify(report));
    const argv=['inspect','--file',file,'--from-report',evidence,'--report',output,'--department','CSE','--branch','CSE','--expected-count','2'];
    const code="require('node:net').Socket.prototype.connect=function(){throw Error('OFFLINE_NETWORK_ATTEMPT');};require('./scripts/create-missing-students').main(JSON.parse(process.argv[1])).catch(()=>{process.exitCode=1;});";
    const result=spawnSync(process.execPath,['-e',code,JSON.stringify(argv)],{cwd:path.join(__dirname,'..'),encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout.trim()).connectionsOpened,0);
    const saved=fs.readFileSync(output,'utf8');assert.equal(JSON.parse(saved).students,2);
    for(const value of ['Synthetic Student','9234567890','9123456789','NEW001','new001'])assert(!saved.includes(value)&&!result.stdout.includes(value));
    if(process.platform!=='win32')assert.equal(fs.statSync(output).mode&0o777,0o600);
    const invalid=spawnSync(process.execPath,['-e',code,JSON.stringify([...argv,'--reassign-roll-from','II B.TECH:99'])],{cwd:path.join(__dirname,'..'),encoding:'utf8'});
    assert.equal(invalid.status,1);assert.equal(fs.readFileSync(output,'utf8'),saved);
  }finally{
    for(const f of [file,evidence,output])if(fs.existsSync(f))fs.unlinkSync(f);
    fs.rmdirSync(temp);
  }
});
test('planning blocks existing accounts, deleted records, and incorrect counsellor identities without resetting passwords',()=>{
  const {w,report}=fixture(),input=engine.extract(w,parseWorkbook(w),report,'fixture',2);
  const state={students:[],users:[{_id:'u',role:'COUNSELLOR',empCode:'1'}],counsellors:[{_id:'c',userId:'u',empCode:'1',name:'Faculty',assignedStudentIds:[],assignedRollNumbers:[]}],deletedUsers:[],deletedStudents:[],targetProfiles:[]};
  assert.equal(engine.planFor(input,state,context).create.length,2);
  assert(engine.planFor(input,{...state,users:[...state.users,{email:'new001@gmail.com',role:'ADMIN'}]},context).issues.length);
  assert(engine.planFor(input,{...state,deletedUsers:[{email:'new001@gmail.com'}]},context).issues.length);
  assert(engine.planFor(input,{...state,deletedStudents:[{_id:'deleted'}]},context).issues.length);
  assert(engine.planFor(input,{...state,counsellors:[]},context).issues.length);
  assert(engine.planFor(input,{...state,users:[{_id:'u',role:'ADMIN',empCode:'1'}]},context).issues.length);
});
test('only a single roll-only assignment to the workbook counsellor can be reused; duplicates and other owners stay blocked',()=>{
  const {w,report}=fixture(),input=engine.extract(w,parseWorkbook(w),report,'fixture',2);
  const state={students:[],users:[{_id:'u',role:'COUNSELLOR',empCode:'1'}],counsellors:[{_id:'c',userId:'u',empCode:'1',name:'Faculty',assignedStudentIds:[],assignedRollNumbers:[' new001 ']}],deletedUsers:[],deletedStudents:[],targetProfiles:[]};
  const original=JSON.stringify(state),plan=engine.planFor(input,state,context);
  assert.equal(plan.summary.newAccounts,2);assert.equal(plan.summary.reusedRollAssignments,1);assert.equal(plan.issues.length,0);
  assert.equal(plan.create[0].reuseRollAssignment,true);assert.equal(plan.create[1].reuseRollAssignment,false);assert.equal(JSON.stringify(state),original);
  const assertBlocked=variant=>{const p=engine.planFor(input,variant,context);assert.equal(p.issues[0].kind,'PREEXISTING_ROLL_ASSIGNMENT');assert.equal(p.create.length,1);};
  const duplicate=structuredClone(state);duplicate.counsellors[0].assignedRollNumbers.push('NEW001');assertBlocked(duplicate);
  const shared=structuredClone(state);shared.counsellors.push({_id:'other',empCode:'2',assignedRollNumbers:['NEW001']});assertBlocked(shared);
  const wrong=structuredClone(shared);wrong.counsellors[0].assignedRollNumbers=[];assertBlocked(wrong);
  const scoped={...context,options:{...context.options,reassignRollFrom:{sheet:'II B.TECH',row:2}}};
  const correction=engine.planFor(input,wrong,scoped);assert.equal(correction.issues.length,0);assert.equal(correction.summary.reassignedRollAssignments,1);
  assert.equal(correction.create[0].reassignRollFromCounsellorId,'other');assert.equal(correction.create[0].reuseRollAssignment,false);
  assert.equal(engine.planFor(input,wrong,{...scoped,options:{...scoped.options,reassignRollFrom:{sheet:'II B.TECH',row:3}}}).issues.length,1);
  assert.equal(engine.planFor(input,duplicate,scoped).issues.length,1);assert.equal(engine.planFor(input,shared,scoped).issues.length,1);
});
test('explicit row-scoped reassignment moves only the selected roll atomically, journals both counsellors, and remains idempotent',async()=>{
  const {PGlite}=require('@electric-sql/pglite'),pg=new PGlite(),db=require('../database/pool');
  const {load,catalog}=require('../database/catalog'),{schemaSQL}=require('../database/schema'),{write}=require('../database/storage'),{ObjectId}=require('../database/codec');
  db.useTestPool({query:(sql,args)=>pg.query(sql,args),connect:async()=>({query:(sql,args)=>pg.query(sql,args),release(){}}),end:()=>pg.close()},{engine:pg});
  try{
    load();await pg.exec(schemaSQL());
    const [u1,u2,c1,c2]=Array.from({length:4},()=>new ObjectId().toHexString());
    await db.transaction(async()=>{
      for(const [id,emp] of [[u1,'00001'],[u2,'00002']])await write(catalog.get('users'),{_id:id,name:'Synthetic faculty',email:emp+'@fixture.test',password:'unchanged',role:'COUNSELLOR',empCode:emp},{journal:false});
      for(const [id,uid,emp,rolls] of [[c1,u1,'00001',['KEEP_EXPECTED']],[c2,u2,'00002',['KEEP_OTHER',' new001 ']]])await write(catalog.get('counsellors'),{_id:id,userId:uid,empCode:emp,name:'Synthetic faculty',phone:'9123456789',assignedRollNumbers:rolls,assignedStudentIds:[],extraPreserved:{key:emp}},{journal:false});
    });
    const {w,report}=fixture(),input=engine.extract(w,parseWorkbook(w),report,'fixture',2);
    const scoped={...context,options:{...context.options,reassignRollFrom:{sheet:'II B.TECH',row:2}}};
    const blocked=await engine.dryRun(input,context),ready=await engine.dryRun(input,scoped);
    assert.equal(blocked.plan.issues.length,1);assert.equal(ready.plan.issues.length,0);assert.equal(ready.plan.summary.reassignedRollAssignments,1);assert.notEqual(ready.planHash,blocked.planHash);
    assert.deepEqual(ready.plan.corrections,[{sheet:'II B.TECH',row:2,kind:'ROLL_REASSIGNMENT_TO_WORKBOOK_COUNSELLOR'}]);
    await assert.rejects(()=>engine.apply(input,context,ready.planHash),/blocking issues/);
    await assert.rejects(()=>engine.apply(input,scoped,blocked.planHash),/Stale/);
    const saved=db.query;let writes=0;
    db.query=async(sql,args)=>{if(sql.startsWith('INSERT INTO app."counsellors"')&&++writes===2)throw Error('Synthetic reassignment failure');return saved(sql,args);};
    try{await assert.rejects(()=>engine.apply(input,scoped,ready.planHash),/Synthetic reassignment failure/);}finally{db.query=saved;}
    let state=await engine.stateFor(input.students);
    assert.equal(state.students.length,0);assert.equal(state.users.length,2);assert.equal(state.targetProfiles.length,0);
    assert.deepEqual(state.counsellors.find(c=>c._id===c2).assignedRollNumbers,['KEEP_OTHER',' new001 ']);
    assert.equal(Number((await db.query('SELECT count(*) n FROM app.change_journal')).rows[0].n),0);
    const result=await engine.apply(input,scoped,ready.planHash);assert.equal(result.reconciled,true);assert.equal(result.changedRecords,8);
    assert.deepEqual(result.corrections,ready.plan.corrections);
    state=await engine.stateFor(input.students);
    const expected=state.counsellors.find(c=>c._id===c1),old=state.counsellors.find(c=>c._id===c2);
    assert.deepEqual(expected.assignedRollNumbers,['KEEP_EXPECTED','NEW001','NEW002']);assert.deepEqual(old.assignedRollNumbers,['KEEP_OTHER']);
    assert.equal(expected.assignedStudentIds.length,2);assert.deepEqual(old.assignedStudentIds,[]);assert.deepEqual(old.extraPreserved,{key:'00002'});
    assert(state.users.filter(u=>u.role==='COUNSELLOR').every(u=>u.password==='unchanged'));
    const journal=(await db.query("SELECT before_record,after_record FROM app.change_journal WHERE collection='counsellors' ORDER BY legacy_id")).rows;
    assert.equal(journal.length,2);assert(journal.every(j=>j.before_record&&j.after_record));
    const repeat=await engine.dryRun(input,scoped);assert.equal(repeat.plan.summary.alreadyComplete,2);assert.equal(repeat.plan.summary.reassignedRollAssignments,0);
    assert.equal((await engine.apply(input,scoped,repeat.planHash)).changedRecords,0);
  }finally{await db.close();}
});
test('PostgreSQL student creation is atomic, assigns both lists, creates profiles, hashes credentials, preserves unrelated data, and is idempotent',async()=>{
  const {PGlite}=require('@electric-sql/pglite'),pg=new PGlite(),db=require('../database/pool');
  const {load,catalog}=require('../database/catalog'),{schemaSQL}=require('../database/schema'),{write}=require('../database/storage'),{ObjectId}=require('../database/codec');
  db.useTestPool({query:(sql,args)=>pg.query(sql,args),connect:async()=>({query:(sql,args)=>pg.query(sql,args),release(){}}),end:()=>pg.close()},{engine:pg});
  try{
    load();await pg.exec(schemaSQL());
    const uid=new ObjectId().toHexString(),cid=new ObjectId().toHexString();
    await db.transaction(async()=>{
      await write(catalog.get('users'),{_id:uid,name:'Synthetic Counsellor',email:'faculty@fixture.test',password:'untouched-password',role:'COUNSELLOR',empCode:'00001'},{journal:false});
      await write(catalog.get('counsellors'),{_id:cid,userId:uid,empCode:'00001',name:'Synthetic Counsellor',phone:'9123456789',assignedStudentIds:[],assignedRollNumbers:['UNLISTED',' new001 '],extraPreserved:{key:'original'}},{journal:false});
    });
    const {w,report}=fixture(),input=engine.extract(w,parseWorkbook(w),report,'fixture',2);
    const ready=await engine.dryRun(input,context);assert.equal(ready.plan.summary.newAccounts,2);assert.equal(ready.plan.summary.blockers,0);
    assert.equal(ready.plan.summary.reusedRollAssignments,1);
    assert.equal(Number((await db.query('SELECT count(*) n FROM app.change_journal')).rows[0].n),0);
    await assert.rejects(()=>engine.apply(input,context,'bad-hash'),/Stale/);
    const saved=db.query;let fault=true;
    db.query=async(sql,args)=>{if(fault&&sql.startsWith('INSERT INTO app."profiles"')){fault=false;throw Error('Synthetic profile failure');}return saved(sql,args);};
    try{await assert.rejects(()=>engine.apply(input,context,ready.planHash),/Synthetic profile failure/);}finally{db.query=saved;}
    assert.equal(Number((await db.query('SELECT count(*) n FROM app.users')).rows[0].n),1);
    assert.equal(Number((await db.query('SELECT count(*) n FROM app.students')).rows[0].n),0);
    assert.equal(Number((await db.query('SELECT count(*) n FROM app.change_journal')).rows[0].n),0);
    assert.deepEqual((await engine.stateFor(input.students)).counsellors[0].assignedRollNumbers,['UNLISTED',' new001 ']);
    const result=await engine.apply(input,context,ready.planHash);assert.equal(result.reconciled,true);assert.equal(result.credentialHashesVerified,2);assert.equal(result.changedRecords,7);
    const state=await engine.stateFor(input.students),c=state.counsellors[0];
    assert.equal(state.users.find(u=>u._id===uid).password,'untouched-password');assert.deepEqual(c.extraPreserved,{key:'original'});
    assert.equal(c.assignedStudentIds.length,2);assert.deepEqual(c.assignedRollNumbers,['UNLISTED',' new001 ','NEW002']);
    assert.equal(state.targetProfiles.length,2);assert(state.targetProfiles.every(p=>p.profileCompletion===40));
    assert(state.students.every(s=>s.counselorEmpCode==='00001'&&s.year===2&&s.branch==='CSE'));
    const log=JSON.stringify(result);for(const value of ['Synthetic Student','9234567890','new001','NEW001'])assert(!log.includes(value));
    const repeat=await engine.dryRun(input,context);assert.equal(repeat.plan.summary.alreadyComplete,2);assert.equal(repeat.plan.summary.blockers,0);
    const journal=Number((await db.query('SELECT count(*) n FROM app.change_journal')).rows[0].n);
    assert.equal((await engine.apply(input,context,repeat.planHash)).changedRecords,0);
    assert.equal(Number((await db.query('SELECT count(*) n FROM app.change_journal')).rows[0].n),journal);
    await assert.rejects(()=>engine.apply(input,context,ready.planHash),/Stale/);
    const broken=structuredClone(state);broken.counsellors[0].assignedStudentIds=[];
    assert(engine.planFor(input,broken,context).issues.length);
    process.env.APP_ALLOW_WRITES='yes';await assert.rejects(()=>engine.apply(input,context,repeat.planHash),/APP_ALLOW_WRITES/);process.env.APP_ALLOW_WRITES='';
  }finally{await db.close();}
});
