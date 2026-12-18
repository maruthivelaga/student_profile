'use strict';
// Insert-only transport for bounded migration batches. Runtime writes are unchanged.
const db=require('../../database/pool');
const {q,catalog,normalizedArrays}=require('../../database/catalog');
const {checkDocument,hydrate}=require('../../database/storage');
const {canonical,hash,plain,sourceKey}=require('../../database/codec');
const {toPgTimestamp}=require('../../database/timestamps');
async function insertRows(table,columns,rows) {
  if(!rows.length)return;
  await db.query(`INSERT INTO app.${q(table)} (${columns.map(q).join(',')})
    SELECT ${columns.map(q).join(',')} FROM jsonb_populate_recordset(NULL::app.${q(table)},$1::jsonb)`,[JSON.stringify(rows)]);
}
async function copyBatch(id,name,documents) {
  const entry=catalog.get(name);
  if(!entry)throw new Error('Unmapped source collection requires an explicit mapping');
  const docs=documents.map(d=>checkDocument(entry,d,{source:true}));
  const archives=documents.map(d=>({source_key:sourceKey(d._id),legacy_id:plain(d._id),document:JSON.parse(canonical(d)),source_hash:hash(d)}));
  await db.query(`INSERT INTO migration.source_documents(run_id,collection,source_key,legacy_id,document,source_hash)
    SELECT $1,$2,x.source_key,x.legacy_id,x.document,x.source_hash FROM jsonb_to_recordset($3::jsonb)
    AS x(source_key text,legacy_id text,document jsonb,source_hash text)
    ON CONFLICT(run_id,collection,source_key) DO NOTHING`,[id,name,JSON.stringify(archives)]);
  const old=(await db.query(`SELECT source_key,source_hash FROM migration.source_documents
    WHERE run_id=$1 AND collection=$2 AND source_key=ANY($3::text[])`,[id,name,archives.map(d=>d.source_key)])).rows;
  const hashes=new Map(old.map(r=>[r.source_key,r.source_hash]));
  if(archives.some(d=>hashes.get(d.source_key)!==d.source_hash))throw new Error('Source changed after checkpoint; use a fresh destination snapshot');
  const existing=(await db.query(`SELECT "_id",document FROM app.${q(name+'_documents')} WHERE "_id"=ANY($1::text[])`,[docs.map(d=>d._id)])).rows;
  const byId=new Map(existing.map(r=>[r._id,r.document]));
  const fresh=docs.filter(d=>{
    if(!byId.has(d._id))return true;
    if(hash(plain(hydrate(entry,byId.get(d._id))))!==hash(d))throw new Error('Existing destination differs; refusing overwrite');
    return false;
  });
  const arrays=normalizedArrays[name]||[];
  const fields=Object.keys(entry.fields).filter(k=>!arrays.includes(k));
  let rows=fresh.map(d=>{
    const extra=Object.fromEntries(Object.entries(d).filter(([k])=>!fields.includes(k)&&!arrays.includes(k)));
    for(const k of arrays)if(d[k]===null)extra[k]=null;
    return {...Object.fromEntries(fields.map(k=>[k,d[k]==null?null:entry.fields[k].type==='Date'?toPgTimestamp(d[k],{field:k}):d[k]])),_present:Object.keys(d),_extra:extra};
  });
  const columns=[...fields,'_present','_extra'];
  if(name==='profiles'){
    const refs=require('../../database/profile-references');
    rows=await refs.resolveProfiles(rows,{allowNewLegacy:refs.preservationAllowed()});columns.push('legacy_student_id');
  }
  await insertRows(name,columns,rows);
  const specs={subjects:{table:'academic_subjects',parent:'academic_id',fields:{_id:'legacy_id',code:'code',name:'name',internalMarks:'internal_marks',externalMarks:'external_marks',totalMarks:'total_marks',maxMarks:'max_marks',grade:'grade'}},
    applicants:{table:'company_applicants',parent:'company_id',fields:{_id:'legacy_id',studentId:'student_id',status:'status'}}};
  for(const key of arrays) {
    const spec=specs[key],children=[];
    for(const doc of fresh)for(const [ordinal,child] of (doc[key]||[]).entries()) {
      if(spec)children.push({[spec.parent]:doc._id,ordinal,...Object.fromEntries(Object.entries(spec.fields).map(([k,v])=>[v,child[k]??null])),
        present:Object.keys(child),extra:Object.fromEntries(Object.entries(child).filter(([k])=>!(k in spec.fields))),active:true});
      else children.push({counsellor_id:doc._id,kind:key,ordinal,student_id:key==='assignedStudentIds'?child:null,roll_number:key==='assignedRollNumbers'?child:null,active:true});
    }
    if(spec)await insertRows(spec.table,[spec.parent,'ordinal',...Object.values(spec.fields),'present','extra','active'],children);
    else {
      const refs=require('../../database/counsellor-references');
      const resolved=await refs.resolveAssignments(children,{allowNewLegacy:refs.preservationAllowed()});
      await insertRows('counsellor_assignments',['counsellor_id','kind','ordinal','student_id','legacy_student_id','roll_number','active'],resolved);
    }
  }
  await db.query(`UPDATE migration.failures SET resolved=true WHERE run_id=$1 AND collection=$2 AND source_key=ANY($3::text[])`,[id,name,archives.map(d=>d.source_key)]);
}
module.exports={copyBatch};
