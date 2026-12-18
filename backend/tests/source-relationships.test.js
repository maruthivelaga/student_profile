'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {ObjectId}=require('../database/codec');
const {auditRelationships}=require('../scripts/migration/source-relationships');
const {readOnlyDatabase}=require('../scripts/migration/source');
function fixture(){
  const user=new ObjectId(),student=new ObjectId(),missing=new ObjectId(),profile=new ObjectId();
  const catalog=new Map([
    ['users',{name:'User',fields:{}}],['students',{name:'Student',fields:{userId:{ref:'User',required:true}}}],
    ['profiles',{name:'Profile',fields:{studentId:{ref:'Student',required:true}}}],
    ['counsellors',{name:'Counsellor',fields:{userId:{ref:'User',required:true}}}],
    ['companies',{name:'Company',fields:{}}],['auditlogs',{name:'AuditLog',fields:{modifiedBy:{ref:'User',required:true}}}]
  ]);
  for(const [collection,entry] of catalog)entry.collection=collection;
  const documents={users:[{_id:user}],students:[{_id:student,userId:user}],
    profiles:[{_id:profile,studentId:missing,privateStudentName:'PRIVATE_FIXTURE_VALUE'}],
    counsellors:[{_id:new ObjectId(),userId:user,assignedStudentIds:[student,missing,missing]}],
    companies:[{_id:new ObjectId(),applicants:[{studentId:student},{studentId:missing}]}],
    auditlogs:[{_id:new ObjectId(),modifiedBy:user,achievementModel:'Profile',achievementId:profile}]
  };
  return {catalog,documents,user,student,missing};
}
function database(documents,{failLookups=false}={}){
  const calls=[],closed=[];
  const raw={collection(name){return {find(filter={},options){
    if(filter._id?.$in){
      if(failLookups)throw Error('Synthetic parent lookup failed');
      calls.push({size:filter._id.$in.length,options});
    }
    const rows=(documents[name]||[]).filter(d=>!filter._id?.$in||filter._id.$in.some(id=>String(id)===String(d._id)));
    return {sort(){return this;},batchSize(){return this;},async toArray(){return rows.map(d=>({_id:d._id}));},async close(){closed.push(name);},async *[Symbol.asyncIterator](){yield* rows;}};
  }};}};
  return {database:readOnlyDatabase(raw),calls,closed};
}
test('source audit finds all scalar, embedded and counsellor orphans without leaking IDs or documents',async()=>{
  const f=fixture(),mock=database(f.documents);
  const realCatalog=require('../database/catalog').load();
  const report=await auditRelationships(mock.database,realCatalog,Object.keys(f.documents),{batchSize:2});
  assert.equal(report.complete,true);assert.equal(report.missingReferenceOccurrences,4);assert.equal(report.invalidReferenceOccurrences,0);
  assert.equal(report.status,'SOURCE_RELATIONSHIPS_HAVE_ISSUES');
  assert.equal(report.relationships.find(r=>r.collection==='profiles').missingReferences,1);
  assert.equal(report.relationships.find(r=>r.field==='assignedStudentIds[]').missingReferences,2);
  assert.equal(report.relationships.find(r=>r.field==='achievementId').missingReferences,0);
  const output=JSON.stringify(report);
  for(const secret of ['PRIVATE_FIXTURE_VALUE',String(f.user),String(f.student),String(f.missing)])assert(!output.includes(secret));
  assert.equal(mock.closed.length,Object.keys(f.documents).length);
  assert(mock.calls.every(c=>c.size<=2&&c.options.projection._id===1));
});
test('clean relationships pass, optional null references are skipped and invalid references are reported separately',async()=>{
  const f=fixture();f.documents.profiles[0].studentId=f.student;
  f.documents.counsellors[0].assignedStudentIds=[f.student];f.documents.companies[0].applicants=[];
  let report=await auditRelationships(database(f.documents).database,f.catalog,Object.keys(f.documents));
  assert.equal(report.status,'SOURCE_RELATIONSHIPS_VALID');
  f.catalog.get('profiles').fields.optionalRef={ref:'Student'};f.documents.profiles[0].optionalRef=null;
  f.documents.profiles[0].studentId=null;
  f.documents.counsellors[0].assignedStudentIds=['PRIVATE_MALFORMED_ID'];
  f.documents.auditlogs[0].achievementModel='PRIVATE_UNMAPPED_MODEL';
  report=await auditRelationships(database(f.documents).database,f.catalog,Object.keys(f.documents));
  assert.equal(report.invalidReferenceOccurrences,3);
  assert(!JSON.stringify(report).includes('PRIVATE_'));
});
test('parent lookups stay bounded for repeated large assignment arrays and string IDs',async()=>{
  const f=fixture();
  f.documents.counsellors[0].assignedStudentIds=Array.from({length:501},()=>String(f.student));
  const mock=database(f.documents);
  const report=await auditRelationships(mock.database,f.catalog,['counsellors'],{batchSize:7});
  assert.equal(report.missingReferenceOccurrences,0);
  assert.equal(report.relationships.find(r=>r.field==='assignedStudentIds[]').referencesChecked,501);
  assert(mock.calls.length>1);assert(mock.calls.every(c=>c.size<=7));
});
test('lookup failure closes the scan cursor and cannot produce a complete audit',async()=>{
  const f=fixture(),mock=database(f.documents,{failLookups:true});
  await assert.rejects(()=>auditRelationships(mock.database,f.catalog,['counsellors'],{batchSize:1}),/lookup failed/);
  assert.deepEqual(mock.closed,['counsellors']);
  await assert.rejects(()=>auditRelationships(mock.database,f.catalog,['unmapped']),/mapped/);
  await assert.rejects(()=>auditRelationships(mock.database,f.catalog,[],{batchSize:0}),/batch size/);
});
