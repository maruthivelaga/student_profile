'use strict';
const xlsx=require('xlsx');
const db=require('../../database/pool');
const {catalog}=require('../../database/catalog');
const {write}=require('../../database/storage');
const {hash,plain}=require('../../database/codec');
const {snapshot,approvedHash}=require('./execute');
const {employeeKey,mobile}=require('./workbook');
const label=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'');
function extract(workbook,parsed,report,workbookHash,expectedCount){
  if(parsed.issues.length||report.status!=='LOOKUP_COMPLETE'||report.workbookHash!==workbookHash||report.invalidRollRecords!==0||!report.sourceStudentRecordsScanned||
    report.databaseWritesPerformed!==0||report.postgresConnectionsOpened!==0||
    report.checked!==expectedCount||report.notFoundInMongo!==expectedCount||report.foundInMongo!==0||report.ambiguousInMongo!==0||
    !Array.isArray(report.rows)||report.rows.length!==expectedCount||report.rows.some(r=>r.status!=='NOT_FOUND'))
    throw Error('A matching complete read-only MongoDB lookup report is required');
  const seen=new Set(),students=[],issues=[];
  for(const location of report.rows){
    const key=JSON.stringify([location.sheet,location.row]);
    const a=parsed.assignments.filter(a=>a.source.sheet===location.sheet&&a.source.row===location.row);
    if(seen.has(key)||a.length!==1)throw Error('Missing-student report rows are ambiguous');
    seen.add(key);
    const metadata=parsed.sheets.find(s=>s.sheet===location.sheet),sheet=workbook.Sheets[location.sheet];
    const year={'i btech':1,'ii btech':2,'iii btech':3,'iv btech':4}[String(location.sheet).toLowerCase().replace(/\./g,'').replace(/\s+/g,' ').trim()];
    const headers=xlsx.utils.sheet_to_json(sheet,{header:1,range:metadata.headerRow-1,defval:''})[0].map(label);
    const read=aliases=>{
      const cols=headers.flatMap((v,i)=>aliases.includes(v)?[i]:[]);
      if(cols.length!==1)throw Error('Missing or ambiguous student columns');
      const cell=sheet[xlsx.utils.encode_cell({r:location.row-1,c:cols[0]})];
      if(cell?.f)throw Error('Formula in missing student field');
      return String(cell?.v??'').trim();
    };
    const name=read(['nameofthestudent','studentname','name']),section=read(['section']).toUpperCase();
    const rawPhone=read(['studentmobile','studentmobilenumber','studentphonenumber','studentphone']);
    const contactNumber=rawPhone?mobile(rawPhone):'';
    if(!name||name.length>200||!section||section.length>32||!year||(rawPhone&&!contactNumber))issues.push({...location,kind:'INVALID_STUDENT_DETAILS'});
    students.push({...a[0],name,section,year,contactNumber:contactNumber||''});
  }
  if(new Set(students.map(s=>s.rollNumber)).size!==expectedCount)throw Error('Duplicate missing student identities');
  return {students,issues};
}
async function stateFor(students){
  const state=await snapshot();
  const rolls=students.map(s=>s.rollNumber),ids=state.students.filter(s=>rolls.includes(String(s.rollNumber).trim().toUpperCase())).map(s=>s._id);
  state.targetProfiles=(await db.query('SELECT document FROM app.profiles_documents WHERE document->>\'studentId\'=ANY($1::text[]) ORDER BY "_id"',[ids])).rows.map(r=>r.document);
  state.deletedStudents=(await db.query('SELECT "_id" FROM app.students WHERE _deleted AND upper(btrim("rollNumber"))=ANY($1::text[]) ORDER BY "_id"',[rolls])).rows;
  return state;
}
function planFor(input,state,context){
  const issues=[...input.issues],create=[],preserved=[],corrections=[];
  if(state.deletedStudents.length)issues.push({kind:'DELETED_STUDENT_COLLISION'});
  for(const s of input.students){
    const issue=kind=>issues.push({...s.source,kind});
    const email=s.rollNumber.toLowerCase()+'@gmail.com';
    const matches=state.students.filter(d=>String(d.rollNumber).trim().toUpperCase()===s.rollNumber);
    const users=state.users.filter(u=>String(u.email).toLowerCase().trim()===email);
    const counsellors=state.counsellors.filter(c=>employeeKey(c.empCode)===s.employeeKey);
    if(counsellors.length!==1){issue('MISSING_OR_AMBIGUOUS_COUNSELLOR');continue;}
    const c=counsellors[0],owner=state.users.find(u=>u._id===c.userId);
    if(!owner||owner.role!=='COUNSELLOR'||employeeKey(owner.empCode)!==s.employeeKey){issue('INVALID_COUNSELLOR_ACCOUNT');continue;}
    if(state.deletedUsers.some(u=>String(u.email).trim().toLowerCase()===email)){issue('DELETED_USER_COLLISION');continue;}
    const marker={version:1,workbookHash:context.workbookHash,...s.source};
    if(!matches.length&&!users.length){
      const rollAssignments=state.counsellors.flatMap(profile=>(profile.assignedRollNumbers||[])
        .filter(r=>String(r).trim().toUpperCase()===s.rollNumber).map(()=>profile._id));
      const wrongOwner=rollAssignments.length===1&&rollAssignments[0]!==c._id;
      const approvedRow=context.options.reassignRollFrom;
      const reassignApproved=approvedRow?.sheet===s.source.sheet&&approvedRow.row===s.source.row;
      // Default remains fail-closed. A row-specific option permits moving one
      // unique roll-only entry; duplicate/shared assignments always block.
      if(rollAssignments.length>1||(wrongOwner&&!reassignApproved)){issue('PREEXISTING_ROLL_ASSIGNMENT');continue;}
      if(wrongOwner)corrections.push({...s.source,kind:'ROLL_REASSIGNMENT_TO_WORKBOOK_COUNSELLOR'});
      create.push({...s,email,counsellorId:c._id,marker,reuseRollAssignment:rollAssignments.length===1&&!wrongOwner,
        reassignRollFromCounsellorId:wrongOwner?rollAssignments[0]:null});continue;
    }
    // Only this import's complete records may be treated as an idempotent repeat.
    const d=matches[0],u=users[0];
    if(matches.length!==1||users.length!==1||u.role!=='STUDENT'||d.userId!==u._id||hash(d.missingStudentImport??null)!==hash(marker)||
      d.branch!==context.options.branch||d.department!==context.options.department||d.year!==s.year||d.section!==s.section||d.contactNumber!==s.contactNumber||u.name!==s.name||
      d.counselorEmpCode!==c.empCode||d.counselorName!==c.name||state.targetProfiles.filter(p=>p.studentId===d._id).length!==1||
      state.counsellors.reduce((n,c)=>(c.assignedStudentIds||[]).filter(id=>id===d._id).length+n,0)!==1||
      (c.assignedStudentIds||[]).filter(id=>id===d._id).length!==1||
      state.counsellors.reduce((n,c)=>(c.assignedRollNumbers||[]).filter(r=>String(r).trim().toUpperCase()===s.rollNumber).length+n,0)!==1||
      (c.assignedRollNumbers||[]).filter(r=>String(r).trim().toUpperCase()===s.rollNumber).length!==1){issue('EXISTING_RECORD_COLLISION_OR_RECONCILIATION_MISMATCH');continue;}
    preserved.push({...s.source});
  }
  return {create,preserved,issues,corrections,summary:{requested:input.students.length,newAccounts:create.length,newStudents:create.length,newProfiles:create.length,reusedRollAssignments:create.filter(a=>a.reuseRollAssignment).length,reassignedRollAssignments:corrections.length,alreadyComplete:preserved.length,blockers:issues.length}};
}
async function dryRun(input,context){
  return db.transaction(async()=>{
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const state=await stateFor(input.students),plan=planFor(input,state,context);
    return {plan,planHash:approvedHash(plan,state,context.workbookHash,context.identity,context.options)};
  });
}
async function defaults(collection,values){
  const model=require('mongoose').models[catalog.get(collection).name];
  const doc=new model(values);await doc.validate();
  return plain(doc.toObject());
}
async function apply(input,context,expectedHash){
  if(process.env.APP_ALLOW_WRITES)throw Error('Keep APP_ALLOW_WRITES empty');
  return db.transaction(async()=>{
    await db.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE');
    await db.query("SET LOCAL lock_timeout='5s'");
    await db.query('LOCK TABLE app.users,app.students,app.profiles,app.counsellors,app.counsellor_assignments,app.change_journal IN SHARE ROW EXCLUSIVE MODE');
    const state=await stateFor(input.students),plan=planFor(input,state,context);
    if(plan.issues.length)throw Error('Missing student plan has blocking issues');
    if(approvedHash(plan,state,context.workbookHash,context.identity,context.options)!==expectedHash)throw Error('Stale or unapproved plan; rerun dry-run');
    const changed=new Map();
    for(const a of plan.create){
      const now=new Date();
      if(a.reassignRollFromCounsellorId){
        const old=changed.get(a.reassignRollFromCounsellorId)||structuredClone(state.counsellors.find(c=>c._id===a.reassignRollFromCounsellorId));
        old.assignedRollNumbers=old.assignedRollNumbers.filter(r=>String(r).trim().toUpperCase()!==a.rollNumber);
        old.updatedAt=now;changed.set(old._id,old);
      }
      const c=changed.get(a.counsellorId)||structuredClone(state.counsellors.find(c=>c._id===a.counsellorId));
      const user=await defaults('users',{name:a.name,email:a.email,password:await require('bcryptjs').hash(a.rollNumber.toLowerCase(),10),role:'STUDENT',isProfileSetup:true,createdAt:now,updatedAt:now});
      await write(catalog.get('users'),user,{insertOnly:true});
      const student=await defaults('students',{userId:user._id,rollNumber:a.rollNumber,branch:context.options.branch,department:context.options.department,year:a.year,section:a.section,contactNumber:a.contactNumber,counselorName:c.name,counselorEmpCode:c.empCode,createdAt:now,updatedAt:now});
      student.missingStudentImport=a.marker;
      await write(catalog.get('students'),student,{insertOnly:true});
      await write(catalog.get('profiles'),await defaults('profiles',{studentId:student._id,profileCompletion:40,createdAt:now,updatedAt:now}),{insertOnly:true});
      c.assignedStudentIds=[...(c.assignedStudentIds||[]),student._id];
      if(!a.reuseRollAssignment)c.assignedRollNumbers=[...(c.assignedRollNumbers||[]),a.rollNumber];
      c.updatedAt=now;
      changed.set(c._id,c);
    }
    for(const [id,c] of changed)await write(catalog.get('counsellors'),c,{before:state.counsellors.find(c=>c._id===id)});
    const after=await stateFor(input.students),remaining=planFor(input,after,context);
    if(remaining.issues.length||remaining.create.length||remaining.preserved.length!==input.students.length)throw Error('Reconciliation failed; transaction rolled back');
    for(const a of plan.create){const u=after.users.find(u=>u.email===a.email);if(!await require('bcryptjs').compare(a.rollNumber.toLowerCase(),u.password))throw Error('New credential verification failed');}
    return {status:'APPLIED',summary:plan.summary,corrections:plan.corrections,reconciled:true,credentialHashesVerified:plan.create.length,changedRecords:plan.create.length*3+changed.size};
  });
}
module.exports={extract,stateFor,planFor,dryRun,apply,defaults};
