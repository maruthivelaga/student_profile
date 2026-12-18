#!/usr/bin/env node
'use strict';
// User-invoked, read-only query-plan capture. Never run automatically at startup.
const path=require('node:path');
const fs=require('node:fs');
require('dotenv').config({path:path.join(__dirname,'../../.env'),quiet:true});
const db=require('../../database/pool');
async function main() {
  const directory=process.env.MIGRATION_OUTPUT_DIR;
  if(!directory || !path.isAbsolute(directory)) throw new Error('Absolute report directory required');
  const plans=[];
  const cases=[
    ['student_by_roll','SELECT "_id","userId","rollNumber" FROM app.students WHERE NOT _deleted AND "rollNumber"=$1',[process.env.BENCHMARK_ROLL_NUMBER||'SYNTHETIC-NO-MATCH']],
    ['department_page','SELECT "_id","rollNumber" FROM app.students WHERE NOT _deleted AND department=$1 AND year=$2 ORDER BY "_id" LIMIT 100',[process.env.BENCHMARK_DEPARTMENT||'SYNTHETIC-NO-MATCH',Number(process.env.BENCHMARK_YEAR||1)]],
    ['academics_by_student','SELECT "_id",semester,sgpa FROM app.academics WHERE NOT _deleted AND "studentId"=$1 ORDER BY semester',[process.env.BENCHMARK_STUDENT_ID||'000000000000000000000000']],
  ];
  for(const [name,sql,values] of cases) {
    const started=performance.now();
    const result=await db.query('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) '+sql,values);
    // Query plans may contain literal identifiers/filter values. Keep private; never print plans.
    plans.push({name,elapsedMs:performance.now()-started,plan:result.rows});
  }
  fs.mkdirSync(directory,{recursive:true,mode:0o700});
  fs.writeFileSync(path.join(directory,'query-plans-'+Date.now()+'.json'),JSON.stringify(plans,null,2),{flag:'wx',mode:0o600});
  console.log('Private PostgreSQL query-plan report saved; no performance comparison claimed');
}
if(require.main===module) main().catch(()=>{console.error('Query-plan capture failed; raw database error suppressed');process.exitCode=1;}).finally(()=>db.close());
