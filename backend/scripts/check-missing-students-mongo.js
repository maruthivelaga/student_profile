#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function args(argv){
  const options={envFile:path.resolve(__dirname,'../.env'),allowPrivilegedSource:false};
  for(let i=0;i<argv.length;i++){
    const key={'--file':'file','--from-report':'fromReport','--output':'output','--env-file':'envFile','--prefer-name-from':'namePreference'}[argv[i]];
    if(key&&argv[i+1])options[key]=argv[++i];
    else if(argv[i]==='--allow-privileged-source')options.allowPrivilegedSource=true;
    else throw Error('Unknown or incomplete lookup option');
  }
  if(!options.file||!options.fromReport||!path.isAbsolute(options.envFile))throw Error('Use --file WORKBOOK --from-report PRIVATE_JSON_REPORT with an absolute environment path');
  if(options.namePreference){const m=/^([^:]+):([1-9][0-9]*)$/.exec(options.namePreference);if(!m||m[1].toLowerCase()==='sheet1')throw Error('Invalid assignment-sheet name authority');options.namePreference={sheet:m[1],row:Number(m[2])};}
  return options;
}
async function main(argv=process.argv.slice(2)){
  const options=args(argv);
  if(fs.statSync(options.file).size>20*1024*1024||fs.statSync(options.fromReport).size>5*1024*1024)throw Error('Workbook or report exceeds lookup size limit');
  const buffer=fs.readFileSync(options.file),workbookHash=crypto.createHash('sha256').update(buffer).digest('hex');
  const report=JSON.parse(fs.readFileSync(options.fromReport,'utf8'));
  const parsed=require('./counsellors/workbook').parseWorkbook(require('xlsx').read(buffer),{namePreference:options.namePreference});
  const lookup=require('./counsellors/mongo-missing'),candidates=lookup.candidatesFromReport(report,parsed,workbookHash);
  // All file/row checks happen before database connection. Source profile pins local endpoints.
  const profile=require('../database/server-migration-profile');
  const state=profile.loadProfile(options.envFile,'migration',{allowPrivilegedSource:options.allowPrivilegedSource});
  await profile.prepareConnections();
  const output=require('./import-counsellors').outputFile(options.output);let source;
  try {
    fs.writeSync(output.fd,JSON.stringify({status:'PENDING',workbookHash}));fs.fsyncSync(output.fd);
    source=await require('./migration/source').openSource();
    const result=await lookup.searchMongo(source.database,candidates);
    const saved={status:'LOOKUP_COMPLETE',sourceDatabase:state.config.source.database,sourceIdentity:source.identity,
      sourcePermission:source.sourcePermission,workbookHash,...result,postgresConnectionsOpened:0,databaseWritesPerformed:0};
    fs.ftruncateSync(output.fd,0);fs.writeSync(output.fd,JSON.stringify(saved,null,2),0,'utf8');fs.fsyncSync(output.fd);
    console.log(JSON.stringify({status:saved.status,sourceDatabase:saved.sourceDatabase,sourcePermission:saved.sourcePermission,
      checked:result.checked,sourceStudentRecordsScanned:result.sourceStudentRecordsScanned,invalidRollRecords:result.invalidRollRecords,
      foundInMongo:result.foundInMongo,notFoundInMongo:result.notFoundInMongo,ambiguousInMongo:result.ambiguousInMongo,
      postgresConnectionsOpened:0,databaseWritesPerformed:0,report:output.file}));
    console.table(result.rows);
  }finally{try{if(source)await source.client.close();}finally{fs.closeSync(output.fd);}}
}
if(require.main===module)main().catch(error=>{
  console.error(JSON.stringify({status:'STOPPED',code:/^[A-Z0-9_]{1,40}$/.test(error.code||'')?error.code:'MONGO_LOOKUP_FAILED',
    message:'Read-only lookup stopped; raw errors, credentials and student values suppressed. Verify the workbook/report/profile and permissions.'}));process.exitCode=1;
});
module.exports={args,main};
