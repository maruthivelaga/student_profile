'use strict';
async function summary(query){
  const row=(await query(`WITH refs AS (
    SELECT legacy_student_id,'counsellor' AS kind FROM app.counsellor_assignments WHERE active AND legacy_student_id IS NOT NULL
    UNION ALL SELECT legacy_student_id,'profile' FROM app.profiles WHERE NOT _deleted AND legacy_student_id IS NOT NULL)
    SELECT count(*)::int AS total,count(DISTINCT legacy_student_id)::int AS distinct_ids,
      count(*) FILTER(WHERE kind='counsellor')::int AS counsellors,count(*) FILTER(WHERE kind='profile')::int AS profiles FROM refs`)).rows[0];
  return {unresolvedLegacyReferences:Number(row.total),distinctUnresolvedStudentIds:Number(row.distinct_ids),
    unresolvedLegacyCounsellorReferences:Number(row.counsellors),unresolvedLegacyProfileReferences:Number(row.profiles)};
}
function accepted(counts){
  return !!counts.unresolvedLegacyReferences&&
    (!counts.unresolvedLegacyCounsellorReferences||require('./counsellor-references').preservationAllowed())&&
    (!counts.unresolvedLegacyProfileReferences||require('./profile-references').preservationAllowed());
}
module.exports={summary,accepted};
