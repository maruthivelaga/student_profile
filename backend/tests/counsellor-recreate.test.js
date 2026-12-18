'use strict';
process.env.NODE_ENV='test';process.env.DATABASE_DRIVER='postgres';process.env.APP_ALLOW_WRITES='';
const {test}=require('node:test'),assert=require('node:assert/strict'),xlsx=require('xlsx');
test('cleaning shifts only selected rows, preserves cell values/leading zeros and leaves original/other sheets intact',()=>{
  const w=xlsx.utils.book_new();xlsx.utils.book_append_sheet(w,xlsx.utils.aoa_to_sheet([['Emp ID'],['00123'],['00456'],['00789']]),'II B.TECH');
  xlsx.utils.book_append_sheet(w,xlsx.utils.aoa_to_sheet([['ignored'],['unchanged']]),'Sheet1');
  const before=JSON.stringify(w),copy=require('../scripts/counsellors/clean-workbook').cleanWorkbook(w,[{sheet:'II B.TECH',row:3}]);
  assert.equal(JSON.stringify(w),before);assert.equal(copy.Sheets['II B.TECH'].A3.v,'00789');assert.equal(copy.Sheets['II B.TECH'].A2.v,'00123');
  assert.deepEqual(copy.Sheets.Sheet1,w.Sheets.Sheet1);
});
test('account recreation is explicit, blocks historical references, replaces IDs and preserves counsellor/student links atomically',async()=>{
  const {PGlite}=require('@electric-sql/pglite'),pg=new PGlite(),db=require('../database/pool');
  db.useTestPool({query:(sql,args)=>pg.query(sql,args),connect:async()=>({query:(sql,args)=>pg.query(sql,args),release(){}}),end:()=>pg.close()},{engine:pg});
  try{
    const {catalog,load}=require('../database/catalog');load();await pg.exec(require('../database/schema').schemaSQL());
    const {write}=require('../database/storage'),{ObjectId}=require('../database/codec'),bcrypt=require('bcryptjs');
    const [u,studentUser,student,counsellor,untouched]=Array.from({length:5},()=>new ObjectId().toHexString());
    await db.transaction(async()=>{
      for(const [id,role,empCode] of [[u,'COUNSELLOR','1'],[studentUser,'STUDENT',''],[untouched,'COUNSELLOR','999']])await write(catalog.get('users'),{_id:id,name:'Synthetic',email:id+'@fixture.test',password:'old-hash',role,empCode},{journal:false});
      await write(catalog.get('students'),{_id:student,userId:studentUser,rollNumber:'TEST001',year:2,section:'A',branch:'CSE',department:'CSE',counselorName:'Synthetic',counselorEmpCode:'1'},{journal:false});
      await write(catalog.get('counsellors'),{_id:counsellor,userId:u,empCode:'1',name:'Synthetic',phone:'9234567890',assignedStudentIds:[student],assignedRollNumbers:['TEST001']},{journal:false});
    });
    const parsed={groups:[{key:'1',empCode:'00001',name:'Synthetic',phone:'9123456789',source:{sheet:'II B.TECH',row:2}}],
      assignments:[{employeeKey:'1',rollNumber:'TEST001',source:{sheet:'II B.TECH',row:2}}],issues:[],warnings:[],sheets:[]};
    const context={workbookHash:'file',identity:{database:'synthetic'},options:{recreateAccounts:true}};
    const engine=require('../scripts/counsellors/execute');
    // A notification is a historical dependency: never remap it implicitly.
    const notificationId=new ObjectId().toHexString();
    await db.transaction(()=>write(catalog.get('notifications'),{_id:notificationId,userId:u,title:'Synthetic',message:'Synthetic',type:'INFO'},{journal:false}));
    const blocked=await engine.dryRun(parsed,context);
    assert(blocked.plan.issues.some(i=>i.kind==='ACCOUNT_RECREATION_HAS_EXTERNAL_REFERENCES'));
    await assert.rejects(()=>engine.apply(parsed,context,blocked.planHash),/blocking issues/);
    // Move the synthetic dependency to a non-target test user to exercise the zero-dependency path.
    await db.query('UPDATE app.notifications SET "userId"=$1 WHERE "_id"=$2',[studentUser,notificationId]);
    const ready=await engine.dryRun(parsed,context);assert.equal(ready.plan.issues.length,0);assert.equal(ready.plan.summary.recreatedAccounts,1);
    const saved=db.query;let fault=true;
    db.query=async(sql,args)=>{if(fault&&sql.startsWith('INSERT INTO app."users"')){fault=false;throw Error('Synthetic failure after account deletion');}return saved(sql,args);};
    try{await assert.rejects(()=>engine.apply(parsed,context,ready.planHash),/Synthetic failure/);}finally{db.query=saved;}
    assert.equal(Number((await db.query('SELECT count(*) AS n FROM app.users WHERE "_id"=$1',[u])).rows[0].n),1);
    const result=await engine.apply(parsed,context,ready.planHash);assert.equal(result.reconciled,true);
    const after=await engine.snapshot(),newAccount=after.users.find(a=>a.empCode==='00001');
    assert(newAccount);assert.notEqual(newAccount._id,u);assert.equal(await bcrypt.compare('9123456789',newAccount.password),true);
    assert(!after.users.some(a=>a._id===u));assert(after.users.some(a=>a._id===untouched));assert.equal(after.students[0]._id,student);
    assert.equal(after.counsellors[0]._id,counsellor);assert.equal(after.counsellors[0].userId,newAccount._id);assert.equal(after.students[0].counselorEmpCode,'00001');
    assert.equal(Number((await db.query("SELECT count(*) AS n FROM app.change_journal WHERE operation='delete' AND legacy_id=$1",[u])).rows[0].n),1);
    await assert.rejects(()=>engine.apply(parsed,context,ready.planHash),/stale/);
    const args=require('../scripts/import-counsellors').args;
    assert.throws(()=>args(['apply','--file','file','--recreate-accounts','--approve-plan','a'.repeat(64),'--confirm-backup','--writers-paused']),/confirm-account-deletion/);
  }finally{await db.close();}
});
