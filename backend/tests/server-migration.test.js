'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const profile=require('../database/server-migration-profile');
function config() {
  return {APP_ALLOW_WRITES:'',SERVER_MIGRATION_MONGO_URI:'mongodb://server_reader:synthetic-secret@127.0.0.1:27017/source_app?authSource=admin&directConnection=true',
    SERVER_MIGRATION_SOURCE_DATABASE:'source_app',SERVER_SETUP_DATABASE_URL:'postgresql://server_setup:synthetic-secret@127.0.0.1:5432/target_app',
    SERVER_MIGRATION_DATABASE_URL:'postgresql://server_migrator:synthetic-secret@127.0.0.1:5432/target_app',SERVER_MIGRATION_TARGET_DATABASE:'target_app',
    SERVER_PG_SSL_MODE:'disable',SERVER_MIGRATION_RUN_ID:'server-fixture-run',
    SERVER_MIGRATION_OUTPUT_DIR:path.join(os.tmpdir(),'server-migration-fixture','reports'),SERVER_RECOVERY_OUTPUT_DIR:path.join(os.tmpdir(),'server-migration-fixture','recovery')};
}
test('two-URI mode derives identities, stable run/checkpoint locations and safe defaults without extra fields',()=>{
  const input={SERVER_MIGRATION_MONGO_URI:'mongodb://server_reader:synthetic-secret@127.0.0.1/source_app',SERVER_MIGRATION_DATABASE_URL:'postgresql://database_owner:synthetic-secret@127.0.0.1/target_app'};
  const c=profile.validateConfig(input);
  assert.equal(c.simple,true);assert.equal(c.source.database,'source_app');assert.equal(c.source.authSource,'source_app');
  assert.equal(new URL(c.source.uri).searchParams.get('directConnection'),'true');
  assert.equal(c.target.setup.user,c.target.migration.user);assert.equal(c.target.migration.port,5432);
  assert.equal(c.env.SERVER_PG_SSL_MODE,'disable');assert(c.env.SERVER_MIGRATION_RUN_ID.startsWith('local-'));
  assert(path.isAbsolute(c.env.SERVER_MIGRATION_OUTPUT_DIR));assert.equal(Object.keys(input).length,2);
  const rotated=profile.validateConfig({...input,SERVER_MIGRATION_MONGO_URI:input.SERVER_MIGRATION_MONGO_URI.replace('synthetic-secret','new-secret'),SERVER_MIGRATION_DATABASE_URL:input.SERVER_MIGRATION_DATABASE_URL.replace('synthetic-secret','new-secret')});
  assert.equal(rotated.env.SERVER_MIGRATION_RUN_ID,c.env.SERVER_MIGRATION_RUN_ID);
  const changed=profile.validateConfig({...input,SERVER_MIGRATION_DATABASE_URL:input.SERVER_MIGRATION_DATABASE_URL.replace('/target_app','/different_target')});
  assert.notEqual(changed.env.SERVER_MIGRATION_RUN_ID,c.env.SERVER_MIGRATION_RUN_ID);
});
test('two-URI mode still rejects remote/system targets and weak TLS, and supports verified TLS in the URI',()=>{
  const input={SERVER_MIGRATION_MONGO_URI:'mongodb://reader:synthetic-secret@127.0.0.1/source_app?authSource=admin',SERVER_MIGRATION_DATABASE_URL:'postgresql://owner:synthetic-secret@127.0.0.1/target_app'};
  for(const mutate of [e=>{e.SERVER_MIGRATION_MONGO_URI=e.SERVER_MIGRATION_MONGO_URI.replace('127.0.0.1','remote.mongodb.net');},
    e=>{e.SERVER_MIGRATION_DATABASE_URL=e.SERVER_MIGRATION_DATABASE_URL.replace('/target_app','/postgres');},
    e=>{e.SERVER_MIGRATION_DATABASE_URL+='?sslmode=require';},e=>{e.SERVER_MIGRATION_MONGO_URI+='&proxyHost=remote.example';},
    e=>{e.NEON_TEST_ALLOW_NON_READONLY_SOURCE='yes';}]){const e={...input};mutate(e);assert.throws(()=>profile.validateConfig(e));}
  const tls=profile.validateConfig({...input,SERVER_MIGRATION_DATABASE_URL:input.SERVER_MIGRATION_DATABASE_URL+'?sslmode=verify-full&sslrootcert=%2Fprivate%2Fca.pem'});
  assert.equal(tls.env.SERVER_PG_SSL_MODE,'verify-full');assert.equal(tls.env.SERVER_PG_SSL_CA_FILE,'/private/ca.pem');
});
test('one confirmation option replaces per-setting environment acknowledgements',()=>{
  const {argumentsFor}=require('../scripts/migration/server');
  const args=argumentsFor(['migrate','--confirm-ready','--env-file',path.join(os.tmpdir(),'private.env')]);
  assert.equal(args.confirmReady,true);assert.equal(args.command,'migrate');
  assert.equal(argumentsFor(['migrate']).confirmReady,false);
});
test('server mode accepts explicitly identified local production databases without test exceptions',()=>{
  const e=config();e.NODE_ENV='production';assert.doesNotThrow(()=>profile.validateConfig(e));
  e.SERVER_PG_SSL_MODE='verify-full';assert.doesNotThrow(()=>profile.validateConfig(e));
});
test('server mode rejects remote hosts, SRV discovery, proxies, identity mismatches and maintenance DBs',()=>{
  for(const mutate of [
    e=>{e.SERVER_MIGRATION_MONGO_URI=e.SERVER_MIGRATION_MONGO_URI.replace('mongodb://','mongodb+srv://');},
    e=>{e.SERVER_MIGRATION_MONGO_URI=e.SERVER_MIGRATION_MONGO_URI.replace('127.0.0.1','cluster.mongodb.net');},
    e=>{e.SERVER_MIGRATION_MONGO_URI=e.SERVER_MIGRATION_MONGO_URI.replace('directConnection=true','directConnection=false');},
    e=>{e.SERVER_MIGRATION_MONGO_URI+='&proxyHost=remote.example';},
    e=>{e.SERVER_MIGRATION_MONGO_URI+='&authMechanism=MONGODB-AWS';},
    e=>{e.SERVER_MIGRATION_MONGO_URI=e.SERVER_MIGRATION_MONGO_URI.replace('authSource=admin&','');},
    e=>{e.SERVER_MIGRATION_DATABASE_URL=e.SERVER_MIGRATION_DATABASE_URL.replace('127.0.0.1','ep-fixture.neon.tech');},
    e=>{e.SERVER_SETUP_DATABASE_URL=e.SERVER_SETUP_DATABASE_URL.replace(':5432',':5433');},
    e=>{e.SERVER_MIGRATION_SOURCE_DATABASE='different';},e=>{e.SERVER_MIGRATION_TARGET_DATABASE='different';},
    e=>{e.SERVER_MIGRATION_SOURCE_DATABASE='admin';e.SERVER_MIGRATION_MONGO_URI=e.SERVER_MIGRATION_MONGO_URI.replace('/source_app','/admin');},
    e=>{e.SERVER_MIGRATION_TARGET_DATABASE='postgres';for(const k of ['SERVER_SETUP_DATABASE_URL','SERVER_MIGRATION_DATABASE_URL'])e[k]=e[k].replace('/target_app','/postgres');},
    e=>{e.SERVER_MIGRATION_DATABASE_URL=e.SERVER_MIGRATION_DATABASE_URL.replace('server_migrator','server_setup');},
  ]){const e=config();mutate(e);assert.throws(()=>profile.validateConfig(e));}
});
test('localhost is accepted for MongoDB and PostgreSQL while lookalike hosts remain rejected',()=>{
  const e=config();
  for(const key of ['SERVER_MIGRATION_MONGO_URI','SERVER_SETUP_DATABASE_URL','SERVER_MIGRATION_DATABASE_URL'])e[key]=e[key].replace('127.0.0.1','localhost');
  const c=profile.validateConfig(e);assert.equal(c.target.migration.host,'localhost');
  assert.equal(new URL(c.source.uri).hostname,'localhost');
  for(const host of ['localhost.evil.example','localhost.','192.0.2.1']) {
    assert.throws(()=>profile.validateConfig({...e,SERVER_MIGRATION_MONGO_URI:e.SERVER_MIGRATION_MONGO_URI.replace('localhost',host)}));
  }
});
test('localhost resolver validates all answers and pins IPv4/IPv6 callbacks without another DNS lookup',async()=>{
  const e=config();e.SERVER_MIGRATION_MONGO_URI=e.SERVER_MIGRATION_MONGO_URI.replace('127.0.0.1','localhost');
  let calls=0;
  const addresses=await profile.resolveLocalhost(profile.validateConfig(e),{lookup:async(host,options)=>{
    calls++;assert.equal(host,'localhost');assert.equal(options.all,true);
    return [{address:'::1',family:6},{address:'127.0.0.1',family:4}];
  }});
  assert.equal(calls,1);assert.equal(addresses[0].address,'127.0.0.1');
  const lookup=profile.pinnedLookup(addresses);
  lookup('localhost',{},(error,address,family)=>{assert.ifError(error);assert.equal(address,'127.0.0.1');assert.equal(family,4);});
  lookup('localhost',{all:true,family:6},(error,all)=>{assert.ifError(error);assert.deepEqual(all,[{address:'::1',family:6}]);});
  lookup('remote.example',{},error=>assert.equal(error.code,'SERVER_MIGRATION_POLICY'));
  const {MongoClient}=require('mongoose').mongo;
  const client=new MongoClient(e.SERVER_MIGRATION_MONGO_URI,{lookup,directConnection:true});
  assert.equal(client.options.lookup,lookup); // Constructor only: no source socket.
});
test('localhost resolver rejects remote/mixed/empty answers, errors and timeouts before connecting',async()=>{
  const e=config();e.SERVER_MIGRATION_MONGO_URI=e.SERVER_MIGRATION_MONGO_URI.replace('127.0.0.1','localhost');const c=profile.validateConfig(e);
  for(const answers of [[],[{address:'192.0.2.1',family:4}],[{address:'127.0.0.1',family:4},{address:'192.0.2.1',family:4}],[{address:'::1',family:4}]]) {
    await assert.rejects(()=>profile.resolveLocalhost(c,{lookup:async()=>answers}),/localhost/);
  }
  await assert.rejects(()=>profile.resolveLocalhost(c,{lookup:async()=>{throw Error('Synthetic lookup failure');}}),/resolution failed/);
  await assert.rejects(()=>profile.resolveLocalhost(c,{lookup:()=>new Promise(()=>{}),timeoutMs:5}),/timed out/);
});
test('PostgreSQL localhost uses verified numeric transport while retaining TLS hostname validation',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'localhost-profile-test-')),file=path.join(dir,'private.env');const e=config();
  e.SERVER_PG_SSL_MODE='verify-full';
  for(const key of ['SERVER_MIGRATION_MONGO_URI','SERVER_SETUP_DATABASE_URL','SERVER_MIGRATION_DATABASE_URL'])e[key]=e[key].replace('127.0.0.1','localhost');
  fs.writeFileSync(file,Object.entries(e).map(([k,v])=>k+'='+JSON.stringify(v.replaceAll('\\','/'))).join('\n'),{mode:0o600});
  const modulePath=path.resolve(__dirname,'../database/server-migration-profile.js');
  const code=`require('node:dns').promises.lookup=async()=>[{address:'::1',family:6},{address:'127.0.0.1',family:4}];require('node:net').Socket.prototype.connect=function(){throw Error('Unexpected socket')};const p=require(${JSON.stringify(modulePath)});p.loadProfile(${JSON.stringify(file)});try{p.postgresConfig();process.exitCode=1;}catch{}p.prepareConnections().then(()=>{const c=p.postgresConfig();if(c.host!=='127.0.0.1'||c.ssl.servername!=='localhost'||!c.ssl.rejectUnauthorized)process.exitCode=1;else console.log('PINNED_TLS_HOSTNAME_VALID')}).catch(()=>{process.exitCode=1})`;
  const env={...process.env,APP_ALLOW_WRITES:''};for(const k of Object.keys(env))if(/^(REHEARSAL_|NEON_TEST_|SERVER_MIGRATION_)/.test(k))delete env[k];
  const r=spawnSync(process.execPath,['-e',code],{env,encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);assert(r.stdout.includes('PINNED_TLS_HOSTNAME_VALID'));
});
test('server mode rejects application writes, test privilege exceptions and unverified TLS overrides',()=>{
  for(const mutate of [e=>{e.APP_ALLOW_WRITES='yes';},e=>{e.NEON_TEST_ALLOW_NON_READONLY_SOURCE='yes';},
    e=>{e.REHEARSAL_MODE='neon-test';},e=>{e.NODE_TLS_REJECT_UNAUTHORIZED='0';},e=>{e.PGOPTIONS='unreviewed';},
    e=>{e.SERVER_PG_SSL_MODE='require';},e=>{e.SERVER_MIGRATION_DATABASE_URL+='?sslmode=disable';},
    e=>{e.SERVER_MIGRATION_MONGO_URI+='&tlsAllowInvalidCertificates=true';},
    e=>{e.SERVER_PG_POOL_MAX='999';},e=>{e.SERVER_MIGRATION_BATCH_SIZE='1001';},
  ]){const e=config();mutate(e);assert.throws(()=>profile.validateConfig(e));}
});
test('server reports and recovery cannot be put in application data or the same directory',()=>{
  let e=config();e.SERVER_MIGRATION_OUTPUT_DIR=path.resolve(__dirname,'../uploads/migration');assert.throws(()=>profile.validateConfig(e),/outside/);
  e=config();e.SERVER_RECOVERY_OUTPUT_DIR=e.SERVER_MIGRATION_OUTPUT_DIR;assert.throws(()=>profile.validateConfig(e),/separate/);
  e=config();e.SERVER_RECOVERY_OUTPUT_DIR=path.join(e.SERVER_MIGRATION_OUTPUT_DIR,'export');assert.throws(()=>profile.validateConfig(e),/separate/);
});
test('server write commands require explicit backup, capacity and writer-freeze confirmations',()=>{
  const {requireConfirmations}=require('../scripts/migration/server-preflight');const e=config();
  assert.throws(()=>requireConfirmations({env:e}),/backup/);
  e.SERVER_MIGRATION_BACKUP_CONFIRMED='yes';assert.throws(()=>requireConfirmations({env:e}),/RAM/);
  e.SERVER_MIGRATION_CAPACITY_CONFIRMED='yes';assert.throws(()=>requireConfirmations({env:e}),/writers/);
  e.SERVER_MIGRATION_WRITERS_FROZEN='yes';assert.throws(()=>requireConfirmations({env:e}),/budget/);
  e.SERVER_MIGRATION_MAX_DATABASE_BYTES='1000000000';assert.equal(requireConfirmations({env:e}),1000000000);
  assert.throws(()=>requireConfirmations({env:e},{schema:true}),/additive/);
  assert.throws(()=>requireConfirmations({env:e},{recovery:true}),/writers/);
});
test('server source gate still rejects credentials with write privileges',()=>{
  const {assertReadOnly}=require('../scripts/migration/source');
  const expected={user:'server_reader',authSource:'admin',database:'source_app'};
  const status={authInfo:{authenticatedUsers:[{user:'server_reader',db:'admin'}],authenticatedUserPrivileges:[{resource:{db:'source_app',collection:''},actions:['find','listCollections','listIndexes']}]}};
  assert.equal(assertReadOnly(status,expected,{NODE_ENV:'production'}).status,'READ_ONLY_VERIFIED');
  status.authInfo.authenticatedUserPrivileges[0].actions.push('insert');
  assert.throws(()=>assertReadOnly(status,expected,{NODE_ENV:'production'}),/unapproved privileges/);
});

test('explicit server privilege exception preserves identity, required reads and source write restrictions without sockets',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'server-privilege-test-')),file=path.join(dir,'private.env');
  fs.writeFileSync(file,Object.entries(config()).map(([k,v])=>k+'='+JSON.stringify(v.replaceAll('\\','/'))).join('\n'),{mode:0o600});
  const modulePath=path.resolve(__dirname,'../database/server-migration-profile');
  const sourcePath=path.resolve(__dirname,'../scripts/migration/source');
  const env={...process.env,APP_ALLOW_WRITES:''};
  for(const k of Object.keys(env))if(/^(REHEARSAL_|NEON_TEST_|SERVER_MIGRATION_)/.test(k))delete env[k];
  for(const enabled of [false,true]) {
    const code=`const assert=require('node:assert/strict');
      require('node:net').Socket.prototype.connect=function(){throw Error('Unexpected socket')};
      const p=require(${JSON.stringify(modulePath)}),s=require(${JSON.stringify(sourcePath)});
      p.loadProfile(${JSON.stringify(file)},'migration',{allowPrivilegedSource:${enabled}});
      require(${JSON.stringify(path.resolve(__dirname,'../database/environment'))}).loadEnvironment();
      const expected={database:'source_app',user:'server_reader',authSource:'admin'};
      const status={authInfo:{authenticatedUsers:[{user:'server_reader',db:'admin'}],authenticatedUserPrivileges:[{resource:{db:'source_app',collection:''},actions:['find','listCollections','listIndexes','insert','update','remove']}]}};
      if(${enabled}) {
        const r=s.assertReadOnly(status,expected);assert.equal(r.status,'APPROVED_SERVER_PRIVILEGE_EXCEPTION');assert.equal(r.readOnlyPrivilegesVerified,false);
        assert.throws(()=>s.assertReadOnly(status,{...expected,database:'other'}));
        status.authInfo.authenticatedUsers[0].user='other';assert.throws(()=>s.assertReadOnly(status,expected),/identity/);
        status.authInfo.authenticatedUsers[0].user='server_reader';status.authInfo.authenticatedUserPrivileges[0].actions=['insert'];
        assert.throws(()=>s.assertReadOnly(status,expected),/required database-wide read/);
        assert.throws(()=>s.assertReadOnly({},expected),/inspectable/);
      } else assert.throws(()=>s.assertReadOnly(status,expected),/unapproved privileges/);
      const readonly=s.readOnlyDatabase({});assert.throws(()=>readonly.collection('users').insertOne({}),/writes are forbidden/);
      assert.throws(()=>readonly.command({dropDatabase:1}),/writes are forbidden/);
      assert.throws(()=>readonly.collection('users').aggregate([{$merge:'other'}]),/writes are forbidden/);
      assert.equal(require(${JSON.stringify(path.resolve(__dirname,'../scripts/migration/server'))}).argumentsFor(['preflight','--allow-privileged-source']).allowPrivilegedSource,true);
      console.log('PASS');`;
    const r=spawnSync(process.execPath,['-e',code],{env,encoding:'utf8',timeout:30000});
    assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/PASS/);
  }
});
test('local config checks, grant printing and blocked schema/migrate commands open no sockets or leak passwords',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'server-migration-config-test-')),file=path.join(dir,'private.env');
  fs.writeFileSync(file,Object.entries(config()).map(([k,v])=>k+'='+JSON.stringify(typeof v==='string'?v.replaceAll('\\','/'):v)).join('\n'),{mode:0o600});
  const runner=path.resolve(__dirname,'../scripts/migration/server.js');
  for(const command of ['config-check','grants','schema','migrate']){
    const code=`let sockets=0;require('node:net').Socket.prototype.connect=function(){sockets++;throw Error('Unexpected socket')};require(${JSON.stringify(runner)}).main([${JSON.stringify(command)},'--env-file',${JSON.stringify(file)}]).then(()=>console.log(JSON.stringify({done:true,sockets}))).catch(e=>console.log(JSON.stringify({blocked:true,code:e.code,sockets})))`;
    const env={...process.env,APP_ALLOW_WRITES:''};for(const k of Object.keys(env))if(/^(REHEARSAL_|NEON_TEST_|SERVER_MIGRATION_)/.test(k))delete env[k];
    const r=spawnSync(process.execPath,['-e',code],{env,encoding:'utf8',timeout:30000});
    assert.equal(r.status,0,r.stderr);assert(r.stdout.includes('"sockets":0'),r.stdout);
    assert(!r.stdout.includes('synthetic-secret'));assert(!r.stderr.includes('synthetic-secret'));
    if(command==='schema'||command==='migrate')assert(r.stdout.includes('"blocked":true'));
  }
});
test('server preflight rejects unexpected live identity, old PostgreSQL, public listening and unverified TLS using mocks',async()=>{
  const checks=require('../scripts/migration/server-preflight'),db=require('../database/pool');
  const saved={assert:profile.assertEnvironment,pool:db.getPool};
  try{
    for(const mutate of [()=>{},r=>{r.database='other';},r=>{r.username='other';},r=>{r.version=140000;},
      r=>{r.listen_addresses='*';},r=>{r.listen_addresses='127.0.0.1,192.0.2.1';},r=>{r.server_address='192.0.2.1';}]){
      const e=config(),state={config:{env:e,source:{database:'source_app'}},identity:{database:'target_app',user:'server_migrator'},purpose:'migration'};
      const row={database:'target_app',username:'server_migrator',version:150000,listen_addresses:'localhost',server_address:'127.0.0.1',database_bytes:'8000000'};
      mutate(row);profile.assertEnvironment=()=>state;db.getPool=()=>({connect:async()=>({query:async()=>({rows:[row]}),release(){}})});
      if(row.database==='target_app'&&row.username==='server_migrator'&&row.version===150000&&row.listen_addresses==='localhost'&&row.server_address==='127.0.0.1')assert.equal((await checks.inspect({sourceRequired:false})).status,'PREFLIGHT_PASSED');
      else await assert.rejects(()=>checks.inspect({sourceRequired:false}));
    }
    const e=config();e.SERVER_PG_SSL_MODE='verify-full';profile.assertEnvironment=()=>({config:{env:e,source:{database:'source_app'}},identity:{database:'target_app',user:'server_migrator'},purpose:'migration'});
    db.getPool=()=>({connect:async()=>({connection:{stream:{encrypted:true,authorized:false}},query:async()=>({rows:[{database:'target_app',username:'server_migrator',version:150000,listen_addresses:'localhost',server_address:'127.0.0.1',database_bytes:'8000000'}]}),release(){}})});
    await assert.rejects(()=>checks.inspect({sourceRequired:false}),/TLS/);
  }finally{profile.assertEnvironment=saved.assert;db.getPool=saved.pool;}
});
