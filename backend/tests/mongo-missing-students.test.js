'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {candidatesFromReport,searchMongo}=require('../scripts/counsellors/mongo-missing');
const {readOnlyDatabase}=require('../scripts/migration/source');
function candidate(roll,row){return {rollNumber:roll,employeeKey:'staff',source:{sheet:'II B.TECH',row}};}
test('lookup only selects workbook rows from matching original or skip reports',()=>{
  const parsed={issues:[],assignments:[candidate('TEST001',3),candidate('TEST002',4)]};
  const original={workbookHash:'known',issues:[{kind:'STUDENT_NOT_FOUND',sheet:'II B.TECH',row:3}]};
  assert.deepEqual(candidatesFromReport(original,parsed,'known'),[parsed.assignments[0]]);
  const skipped={workbookHash:'known',warnings:[{kind:'MISSING_STUDENT_SKIPPED',sheet:'II B.TECH',row:4}]};
  assert.deepEqual(candidatesFromReport(skipped,parsed,'known'),[parsed.assignments[1]]);
  assert.throws(()=>candidatesFromReport(original,parsed,'changed'),/differs/);
  assert.throws(()=>candidatesFromReport({...original,issues:[{kind:'STUDENT_NOT_FOUND',sheet:'II B.TECH',row:99}]},parsed,'known'),/unambiguously/);
  assert.throws(()=>candidatesFromReport({workbookHash:'known'},parsed,'known'),/no missing/);
});
test('read-only scan finds exact, normalized, missing and ambiguous registrations without exposing their values',async()=>{
  let closed=false;
  const raw={collection(name){assert.equal(name,'students');return {find(filter,options){assert.deepEqual(filter,{});assert.deepEqual(options.projection,{_id:0,rollNumber:1});
    return {sort(){return this;},batchSize(n){assert.equal(n,100);return this;},async close(){closed=true;},async *[Symbol.asyncIterator](){
      for(const rollNumber of ['TEST001',' test002 ','TEST004','test004',null])yield {rollNumber};
    }};
  }};}};
  const result=await searchMongo(readOnlyDatabase(raw),[1,2,3,4].map((n,i)=>candidate('TEST00'+n,i+3)));
  assert.equal(result.foundInMongo,2);assert.equal(result.notFoundInMongo,1);assert.equal(result.ambiguousInMongo,1);assert.equal(result.invalidRollRecords,1);
  assert.deepEqual(result.rows.map(r=>r.status),['FOUND_EXACT','FOUND_NORMALIZED','NOT_FOUND','AMBIGUOUS']);assert.equal(closed,true);
  assert(!JSON.stringify(result).includes('TEST00'));
});
test('lookup aborts and closes the cursor on MongoDB read failure',async()=>{
  let closed=false;
  const database=readOnlyDatabase({collection(){return {find(){return {sort(){return this;},batchSize(){return this;},async close(){closed=true;},async *[Symbol.asyncIterator](){throw Error('Synthetic read failed');}};}};}});
  await assert.rejects(()=>searchMongo(database,[candidate('TEST001',3)]),/read failed/);assert.equal(closed,true);
  const args=require('../scripts/check-missing-students-mongo').args;
  assert.equal(args(['--file','a.xlsx','--from-report','a.json']).allowPrivilegedSource,false);
  assert.equal(args(['--file','a.xlsx','--from-report','a.json','--allow-privileged-source']).allowPrivilegedSource,true);
});

test('CLI rejects an altered workbook/report pair before opening any sockets',()=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),xlsx=require('xlsx');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mongo-missing-check-')),file=path.join(dir,'fixture.xlsx'),report=path.join(dir,'fixture.json');
  const w=xlsx.utils.book_new();xlsx.utils.book_append_sheet(w,xlsx.utils.aoa_to_sheet([
    ['Registerno','Counsellor Name','Emp ID','Faculty Mobile'],['TEST001','Synthetic','00001','9123456789']]),'II B.TECH');xlsx.writeFile(w,file);
  fs.writeFileSync(report,JSON.stringify({workbookHash:'changed',issues:[{kind:'STUDENT_NOT_FOUND',sheet:'II B.TECH',row:2}]}));
  const code=`let sockets=0;require('node:net').Socket.prototype.connect=function(){sockets++;throw Error('Unexpected socket')};
    require(${JSON.stringify(path.resolve(__dirname,'../scripts/check-missing-students-mongo'))}).main(['--file',${JSON.stringify(file)},'--from-report',${JSON.stringify(report)}])
    .then(()=>process.exitCode=1).catch(e=>{if(!e.message.includes('Workbook differs'))process.exitCode=1;console.log(JSON.stringify({blocked:true,sockets}))});`;
  const r=require('node:child_process').spawnSync(process.execPath,['-e',code],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/"sockets":0/);
});
