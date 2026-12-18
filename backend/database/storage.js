'use strict';
const db = require('./pool');
const { q, table, sqlType, normalizedArrays } = require('./catalog');
const { plain } = require('./codec');
const {fromPgTimestamp,toPgTimestamp,dateError}=require('./timestamps');
const literal = s => "'" + s.replace(/'/g, "''") + "'";
const childSpecs = {
  subjects: { table: 'academic_subjects', parent: 'academic_id', fields: {
    _id: 'legacy_id', code: 'code', name: 'name', internalMarks: 'internal_marks', externalMarks: 'external_marks',
    totalMarks: 'total_marks', maxMarks: 'max_marks', grade: 'grade',
  } },
  applicants: { table: 'company_applicants', parent: 'company_id', fields: { _id: 'legacy_id', studentId: 'student_id', status: 'status' } },
};
function documentExpression(entry, alias = 't') {
  let expression = `(to_jsonb(${alias}) - '_present' - '_extra' - '_deleted') || ${alias}._extra`;
  if(entry.collection==='profiles')expression+=` || jsonb_build_object('studentId',COALESCE(${alias}."studentId",${alias}.legacy_student_id))`;
  for (const key of normalizedArrays[entry.collection] || []) {
    let value;
    const spec = childSpecs[key];
    if (spec) {
      const object = `jsonb_build_object(${Object.entries(spec.fields).map(([k,v]) => `${literal(k)}, c.${q(v)}`).join(',')}) || c.extra`;
      value = `(SELECT COALESCE(jsonb_agg((SELECT jsonb_object_agg(k,v) FROM jsonb_each(${object}) kv(k,v) WHERE k=ANY(c.present)) ORDER BY c.ordinal),'[]'::jsonb)
        FROM app.${q(spec.table)} c WHERE c.${q(spec.parent)}=${alias}."_id" AND c.active)`;
    } else {
      value = `(SELECT COALESCE(jsonb_agg(${key === 'assignedStudentIds' ? 'COALESCE(c.student_id,c.legacy_student_id)' : 'c.roll_number'} ORDER BY c.ordinal),'[]'::jsonb)
        FROM app.counsellor_assignments c WHERE c.counsellor_id=${alias}."_id" AND c.kind=${literal(key)} AND c.active)`;
    }
    // Preserve an explicit null array as null rather than manufacturing an empty array.
    value = `CASE WHEN ${alias}._extra ? ${literal(key)} THEN ${alias}._extra -> ${literal(key)} ELSE ${value} END`;
    expression += ` || jsonb_build_object(${literal(key)},${value})`;
  }
  return `(SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each(${expression}) kv(k,v) WHERE k=ANY(${alias}._present))`;
}
function hydrate(entry, doc) {
  if (!doc) return doc;
  for (const [key, field] of Object.entries(entry.fields)) {
    if (field.type === 'Date' && doc[key] != null) doc[key] = fromPgTimestamp(doc[key],{field:key});
  }
  return doc;
}
function checkDocument(entry,input,{source=false}={}) {
  if(source && input?._id?._bsontype!=='ObjectId') throw new Error('Non-ObjectId source application keys require an explicit mapping');
  for(const [key,field] of Object.entries(entry.fields)) {
    if(field.type==='Date'&&input[key] instanceof Date&&!Number.isFinite(input[key].getTime()))fromPgTimestamp(input[key],{field:key});
  }
  const doc = plain(input);
  for(const [key,field] of Object.entries(entry.fields)) {
    if(field.required && (doc[key]===undefined || doc[key]===null || (field.type==='String' && doc[key]===''))) throw new Error('Required source/application field is missing or invalid; explicit mapping review is required');
  }
  if (typeof doc._id !== 'string' || !/^[a-f0-9]{24}$/i.test(doc._id)) throw new Error('Application _id must be an ObjectId; original BSON is retained in source archive');
  for(const [key,field] of Object.entries(entry.fields)) {
    const value=doc[key];
    if(value===null || value===undefined) continue;
    if(sqlType(field)==='text' && typeof value!=='string') throw new Error('Unexpected text field type');
    if(field.type==='Number' && typeof value!=='number') throw new Error('Unexpected numeric field type');
    if(field.type==='Boolean' && typeof value!=='boolean') throw new Error('Unexpected boolean field type');
    if(field.type==='Array' && !Array.isArray(value)) throw new Error('Unexpected array field type');
    if(field.type==='Date') {
      const date=fromPgTimestamp(value,{field:key});
      toPgTimestamp(date,{field:key}); // Same encoding/range check as both SQL write paths.
      if(source&&value!==date.toISOString())throw dateError('DATE_SOURCE_NOT_CANONICAL',key);
      doc[key]=date.toISOString();
    }
  }
  for(const key of normalizedArrays[entry.collection]||[]) {
    const array=doc[key];
    if(array===null || array===undefined) continue;
    if(!Array.isArray(array)) throw new Error('Expected relational array');
    for(const value of array) {
      if(childSpecs[key]) {
        if(!value || typeof value!=='object' || Array.isArray(value)) throw new Error('Invalid embedded record');
        const required=key==='subjects'?['code','name','internalMarks','externalMarks','totalMarks','grade']:['studentId'];
        for(const field of required) if(value[field]===null || value[field]===undefined || value[field]==='') throw new Error('Required embedded field is missing');
      } else if(typeof value!=='string') throw new Error('Invalid counsellor assignment');
    }
  }
  return doc;
}
async function write(entry, input, { insertOnly = false, journal = true, before = null } = {}) {
  const doc=checkDocument(entry,input);
  const fields = Object.keys(entry.fields).filter(key => !normalizedArrays[entry.collection]?.includes(key));
  const extra = Object.fromEntries(Object.entries(doc).filter(([key]) => !fields.includes(key) && !normalizedArrays[entry.collection]?.includes(key)));
  for (const key of normalizedArrays[entry.collection] || []) {
    if (key in doc && doc[key] !== null && !Array.isArray(doc[key])) throw new Error('Expected relational array');
    if (doc[key] === null) extra[key] = null;
  }
  const columns = [...fields, '_present', '_extra'];
  const transport=entry.collection==='profiles'?(await require('./profile-references').resolveProfiles([doc]))[0]:doc;
  const values = fields.map(key => {
    const value = transport[key] === undefined ? null : transport[key];
    const field = entry.fields[key];
    if (value !== null && sqlType(field) === 'text' && typeof value !== 'string') throw new Error('Unexpected value for text field');
    if (value !== null && field.type === 'Number' && typeof value !== 'number') throw new Error('Unexpected numeric field type');
    if (value !== null && field.type === 'Boolean' && typeof value !== 'boolean') throw new Error('Unexpected boolean field type');
    if(value!==null&&field.type==='Date')return toPgTimestamp(value,{field:key});
    return sqlType(field) === 'jsonb' && value !== null ? JSON.stringify(value) : value;
  });
  values.push(Object.keys(doc), JSON.stringify(extra));
  if(entry.collection==='profiles'){columns.push('legacy_student_id');values.push(transport.legacy_student_id);}
  const conflict = insertOnly ? '' : ` ON CONFLICT ("_id") DO UPDATE SET ${columns.filter(c => c !== '_id').map(c => `${q(c)}=EXCLUDED.${q(c)}`).join(',')}`;
  await db.query(`INSERT INTO ${table(entry.collection)} (${columns.map(q).join(',')}) VALUES (${values.map((_,i) => '$'+(i+1)).join(',')})${conflict}`, values);
  for (const key of normalizedArrays[entry.collection] || []) {
    const spec = childSpecs[key];
    if (spec) {
      await db.query(`UPDATE app.${q(spec.table)} SET active=false WHERE ${q(spec.parent)}=$1`, [doc._id]);
      for (const [ordinal, child] of (doc[key] || []).entries()) {
        if (!child || typeof child !== 'object' || Array.isArray(child)) throw new Error('Invalid embedded record');
        const columns = [spec.parent, 'ordinal', ...Object.values(spec.fields), 'present', 'extra', 'active'];
        const extra = Object.fromEntries(Object.entries(child).filter(([k]) => !(k in spec.fields)));
        const values = [doc._id, ordinal, ...Object.keys(spec.fields).map(k => child[k] ?? null), Object.keys(child), JSON.stringify(extra), true];
        await db.query(`INSERT INTO app.${q(spec.table)} (${columns.map(q).join(',')}) VALUES (${values.map((_,i) => '$'+(i+1)).join(',')})
          ON CONFLICT (${q(spec.parent)},ordinal) DO UPDATE SET ${columns.slice(2).map(c => `${q(c)}=EXCLUDED.${q(c)}`).join(',')}`, values);
      }
    } else {
      const assignments=await require('./counsellor-references').resolveAssignments((doc[key]||[]).map((value,ordinal)=>({
        counsellor_id:doc._id,kind:key,ordinal,student_id:key==='assignedStudentIds'?value:null,roll_number:key==='assignedRollNumbers'?value:null
      })));
      await db.query('UPDATE app.counsellor_assignments SET active=false WHERE counsellor_id=$1 AND kind=$2', [doc._id,key]);
      for (const r of assignments) {
        await db.query(`INSERT INTO app.counsellor_assignments(counsellor_id,kind,ordinal,student_id,roll_number,legacy_student_id)
          VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(counsellor_id,kind,ordinal) DO UPDATE SET
          student_id=EXCLUDED.student_id,roll_number=EXCLUDED.roll_number,legacy_student_id=EXCLUDED.legacy_student_id,active=true`,
        [doc._id,key,r.ordinal,r.student_id,r.roll_number,r.legacy_student_id||null]);
      }
    }
  }
  if (journal) await db.query(`INSERT INTO app.change_journal(collection,legacy_id,operation,before_record,after_record) VALUES($1,$2,$3,$4::jsonb,$5::jsonb)`,
    [entry.collection,doc._id,before ? 'update' : 'insert',before && JSON.stringify(plain(before)),JSON.stringify(doc)]);
  return doc;
}
module.exports = { documentExpression, hydrate, write,checkDocument };
