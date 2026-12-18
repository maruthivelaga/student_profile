'use strict';
const db=require('./pool');
function preservationAllowed(){
  const profile=require('./server-migration-profile');
  return profile.active()&&profile.assertEnvironment().preserveLegacyCounsellorOrphans===true;
}
async function resolveAssignments(rows,{allowNewLegacy=false}={}) {
  const ids=[...new Set(rows.filter(r=>r.kind==='assignedStudentIds').map(r=>r.student_id))];
  if(!ids.length)return rows;
  const found=new Set((await db.query('SELECT "_id" FROM app.students WHERE "_id"=ANY($1::text[])',[ids])).rows.map(r=>r._id));
  const missing=rows.filter(r=>r.kind==='assignedStudentIds'&&!found.has(r.student_id));
  const permitted=new Map();
  if(missing.length&&!allowNewLegacy) {
    const previous=(await db.query(`SELECT counsellor_id,legacy_student_id,count(*)::int AS count FROM app.counsellor_assignments
      WHERE active AND counsellor_id=ANY($1::text[]) AND legacy_student_id IS NOT NULL GROUP BY counsellor_id,legacy_student_id`,
      [[...new Set(missing.map(r=>r.counsellor_id))]])).rows;
    for(const r of previous)permitted.set(r.counsellor_id+':'+r.legacy_student_id,Number(r.count));
  }
  return rows.map(r=>{
    if(r.kind!=='assignedStudentIds'||found.has(r.student_id))return {...r,legacy_student_id:null};
    const key=r.counsellor_id+':'+r.student_id,remaining=permitted.get(key)||0;
    if(!allowNewLegacy&&remaining<=0)throw Object.assign(new Error('Unresolved counsellor student reference requires explicit legacy preservation during server migration'),{code:'23503'});
    permitted.set(key,remaining-1);
    return {...r,legacy_student_id:r.student_id,student_id:null};
  });
}
module.exports={resolveAssignments,preservationAllowed};
