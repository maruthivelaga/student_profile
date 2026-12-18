'use strict';
const { EJSON, ObjectId } = require('mongoose').mongo.BSON;
const { createHash } = require('node:crypto');
function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, ordered(value[k])]));
  return value;
}
function canonical(value) { return JSON.stringify(ordered(EJSON.serialize(value, { relaxed: false }))); }
function hash(value) { return createHash('sha256').update(canonical(value)).digest('hex'); }
function sourceKey(id) { if (id === undefined) throw new Error('Source document has no _id'); return canonical(id); }
function plain(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (value.$__ && typeof value.toObject === 'function') return plain(value.toObject({ depopulate:true,flattenMaps:true }));
  if (value instanceof Date) return value.toISOString();
  if (value instanceof ObjectId || value?._bsontype === 'ObjectId') return value.toHexString();
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === 'object') {
    if (['Int32','Double'].includes(value._bsontype)) return plain(value.valueOf());
    if (value._bsontype === 'Long') {
      const number=value.toNumber();
      if (!Number.isSafeInteger(number)) throw new Error('Unsafe integer requires explicit mapping');
      return number;
    }
    if (value._bsontype) throw new Error('Unsupported BSON value in typed application data; source remains archived');
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  }
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Non-finite numeric value requires explicit mapping');
  if (typeof value === 'bigint') throw new Error('Big integer requires explicit mapping');
  return value;
}
module.exports = { canonical, hash, sourceKey, plain, EJSON, ObjectId };
