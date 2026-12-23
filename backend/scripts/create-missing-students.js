#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function args(argv){
  const options={command:argv[0],expectedCount:34};
  for(let i=1;i<argv.length;i++){
    const key={'--file':'file','--from-report':'fromReport','--report':'report','--approve-plan':'approvePlan','--department':'department','--branch':'branch','--prefer-name-from':'namePreference','--reassign-roll-from':'reassignRollFrom','--env-file':'envFile','--expected-count':'expectedCount'}[argv[i]];
    if(key&&argv[i+1])options[key]=argv[++i];
    else if(argv[i]==='--confirm-backup')options.confirmBackup=true;
    else if(argv[i]==='--writers-paused')options.writersPaused=true;
    else throw Error('Unknown or incomplete option');
  }
  if(!['inspect','dry-run','apply'].includes(options.command)||!options.file||!options.fromReport||
    !/^[A-Za-z0-9 .&()-]{1,80}$/.test(options.department||'')||!/^[A-Za-z0-9 .&()-]{1,80}$/.test(options.branch||''))
    throw Error('Use inspect|dry-run|apply --file ORIGINAL --from-report LOOKUP_JSON --department DEPARTMENT --branch BRANCH');
  options.expectedCount=Number(options.expectedCount);
  if(!Number.isInteger(options.expectedCount)||options.expectedCount<1||options.expectedCount>100)throw Error('Expected count must be between 1 and 100');
  if(options.namePreference){const m=/^([^:]+):([1-9][0-9]*)$/.exec(options.namePreference);if(!m||m[1].toLowerCase()==='sheet1')throw Error('Invalid name authority');options.namePreference={sheet:m[1],row:Number(m[2])};}
  if(options.reassignRollFrom){const m=/^([^:]+):([1-9][0-9]*)$/.exec(options.reassignRollFrom);if(!m||m[1].toLowerCase()==='sheet1')throw Error('Invalid roll reassignment row');options.reassignRollFrom={sheet:m[1],row:Number(m[2])};}
  if(options.command==='apply'&&(!options.confirmBackup||!options.writersPaused||!/^[a-f0-9]{64}$/.test(options.approvePlan||'')))throw Error('Apply requires --approve-plan SHA256 --confirm-backup --writers-paused');
  return options;
}
async function main(argv=process.argv.slice(2)){
  const options=args(argv);
  if(fs.statSync(options.file).size>20*1024*1024||fs.statSync(options.fromReport).size>5*1024*1024)throw Error('Input exceeds size limit');
  const buffer=fs.readFileSync(options.file),evidence=fs.readFileSync(options.fromReport),digest=b=>crypto.createHash('sha256').update(b).digest('hex');
  const workbookHash=digest(buffer),workbook=require('xlsx').read(buffer);
  const parsed=require('./counsellors/workbook').parseWorkbook(workbook,{namePreference:options.namePreference});
  const engine=require('./counsellors/missing-students'),input=engine.extract(workbook,parsed,JSON.parse(evidence),workbookHash,options.expectedCount);
  if(options.reassignRollFrom&&!input.students.some(s=>s.source.sheet===options.reassignRollFrom.sheet&&s.source.row===options.reassignRollFrom.row))throw Error('Reassignment row is not in the verified missing-student set');
  const report=require('./import-counsellors').outputFile(options.report);
  const save=value=>{fs.ftruncateSync(report.fd,0);fs.writeSync(report.fd,JSON.stringify(value,null,2),0,'utf8');fs.fsyncSync(report.fd);};
  try{
    save({status:'PENDING',workbookHash});
    if(options.command==='inspect'||input.issues.length){
      const result={status:input.issues.length?'WORKBOOK_BLOCKED':'WORKBOOK_VALID',workbookHash,students:input.students.length,issues:input.issues,connectionsOpened:0};
      save(result);console.log(JSON.stringify({...result,report:report.file}));if(input.issues.length)process.exitCode=1;return;
    }
    if(options.envFile){
      if(!path.isAbsolute(options.envFile)||(process.platform!=='win32'&&(fs.statSync(options.envFile).mode&0o077)))throw Error('Use an absolute private environment file with permissions 0600');
      require('dotenv').config({path:options.envFile,override:true,quiet:true});
    }
    require('../database/environment').loadEnvironment();
    if(process.env.DATABASE_DRIVER!=='postgres'||process.env.APP_ALLOW_WRITES||process.env.SERVER_MIGRATION_PROFILE_FILE||process.env.SERVER_MIGRATION_MODE||process.env.REHEARSAL_PROFILE_FILE||process.env.REHEARSAL_MODE)
      throw Error('Use the approved PostgreSQL runtime profile with APP_ALLOW_WRITES empty');
    const uri=new URL(process.env.DATABASE_URL),database=decodeURIComponent(uri.pathname.slice(1));
    if(!['postgres:','postgresql:'].includes(uri.protocol)||!['localhost','127.0.0.1','[::1]'].includes(uri.hostname)||!database||['postgres','template0','template1'].includes(database))throw Error('An explicit local application PostgreSQL destination is required');
    require('../database/catalog').load();
    const db=require('../database/pool');
    if((await db.query('SELECT current_database() AS database')).rows[0].database!==database)throw Error('Database identity mismatch');
    await require('../database/runtime-approval').assertRuntimeApproval(process.env.PG_APPROVED_RUN_ID,require('./migration/engine').mappingVersion());
    const context={workbookHash,identity:{database,host:uri.hostname,port:uri.port||'5432',runId:process.env.PG_APPROVED_RUN_ID},options:{branch:options.branch,department:options.department,expectedCount:options.expectedCount,evidenceHash:digest(evidence),namePreference:options.namePreference||null,reassignRollFrom:options.reassignRollFrom||null}};
    if(options.command==='dry-run'){
      const {plan,planHash}=await engine.dryRun(input,context),result={status:plan.issues.length?'DRY_RUN_BLOCKED':'DRY_RUN_READY',workbookHash,planHash,summary:plan.summary,issues:plan.issues,corrections:plan.corrections,databaseWritesPerformed:0};
      save(result);console.log(JSON.stringify({status:result.status,planHash,summary:plan.summary,report:report.file}));if(plan.issues.length)process.exitCode=1;
    }else{
      const result=await engine.apply(input,context,options.approvePlan);save({...result,workbookHash,approvedPlan:options.approvePlan});console.log(JSON.stringify({...result,report:report.file}));
    }
  }catch(error){
    try{save({status:error.code==='COMMIT_OUTCOME_UNKNOWN'?'OUTCOME_UNCERTAIN':'STOPPED',code:error.code||'MISSING_STUDENT_IMPORT_FAILED'});}catch{}
    throw error;
  }finally{fs.closeSync(report.fd);}
}
if(require.main===module)main().catch(error=>{console.error(JSON.stringify({status:'STOPPED',code:/^[A-Z0-9_]{1,40}$/.test(error.code||'')?error.code:'MISSING_STUDENT_IMPORT_FAILED',message:'Missing student import stopped; inspect the private report. Raw errors, credentials and personal data suppressed.'}));process.exitCode=1;}).finally(()=>require('../database/pool').close());
module.exports={main,args};
