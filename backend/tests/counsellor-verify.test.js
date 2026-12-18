'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {verifyImport}=require('../scripts/counsellors/verify');
test('per-sheet verification separates missing data, login-code spelling, old passwords and year filters without changing anything',async()=>{
  const bcrypt=require('bcryptjs'),phone='9123456789',valid=await bcrypt.hash(phone,4),old=await bcrypt.hash('old-secret',4);
  const names=['II B.TECH','III B.TECH','IV B.TECH'];
  const parsed={sheets:names.map(sheet=>({sheet})),groups:names.map((sheet,i)=>({key:String(i+1),empCode:'0000'+(i+1),phone,source:{sheet,row:2}})),
    assignments:names.map((sheet,i)=>({rollNumber:'TEST00'+(i+1),employeeKey:String(i+1),source:{sheet,row:2}}))};
  const snapshot={users:names.map((_,i)=>({_id:'u'+i,empCode:i?'0000'+(i+1):'1',role:'COUNSELLOR',password:i?valid:old})),
    counsellors:names.map((_,i)=>({_id:'c'+i,userId:'u'+i,empCode:i?'0000'+(i+1):'1',assignedStudentIds:i===2?[]:['s'+i],assignedRollNumbers:['TEST00'+(i+1)]})),
    students:names.map((_,i)=>({_id:'s'+i,rollNumber:'TEST00'+(i+1),counselorEmpCode:String(i+1),year:i===2?3:i+2}))};
  const original=JSON.stringify(snapshot),result=await verifyImport(parsed,snapshot),[ii,iii,iv]=result.sheets;
  assert.equal(ii.accountsFound,1);assert.equal(ii.correctlyLinkedStudents,1);assert.equal(ii.employeeCodesMatchingExcelLogin,0);assert.equal(ii.passwordsMatchingFacultyMobile,0);
  assert.equal(iii.employeeCodesMatchingExcelLogin,1);assert.equal(iii.passwordsMatchingFacultyMobile,1);assert.equal(iii.correctlyLinkedStudents,1);
  assert.equal(iv.matchedStudents,1);assert.equal(iv.correctlyLinkedStudents,0);assert.equal(iv.yearMismatches,1);
  assert.equal(JSON.stringify(snapshot),original);assert.equal(result.passwordsChanged,0);
  for(const value of [phone,valid,old,'TEST001','00001'])assert(!JSON.stringify(result).includes(value));
});
test('verification counts missing and ambiguous students and does not guess accounts',async()=>{
  const source={sheet:'II B.TECH',row:2},parsed={sheets:[{sheet:source.sheet}],groups:[{key:'1',empCode:'00001',phone:'9123456789',source}],
    assignments:[{rollNumber:'MISSING',employeeKey:'1',source},{rollNumber:'DUPLICATE',employeeKey:'1',source:{...source,row:3}}]};
  const report=await verifyImport(parsed,{users:[],counsellors:[],students:[{_id:'a',rollNumber:'DUPLICATE'},{_id:'b',rollNumber:'duplicate'}]});
  assert.equal(report.sheets[0].accountsFound,0);assert.equal(report.sheets[0].missingStudents,1);assert.equal(report.sheets[0].ambiguousStudents,1);
  assert.equal(report.databaseWritesPerformed,0);
});
