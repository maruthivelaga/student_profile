'use strict';
function candidatesFromReport(report,parsed,workbookHash){
  if(report.workbookHash!==workbookHash)throw Error('Workbook differs from the import report; generate a fresh dry-run');
  if(parsed.issues.length)throw Error('Workbook contains unresolved issues');
  const locations=[...(report.issues||[]),...(report.warnings||[])].filter(i=>['STUDENT_NOT_FOUND','MISSING_STUDENT_SKIPPED'].includes(i.kind));
  const keys=new Set(locations.map(i=>JSON.stringify([i.sheet,i.row])));
  if(!keys.size)throw Error('Report contains no missing student row references');
  if(keys.size>1000)throw Error('Missing student lookup exceeds 1000 rows');
  const candidates=parsed.assignments.filter(a=>keys.has(JSON.stringify([a.source.sheet,a.source.row])));
  if(candidates.length!==keys.size)throw Error('Report rows cannot be matched unambiguously to the workbook');
  return candidates;
}
async function searchMongo(database,candidates){
  const counts=new Map(candidates.map(a=>[a.rollNumber,{exact:0,normalized:0}]));let scanned=0,invalidRollRecords=0;
  const cursor=database.collection('students').find({},{projection:{_id:0,rollNumber:1},maxTimeMS:30000}).sort({_id:1}).batchSize(100);
  try {
    for await(const doc of cursor){
      if(++scanned>50000)throw Error('MongoDB lookup exceeds 50000 student scan limit');
      if(typeof doc.rollNumber!=='string'){invalidRollRecords++;continue;}
      const normalized=doc.rollNumber.trim().toUpperCase(),entry=counts.get(normalized);
      if(entry){if(doc.rollNumber===normalized)entry.exact++;else entry.normalized++;}
    }
  }finally{await cursor.close();}
  if(!scanned)throw Error('MongoDB students is empty; verify source identity before interpreting missing rows');
  const rows=candidates.map(a=>{
    const c=counts.get(a.rollNumber),total=c.exact+c.normalized;
    return {...a.source,status:total>1?'AMBIGUOUS':c.exact?'FOUND_EXACT':c.normalized?'FOUND_NORMALIZED':'NOT_FOUND'};
  });
  return {checked:candidates.length,sourceStudentRecordsScanned:scanned,invalidRollRecords,
    foundInMongo:rows.filter(r=>r.status.startsWith('FOUND')).length,notFoundInMongo:rows.filter(r=>r.status==='NOT_FOUND').length,
    ambiguousInMongo:rows.filter(r=>r.status==='AMBIGUOUS').length,rows,
    note:'Read-only scan of configured MongoDB students at lookup time, not a PostgreSQL reconciliation or an atomic source snapshot'};
}
module.exports={candidatesFromReport,searchMongo};
