'use strict';
const { q, sqlType, normalizedArrays } = require('./catalog');
const { plain } = require('./codec');
const {toPgTimestamp}=require('./timestamps');

function compiler(entry, alias = 't') {
  const values = [];
  const param = value => { values.push(plain(value)); return '$' + values.length; };
  const compareParam=(key,value)=>param(value!=null&&entry.fields[key]?.type==='Date'?toPgTimestamp(value,{field:key}):value);
  function field(key, json = false) {
    const definition = entry.fields[key];
    if (!json && definition && !normalizedArrays[entry.collection]?.includes(key) && sqlType(definition) !== 'jsonb') return `${alias}.${q(key)}`;
    const path = key.split('.');
    // Paths are parameters too, so user-controlled names never become SQL syntax.
    return `${alias}.document ${json ? '#>' : '#>>'} ${param(path)}::text[]`;
  }
  // A long list of ids is compared as one array parameter. Writing it out as one OR per id
  // costs rows x ids comparisons, which grows with the square of the number of students.
  function arrayMatch(key, operand) {
    const definition=entry.fields[key];
    if(!definition || normalizedArrays[entry.collection]?.includes(key)) return null;
    const cast={ text:'text[]', 'double precision':'double precision[]' }[sqlType(definition)];
    if(!cast || definition.type==='Array') return null;
    const items=operand.map(item=>plain(item));
    const type=cast==='text[]'?'string':'number';
    return items.every(item=>typeof item===type) ? `${field(key)} = ANY(${param(items)}::${cast})` : null;
  }
  function compare(key, value) {
    if (value instanceof RegExp) return `${field(key)} ${value.ignoreCase ? '~*' : '~'} ${param(value.source)}`;
    if (value === null) return `(${field(key)} IS NULL OR ${field(key,true)}='null'::jsonb)`;
    if (Array.isArray(value)) return `${field(key,true)}=${param(JSON.stringify(plain(value)))}::jsonb`;
    if (value && typeof value === 'object' && !value._bsontype && !(value instanceof Date)) {
      const clauses = [];
      for (const [operator, operand] of Object.entries(value)) {
        const expression = ['$regex','$ne','$gte','$gt','$lte','$lt','$eq'].includes(operator) ? field(key) : null;
        if (operator === '$options') continue;
        if (operator === '$regex') {
          const flags = value.$options || (operand instanceof RegExp && operand.ignoreCase ? 'i' : '');
          if (!/^[i]*$/.test(flags)) throw new Error('Unsupported regular expression flags');
          const pattern = operand instanceof RegExp ? operand.source : operand;
          clauses.push(`${expression} ${flags.includes('i') ? '~*' : '~'} ${param(pattern)}`);
        } else if (operator === '$in' || operator === '$nin') {
          if (!Array.isArray(operand)) throw new Error('Invalid list filter');
          let expr = operand.length ? arrayMatch(key,operand) : 'false';
          if (!expr) expr = '(' + operand.map(v => compare(key,v)).join(' OR ') + ')';
          clauses.push(operator === '$nin' ? `(NOT COALESCE(${expr},false))` : expr);
        } else if (operator === '$exists') {
          const path = key.split('.');
          clauses.push(`${alias}.document #> ${param(path)}::text[] IS ${operand ? 'NOT ' : ''}NULL`);
        } else if (operator === '$ne') {
          clauses.push(operand === null ? `${expression} IS NOT NULL AND ${field(key,true)} <> 'null'::jsonb` : `NOT COALESCE(${compare(key,operand)},false)`);
        } else if (['$gte','$gt','$lte','$lt','$eq'].includes(operator)) {
          const op = { $gte:'>=',$gt:'>',$lte:'<=',$lt:'<',$eq:'=' }[operator];
          const type = entry.fields[key]?.type;
          const cast = type ? '' : typeof operand === 'number' ? '::double precision' : '';
          clauses.push(`${expression}${cast} ${op} ${compareParam(key,operand)}`);
        } else if (operator === '$not') clauses.push(`NOT COALESCE(${compare(key,operand)},false)`);
        else throw new Error(`Unsupported query operator ${operator}`);
      }
      return '(' + (clauses.join(' AND ') || 'true') + ')';
    }
    if (entry.fields[key]?.type === 'Array') {
      return `${field(key,true)} @> ${param(JSON.stringify([plain(value)]))}::jsonb`;
    }
    return `${field(key)}=${compareParam(key,value)}`;
  }
  function filter(input = {}) {
    const clauses = [];
    for (const [key,value] of Object.entries(input)) {
      if (key === '$and' || key === '$or' || key === '$nor') {
        if (!Array.isArray(value)) throw new Error('Invalid logical query');
        const expr = value.length ? value.map(v => '(' + filter(v) + ')').join(key === '$and' ? ' AND ' : ' OR ') : (key === '$and' ? 'true' : 'false');
        clauses.push(key === '$nor' ? `NOT (${expr})` : `(${expr})`);
      } else if (key.startsWith('$')) throw new Error('Unsupported top-level query operator');
      else clauses.push(compare(key,value));
    }
    return clauses.join(' AND ') || 'true';
  }
  return { values, param, field, filter };
}
module.exports = { compiler };
