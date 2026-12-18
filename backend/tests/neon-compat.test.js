'use strict';
process.env.NODE_ENV='test';
delete process.env.REHEARSAL_PROFILE_FILE;
delete process.env.REHEARSAL_MODE;
delete process.env.REHEARSAL_CONNECT_APPROVED;
process.env.APP_ALLOW_WRITES='';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const policy=require('../database/rehearsal-profile');
const {VerifiedNeonClient,verifyTLS,verifyConnected}=require('../database/neon-client');
const {MigrationFence,withMigrationLock}=require('../database/migration-lock');
const db=require('../database/pool');
const {assertAtlasTestIdentity,assertReadOnly}=require('../scripts/migration/source');
function profile(purpose='migration') {
  const role=purpose==='setup'?'fixture_setup':purpose==='smoke'?'fixture_reader':'fixture_migrator';
  return {REHEARSAL_MODE:'neon-test',REHEARSAL_PURPOSE:purpose,REHEARSAL_ATTEST_ISOLATED_TEST:'yes',APP_ALLOW_WRITES:'',
    NEON_EXPECTED_HOST:'ep-synthetic-fixture.us-east-2.aws.neon.tech',NEON_EXPECTED_DATABASE:'fixture_db',
    NEON_SETUP_ROLE:'fixture_setup',NEON_MIGRATION_ROLE:'fixture_migrator',NEON_RUNTIME_ROLE:'fixture_reader',
    DATABASE_URL:`postgresql://${role}:synthetic-password@ep-synthetic-fixture.us-east-2.aws.neon.tech/fixture_db?sslmode=require&channel_binding=require`,
    JWT_SECRET:'synthetic-test-only-access',JWT_REFRESH_SECRET:'synthetic-test-only-refresh'};
}
function mockClient({version=150000,purpose='migration',writable=false}={}) {
  const env=profile(purpose),identity=policy.validateProfile(env);
  return {connection:{stream:{encrypted:true,authorized:true,getProtocol:()=> 'TLSv1.3'}},connectionParameters:{ssl:{rejectUnauthorized:true}},
    _neonAuthMechanism:'SCRAM-SHA-256-PLUS',_neonAuthenticationVerified:true,
    async query(sql) {
      if(sql.includes('FROM pg_roles')) return {rows:[{version,database:identity.database,username:identity.user}]};
      if(sql.includes('AS writable')) return {rows:[{writable}]};
      return {rows:[]};
    }};
}
test('profiles reject pooled, mismatched, weak TLS, shared roles and write-enabled targets',()=>{
  assert.doesNotThrow(()=>policy.validateProfile(profile()));
  for(const mutate of [
    env=>{env.DATABASE_URL=env.DATABASE_URL.replace('ep-synthetic-fixture.','ep-synthetic-fixture-pooler.');env.NEON_EXPECTED_HOST='ep-synthetic-fixture-pooler.us-east-2.aws.neon.tech';},
    env=>{env.NEON_EXPECTED_HOST='ep-other.us-east-2.aws.neon.tech';},
    env=>{env.NEON_EXPECTED_DATABASE='other';},
    env=>{env.DATABASE_URL=env.DATABASE_URL.replace('sslmode=require','sslmode=disable');},
    env=>{env.DATABASE_URL=env.DATABASE_URL.replace('channel_binding=require','channel_binding=prefer');},
    env=>{env.NEON_RUNTIME_ROLE=env.NEON_MIGRATION_ROLE;},
    env=>{env.APP_ALLOW_WRITES='I_APPROVE_POSTGRES_WRITES';},
    env=>{env.NODE_TLS_REJECT_UNAUTHORIZED='0';},
    env=>{env.DATABASE_URL+='&sslrootcert=unreviewed';},
  ]) {const env=profile();mutate(env);assert.throws(()=>policy.validateProfile(env));}
});
test('malformed private URLs are redacted',()=>{
  assert.throws(()=>policy.parseURL('sensitive-not-a-url'),error=>!error.message.includes('sensitive-not-a-url'));
});
test('explicit isolated test owner exception permits shared non-smoke credentials only',()=>{
  const env=profile();
  env.NEON_SETUP_ROLE=env.NEON_MIGRATION_ROLE;
  delete env.NEON_RUNTIME_ROLE;
  assert.throws(()=>policy.validateProfile(env));
  env.REHEARSAL_ALLOW_SHARED_TEST_OWNER='yes';
  assert.doesNotThrow(()=>policy.validateProfile(env));
  env.REHEARSAL_PURPOSE='smoke';
  assert.throws(()=>policy.validateProfile(env));
  env.REHEARSAL_PURPOSE='migration';env.REHEARSAL_ATTEST_ISOLATED_TEST='';
  assert.throws(()=>policy.validateProfile(env));
});
test('PostgreSQL 15 is accepted and older versions fail closed using a mock connection',async()=>{
  assert.equal((await verifyConnected(mockClient(),profile())).postgresVersionNum,150000);
  await assert.rejects(()=>verifyConnected(mockClient({version:140000}),profile()),/15 or newer/);
});
test('verified TLS and completed PLUS authentication are both mandatory',()=>{
  const client=mockClient();assert.equal(verifyTLS(client),'TLSv1.3');
  client.connection.stream.authorized=false;assert.throws(()=>verifyTLS(client),/Verified TLS/);
  client.connection.stream.authorized=true;client._neonAuthenticationVerified=false;assert.throws(()=>verifyTLS(client),/channel binding/);
});
test('read-only smoke role rejects effective table/sequence/ownership write privileges',async()=>{
  await assert.rejects(()=>verifyConnected(mockClient({purpose:'smoke',writable:true}),profile('smoke')),/SELECT-only/);
  assert.equal((await verifyConnected(mockClient({purpose:'smoke'}),profile('smoke'))).purpose,'smoke');
});
test('driver authentication hooks reject plain SCRAM, MD5 and cleartext without sending a password',()=>{
  const {Client}=require('pg');
  for(const method of ['_handleAuthSASL','_handleAuthSASLFinal','_handleAuthCleartextPassword','_handleAuthMD5Password']) assert.equal(typeof Client.prototype[method],'function');
  const client=new VerifiedNeonClient({host:'invalid.example',user:'fixture',password:'synthetic',enableChannelBinding:true,ssl:{rejectUnauthorized:true}});
  const errors=[];client.connection.on('error',error=>errors.push(error.code));
  client._handleAuthSASL({mechanisms:['SCRAM-SHA-256']});
  client._handleAuthMD5Password({});client._handleAuthCleartextPassword({});
  assert.deepEqual(errors,['NEON_VERIFICATION','NEON_VERIFICATION','NEON_VERIFICATION']);
  const original=Client.prototype._handleAuthSASL;
  try {
    let offered;
    Client.prototype._handleAuthSASL=function(message){offered=message.mechanisms;};
    client.connection.stream={encrypted:true,authorized:true};
    client._handleAuthSASL({mechanisms:['SCRAM-SHA-256','SCRAM-SHA-256-PLUS']});
    assert.deepEqual(offered,['SCRAM-SHA-256-PLUS']);
  } finally {Client.prototype._handleAuthSASL=original;}
});
test('client connection is refused before any socket without explicit approval',async()=>{
  const client=new VerifiedNeonClient({host:'invalid.example',user:'fixture',password:'synthetic'});
  let opened=false;client.connection.connect=()=>{opened=true;};
  await assert.rejects(()=>client.connect(),/profile/);
  assert.equal(opened,false);
});
test('connection timeout is configurable without altering non-Neon defaults',()=>{
  const old={url:process.env.DATABASE_URL,timeout:process.env.PG_CONNECTION_TIMEOUT_MS};
  try {
    process.env.DATABASE_URL='postgresql://fixture:synthetic@127.0.0.1/fixture';
    delete process.env.PG_CONNECTION_TIMEOUT_MS;
    assert.equal(require('../database/config').postgresConfig().connectionTimeoutMillis,5000);
    process.env.PG_CONNECTION_TIMEOUT_MS='22000';
    assert.equal(require('../database/config').postgresConfig().connectionTimeoutMillis,22000);
    process.env.PG_CONNECTION_TIMEOUT_MS='bad';assert.throws(()=>require('../database/config').postgresConfig());
  } finally {
    if(old.url===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=old.url;
    if(old.timeout===undefined)delete process.env.PG_CONNECTION_TIMEOUT_MS;else process.env.PG_CONNECTION_TIMEOUT_MS=old.timeout;
  }
});
test('Neon configuration explicitly enables verified TLS and channel binding without URL overrides',()=>{
  const fixture=profile();const keys=[...Object.keys(fixture),'PG_CONNECTION_TIMEOUT_MS','PG_POOL_MAX','PG_STATEMENT_TIMEOUT_MS','PG_IDLE_TIMEOUT_MS'];
  const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  try {
    Object.assign(process.env,fixture,{PG_CONNECTION_TIMEOUT_MS:'26000',PG_POOL_MAX:'3'});
    const config=require('../database/config').postgresConfig();
    assert.equal(config.connectionString,undefined);
    assert.equal(config.ssl.rejectUnauthorized,true);assert.equal(config.ssl.minVersion,'TLSv1.2');
    assert.equal(config.enableChannelBinding,true);assert.equal(config.connectionTimeoutMillis,26000);
    assert.equal(config.Client,VerifiedNeonClient);
  } finally {for(const key of keys)if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}
});
test('an active rehearsal rejects application updates before any database query',async()=>{
  const old=process.env.REHEARSAL_MODE;process.env.REHEARSAL_MODE='neon-test';
  try {
    const collection={};require('../database/collection').attach(collection,{collection:'fixture',fields:{},indexes:[]});
    await assert.rejects(()=>collection.updateOne({},{$set:{x:1}}),/disabled throughout/);
    assert.equal(process.env.APP_ALLOW_WRITES,'');
  } finally {if(old===undefined)delete process.env.REHEARSAL_MODE;else process.env.REHEARSAL_MODE=old;}
});
test('setup rejects existing destination objects without clearing anything',async()=>{
  const env=profile('setup'),previous=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
  try {
    Object.assign(process.env,env);
    const {assertFreshDestination}=require('../scripts/migration/neon-preflight');
    await assertFreshDestination(async()=>({rows:[{objects:0}]}));
    await assert.rejects(()=>assertFreshDestination(async()=>({rows:[{objects:1}]})),/another fresh/);
  } finally {for(const key of Object.keys(env))if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}
});
test('Atlas duplicate inspection uses bounded read-only aggregation and explicit unsupported-index status',async()=>{
  const {inspectSourceDuplicates}=require('../scripts/migration/duplicates');
  const calls=[];
  const collection={aggregate(pipeline,options){calls.push({pipeline,options});return {toArray:async()=>[{groups:1,surplus:2}]};}};
  const report=await inspectSourceDuplicates(collection,[{name:'email_unique',key:{email:1},unique:true},
    {name:'partial_unique',key:{name:1},unique:true,partialFilterExpression:{active:true}}]);
  assert.equal(calls.length,1);assert.equal(calls[0].options.allowDiskUse,false);assert.equal(calls[0].options.maxTimeMS,30000);
  assert.equal(report[0].duplicateRecords,2);assert.equal(report[1].status,'UNSUPPORTED_INDEX_SEMANTICS');
  assert.equal(calls[0].pipeline.some(stage=>stage.$out||stage.$merge),false);
});
test('profile check and unapproved remote commands open zero sockets in isolated subprocesses',()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'neon-offline-guards-'));
  const marker=path.join(directory,'socket-attempts');
  const preload=path.join(directory,'deny-network.cjs');
  fs.writeFileSync(preload,`const blocked=function(){require('node:fs').appendFileSync(${JSON.stringify(marker)},'attempt');throw Error('Network forbidden in offline test');};require('node:net').Socket.prototype.connect=blocked;const dns=require('node:dns');for(const name of ['lookup','resolveSrv','resolveTxt']){dns[name]=blocked;dns.promises[name]=blocked;}`);
  const env=profile();Object.assign(env,{MIGRATION_MONGO_URI:'mongodb+srv://reader:synthetic@fixture.mongodb.net/fixture?authSource=admin',
    MIGRATION_MONGO_DATABASE:'fixture',ATLAS_TEST_EXPECTED_HOST:'fixture.mongodb.net',ATLAS_TEST_EXPECTED_DATABASE:'fixture',ATLAS_TEST_EXPECTED_USER:'reader',ATLAS_TEST_AUTH_SOURCE:'admin',
    MIGRATION_RUN_ID:'synthetic-run',MIGRATION_OUTPUT_DIR:directory});
  const file=path.join(directory,'private.env');
  fs.writeFileSync(file,Object.entries(env).map(([key,value])=>key+'='+JSON.stringify(value)).join('\n'),{mode:0o600});
  const command=path.resolve(__dirname,'../scripts/migration/neon-rehearsal.js');
  for(const operation of ['profile-check','preflight','inspect','execute']) {
    const result=spawnSync(process.execPath,['--require',preload,command,operation],{encoding:'utf8',timeout:20000,
      env:{...process.env,REHEARSAL_PROFILE_FILE:file,APP_ALLOW_WRITES:'',REHEARSAL_CONNECT_APPROVED:'',REHEARSAL_EXECUTE_APPROVED:'',MIGRATION_WRITES_FROZEN:'I_CONFIRM_ALL_WRITERS_ARE_BLOCKED'}});
    assert.equal(result.status,operation==='profile-check'?0:1,'Offline guard command exited unexpectedly');
    assert.equal(fs.existsSync(marker),false,'An unapproved command attempted a socket');
    assert.equal(result.stdout.includes('synthetic-password')||result.stderr.includes('synthetic-password'),false);
  }
});
test('Atlas allowlist, explicit database, authenticated identity and read-only permissions are verified',()=>{
  const env={ATLAS_TEST_EXPECTED_HOST:'fixture.mongodb.net',ATLAS_TEST_EXPECTED_DATABASE:'fixture',ATLAS_TEST_EXPECTED_USER:'reader',ATLAS_TEST_AUTH_SOURCE:'admin'};
  const uri='mongodb+srv://reader:synthetic@fixture.mongodb.net/fixture?authSource=admin';
  const expected=assertAtlasTestIdentity(uri,'fixture',env);
  assert.throws(()=>assertAtlasTestIdentity(uri,'other',env));
  assert.throws(()=>assertAtlasTestIdentity(uri.replace('fixture.mongodb.net','other.mongodb.net'),'fixture',env));
  assert.throws(()=>assertAtlasTestIdentity(uri+'&tls=false','fixture',env));
  const status={authInfo:{authenticatedUsers:[{user:'reader',db:'admin'}],authenticatedUserPrivileges:[{resource:{db:'fixture',collection:''},actions:['find','listCollections','listIndexes']}]}};
  assert.doesNotThrow(()=>assertReadOnly(status,expected));
  status.authInfo.authenticatedUsers[0].user='different';assert.throws(()=>assertReadOnly(status,expected));
  status.authInfo.authenticatedUsers[0].user='reader';status.authInfo.authenticatedUserPrivileges[0].actions.push('update');assert.throws(()=>assertReadOnly(status,expected));
});
test('lost advisory session closes only its own work sockets and rejects subsequent work',async()=>{
  const lock=new EventEmitter();lock.query=async()=>({rows:[{held:true}]});
  const fence=new MigrationFence(lock);let closed=false;
  fence.track({connection:{stream:{destroy(){closed=true;}}}});
  await fence.check();lock.emit('error',new Error('synthetic failure'));
  assert.equal(closed,true);assert.throws(()=>fence.assertAlive(),/lock session lost/);
  await assert.rejects(()=>fence.check());fence.dispose();
});
test('heartbeat detects a vanished advisory lock even if socket stays open',async()=>{
  const lock=new EventEmitter();lock.query=async()=>({rows:[{held:false}]});
  const fence=new MigrationFence(lock);await assert.rejects(()=>fence.check(),/lock session lost/);fence.dispose();
});
test('a blackholed heartbeat has a bounded deadline and aborts without waiting for TCP timeout',async()=>{
  const lock=new EventEmitter();lock.query=()=>new Promise(()=>{});
  const fence=new MigrationFence(lock,{timeoutMs:10});
  await assert.rejects(()=>fence.check(),/lock session lost/);assert.equal(fence.lost,true);fence.dispose();
});
test('migration lock fences every data transaction and drains earlier in-flight commits',async()=>{
  const calls=[];
  const lock=new EventEmitter();lock.query=async sql=>{calls.push(sql);return {rows:[{acquired:true,held:true}]};};lock.release=()=>calls.push('release-lock');
  const worker={query:async sql=>{calls.push(sql);return {rows:[{value:1}]};},release:()=>calls.push('release-worker')};
  const pool={connect:async()=>worker,query:async()=>{throw Error('Unfenced query');}};db.useTestPool(pool);
  await withMigrationLock(async()=>{await db.query('SELECT 1');},{connect:async()=>lock});
  assert.equal(calls.filter(sql=>sql==='SELECT pg_advisory_xact_lock($1)').length,2);
  assert.ok(calls.indexOf('SELECT 1')>calls.indexOf('COMMIT')); // Initial drain barrier completed first.
});
test('lock loss while acquiring a worker discards it without issuing SQL',async()=>{
  const lock=new EventEmitter();lock.query=async()=>({rows:[{held:true}]});
  const fence=new MigrationFence(lock);let issued=0,released;
  db.useTestPool({connect:async()=>{lock.emit('end');return {query:async()=>{issued++;},release:value=>{released=value;}};}});
  await assert.rejects(()=>db.withFence(fence,()=>db.transaction(async()=>{})),/lock session lost/);
  assert.equal(issued,0);assert.equal(released,true);fence.dispose();
});
test('failed rollback discards client; uncertain COMMIT is never retried',async()=>{
  let released,commits=0;
  const worker={query:async sql=>{if(sql==='COMMIT'){commits++;throw Object.assign(Error('synthetic'),{code:'08006'});}if(sql==='ROLLBACK')throw Error('synthetic');return {rows:[]};},release:value=>{released=value;}};
  db.useTestPool({connect:async()=>worker});
  await assert.rejects(()=>db.transaction(async()=>{}),error=>error.code==='COMMIT_OUTCOME_UNKNOWN');
  assert.equal(released,true);assert.equal(commits,1);
});
test('a new client can succeed after a failed connection; no transaction replay',async()=>{
  let attempts=0,releases=0;
  db.useTestPool({connect:async()=>{if(++attempts===1)throw Error('synthetic connection failure');return {query:async()=>({rows:[]}),release:()=>{releases++;}};}});
  await assert.rejects(()=>db.transaction(async()=>{}));
  await db.transaction(async()=>{});
  assert.equal(attempts,2);assert.equal(releases,1);
});
