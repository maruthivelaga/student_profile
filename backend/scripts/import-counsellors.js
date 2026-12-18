#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const safeReasons=new Set(['Import plan contains blocking issues','Import plan is stale or not explicitly approved; rerun dry-run',
  'Keep APP_ALLOW_WRITES empty during this maintenance import','Use the approved PostgreSQL runtime environment, not a migration/test profile',
  'An explicit local application PostgreSQL destination is required','PostgreSQL database identity differs','Import reconciliation failed; transaction rolled back',
  'Import snapshot exceeds its bounded capacity','Deleted account inventory exceeds its bounded capacity']);
function args(argv){
  const options={command:argv[0]||'inspect',emailDomain:'vignan.ac.in',department:'CSE'};
  for(let i=1;i<argv.length;i++){
    const key={'--file':'file','--report':'report','--approve-plan':'approvePlan','--email-domain':'emailDomain','--department':'department','--prefer-name-from':'namePreference','--env-file':'envFile'}[argv[i]];
    if(key&&argv[i+1])options[key]=argv[++i];
    else if(argv[i]==='--confirm-backup')options.confirmBackup=true;
    else if(argv[i]==='--writers-paused')options.writersPaused=true;
    else if(argv[i]==='--skip-missing-students')options.skipMissingStudents=true;
    else if(argv[i]==='--recreate-accounts')options.recreateAccounts=true;
    else if(argv[i]==='--confirm-account-deletion')options.confirmAccountDeletion=true;
    else throw Error('Unknown or incomplete import option');
  }
  if(!['inspect','dry-run','verify','apply'].includes(options.command)||!options.file)throw Error('Use inspect|dry-run|verify|apply --file /private/assignments.xlsx');
  if(options.namePreference){const match=/^([^:]+):([1-9][0-9]*)$/.exec(options.namePreference);if(!match||match[1].toLowerCase()==='sheet1')throw Error('Name authority must be an assignment sheet and Excel row, for example III B.TECH:23');options.namePreference={sheet:match[1],row:Number(match[2])};}
  if(options.command==='apply'&&(!options.confirmBackup||!options.writersPaused||!/^[a-f0-9]{64}$/.test(options.approvePlan||'')))throw Error('Apply requires --approve-plan SHA256 --confirm-backup --writers-paused');
  if(options.command==='apply'&&options.recreateAccounts&&!options.confirmAccountDeletion)throw Error('Account recreation also requires --confirm-account-deletion');
  return options;
}
function outputFile(value){
  const file=path.resolve(value||path.join(os.homedir(),'.local','state','student-profile-counsellor-import',crypto.randomUUID()+'.json'));
  const root=fs.realpathSync(path.join(__dirname,'../..'));
  let parent=path.dirname(file),tail=[];
  while(!fs.existsSync(parent)){tail.unshift(path.basename(parent));parent=path.dirname(parent);}
  const resolved=path.resolve(fs.realpathSync(parent),...tail),relative=path.relative(root,resolved);
  if(relative===''||(!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative)))throw Error('Import reports must be outside the repository and application data');
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  return {file,fd:fs.openSync(file,'wx',0o600)};
}
async function main(argv=process.argv.slice(2)){
  const options=args(argv),file=fs.realpathSync(options.file);
  if(fs.statSync(file).size>20*1024*1024)throw Error('Workbook exceeds 20 MiB import limit');
  const buffer=fs.readFileSync(file),workbookHash=crypto.createHash('sha256').update(buffer).digest('hex');
  const parsed=require('./counsellors/workbook').parseWorkbook(require('xlsx').read(buffer),{namePreference:options.namePreference});
  const report=outputFile(options.report);
  const save=value=>{fs.ftruncateSync(report.fd,0);fs.writeSync(report.fd,JSON.stringify(value,null,2),0,'utf8');fs.fsyncSync(report.fd);};
  try{
    save({status:'PENDING',workbookHash,issues:parsed.issues,warnings:parsed.warnings,sheets:parsed.sheets});
    if(options.command==='inspect'||parsed.issues.length){
      const result={status:parsed.issues.length?'WORKBOOK_BLOCKED':'WORKBOOK_VALID',workbookHash,sheets:parsed.sheets,
        counsellors:parsed.groups.length,validAssignments:parsed.assignments.length,issues:parsed.issues,warnings:parsed.warnings};
      save(result);console.log(JSON.stringify({status:result.status,counsellors:result.counsellors,validAssignments:result.validAssignments,blockers:result.issues.length,warnings:result.warnings.length,report:report.file}));
      if(result.issues.length)process.exitCode=1;return;
    }
    if(options.envFile){
      if(!path.isAbsolute(options.envFile))throw Error('Operator environment path must be absolute');
      if(process.platform!=='win32'&&(fs.statSync(options.envFile).mode&0o077))throw Error('Operator environment file must have mode 0600');
      require('dotenv').config({path:options.envFile,override:true,quiet:true});
    }
    require('../database/environment').loadEnvironment();
    if(process.env.DATABASE_DRIVER!=='postgres'||process.env.SERVER_MIGRATION_PROFILE_FILE||process.env.SERVER_MIGRATION_MODE||process.env.REHEARSAL_PROFILE_FILE||process.env.REHEARSAL_MODE)throw Error('Use the approved PostgreSQL runtime environment, not a migration/test profile');
    if(process.env.APP_ALLOW_WRITES&&options.command!=='verify')throw Error('Keep APP_ALLOW_WRITES empty during this maintenance import');
    const uri=new URL(process.env.DATABASE_URL);
    if(!['postgres:','postgresql:'].includes(uri.protocol)||!['localhost','127.0.0.1','[::1]'].includes(uri.hostname)||['postgres','template0','template1'].includes(decodeURIComponent(uri.pathname.slice(1))))throw Error('An explicit local application PostgreSQL destination is required');
    require('../database/catalog').load();
    const db=require('../database/pool');
    const live=(await db.query('SELECT current_database() AS database')).rows[0];
    if(live.database!==decodeURIComponent(uri.pathname.slice(1)))throw Error('PostgreSQL database identity differs');
    await require('../database/runtime-approval').assertRuntimeApproval(process.env.PG_APPROVED_RUN_ID,require('./migration/engine').mappingVersion());
    const context={workbookHash,identity:{database:live.database,host:uri.hostname,port:uri.port||'5432',runId:process.env.PG_APPROVED_RUN_ID},options:{emailDomain:options.emailDomain,department:options.department,namePreference:options.namePreference,skipMissingStudents:options.skipMissingStudents===true,recreateAccounts:options.recreateAccounts===true}};
    const engine=require('./counsellors/execute');
    if(options.command==='verify'){
      const state=await db.transaction(async()=>{await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');return engine.snapshot();});
      const result=await require('./counsellors/verify').verifyImport(parsed,state);
      save(result);console.log(JSON.stringify({status:result.status,sheets:result.sheets,databaseWritesPerformed:0,passwordsChanged:0,report:report.file}));return;
    }
    if(options.command==='dry-run'){
      const {plan,planHash}=await engine.dryRun(parsed,context);
      const result={status:plan.issues.length?'DRY_RUN_BLOCKED':'DRY_RUN_READY',planHash,workbookHash,summary:plan.summary,accountReferences:plan.accountReferences,issues:plan.issues,warnings:plan.warnings,sheets:plan.sheets};
      save(result);console.log(JSON.stringify({status:result.status,planHash,summary:result.summary,report:report.file}));if(plan.issues.length)process.exitCode=1;
    }else{
      const result=await engine.apply(parsed,context,options.approvePlan);
      save({status:'APPLIED',workbookHash,approvedPlan:options.approvePlan,...result});console.log(JSON.stringify({status:'APPLIED',summary:result.summary,changedRecords:result.changedRecords,reconciled:result.reconciled,report:report.file}));
    }
  }catch(error){
    try{save({status:error.code==='COMMIT_OUTCOME_UNKNOWN'?'OUTCOME_UNCERTAIN':'STOPPED',code:error.code||'IMPORT_CHECK_FAILED'});}catch{}
    throw error;
  }finally{fs.closeSync(report.fd);}
}
if(require.main===module)main().catch(error=>{console.error(JSON.stringify({status:'STOPPED',code:/^[A-Z0-9_]{1,40}$/.test(error.code||'')?error.code:'IMPORT_CHECK_FAILED',message:safeReasons.has(error.message)?error.message:'Import stopped; inspect the private report. No raw database errors or personal data printed.'}));process.exitCode=1;}).finally(()=>require('../database/pool').close());
module.exports={main,args,outputFile};
