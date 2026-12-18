'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {MIN_TIMESTAMP_MS,toPgTimestamp,fromPgTimestamp}=require('../database/timestamps');
const {checkDocument,hydrate}=require('../database/storage');
const {ObjectId,plain,hash}=require('../database/codec');
const entry={fields:{_id:{type:'ObjectId'},issueDate:{type:'Date'},nullableDate:{type:'Date'},missingDate:{type:'Date'}}};

test('timestamp adapter preserves ordinary, expanded, BC, offset, null and missing instants',()=>{
  const cases=[
    '2024-01-02T03:04:05.006Z','+010000-01-02T03:04:05.006Z',
    '+010000-01-02T03:04:05.006+05:30','0000-01-02T03:04:05.006Z',
    '-000001-01-02T03:04:05.006Z','-004713-11-24T00:00:00.000Z',
    new Date(8640000000000000),
  ];
  for(const input of cases) {
    const d=new Date(input),wire=toPgTimestamp(d);
    assert.equal(fromPgTimestamp(wire).getTime(),d.getTime());
    assert.equal(d.getTime(),new Date(input).getTime());
  }
  assert.equal(toPgTimestamp(new Date('+010000-01-02T03:04:05.006Z')),'10000-01-02T03:04:05.006Z');
  assert.equal(toPgTimestamp(new Date('0000-01-02T03:04:05.006Z')),'0001-01-02T03:04:05.006Z BC');
  assert.equal(toPgTimestamp(null),null);assert.equal(toPgTimestamp(undefined),undefined);
  assert.equal(fromPgTimestamp(null),null);assert.equal(fromPgTimestamp(undefined),undefined);
  const date=new Date('2024-01-01Z');assert.notEqual(fromPgTimestamp(date),date);
});

test('date mapping rejects unsupported range, invalid input and precision loss without leaking values',()=>{
  for(const [input,code] of [[new Date(MIN_TIMESTAMP_MS-1),'DATE_OUT_OF_RANGE'],
    [new Date('-010000-01-01T00:00:00Z'),'DATE_OUT_OF_RANGE'],
    [new Date(NaN),'DATE_INVALID'],['private-invalid-date','DATE_INVALID'],
    ['2024-01-01T00:00:00.123001Z','DATE_PRECISION_LOSS'],[0,'DATE_INVALID']]) {
    assert.throws(()=>toPgTimestamp(input,{field:'issueDate'}),e=>e.code===code&&e.field==='issueDate'&&!e.message.includes('private-invalid-date'));
  }
  assert.equal(fromPgTimestamp('2024-01-01T00:00:00.123000Z').toISOString(),'2024-01-01T00:00:00.123Z');
  assert.equal(fromPgTimestamp('2024-01-01T00:00:00.000+00:00:30').toISOString(),'2023-12-31T23:59:30.000Z');
  assert.equal(fromPgTimestamp('275760-09-13T00:00:30+00:00:30').getTime(),8640000000000000);
  assert.equal(fromPgTimestamp('2024-01-01T24:00:00Z').toISOString(),'2024-01-02T00:00:00.000Z');
  for(const v of ['2024-02-30T00:00:00Z','2024-01-01T00:00:00+24:00:00','2024-01-01T00:00:00+00:00:60'])assert.throws(()=>fromPgTimestamp(v),e=>e.code==='DATE_INVALID');
});

test('preflight validates representability and canonical source values with field-only errors',()=>{
  const id=new ObjectId(),expanded=new Date('+010000-01-02T03:04:05.006Z');
  const source={_id:id,issueDate:expanded,nullableDate:null};
  assert.doesNotThrow(()=>checkDocument(entry,source,{source:true}));
  assert.equal(source.issueDate,expanded); // No source mutation.
  const projected=hydrate(entry,{_id:id.toHexString(),issueDate:'10000-01-02T03:04:05.006+00:00',nullableDate:null});
  assert.equal(hash(plain(projected)),hash(plain(source)));
  assert.equal('missingDate' in projected,false);
  assert.throws(()=>checkDocument(entry,{_id:id,issueDate:new Date(MIN_TIMESTAMP_MS-1)},{source:true}),e=>e.code==='DATE_OUT_OF_RANGE'&&e.field==='issueDate'&&!e.message.includes(id.toHexString()));
  assert.throws(()=>checkDocument(entry,{_id:id,issueDate:new Date(NaN)},{source:true}),e=>e.code==='DATE_INVALID');
  assert.throws(()=>checkDocument(entry,{_id:id,issueDate:'2024-01-01T05:30:00+05:30'},{source:true}),e=>e.code==='DATE_SOURCE_NOT_CANONICAL');
  assert.equal(checkDocument(entry,{_id:id,issueDate:'2024-01-01T05:30:00+05:30'}).issueDate,'2024-01-01T00:00:00.000Z');
});

test('local PostgreSQL round-trips supported timestamp boundaries with exact BSON and API hashes',async()=>{
  const {PGlite}=require('@electric-sql/pglite');const pg=new PGlite();
  try {
    for(const timezone of ['UTC','Asia/Kolkata']) {
    await pg.query("SELECT set_config('TimeZone',$1,false)",[timezone]);
    for(const input of ['2024-01-02T03:04:05.006Z','+010000-01-02T03:04:05.006Z',
      '0000-01-02T03:04:05.006Z','-000001-01-02T03:04:05.006Z',
      '0000-02-29T12:34:56.789Z','-004713-11-24T00:00:00.000Z',new Date(8640000000000000)]) {
      const date=new Date(input),originalHash=hash({date});
      const result=(await pg.query('SELECT to_jsonb($1::timestamptz) AS value',[toPgTimestamp(date)])).rows[0].value;
      const decoded=fromPgTimestamp(result);
      assert.equal(decoded.getTime(),date.getTime());
      assert.equal(hash({date:decoded}),originalHash);
      assert.equal(JSON.parse(JSON.stringify({date:decoded})).date,date.toISOString());
    }
    }
  }finally{await pg.close();}
});

test('date comparison operators bind the same safe timestamp encoding',()=>{
  const {compiler}=require('../database/filter');const d=new Date('+010000-01-02T03:04:05.006Z');
  for(const value of [d,{$eq:d},{$gte:d,$lte:d},{$in:[d]},{$nin:[d]},{$ne:d}]) {
    const c=compiler(entry);c.filter({issueDate:value});
    assert(c.values.length>0);assert(c.values.every(v=>v==='10000-01-02T03:04:05.006Z'));
  }
});

test('timestamp adapter and migration batch serializer changes invalidate mapping fingerprints',()=>{
  const fs=require('node:fs'),path=require('node:path');const {mappingVersion}=require('../scripts/migration/engine');
  const baseline=mappingVersion();
  for(const suffix of ['database/timestamps.js','scripts/migration/batch-storage.js']) {
    const changed=mappingVersion({readFile:(file,encoding)=>fs.readFileSync(file,encoding)+(file.endsWith(path.normalize(suffix))?'\n// synthetic mapping change':'')});
    assert.notEqual(changed,baseline);
  }
});
