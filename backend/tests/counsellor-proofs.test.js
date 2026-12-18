'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {getItemFileUrl,normalizeCounsellorDashboard,normalizeVerificationItem}=require('./helpers/counsellor-ui');
test('normalized dashboard responses retain proof links, student identity and review action IDs in both queues',()=>{
  const item={id:'certificate-fixture',moduleType:'certifications',studentId:'student-fixture',studentName:'Synthetic Student',rollNumber:'FIX001',year:2,
    proofUrl:'/student_profile/uploads/fixture.pdf',title:'Fixture certificate',status:'APPROVED'};
  const original=JSON.stringify(item),result=normalizeCounsellorDashboard({stats:{totalAssigned:1},students:[],pendingQueue:[item],historyQueue:[item]});
  for(const queue of [result.pendingQueue,result.historyQueue]){
    assert.equal(queue[0]._id,item.id);assert.equal(queue[0]._moduleType,'certifications');
    assert.equal(queue[0].studentId.userId.name,'Synthetic Student');assert.equal(queue[0].studentId.rollNumber,'FIX001');
    assert.equal(getItemFileUrl(queue[0]),item.proofUrl);
  }
  assert.equal(JSON.stringify(item),original);assert.equal(result.stats.totalAssigned,1);
});
test('legacy populated records and every supported proof location remain visible, including rawItem fallbacks',()=>{
  for(const field of ['certificateFile','fileUrl','proofDocument','projectDocument','appointmentLetter','certificateUrl','reportUrl','documentUrl','proofUrl']){
    assert.equal(getItemFileUrl({[field]:'/uploads/'+field+'.pdf'}),'/uploads/'+field+'.pdf');
    assert.equal(getItemFileUrl({proofUrl:'',rawItem:{[field]:'/uploads/'+field+'.pdf'}}),'/uploads/'+field+'.pdf');
  }
  assert.equal(getItemFileUrl({supportingDocuments:['','/uploads/second.pdf']}),'/uploads/second.pdf');
  assert.equal(getItemFileUrl({supportingDocuments:'/uploads/one.pdf'}),'/uploads/one.pdf');
  const legacy={_id:'legacy',_moduleType:'projects',studentId:{_id:'s',rollNumber:'FIX001',userId:{name:'Synthetic'}},projectDocument:'/uploads/project.pdf'};
  const normalized=normalizeVerificationItem(legacy);assert.equal(normalized._id,'legacy');assert.equal(normalized.studentId.userId.name,'Synthetic');
  assert.equal(getItemFileUrl(normalized),legacy.projectDocument);
  assert.equal(getItemFileUrl({repositoryUrl:'https://example.test/repository',rawItem:{projectDocument:'/uploads/proof.pdf'}}),'/uploads/proof.pdf');
});
test('missing proof stays absent rather than inventing a URL',()=>{
  assert.equal(getItemFileUrl({rawItem:{certificateFile:''}}),'');assert.equal(getItemFileUrl(null),'');
  assert.deepEqual(normalizeCounsellorDashboard({}).historyQueue,[]);
});
