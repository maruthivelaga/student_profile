'use strict';
process.env.NODE_ENV='test';process.env.DATABASE_DRIVER='postgres';process.env.APP_ALLOW_WRITES='';
const {test}=require('node:test'),assert=require('node:assert/strict'),xlsx=require('xlsx');
const {parseWorkbook}=require('../scripts/counsellors/workbook');
const {makePlan}=require('../scripts/counsellors/plan');
function workbook(){
  const w=xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(w,xlsx.utils.aoa_to_sheet([['Ignore this invalid faculty roster'],['EMP','SECRET']]),'Sheet1');
  xlsx.utils.book_append_sheet(w,xlsx.utils.aoa_to_sheet([[],['S.No','Registerno','Name of the Student','Student Phone Number','Counsellor Name','','','Faculty Mobile'],
    [1,'new001','Synthetic private student','9999999999','Dr New Counsellor','','00002','9123456789']]),'III B.TECH');
  return w;
}
test('student sheet parser ignores Sheet1, finds leading headers/unlabelled employee IDs, and uses faculty mobile only',()=>{
  const result=parseWorkbook(workbook());
  assert.equal(result.issues.length,0);assert.equal(result.sheets.length,1);assert.equal(result.sheets[0].headerRow,2);
  assert.equal(result.groups[0].phone,'9123456789');assert.equal(result.groups[0].empCode,'00002');assert.equal(result.groups[0].key,'2');
  assert.equal(result.assignments[0].rollNumber,'NEW001');
});
test('parser blocks conflicting assignments, faculty details and formulas; blank counsellor rows are preserved',()=>{
  const w=workbook(),s=w.Sheets['III B.TECH'];
  xlsx.utils.sheet_add_aoa(s,[[2,'new001','','','Other Person','','00003','9234567890'],[3,'new002','','','Wrong Name','','00002','9123456789'],[4,'keep001','','','','','','']],{origin:'A4'});
  const r=parseWorkbook(w);
  assert(r.issues.some(i=>i.kind==='STUDENT_ASSIGNED_TO_MULTIPLE_COUNSELLORS'));
  assert(r.issues.some(i=>i.kind==='CONFLICTING_FACULTY_DETAILS'));
  assert(r.warnings.some(i=>i.kind==='UNASSIGNED_ROW_PRESERVED'));
  s.H3.f='1+1';assert(parseWorkbook(w).issues.some(i=>i.kind==='FORMULA_IN_IMPORT_FIELD'));
});
test('planning rejects role conflicts, ambiguous students and missing students without creating accounts',()=>{
  const p=parseWorkbook(workbook()),base={users:[],students:[],counsellors:[],deletedUsers:[],deletedCounsellors:[]};
  assert(makePlan(p,base).issues.some(i=>i.kind==='STUDENT_NOT_FOUND'));
  const skipped=makePlan(p,base,{skipMissingStudents:true});assert.equal(skipped.issues.length,0);assert.equal(skipped.summary.skippedStudents,1);assert.equal(skipped.students.length,0);
  assert.equal(skipped.warnings[0].kind,'MISSING_STUDENT_SKIPPED');
  const s={...base,users:[{_id:'user',empCode:'2',role:'ADMIN'}],students:[{_id:'a',rollNumber:'NEW001'},{_id:'b',rollNumber:'new001'}]};
  const plan=makePlan(p,s);
  assert(plan.issues.some(i=>i.kind==='EXISTING_ACCOUNT_ROLE_CONFLICT'));assert(plan.issues.some(i=>i.kind==='AMBIGUOUS_DATABASE_STUDENT'));
  const stillBlocked=makePlan(p,s,{skipMissingStudents:true});assert(stillBlocked.issues.some(i=>i.kind==='AMBIGUOUS_DATABASE_STUDENT'));assert(stillBlocked.issues.some(i=>i.kind==='EXISTING_ACCOUNT_ROLE_CONFLICT'));
  assert.equal(plan.users.length,0);
  const conflict={...base,users:[{_id:'user',empCode:'00002',role:'COUNSELLOR',name:'a',email:'original@fixture.test',password:'existing-hash'}],students:[{_id:'a',rollNumber:'NEW001'}],counsellors:[{_id:'c',empCode:'2',userId:'user',name:'old',phone:'9345678901',assignedStudentIds:[],assignedRollNumbers:[]}]};
  const existing=makePlan(p,conflict);assert.equal(existing.issues.length,0);assert.equal(existing.summary.newAccounts,0);
  assert(!('password' in existing.users[0].values));assert(!('email' in existing.users[0].values));assert.equal(existing.counsellors[0].values.empCode,'2');
});

test('only an explicit name authority resolves name variants; phone conflicts and invalid authority remain blocked',()=>{
  const w=workbook(),s=w.Sheets['III B.TECH'];
  xlsx.utils.sheet_add_aoa(s,[[2,'NEW002','','','Approved alternative name','','00002','9123456789']],{origin:'A4'});
  const namePreference={sheet:'III B.TECH',row:3};
  const result=parseWorkbook(w,{namePreference});assert.equal(result.issues.length,0);assert.equal(result.assignments.length,2);
  assert.equal(result.groups[0].name,'Dr New Counsellor');
  assert(result.warnings.some(w=>w.kind==='NAME_VARIANT_RESOLVED_BY_APPROVED_ROW'));
  assert(parseWorkbook(w,{namePreference:{sheet:'III B.TECH',row:4}}).issues.some(i=>i.kind==='PREFERRED_NAME_ROW_NOT_FIRST_EMPLOYEE_OCCURRENCE'));
  s.H4.v='9234567890';delete s.H4.w;
  assert(parseWorkbook(w,{namePreference}).issues.some(i=>i.kind==='CONFLICTING_FACULTY_DETAILS'));
});
test('PostgreSQL import is atomic, journalled and idempotent; account passwords and unlisted students survive reassignment',async()=>{
  const {PGlite}=require('@electric-sql/pglite'),pg=new PGlite(),db=require('../database/pool');
  const {load,catalog}=require('../database/catalog'),{schemaSQL}=require('../database/schema'),{write}=require('../database/storage');
  const {ObjectId,plain}=require('../database/codec'),bcrypt=require('bcryptjs');
  db.useTestPool({query:(sql,args)=>pg.query(sql,args),connect:async()=>({query:(sql,args)=>pg.query(sql,args),release(){}}),end:()=>pg.close()},{engine:pg});
  try {
    load();await pg.exec(schemaSQL());
    const ids=Array.from({length:7},()=>new ObjectId().toHexString()),[u1,u2,u3,s1,s2,c1,legacy]=ids;
    const originalPassword=await bcrypt.hash('existing-secret',4);
    await db.transaction(async()=>{
      for(const [i,id] of [u1,u2,u3].entries())await write(catalog.get('users'),{_id:id,name:'Synthetic '+i,email:'synthetic'+i+'@fixture.test',password:i===0?originalPassword:'fixture',role:i===0?'COUNSELLOR':'STUDENT',empCode:i===0?'00001':''},{journal:false});
      for(const [i,id] of [s1,s2].entries())await write(catalog.get('students'),{_id:id,userId:i===0?u2:u3,rollNumber:i===0?'NEW001':'KEEP001',branch:'CSE',department:'CSE',year:2,section:'A',counselorName:'Old Counsellor',counselorEmpCode:'00001',cgpa:8.25},{journal:false});
      await write(catalog.get('counsellors'),{_id:c1,userId:u1,empCode:'00001',name:'Old Counsellor',phone:'9345678901',assignedStudentIds:[s1,s2],assignedRollNumbers:['NEW001','KEEP001','GHOST001'],extraKeep:{a:1}},{journal:false});
      await db.query("INSERT INTO app.counsellor_assignments(counsellor_id,kind,ordinal,legacy_student_id) VALUES($1,'assignedStudentIds',2,$2)",[c1,legacy]);
    });
    const engine=require('../scripts/counsellors/execute'),parsed=parseWorkbook(workbook());
    parsed.assignments.push({rollNumber:'GHOST001',employeeKey:'2',source:{sheet:'III B.TECH',row:4}});
    const context={workbookHash:'synthetic-file',identity:{database:'synthetic',runId:'test'},options:{emailDomain:'vignan.ac.in',department:'CSE',skipMissingStudents:true}};
    const strict=await engine.dryRun(parsed,{...context,options:{...context.options,skipMissingStudents:false}});
    assert(strict.plan.issues.some(i=>i.kind==='STUDENT_NOT_FOUND'));
    const ready=await engine.dryRun(parsed,context);
    assert.equal(ready.plan.summary.matchedStudents,1);assert.equal(ready.plan.summary.skippedStudents,1);
    assert.notEqual(strict.planHash,ready.planHash);
    assert.equal(ready.plan.summary.newAccounts,1);assert.equal(ready.plan.issues.length,0);
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.change_journal')).rows[0].n),0);
    await assert.rejects(()=>engine.apply(parsed,context,'incorrect-plan'),/stale/);
    const saved=db.query;let fault=true;
    db.query=async(sql,args)=>{if(fault&&sql.startsWith('INSERT INTO app."students"')){fault=false;throw Error('Synthetic write failure');}return saved(sql,args);};
    try{await assert.rejects(()=>engine.apply(parsed,context,ready.planHash),/Synthetic write failure/);}finally{db.query=saved;}
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.users')).rows[0].n),3);
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.change_journal')).rows[0].n),0);
    const result=await engine.apply(parsed,context,ready.planHash);assert.equal(result.reconciled,true);
    assert(result.warnings.some(w=>w.kind==='MISSING_STUDENT_SKIPPED'));assert.equal(result.summary.skippedStudents,1);
    const after=await engine.snapshot(),newUser=after.users.find(u=>u.empCode==='00002');
    assert.equal(await bcrypt.compare('9123456789',newUser.password),true);assert.notEqual(newUser.password,'9123456789');
    assert.equal(after.users.find(u=>u._id===u1).password,originalPassword);
    const old=after.counsellors.find(c=>c._id===c1),created=after.counsellors.find(c=>c.empCode==='00002');
    assert.deepEqual(old.assignedStudentIds,[s2,legacy]);assert.deepEqual(old.assignedRollNumbers,['KEEP001','GHOST001']);assert.deepEqual(old.extraKeep,{a:1});
    assert.deepEqual(created.assignedStudentIds,[s1]);assert.equal(created.userId,newUser._id);
    assert.equal(after.students.find(s=>s._id===s1).counselorEmpCode,'00002');
    assert.equal(after.students.find(s=>s._id===s2).counselorEmpCode,'00001');assert.equal(after.students.find(s=>s._id===s1).cgpa,8.25);
    assert.equal(process.env.APP_ALLOW_WRITES,'');
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.change_journal')).rows[0].n),4);
    const repeat=await engine.dryRun(parsed,context);assert.equal(repeat.plan.users.length+repeat.plan.students.length+repeat.plan.counsellors.length,0);
    assert.equal((await engine.apply(parsed,context,repeat.planHash)).changedRecords,0);
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.change_journal')).rows[0].n),4);
    const stale=await engine.dryRun(parsed,context);
    await db.transaction(()=>write(catalog.get('users'),{...after.users.find(u=>u._id===u1),name:'Concurrent change'}));
    await assert.rejects(()=>engine.apply(parsed,context,stale.planHash),/stale/);
  }finally{await db.close();}
});

test('CLI inspection opens no sockets and reports contain no names, mobile passwords or register numbers',async()=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'counsellor-inspect-')),file=path.join(dir,'fixture.xlsx'),report=path.join(dir,'report.json');
  xlsx.writeFile(workbook(),file);
  const {spawnSync}=require('node:child_process');
  const code=`require('node:net').Socket.prototype.connect=function(){throw Error('Unexpected socket')};require(${JSON.stringify(path.resolve(__dirname,'../scripts/import-counsellors'))}).main(['inspect','--file',${JSON.stringify(file)},'--report',${JSON.stringify(report)}]).catch(()=>process.exitCode=1)`;
  const r=spawnSync(process.execPath,['-e',code],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const output=r.stdout+fs.readFileSync(report,'utf8');
  for(const privateValue of ['Synthetic private student','Dr New Counsellor','9123456789','NEW001','9999999999'])assert(!output.includes(privateValue));
  const cli=require('../scripts/import-counsellors');assert.throws(()=>cli.args(['apply','--file',file]),/Apply requires/);
  assert.equal(cli.args(['dry-run','--file',file]).skipMissingStudents,undefined);
  assert.equal(cli.args(['dry-run','--file',file,'--skip-missing-students']).skipMissingStudents,true);
  assert.throws(()=>cli.outputFile(path.resolve(__dirname,'unsafe-report.json')),/outside/);
});
