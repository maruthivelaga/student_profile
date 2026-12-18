#!/usr/bin/env node
'use strict';
// Static code inventory only: no environment files, spreadsheets, uploads or databases.
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../..');
function walk(directory) {
  return fs.readdirSync(directory,{withFileTypes:true}).flatMap(item=>{
    if(['node_modules','dist','.git','uploads','backups','.npm-cache'].includes(item.name)) return [];
    const filename=path.join(directory,item.name);
    return item.isDirectory()?walk(filename):/\.(ts|tsx|js|yml)$/.test(item.name)?[filename]:[];
  });
}
const records=walk(root).map(filename=>{
  const source=fs.readFileSync(filename,'utf8');
  const lines=source.split(/\r?\n/);
  const operations={};
  for(const match of source.matchAll(/\.(find|findOne|findById|findOneAndUpdate|updateOne|updateMany|insertMany|bulkWrite|aggregate|populate|distinct|countDocuments|deleteOne|deleteMany|drop|save|create|connect)\(/g)) operations[match[1]]=(operations[match[1]]||0)+1;
  const mongoConnectionLines=lines.flatMap((line,i)=>/mongoose\.connect|MongoClient|createConnection/.test(line)?[i+1]:[]);
  const backgroundLines=lines.flatMap((line,i)=>/setInterval|cron|AUTO_SEED|AUTO_WARMUP|scoreEvents\.(emit|on)/.test(line)?[i+1]:[]);
  const imports=[...source.matchAll(/from ['"]([^'"]+)['"]/g)].map(match=>match[1]);
  return {file:path.relative(root,filename).replaceAll('\\','/'),lines:lines.length,imports,operations,mongoConnectionLines,backgroundLines};
});
const destination=path.join(root,'docs/postgres-migration/repository-inventory.json');
fs.mkdirSync(path.dirname(destination),{recursive:true});
fs.writeFileSync(destination,JSON.stringify({description:'Static inventory; values, credentials and student data omitted',files:records},null,2)+'\n');
console.log('Repository inventory generated locally');
