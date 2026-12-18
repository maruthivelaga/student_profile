#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),xlsx=require('xlsx');
function main(argv=process.argv.slice(2)){
  const opts={};for(let i=0;i<argv.length;i+=2){const key={'--file':'file','--from-report':'report','--out':'out'}[argv[i]];if(!key||!argv[i+1])throw Error('Use --file ORIGINAL --from-report LOOKUP_JSON --out NEW_XLSX');opts[key]=argv[i+1];}
  if(!opts.file||!opts.report||!opts.out||fs.existsSync(opts.out))throw Error('Specify an original, lookup report and a new output file; never overwrite');
  const original=fs.readFileSync(opts.file),digest=crypto.createHash('sha256').update(original).digest('hex'),report=JSON.parse(fs.readFileSync(opts.report,'utf8'));
  if(report.status!=='LOOKUP_COMPLETE'||report.workbookHash!==digest||report.invalidRollRecords||report.rows?.some(r=>r.status!=='NOT_FOUND')||!report.rows?.length)throw Error('A matching complete MongoDB lookup confirming all removed rows NOT_FOUND is required');
  const wb=xlsx.read(original),copy=require('./counsellors/clean-workbook').cleanWorkbook(wb,report.rows);
  const output=xlsx.write(copy,{type:'buffer',bookType:'xlsx'}),fd=fs.openSync(path.resolve(opts.out),'wx',0o600);
  try{fs.writeSync(fd,output);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  console.log(JSON.stringify({status:'CLEANED_COPY_CREATED',removedRows:report.rows.length,originalUnchanged:true,output:path.resolve(opts.out)}));
}
if(require.main===module)try{main();}catch{console.error(JSON.stringify({status:'STOPPED',message:'Cleaning stopped; verify lookup evidence, workbook and unused output path. Original not modified.'}));process.exitCode=1;}
module.exports={main};
