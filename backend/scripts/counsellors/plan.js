'use strict';
const {employeeKey}=require('./workbook');
function makePlan(parsed,snapshot,{emailDomain='vignan.ac.in',department='CSE',skipMissingStudents=false,recreateAccounts=false}={}){
  if(!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(emailDomain))throw Error('Invalid account email domain');
  const issues=[...parsed.issues],warnings=[...parsed.warnings],users=[],counsellors=[],students=[],targets=new Map();
  let matchedStudents=0,skippedStudents=0;
  const byRoll=new Map();
  for(const s of snapshot.students){const key=s.rollNumber.trim().toUpperCase();if(!byRoll.has(key))byRoll.set(key,[]);byRoll.get(key).push(s);}
  for(const g of parsed.groups){
    const profiles=snapshot.counsellors.filter(c=>employeeKey(c.empCode)===g.key);
    const matches=new Map();
    for(const u of snapshot.users){
      const emailCode=String(u.email||'').toLowerCase().match(/^counsellor\.([^@]+)@(.+)$/);
      if(employeeKey(u.empCode)===g.key||(emailCode&&emailCode[2]===emailDomain.toLowerCase()&&employeeKey(emailCode[1])===g.key)||profiles.some(c=>c.userId===u._id))matches.set(u._id,u);
    }
    if(profiles.length>1||matches.size>1){issues.push({kind:'AMBIGUOUS_EMPLOYEE_ACCOUNTS',...g.source});continue;}
    const profile=profiles[0],user=[...matches.values()][0];
    if(user?.empCode&&employeeKey(user.empCode)!==g.key){issues.push({kind:'USER_PROFILE_EMPLOYEE_MISMATCH',...g.source});continue;}
    if(profile&&!user){issues.push({kind:'COUNSELLOR_WITHOUT_USER',...g.source});continue;}
    if(user&&user.role!=='COUNSELLOR'){issues.push({kind:'EXISTING_ACCOUNT_ROLE_CONFLICT',...g.source});continue;}
    if(user&&snapshot.counsellors.some(c=>c.userId===user._id&&employeeKey(c.empCode)!==g.key)){issues.push({kind:'ACCOUNT_LINKED_TO_DIFFERENT_EMPLOYEE',...g.source});continue;}
    const empCode=recreateAccounts?g.empCode:profile?.empCode||user?.empCode||g.empCode;
    const email=`counsellor.${empCode}@${emailDomain}`.toLowerCase();
    if(!user&&snapshot.deletedUsers.some(u=>employeeKey(u.empCode)===g.key||String(u.email).toLowerCase()===email)){issues.push({kind:'DELETED_ACCOUNT_COLLISION',...g.source});continue;}
    if(!profile&&snapshot.deletedCounsellors.some(c=>employeeKey(c.empCode)===g.key)){issues.push({kind:'DELETED_COUNSELLOR_COLLISION',...g.source});continue;}
    if(recreateAccounts&&snapshot.users.some(u=>u._id!==user?._id&&String(u.email).toLowerCase()===email)){issues.push({kind:'REPLACEMENT_EMAIL_COLLISION',...g.source});continue;}
    if(recreateAccounts&&snapshot.deletedUsers.some(u=>String(u.email).toLowerCase()===email)){issues.push({kind:'DELETED_ACCOUNT_COLLISION',...g.source});continue;}
    const userRef=user&&!recreateAccounts?user._id:`new-user:${g.key}`;
    targets.set(g.key,{group:g,empCode,userRef,profile});
    if(!user||recreateAccounts)users.push({employeeKey:g.key,id:null,...(user?{replaceUserId:user._id}:{}),values:{name:g.name,email,role:'COUNSELLOR',empCode,department},initialMobile:g.phone});
    else if(user.name!==g.name||!user.empCode)users.push({employeeKey:g.key,id:user._id,values:{name:g.name,empCode:user.empCode||empCode}});
  }
  const listedIds=new Set(),listedRolls=new Set(),additions=new Map();
  for(const assignment of parsed.assignments){
    const matches=byRoll.get(assignment.rollNumber)||[];
    if(!matches.length&&skipMissingStudents===true){warnings.push({kind:'MISSING_STUDENT_SKIPPED',...assignment.source});skippedStudents++;continue;}
    if(matches.length!==1){issues.push({kind:matches.length?'AMBIGUOUS_DATABASE_STUDENT':'STUDENT_NOT_FOUND',...assignment.source});continue;}
    matchedStudents++;
    const target=targets.get(assignment.employeeKey);if(!target)continue;
    const student=matches[0];listedIds.add(student._id);listedRolls.add(assignment.rollNumber);
    if(!additions.has(assignment.employeeKey))additions.set(assignment.employeeKey,[]);
    additions.get(assignment.employeeKey).push({id:student._id,roll:assignment.rollNumber});
    if(student.counselorName!==target.group.name||student.counselorEmpCode!==target.empCode)students.push({id:student._id,values:{counselorName:target.group.name,counselorEmpCode:target.empCode}});
  }
  const targetedIds=new Set([...targets.values()].filter(t=>t.profile).map(t=>t.profile._id));
  for(const profile of snapshot.counsellors){
    if(targetedIds.has(profile._id))continue;
    const ids=(profile.assignedStudentIds||[]).filter(id=>!listedIds.has(id));
    const rolls=(profile.assignedRollNumbers||[]).filter(r=>!listedRolls.has(String(r).trim().toUpperCase()));
    if(JSON.stringify(ids)!==JSON.stringify(profile.assignedStudentIds||[])||JSON.stringify(rolls)!==JSON.stringify(profile.assignedRollNumbers||[]))counsellors.push({id:profile._id,values:{assignedStudentIds:ids,assignedRollNumbers:rolls}});
  }
  for(const [key,target] of targets){
    const profile=target.profile,added=additions.get(key)||[];
    const ids=[...(profile?.assignedStudentIds||[]).filter(id=>!listedIds.has(id)),...added.map(a=>a.id)];
    const rolls=[...(profile?.assignedRollNumbers||[]).filter(r=>!listedRolls.has(String(r).trim().toUpperCase())),...added.map(a=>a.roll)];
    const values={userId:target.userRef,empCode:target.empCode,name:target.group.name,phone:target.group.phone,assignedStudentIds:ids,assignedRollNumbers:rolls};
    if(!profile||Object.entries(values).some(([k,v])=>JSON.stringify(v)!==JSON.stringify(profile[k])))counsellors.push({id:profile?._id||null,employeeKey:key,values});
  }
  return {users,counsellors,students,issues,warnings,sheets:parsed.sheets,
    summary:{listedStudents:parsed.assignments.length,matchedStudents,skippedStudents,counsellorsInWorkbook:parsed.groups.length,newAccounts:users.filter(u=>!u.id&&!u.replaceUserId).length,
      recreatedAccounts:users.filter(u=>u.replaceUserId).length,totalAccountsCreated:users.filter(u=>!u.id).length,
      updatedAccounts:users.filter(u=>u.id).length,newCounsellorProfiles:counsellors.filter(c=>!c.id).length,
      changedCounsellorProfiles:counsellors.filter(c=>c.id).length,changedStudents:students.length,blockers:issues.length,warnings:warnings.length}};
}
module.exports={makePlan};
