'use strict';
const db=require('../../database/pool');
const {q}=require('../../database/catalog');
const {hash,plain,sourceKey}=require('../../database/codec');
function uniqueIndexes(entry) {
  const sets=[['_id'],...entry.indexes.filter(([,o])=>o.unique).map(([fields])=>Object.keys(fields))];
  return [...new Map(sets.map(keys=>[keys.join('|'),{name:keys.join('+'),keys}])).values()];
}
function keyHash(entry,index,document) {
  return hash(index.keys.map(key=>{
    let value=key.split('.').reduce((v,k)=>v==null?undefined:v[k],document);
    if(value===undefined || value===null) return null; // Mongo's ordinary unique indexes group missing and null.
    if(entry.fields[key]?.type==='Number') value=plain(value);
    return value;
  }));
}
function duplicateCollector(entry,validationId,collection,{batchSize=100}={}) {
  const indexes=entry?uniqueIndexes(entry):[];
  let pending=[];
  async function flush() {
    if(!pending.length) return;
    const batch=pending;pending=[];
    await db.query(`INSERT INTO migration.validation_unique_keys(validation_id,collection,index_name,key_hash,source_key)
      SELECT validation_id,collection,index_name,key_hash,source_key FROM jsonb_to_recordset($1::jsonb)
      AS x(validation_id text,collection text,index_name text,key_hash text,source_key text)`,[JSON.stringify(batch)]);
  }
  return {
    async add(document) {
      for(const index of indexes) pending.push({validation_id:validationId,collection,index_name:index.name,key_hash:keyHash(entry,index,document),source_key:sourceKey(document._id)});
      if(pending.length>=batchSize) await flush();
    },
    async finish() {
      await flush();
      const byIndex=[];
      for(const index of indexes) {
        const source=(await db.query(`SELECT count(*)::int AS groups,COALESCE(sum(n-1),0)::int AS surplus FROM(
          SELECT count(*) AS n FROM migration.validation_unique_keys WHERE validation_id=$1 AND collection=$2 AND index_name=$3
          GROUP BY key_hash HAVING count(*)>1) d`,[validationId,collection,index.name])).rows[0];
        const destination=(await db.query(`SELECT count(*)::int AS groups,COALESCE(sum(n-1),0)::int AS surplus FROM(
          SELECT count(*) AS n FROM app.${q(collection)} WHERE NOT _deleted GROUP BY ${index.keys.map(q).join(',')}
          HAVING count(*)>1) d`)).rows[0];
        byIndex.push({index:index.name,sourceGroups:Number(source.groups),sourceSurplus:Number(source.surplus),
          destinationGroups:Number(destination.groups),destinationSurplus:Number(destination.surplus)});
      }
      return {sourceDuplicateRecords:byIndex.reduce((n,i)=>n+i.sourceSurplus,0),destinationDuplicateRecords:byIndex.reduce((n,i)=>n+i.destinationSurplus,0),
        duplicateMetric:'Sum of surplus records per declared unique index; one record can violate multiple indexes',duplicateIndexes:byIndex};
    },
  };
}
async function inspectSourceDuplicates(collection,indexes) {
  const report=[];
  for(const index of indexes.filter(i=>i.unique || i.name==='_id_')) {
    if(index.sparse || index.partialFilterExpression || index.collation) {
      report.push({index:index.name,status:'UNSUPPORTED_INDEX_SEMANTICS'});continue;
    }
    const keys=Object.fromEntries(Object.keys(index.key).map((key,i)=>['k'+i,{$ifNull:['$'+key,null]}]));
    const rows=await collection.aggregate([{$group:{_id:keys,n:{$sum:1}}},{$match:{n:{$gt:1}}},
      {$group:{_id:null,groups:{$sum:1},surplus:{$sum:{$subtract:['$n',1]}}}}],{allowDiskUse:false,maxTimeMS:30000}).toArray();
    report.push({index:index.name,status:'MEASURED',duplicateGroups:Number(plain(rows[0]?.groups)||0),duplicateRecords:Number(plain(rows[0]?.surplus)||0)});
  }
  return report;
}
module.exports={uniqueIndexes,keyHash,duplicateCollector,inspectSourceDuplicates};
