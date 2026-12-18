'use strict';
const {employeeKey}=require('./workbook');
async function verifyImport(parsed,snapshot){
  const groups=new Map(parsed.groups.map(g=>[g.key,g])),users=new Map(snapshot.users.map(u=>[u._id,u]));
  const profiles=new Map(),students=new Map(),accountChecks=new Map(),issues=[];
  for(const p of snapshot.counsellors){const k=employeeKey(p.empCode);if(!profiles.has(k))profiles.set(k,[]);profiles.get(k).push(p);}
  for(const s of snapshot.students){const k=s.rollNumber.trim().toUpperCase();if(!students.has(k))students.set(k,[]);students.get(k).push(s);}
  const bcrypt=require('bcryptjs');
  for(const g of parsed.groups){
    const matches=profiles.get(g.key)||[],profile=matches.length===1?matches[0]:null,user=profile?users.get(profile.userId):null;
    const available=!!user&&user.role==='COUNSELLOR';
    const exactCode=available&&(user.empCode===g.empCode||profile.empCode===g.empCode||profile.empCode===g.empCode.toLowerCase());
    let phonePassword=false,hashSupported=false;
    if(available){
      const rounds=bcrypt.getRounds(user.password||'');hashSupported=Number.isInteger(rounds)&&rounds>=4&&rounds<=14;
      if(hashSupported)phonePassword=await bcrypt.compare(g.phone,user.password);
    }
    accountChecks.set(g.key,{profile,user,available,exactCode,phonePassword,hashSupported});
    if(!available)issues.push({...g.source,kind:matches.length>1?'AMBIGUOUS_COUNSELLOR_PROFILE':'COUNSELLOR_ACCOUNT_MISSING_OR_WRONG_ROLE'});
    else{
      if(!exactCode)issues.push({...g.source,kind:'EXCEL_EMPLOYEE_CODE_DIFFERS_FROM_STORED_LOGIN'});
      if(!hashSupported)issues.push({...g.source,kind:'PASSWORD_HASH_NOT_CHECKED'});
      else if(!phonePassword)issues.push({...g.source,kind:'EXISTING_PASSWORD_DIFFERS_FROM_WORKBOOK_MOBILE'});
    }
  }
  const sheets=[];
  for(const sheet of parsed.sheets){
    const assignments=parsed.assignments.filter(a=>a.source.sheet===sheet.sheet),keys=new Set(assignments.map(a=>a.employeeKey));
    const checks=[...keys].map(k=>accountChecks.get(k));
    const expectedYear=/^IV\b/i.test(sheet.sheet.trim())?4:/^III\b/i.test(sheet.sheet.trim())?3:/^II\b/i.test(sheet.sheet.trim())?2:null;
    const row={sheet:sheet.sheet,assignedRegistrations:assignments.length,counsellorGroups:keys.size,
      accountsFound:checks.filter(c=>c?.available).length,employeeCodesMatchingExcelLogin:checks.filter(c=>c?.exactCode).length,
      passwordsMatchingFacultyMobile:checks.filter(c=>c?.phonePassword).length,passwordHashesNotChecked:checks.filter(c=>c?.available&&!c.hashSupported).length,
      matchedStudents:0,missingStudents:0,ambiguousStudents:0,correctlyLinkedStudents:0,yearMismatches:0,databaseYears:{}};
    for(const a of assignments){
      const matches=students.get(a.rollNumber)||[];
      if(!matches.length){row.missingStudents++;issues.push({...a.source,kind:'STUDENT_NOT_FOUND'});continue;}
      if(matches.length!==1){row.ambiguousStudents++;issues.push({...a.source,kind:'AMBIGUOUS_DATABASE_STUDENT'});continue;}
      const s=matches[0],check=accountChecks.get(a.employeeKey),p=check?.profile;
      row.matchedStudents++;const year=[1,2,3,4].includes(s.year)?String(s.year):'OTHER';row.databaseYears[year]=(row.databaseYears[year]||0)+1;
      if(expectedYear&&s.year!==expectedYear)row.yearMismatches++;
      if(p&&employeeKey(s.counselorEmpCode)===a.employeeKey&&(p.assignedStudentIds||[]).includes(s._id)&&
        (p.assignedRollNumbers||[]).some(r=>r.trim().toUpperCase()===a.rollNumber))row.correctlyLinkedStudents++;
      else issues.push({...a.source,kind:'STUDENT_ASSIGNMENT_MISMATCH'});
    }
    sheets.push(row);
  }
  return {status:'CHECK_COMPLETE',sheets,issues,passwordsChanged:0,databaseWritesPerformed:0,
    note:'Read-only database verification; not an HTTP login test. Existing passwords and student years were intentionally preserved by the import.'};
}
module.exports={verifyImport};
