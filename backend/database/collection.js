'use strict';
const db = require('./pool');
const { compiler } = require('./filter');
const { q, table, get } = require('./catalog');
const { hydrate, write } = require('./storage');
const { plain, ObjectId } = require('./codec');
const {fromPgTimestamp}=require('./timestamps');
const view = entry => `app.${q(entry.collection + '_documents')}`;

function projection(doc, fields) {
  if (!fields || !Object.keys(fields).length) return doc;
  const includes = Object.entries(fields).filter(([k,v]) => v && k !== '_id').map(([k]) => k);
  if (includes.length || fields._id === 1) {
    const result = fields._id === 0 ? {} : { _id:doc._id };
    for (const key of includes) {
      const root = key.split('.')[0];
      if (root in doc) result[root] = doc[root];
    }
    return result;
  }
  const result = { ...doc };
  for (const [key,value] of Object.entries(fields)) if (!value) delete result[key];
  return result;
}
async function find(entry, filter = {}, options = {}, lock = false) {
  const c = compiler(entry);
  let selected='t.document';
  const fields=options.projection;
  if(fields) {
    const included=Object.entries(fields).filter(([k,v])=>v && k!=='_id').map(([k])=>k);
    if(included.length || fields._id===1) {
      const keys=[...(fields._id===0?[]:['_id']),...included];
      if(keys.every(key=>!key.includes('.') && entry.fields[key])) {
        const pairs=keys.map(key=> {
          const expression=entry.fields[key] && !require('./catalog').normalizedArrays[entry.collection]?.includes(key)
            ? `t.${q(key)}` : `t.document -> ${c.param(key)}::text`;
          return `${c.param(key)}::text,${expression}`;
        });
        selected=pairs.length?`(SELECT jsonb_object_agg(k,v) FROM jsonb_each(jsonb_build_object(${pairs.join(',')})) kv(k,v) WHERE k=ANY(t._present))`:`'{}'::jsonb`;
      }
    } else {
      for(const [key,value] of Object.entries(fields)) if(!value && !key.includes('.')) selected=`(${selected} - ${c.param(key)}::text)`;
    }
  }
  let sql = `SELECT ${selected} AS document FROM ${view(entry)} t WHERE ${c.filter(filter)}`;
  if (options.sort) {
    const sort = Array.isArray(options.sort) ? options.sort : Object.entries(options.sort);
    sql += ' ORDER BY ' + sort.map(([k,v]) => c.field(k) + (v === -1 || v === 'desc' ? ' DESC NULLS LAST' : ' ASC NULLS FIRST')).join(',');
    if(!sort.some(([k])=>k==='_id')) sql+=',t."_id" ASC';
  } else if(options.limit || options.skip) {
    sql+=' ORDER BY t."_id" ASC';
  }
  if (options.limit) sql += ` LIMIT ${c.param(Math.abs(options.limit))}`;
  if (options.skip) sql += ` OFFSET ${c.param(options.skip)}`;
  // Views contain JSON aggregates: lock the underlying rows separately in mutation().
  const result = await db.query(sql,c.values);
  return result.rows.map(row => projection(hydrate(entry,row.document),options.projection));
}
function updateDocument(before, update, inserting = false) {
  const doc = structuredClone(plain(before));
  const operators = Object.keys(update).some(k => k.startsWith('$')) ? update : { $set:update };
  for (const [operator,values] of Object.entries(operators)) {
    if (operator === '$setOnInsert' && !inserting) continue;
    if (!['$set','$unset','$inc','$setOnInsert','$push','$addToSet','$pull'].includes(operator)) throw new Error('Unsupported update operator');
    for (const [path,value] of Object.entries(values)) {
      const keys = path.split('.');
      if (keys.some(k => ['__proto__','constructor','prototype'].includes(k))) throw new Error('Unsafe update path');
      let object = doc;
      for (const key of keys.slice(0,-1)) object = object[key] ??= {};
      const key = keys.at(-1);
      if (path === '_id' && String(value) !== String(doc._id)) throw new Error('Immutable identifier');
      if (operator === '$unset') delete object[key];
      else if (operator === '$inc') object[key] = (object[key] || 0) + value;
      else if (operator === '$push' || operator === '$addToSet') {
        const items = value?.$each || [value];
        const array = object[key] ??= [];
        for (const item of items) if (operator === '$push' || !array.some(v => JSON.stringify(v) === JSON.stringify(plain(item)))) array.push(plain(item));
      } else if (operator === '$pull') {
        object[key] = (object[key] || []).filter(v => JSON.stringify(v) !== JSON.stringify(plain(value)));
      } else object[key] = plain(value);
    }
  }
  return doc;
}
async function mutation(entry, filter, update, options = {}, many = false, remove = false) {
  assertWrites();
  return db.transaction(async () => {
    // Serialize matching-key upserts as well as existing-row updates. Hash collisions only reduce concurrency.
    // A collection lock also protects predicate matches that can change during an update.
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['student-profile:' + entry.collection]);
    const records = await find(entry,filter,many ? {} : { limit:1 });
    const before = records[0] || null;
    if (!records.length && options.upsert) {
      const seed = Object.fromEntries(Object.entries(filter).filter(([k,v]) => !k.startsWith('$') && (v === null || typeof v !== 'object' || v._bsontype)));
      seed._id ||= new ObjectId().toHexString();
      records.push(seed);
    }
    let after = null;
    for (const record of records) {
      if (remove) {
        await db.query(`UPDATE ${table(entry.collection)} SET _deleted=true WHERE "_id"=$1`,[String(record._id)]);
        await db.query('INSERT INTO app.change_journal(collection,legacy_id,operation,before_record) VALUES($1,$2,$3,$4::jsonb)',[entry.collection,String(record._id),'delete',JSON.stringify(plain(record))]);
      } else {
        after = await write(entry,updateDocument(record,update,!before),{ insertOnly:!before,before: before ? record : null });
      }
    }
    return { before,after,matchedCount:before ? records.length : 0,modifiedCount:before ? records.length : 0,
      deletedCount:remove ? records.length : 0,upsertedId:!before && after ? after._id : null,acknowledged:true };
  });
}
function cursor(fn) {
  let promise;
  const execute = () => promise ||= fn();
  return { toArray:execute, async next() { return (await execute()).shift() || null; }, async close() {},
    async *[Symbol.asyncIterator]() { for (const row of await execute()) yield row; } };
}
function attach(collection, entry) {
  collection.buffer = false;
  collection.find = (filter,options) => cursor(() => find(entry,filter,options));
  collection.findOne = async (filter,options = {}) => (await find(entry,filter,{ ...options,limit:1 }))[0] || null;
  collection.insertOne = async doc => db.transaction(async () => {
    assertWrites();
    await write(entry,doc,{ insertOnly:true });
    return { acknowledged:true,insertedId:doc._id };
  });
  collection.insertMany = async docs => db.transaction(async () => {
    assertWrites();
    for (const doc of docs) await write(entry,doc,{ insertOnly:true });
    return { acknowledged:true,insertedCount:docs.length,insertedIds:Object.fromEntries(docs.map((d,i) => [i,d._id])) };
  });
  collection.updateOne = (f,u,o) => mutation(entry,f,u,o);
  collection.updateMany = (f,u,o) => mutation(entry,f,u,o,true);
  collection.findOneAndUpdate = async (f,u,o = {}) => {
    const result = await mutation(entry,f,u,o);
    const doc = hydrate(entry,o.returnDocument === 'after' ? result.after : result.before);
    return o.includeResultMetadata ? { value:doc,ok:1,lastErrorObject:{ updatedExisting:!!result.before } } : doc;
  };
  collection.deleteOne = (f,o) => mutation(entry,f,{},o,false,true);
  collection.deleteMany = (f,o) => mutation(entry,f,{},o,true,true);
  collection.findOneAndDelete = async (f,o = {}) => {
    const result = await mutation(entry,f,{},o,false,true);
    return o.includeResultMetadata ? { value:result.before,ok:1 } : result.before;
  };
  collection.countDocuments = async filter => {
    const c = compiler(entry);
    return Number((await db.query(`SELECT count(*) AS count FROM ${view(entry)} t WHERE ${c.filter(filter)}`,c.values)).rows[0].count);
  };
  collection.distinct = async (key,filter) => {
    const c = compiler(entry);
    const expr = c.field(key);
    const date=entry.fields[key]?.type==='Date';
    const result = await db.query(`SELECT DISTINCT ${date?'to_jsonb('+expr+')':expr} AS value FROM ${view(entry)} t WHERE ${c.filter(filter)} AND ${expr} IS NOT NULL`,c.values);
    return result.rows.map(r => date?fromPgTimestamp(r.value,{field:key}):entry.fields[key]?.type === 'Number' ? Number(r.value) : r.value);
  };
  collection.aggregate = pipeline => cursor(() => aggregate(entry,pipeline));
  // Never fall through to a MongoDB driver method in PostgreSQL mode.
  for (const method of ['bulkWrite','replaceOne','findOneAndReplace','estimatedDocumentCount','createIndex','createIndexes','drop','dropIndex','dropIndexes']) {
    collection[method] = () => { throw new Error(`Unsupported PostgreSQL collection method: ${method}`); };
  }
}
function assertWrites() {
  if(require('./rehearsal-profile').active()) throw new Error('Application writes are disabled throughout the Neon rehearsal');
  if(db.syntheticWritesEnabled()) return;
  if (process.env.APP_ALLOW_WRITES !== 'I_APPROVE_POSTGRES_WRITES') throw new Error('PostgreSQL application writes have not been explicitly enabled');
}
async function aggregate(entry,pipeline) {
  // Two pipeline shapes are used by the audited application. Reject new shapes explicitly.
  if (pipeline.length === 2 && pipeline[0].$match && pipeline[1].$group?.count?.$sum === 1 && pipeline[1].$group._id === '$studentId') {
    const c = compiler(entry);
    return (await db.query(`SELECT t."studentId" AS "_id",count(*)::int AS count FROM ${view(entry)} t WHERE ${c.filter(pipeline[0].$match)} GROUP BY t."studentId"`,c.values)).rows;
  }
  const expected = ['users','academics','attendances','profiles'];
  if (entry.collection !== 'students' || pipeline.length !== 6 || !pipeline[0].$match || !pipeline[5].$project ||
    pipeline.slice(1,5).some((stage,i) => stage.$lookup?.from !== expected[i])) throw new Error('Unsupported aggregation pipeline');
  const c = compiler(entry);
  const result = await db.query(`SELECT jsonb_build_object(
    '_id',s."_id",'user',u.document,'rollNumber',s."rollNumber",'branch',s.branch,'department',s.department,
    'year',s.year,'gender',s.gender,'overallScore',s."overallScore",'yearScores',s."yearScores",
    'academics',COALESCE(a.docs,'[]'::jsonb),'attendances',COALESCE(att.docs,'[]'::jsonb),'profile',p.document) AS document
    FROM app.students_documents s LEFT JOIN app.users_documents u ON u."_id"=s."userId"
    LEFT JOIN LATERAL (SELECT jsonb_agg(x.document ORDER BY x.semester) AS docs FROM app.academics_documents x WHERE x."studentId"=s."_id") a ON true
    LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('_id',x."_id",'studentId',x."studentId",'semester',x.semester,'attended',x.attended,'total',x.total)) AS docs FROM app.attendances_documents x WHERE x."studentId"=s."_id") att ON true
    LEFT JOIN app.profiles_documents p ON p."studentId"=s."_id"
    WHERE ${c.filter(pipeline[0].$match).replaceAll('t.', 's.')}`,c.values);
  return result.rows.map(r => {
    const doc=r.document;
    doc.user=hydrate(get('users'),doc.user);
    doc.profile=hydrate(get('profiles'),doc.profile);
    doc.academics=doc.academics.map(a=>hydrate(get('academics'),a));
    return doc;
  });
}
module.exports = { attach, find, mutation, updateDocument, projection, aggregate };
