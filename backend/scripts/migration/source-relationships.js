'use strict';
const {ObjectId}=require('../../database/codec');
const {normalizedArrays}=require('../../database/catalog');
// Source-only reads. Never retain document data or emit IDs/values in the report.
async function auditRelationships(database,catalog,names,{batchSize=100}={}) {
  if(!Number.isInteger(batchSize)||batchSize<1||batchSize>1000)throw Error('Invalid relationship audit batch size');
  const byModel=new Map([...catalog.values()].map(e=>[e.name,e.collection]));
  const counters=new Map(),documentsScanned={};let pending=[];
  function counter(collection,field,target){
    const key=JSON.stringify([collection,field,target]);
    if(!counters.has(key))counters.set(key,{collection,field,targetCollection:target,referencesChecked:0,missingReferences:0,invalidReferences:0});
    return counters.get(key);
  }
  async function flush(){
    const refs=pending;pending=[];
    const targets=[...new Set(refs.map(r=>r.target))];
    for(const target of targets){
      const group=refs.filter(r=>r.target===target);
      const ids=[...new Set(group.map(r=>r.id))].map(id=>new ObjectId(id));
      const parents=await database.collection(target).find({_id:{$in:ids}},{projection:{_id:1}}).batchSize(batchSize).toArray();
      const found=new Set(parents.filter(p=>p._id?._bsontype==='ObjectId').map(p=>p._id.toHexString()));
      for(const r of group)if(!found.has(r.id))r.counter.missingReferences++;
    }
  }
  async function add(collection,field,target,value,{required=false}={}){
    if(value==null&&!required)return;
    const c=counter(collection,field,target||'UNMAPPED_MODEL');c.referencesChecked++;
    const id=value?._bsontype==='ObjectId'?value.toHexString():typeof value==='string'&&/^[a-fA-F0-9]{24}$/.test(value)?value.toLowerCase():null;
    if(!target||!id){c.invalidReferences++;return;}
    pending.push({target,id,counter:c});if(pending.length>=batchSize)await flush();
  }
  for(const name of [...names].sort()){
    const entry=catalog.get(name);
    if(!entry)throw Error('Relationship audit requires mapped source collections');
    documentsScanned[name]=0;
    const cursor=database.collection(name).find({}).sort({_id:1}).batchSize(batchSize);
    try {
      for await(const document of cursor){
        documentsScanned[name]++;
        for(const [field,spec] of Object.entries(entry.fields))if(spec.ref&&!normalizedArrays[name]?.includes(field)){
          await add(name,field,byModel.get(spec.ref),document[field],{required:spec.required});
        }
        if(name==='counsellors'){
          const values=document.assignedStudentIds;
          if(values!=null&&!Array.isArray(values))await add(name,'assignedStudentIds[]',byModel.get('Student'),values,{required:true});
          else for(const value of values||[])await add(name,'assignedStudentIds[]',byModel.get('Student'),value,{required:true});
        }
        if(name==='companies'){
          const values=document.applicants;
          if(values!=null&&!Array.isArray(values))await add(name,'applicants[].studentId',byModel.get('Student'),values,{required:true});
          else for(const value of values||[])await add(name,'applicants[].studentId',byModel.get('Student'),value?.studentId,{required:true});
        }
        if(name==='auditlogs')await add(name,'achievementId',byModel.get(document.achievementModel),document.achievementId,{required:true});
      }
    }finally{await cursor.close();}
  }
  if(pending.length)await flush();
  const relationships=[...counters.values()];
  const missingReferenceOccurrences=relationships.reduce((n,r)=>n+r.missingReferences,0);
  const invalidReferenceOccurrences=relationships.reduce((n,r)=>n+r.invalidReferences,0);
  return {status:missingReferenceOccurrences||invalidReferenceOccurrences?'SOURCE_RELATIONSHIPS_HAVE_ISSUES':'SOURCE_RELATIONSHIPS_VALID',
    complete:true,documentsScanned,missingReferenceOccurrences,invalidReferenceOccurrences,relationships,
    countsAre:'Reference occurrences, not distinct IDs or affected documents',
    consistency:'Read-only scan, not an atomic MongoDB snapshot; all source writers must remain paused for definitive results'};
}
module.exports={auditRelationships};
