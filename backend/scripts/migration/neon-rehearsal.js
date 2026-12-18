#!/usr/bin/env node
'use strict';
// An explicit entry point that never silently imports the application's environment.
const policy=require('../../database/rehearsal-profile');
async function main(command=process.argv[2]) {
  policy.loadProfile();
  if(command==='profile-check') {
    console.log(JSON.stringify({status:'LOCAL_PROFILE_VALID',purpose:process.env.REHEARSAL_PURPOSE,remoteConnectionsOpened:0}));return;
  }
  if(command==='preflight') {
    const report=await require('./neon-preflight').inspectDestination();
    const fs=require('node:fs'),path=require('node:path');
    const output=process.env.MIGRATION_OUTPUT_DIR;
    if(!output || !path.isAbsolute(output)) throw new Error('An explicit private absolute report directory is required');
    fs.mkdirSync(output,{recursive:true,mode:0o700});
    fs.writeFileSync(path.join(output,'neon-preflight-'+Date.now()+'.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
    console.log('Sanitized test destination preflight report saved');return;
  }
  if(command==='export-recovery') {
    policy.assertPurpose('recovery');policy.assertConnectionApproval();
    if(process.env.RECOVERY_WRITES_FROZEN!=='I_CONFIRM_POSTGRES_WRITERS_ARE_BLOCKED') throw new Error('Confirm all test destination writers are blocked');
    require('../../database/catalog').load();
    await require('./export-recovery').exportRecovery(process.env.RECOVERY_OUTPUT_DIR,process.env.MIGRATION_RUN_ID);
    console.log('Private test recovery export saved');return;
  }
  const allowed=new Set(['catalog','schema:print','schema','inspect','dry-run','execute','validate']);
  if(!allowed.has(command)) throw new Error('Unsupported test rehearsal command');
  process.argv[2]=command;
  await require('./cli').main();
}
if(require.main===module) main().catch(error=>{
  console.error(JSON.stringify({status:'FAILED',code:/^[A-Z0-9_]{2,40}$/.test(String(error.code))?error.code:'REHEARSAL_FAILED',message:'Test-only operation refused or failed; private database details suppressed'}));
  process.exitCode=1;
}).finally(()=>require('../../database/pool').close());
module.exports={main};
