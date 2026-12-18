#!/usr/bin/env node
'use strict';
const path=require('node:path');
const profile=require('../../database/server-migration-profile');
function argumentsFor(argv) {
  const command=argv[0]||'help';
  let file=path.resolve(__dirname,'../../.env'),confirmReady=false,allowPrivilegedSource=false,postgresContainer='',preserveLegacyCounsellorOrphans=false,preserveLegacyProfileOrphans=false,approveRun='',expectedLegacyCount;
  for(let i=1;i<argv.length;i++) {
    if(argv[i]==='--env-file'&&argv[i+1])file=argv[++i];
    else if(argv[i]==='--confirm-ready')confirmReady=true;
    else if(argv[i]==='--allow-privileged-source')allowPrivilegedSource=true;
    else if(argv[i]==='--preserve-legacy-counsellor-orphans')preserveLegacyCounsellorOrphans=true;
    else if(argv[i]==='--preserve-legacy-profile-orphans')preserveLegacyProfileOrphans=true;
    else if(argv[i]==='--approve-run'&&argv[i+1])approveRun=argv[++i];
    else if(argv[i]==='--accept-legacy-reference-count'&&argv[i+1]){
      const value=argv[++i];if(!/^(0|[1-9][0-9]*)$/.test(value))throw new Error('Accepted count must be a nonnegative integer');expectedLegacyCount=Number(value);
    }
    else if(argv[i]==='--postgres-container'&&argv[i+1])postgresContainer=require('./docker-postgres').containerName(argv[++i]);
    else throw new Error('Use COMMAND [--env-file /absolute/private.env] [--confirm-ready] [--allow-privileged-source] [--postgres-container NAME]');
  }
  if(!path.isAbsolute(file))throw new Error('Use an absolute private environment file path');
  return {command,file,confirmReady,allowPrivilegedSource,postgresContainer,preserveLegacyCounsellorOrphans,preserveLegacyProfileOrphans,approveRun,expectedLegacyCount};
}
async function main(argv=process.argv.slice(2)) {
  const {command,file,confirmReady,allowPrivilegedSource,postgresContainer,preserveLegacyCounsellorOrphans,preserveLegacyProfileOrphans,approveRun,expectedLegacyCount}=argumentsFor(argv);
  if(command==='help') {
    console.log('Server-local migration: config-check | grants | preflight | dry-run | relationships | schema | migrate | resume | validate | approve | export-recovery');
    console.log('Approval requires --approve-run RUN_ID --accept-legacy-reference-count COUNT and fresh full validation under --confirm-ready; it does not start or deploy the app.');
    console.log('For a local Docker PostgreSQL destination, add --postgres-container NAME to verify its loopback publishing and live server address using the local Docker socket.');
    console.log('Optional --preserve-legacy-counsellor-orphans retains missing assigned student IDs as reported unresolved legacy references; it never creates students or approves application cutover.');
    console.log('Optional --preserve-legacy-profile-orphans preserves missing profile student IDs; both options are required if both legacy reference types exist.');
    console.log('Default private input: backend/.env (two URI fields). Write/export commands require --confirm-ready after backup, disk and writer-freeze checks. Optional --allow-privileged-source accepts broader MongoDB account privileges while source operations remain read-only. No services or cutover are managed.');return;
  }
  if(!['config-check','grants','preflight','dry-run','relationships','schema','migrate','resume','validate','approve','export-recovery'].includes(command))throw new Error('Unsupported server migration command');
  process.env.SERVER_MIGRATION_PROFILE_FILE=file;
  const state=profile.loadProfile(file,command==='schema'?'setup':command==='export-recovery'?'recovery':'migration',{allowPrivilegedSource});
  state.postgresContainer=postgresContainer;
  state.preserveLegacyCounsellorOrphans=preserveLegacyCounsellorOrphans;
  state.preserveLegacyProfileOrphans=preserveLegacyProfileOrphans;
  if(command==='approve'&&(approveRun!==process.env.MIGRATION_RUN_ID||!Number.isSafeInteger(expectedLegacyCount)||expectedLegacyCount<0))throw Object.assign(new Error('Approval requires the exact configured run ID and an explicit accepted reference count'),{code:'SERVER_MIGRATION_CHECK'});
  await profile.prepareConnections();
  if(command==='config-check'){console.log(JSON.stringify({status:'LOCAL_CONFIG_VALID',connectionsOpened:0,applicationWritesEnabled:false,runId:process.env.MIGRATION_RUN_ID,reports:process.env.MIGRATION_OUTPUT_DIR,singlePostgresCredential:state.config.simple}));return;}
  if(command==='grants') {
    if(state.config.simple){console.log('-- Two-URI mode uses the dedicated schema-owning PostgreSQL login for setup and copy; no second-role grants are required.');return;}
    const q=v=>'"'+v.replaceAll('"','""')+'"',role=q(state.config.target.migration.user);
    const {load,catalog}=require('../../database/catalog');load();
    const tables=[...[...catalog.keys()].map(t=>'app.'+q(t)),...['academic_subjects','company_applicants','counsellor_assignments'].map(t=>'app.'+q(t)),
      ...['runs','source_documents','checkpoints','failures','validation_seen','validation_issues','validation_unique_keys'].map(t=>'migration.'+q(t))];
    console.log(`GRANT CONNECT ON DATABASE ${q(state.identity.database)} TO ${role};\nGRANT USAGE ON SCHEMA app,migration TO ${role};\nGRANT SELECT ON ALL TABLES IN SCHEMA app,migration TO ${role};\nGRANT INSERT ON ${tables.join(',')} TO ${role};\nGRANT UPDATE ON migration.runs,migration.checkpoints,migration.failures TO ${role};`);return;
  }
  const checks=require('./server-preflight'),db=require('../../database/pool');
  const writing=['schema','migrate','resume','validate','approve','export-recovery'].includes(command);
  if(state.config.simple&&writing&&!confirmReady)throw Object.assign(new Error('Use --confirm-ready only after verifying an independent backup, enough database disk space, and blocking all application/job writers'),{code:'SERVER_MIGRATION_CHECK'});
  if(confirmReady) {
    Object.assign(state.config.env,{SERVER_MIGRATION_BACKUP_CONFIRMED:'yes',SERVER_MIGRATION_CAPACITY_CONFIRMED:'yes',SERVER_MIGRATION_WRITERS_FROZEN:'yes',SERVER_RECOVERY_WRITERS_FROZEN:'yes',SERVER_MIGRATION_ALLOW_SCHEMA_SETUP:'yes'});
    process.env.MIGRATION_WRITES_FROZEN='I_CONFIRM_ALL_WRITERS_ARE_BLOCKED';process.env.RECOVERY_WRITES_FROZEN='I_CONFIRM_POSTGRES_WRITERS_ARE_BLOCKED';process.env.MIGRATION_ALLOW_SCHEMA_SETUP='yes';
  }
  if(writing)checks.requireConfirmations(state.config,{schema:command==='schema',recovery:command==='export-recovery'});
  const preflight=await checks.inspect({sourceRequired:command!=='export-recovery',grantsRequired:['migrate','resume','validate','approve'].includes(command)});
  checks.save('server-preflight',preflight);console.log(JSON.stringify(preflight));
  if(command==='preflight')return;
  if(command==='approve'){
    const source=await require('./source').openSource();
    try {
      const report=await require('./approve-server').approveRun(source,{runId:approveRun,expectedLegacyCount,names:preflight.source.collections,
        onProgress:async value=>{await checks.storageBudget();console.log(JSON.stringify(value));}});
      checks.save('approval',report);console.log(JSON.stringify({status:report.status,runId:approveRun,acceptedLegacyReferenceCount:expectedLegacyCount,
        dataIntegrityPassed:report.dataIntegrityPassed,relationshipsPassed:report.relationshipsPassed,applicationWritesEnabled:false,cutoverPerformed:false}));
    }finally{await source.client.close();}
    return;
  }
  if(command==='relationships') {
    const source=await require('./source').openSource();
    try {
      const {catalog,load}=require('../../database/catalog');load();
      const report=await require('./source-relationships').auditRelationships(source.database,catalog,preflight.source.collections);
      checks.save('source-relationships',{...report,sourceIdentity:source.identity,sourcePermission:source.sourcePermission});
      console.log(JSON.stringify(report));
      if(report.status!=='SOURCE_RELATIONSHIPS_VALID')process.exitCode=1;
    }finally{await source.client.close();}
    return;
  }
  if(['migrate','resume','validate'].includes(command)) {
    // Install monitors before CLI captures the engine's exported functions.
    const engine=require('./engine'),copy=engine.copyCollection,validate=engine.validate;
    const monitor=options=>({...options,onProgress:async progress=>{await checks.storageBudget();await options.onProgress?.(progress);}});
    engine.copyCollection=(source,id,name,options={})=>copy(source,id,name,monitor(options));
    engine.validate=(source,id,names,options={})=>validate(source,id,names,monitor(options));
  }
  const cli=require('./cli');
  const run=async name=>{process.argv[2]=name;await cli.main();if(process.exitCode)throw Object.assign(new Error('Migration check failed; inspect private reports before continuing'),{code:'MIGRATION_CHECK_FAILED'});};
  if(command==='schema') {
    await db.transaction(async()=>{await db.query('SELECT pg_advisory_xact_lock(728191)');await checks.assertFreshDestination();await run('schema');});await checks.storageBudget();return;
  }
  if(command==='dry-run'){await run('dry-run');return;}
  if(command==='export-recovery') {
    require('../../database/catalog').load();await checks.storageBudget();
    await require('./export-recovery').exportRecovery(process.env.RECOVERY_OUTPUT_DIR,process.env.MIGRATION_RUN_ID);
    console.log(JSON.stringify({status:'RECOVERY_EXPORTED',directory:process.env.RECOVERY_OUTPUT_DIR}));return;
  }
  if(command==='migrate'||command==='resume') {
    await run('dry-run');await checks.storageBudget();await run('execute');await run('validate');
    const result=(await db.query('SELECT status FROM migration.runs WHERE id=$1',[process.env.MIGRATION_RUN_ID])).rows[0];
    if(!['validated','validated_with_legacy_references'].includes(result?.status))throw Object.assign(new Error('Migration has not reached a validated state'),{code:'MIGRATION_CHECK_FAILED'});
    const legacy=await require('../../database/legacy-references').summary(db.query);
    console.log(JSON.stringify({status:result.status==='validated_with_legacy_references'?'MIGRATION_VALIDATED_WITH_LEGACY_REFERENCES':'MIGRATION_VALIDATED',
      ...legacy,dataIntegrityPassed:true,relationshipsPassed:result.status==='validated',runId:process.env.MIGRATION_RUN_ID,applicationWritesEnabled:false,cutoverPerformed:false}));
  } else await run('validate');
}
if(require.main===module)main().catch(error=>{
  const safe=['SERVER_MIGRATION_POLICY','SERVER_MIGRATION_CHECK','MIGRATION_CHECK_FAILED'].includes(error.code)||/^(Existing authenticated read-only|MongoDB migration credentials|MongoDB account lacks|Authenticated MongoDB identity)/.test(error.message||'');
  console.error(JSON.stringify({status:'STOPPED',code:/^[A-Z0-9_]{1,40}$/.test(String(error.code))?String(error.code):'SERVER_MIGRATION_FAILED',message:safe?error.message:'Operation failed; raw database details suppressed. Check private reports and permissions.',...(error.field?{field:error.field}:{})}));
  process.exitCode=1;
}).finally(()=>require('../../database/pool').close());
module.exports={main,argumentsFor};
