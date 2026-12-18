'use strict';
// This file never loads a private profile or creates a client unless BOTH gates are set.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const enabled=process.env.RUN_NEON_REMOTE_TESTS==='yes' && process.env.REHEARSAL_CONNECT_APPROVED==='I_APPROVE_TEST_DATABASE_CONNECTIONS';
if(!enabled) {
  test('Neon read-only integration and API smoke tests require explicit remote approval',
    {skip:'No remote connections authorized; no profile loaded or socket opened'},()=>{});
} else {
  let db,report,baselineJournal,server;
  async function safe(fn) {
    try {return await fn();} catch {throw new Error('Read-only Neon verification failed; raw connection details and record contents suppressed');}
  }
  before(async()=>safe(async()=>{
    require('../database/environment').loadEnvironment();
    const policy=require('../database/rehearsal-profile');
    policy.assertPurpose('smoke');policy.assertConnectionApproval();
    assert.equal(process.env.APP_ALLOW_WRITES,'');
    db=require('../database/pool');
    report=await require('../scripts/migration/neon-preflight').inspectDestination();
    baselineJournal=(await db.query('SELECT count(*)::text AS count FROM app.change_journal')).rows[0].count;
  }));
  after(async()=>safe(async()=>{
    if(server) {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
    if(db) {
      const count=(await db.query('SELECT count(*)::text AS count FROM app.change_journal')).rows[0].count;
      assert.equal(count,baselineJournal,'Application journal must remain unchanged');
      await db.close();
    }
  }));
  test('actual Neon version, TLS, channel binding and read-only role',async()=>safe(async()=>{
    assert.ok(report.connection.postgresVersionNum>=150000);
    assert.equal(report.connection.channelBinding,'SCRAM-SHA-256-PLUS');
    assert.ok(['TLSv1.2','TLSv1.3'].includes(report.connection.tlsProtocol));
    assert.equal((await db.query("SELECT current_setting('default_transaction_read_only') AS value")).rows[0].value,'on');
    assert.equal(process.env.APP_ALLOW_WRITES,'');
  }));
  test('actual generated schema columns, indexes and deferred relationships',async()=>safe(async()=>{
    const {catalog,load,normalizedArrays,sqlType}=require('../database/catalog');load();
    for(const entry of catalog.values()) {
      for(const [name,field] of Object.entries(entry.fields)) {
        if(normalizedArrays[entry.collection]?.includes(name))continue;
        const column=report.columns.find(c=>c.schema==='app'&&c.table_name===entry.collection&&c.column_name===name);
        assert.ok(column,'A declared application column is missing');
        const type=sqlType(field)==='timestamptz'?'timestamp with time zone':sqlType(field);
        assert.equal(column.type,type,'Application column type differs from generated schema');
        if(field.required||name==='_id')assert.equal(column.not_null,true);
        if(field.ref) {
          const fk=report.foreignKeys.find(c=>c.table_name===entry.collection&&c.conname===entry.collection+'_'+name+'_fk');
          assert.ok(fk&&fk.convalidated&&fk.condeferrable&&fk.condeferred,'Required deferred foreign key is absent');
        }
      }
      for(const [fields,options] of entry.indexes) {
        const name=`${entry.collection}_${Object.keys(fields).join('_')}_${options.unique?'unique':'idx'}`;
        const index=report.indexes.find(i=>i.schema==='app'&&i.table_name===entry.collection&&i.index_name===name);
        assert.ok(index&&index.indisvalid&&index.indisready,'Required index is missing or invalid');
        assert.equal(index.indisunique,!!options.unique);
      }
    }
    assert.equal(Number(report.sequences.usable),0,'Read-only smoke role must not advance application sequences');
  }));
  test('fresh own-client/pool connections recover read access without replaying work',async()=>safe(async()=>{
    const first=await db.getPool().connect();
    await first.query('SELECT 1');first.release(true); // Close only this test's client, never a server/backend.
    const next=await db.getPool().connect();
    try {assert.equal((await next.query('SELECT 1 AS value')).rows[0].value,1);}finally{next.release();}
    await db.close();
    assert.equal((await db.query('SELECT 1 AS value')).rows[0].value,1);
  }));
  test('read-only loopback API authentication, existing data reads and authorization',async()=>safe(async()=>{
    await require('../dist/config/db').default(); // Explicit validated test run, no production approval bypass.
    const app=require('../dist/server').default;
    server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    assert.equal((await fetch(base+'/health')).status,200);
    assert.equal((await fetch(base+'/mad/auth/me')).status,401);
    // IDs are used privately to sign test-only tokens; no student record is printed or modified.
    const fixture=(await db.query(`SELECT "_id",role FROM app.users WHERE NOT _deleted ORDER BY CASE WHEN role='STUDENT' THEN 0 ELSE 1 END,"_id" LIMIT 1`)).rows[0];
    if(!fixture) throw new Error('No migrated user exists for authenticated read-only smoke testing');
    const token=require('jsonwebtoken').sign({id:fixture._id,role:fixture.role},process.env.JWT_SECRET,{expiresIn:'5m'});
    const response=await fetch(base+'/mad/auth/me',{headers:{Authorization:'Bearer '+token}});
    assert.equal(response.status,200);await response.arrayBuffer();
    if(!['ADMIN','FACULTY','COUNSELLOR','HOD'].includes(fixture.role)) {
      const forbidden=await fetch(base+'/mad/certifications/pending',{headers:{Authorization:'Bearer '+token}});
      assert.equal(forbidden.status,403);await forbidden.arrayBuffer();
    }
    assert.equal(process.env.APP_ALLOW_WRITES,'');
  }));
}
