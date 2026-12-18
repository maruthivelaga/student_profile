'use strict';
const db=require('./pool');
function preservationAllowed(){
  const profile=require('./server-migration-profile');
  return profile.active()&&profile.assertEnvironment().preserveLegacyProfileOrphans===true;
}
async function resolveProfiles(rows,{allowNewLegacy=false}={}){
  if(!rows.length)return rows;
  const found=new Set((await db.query('SELECT "_id" FROM app.students WHERE "_id"=ANY($1::text[])',[[...new Set(rows.map(r=>r.studentId))]])).rows.map(r=>r._id));
  const permitted=new Map();
  if(!allowNewLegacy){
    const missing=rows.filter(r=>!found.has(r.studentId)).map(r=>r._id);
    if(missing.length)for(const r of (await db.query('SELECT "_id",legacy_student_id FROM app.profiles WHERE NOT _deleted AND "_id"=ANY($1::text[])',[missing])).rows)permitted.set(r._id,r.legacy_student_id);
  }
  return rows.map(r=>{
    if(found.has(r.studentId))return {...r,legacy_student_id:null};
    if(!allowNewLegacy||!preservationAllowed()){
      if(permitted.get(r._id)!==r.studentId)throw Object.assign(new Error('Unresolved profile student reference requires explicit legacy preservation during server migration'),{code:'23503'});
    }
    return {...r,legacy_student_id:r.studentId,studentId:null};
  });
}
module.exports={preservationAllowed,resolveProfiles};
