'use strict';
const db=require('../../database/pool');
const {catalog,load}=require('../../database/catalog');
const {plain,hash,ObjectId}=require('../../database/codec');
const {hydrate,write}=require('../../database/storage');
const {makePlan}=require('./plan');
async function snapshot(){
  load();const state={};let bytes=0;
  for(const name of ['users','students','counsellors']){
    state[name]=[];let after='';
    for(;;){
      const rows=(await db.query(`SELECT "_id",document FROM app.${name}_documents WHERE "_id">$1 ORDER BY "_id" LIMIT 100`,[after])).rows;
      if(!rows.length)break;
      for(const r of rows){const doc=plain(hydrate(catalog.get(name),r.document));bytes+=Buffer.byteLength(JSON.stringify(doc));
        if(bytes>32*1024*1024||state[name].length>=50000)throw Error('Import snapshot exceeds its bounded capacity');state[name].push(doc);}
      after=rows.at(-1)._id;
    }
  }
  state.deletedUsers=(await db.query('SELECT "_id",email,"empCode" FROM app.users WHERE _deleted ORDER BY "_id" LIMIT 50001')).rows;
  state.deletedCounsellors=(await db.query('SELECT "_id","empCode" FROM app.counsellors WHERE _deleted ORDER BY "_id" LIMIT 50001')).rows;
  if(state.deletedUsers.length>50000||state.deletedCounsellors.length>50000)throw Error('Deleted account inventory exceeds its bounded capacity');
  state.journalSequence=(await db.query('SELECT COALESCE(max(sequence),0)::text AS value FROM app.change_journal')).rows[0].value;
  return state;
}
function approvedHash(plan,state,workbookHash,identity,options){return hash({version:1,workbookHash,identity,options,snapshot:hash(state),plan});}
async function dryRun(parsed,context){
  return db.transaction(async()=>{
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const state=await snapshot(),plan=makePlan(parsed,state,context.options);
    if(context.options.recreateAccounts)await require('./recreation').inspectReferences(plan,await require('./recreation').userReferences());
    return {plan,planHash:approvedHash(plan,state,context.workbookHash,context.identity,context.options)};
  });
}
async function apply(parsed,context,expectedHash){
  const recreation=context.options.recreateAccounts?require('./recreation'):null,refs=recreation?await recreation.userReferences():[];
  return db.transaction(async()=>{
    await db.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE');
    await db.query("SET LOCAL lock_timeout='5s'");
    await db.query('LOCK TABLE app.users,app.students,app.counsellors,app.counsellor_assignments,app.change_journal IN SHARE ROW EXCLUSIVE MODE');
    for(const ref of refs)await db.query(`LOCK TABLE ${require('../../database/catalog').q(ref.schema_name)}.${require('../../database/catalog').q(ref.table_name)} IN SHARE ROW EXCLUSIVE MODE`);
    const state=await snapshot(),plan=makePlan(parsed,state,context.options);
    if(recreation)await recreation.inspectReferences(plan,refs);
    if(plan.issues.length)throw Error('Import plan contains blocking issues');
    if(approvedHash(plan,state,context.workbookHash,context.identity,context.options)!==expectedHash)throw Error('Import plan is stale or not explicitly approved; rerun dry-run');
    const originals={users:new Map(state.users.map(d=>[d._id,d])),students:new Map(state.students.map(d=>[d._id,d])),counsellors:new Map(state.counsellors.map(d=>[d._id,d]))};
    const newUsers=new Map();
    for(const action of plan.users.filter(u=>u.replaceUserId)){
      const before=originals.users.get(action.replaceUserId);
      if(!before||before.role!=='COUNSELLOR')throw Error('Only matched counsellor accounts can be recreated');
      await db.query('DELETE FROM app.users WHERE "_id"=$1',[action.replaceUserId]);
      await db.query("INSERT INTO app.change_journal(collection,legacy_id,operation,before_record) VALUES('users',$1,'delete',$2::jsonb)",[action.replaceUserId,JSON.stringify(before)]);
    }
    for(const action of plan.users){
      const before=action.id?originals.users.get(action.id):null;
      const doc={...(before||{_id:new ObjectId().toHexString(),isProfileSetup:false,assignedYear:null,createdAt:new Date()}),...action.values,updatedAt:new Date()};
      if(!before){doc.password=await require('bcryptjs').hash(action.initialMobile,10);newUsers.set(action.employeeKey,doc._id);}
      await write(catalog.get('users'),doc,{insertOnly:!before,before});
    }
    for(const action of plan.counsellors){
      const before=action.id?originals.counsellors.get(action.id):null;
      const doc={...(before||{_id:new ObjectId().toHexString(),createdAt:new Date()}),...action.values,updatedAt:new Date()};
      if(doc.userId?.startsWith('new-user:')){doc.userId=newUsers.get(doc.userId.slice(9));if(!doc.userId)throw Error('New account relationship could not be resolved');}
      await write(catalog.get('counsellors'),doc,{insertOnly:!before,before});
    }
    for(const action of plan.students){const before=originals.students.get(action.id);await write(catalog.get('students'),{...before,...action.values,updatedAt:new Date()},{before});}
    const after=await snapshot(),remaining=makePlan(parsed,after,{...context.options,recreateAccounts:false});
    if(remaining.issues.length||remaining.users.length||remaining.counsellors.length||remaining.students.length)throw Error('Import reconciliation failed; transaction rolled back');
    return {summary:plan.summary,warnings:plan.warnings,sheets:plan.sheets,changedRecords:plan.users.length+plan.counsellors.length+plan.students.length,reconciled:true};
  });
}
module.exports={snapshot,dryRun,apply,approvedHash};
