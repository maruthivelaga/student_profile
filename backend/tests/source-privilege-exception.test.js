'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {assertReadOnly,assertAtlasTestIdentity,assertTestPrivilegeException,readOnlyDatabase}=require('../scripts/migration/source');
function fixture() {
  const env={REHEARSAL_MODE:'neon-test',REHEARSAL_PURPOSE:'migration',REHEARSAL_ATTEST_ISOLATED_TEST:'yes',
    APP_ALLOW_WRITES:'',NEON_TEST_ALLOW_NON_READONLY_SOURCE:'yes',
    NEON_EXPECTED_HOST:'ep-fixture.us-east-2.aws.neon.tech',NEON_EXPECTED_DATABASE:'fixture_db',
    NEON_SETUP_ROLE:'setup',NEON_MIGRATION_ROLE:'migrator',NEON_RUNTIME_ROLE:'reader',
    DATABASE_URL:'postgresql://migrator:synthetic@ep-fixture.us-east-2.aws.neon.tech/fixture_db?sslmode=verify-full&channel_binding=require',
    MIGRATION_MONGO_URI:'mongodb+srv://fixture:synthetic@fixture.mongodb.net/fixture_db',MIGRATION_MONGO_DATABASE:'fixture_db',
    ATLAS_TEST_EXPECTED_HOST:'fixture.mongodb.net',ATLAS_TEST_EXPECTED_DATABASE:'fixture_db',ATLAS_TEST_EXPECTED_USER:'fixture',
    NEON_TEST_PRODUCTION_ATLAS_HOSTS:'live.mongodb.net',NEON_TEST_PRODUCTION_ATLAS_DATABASES:'live_db',
    NEON_TEST_PRODUCTION_NEON_HOSTS:'ep-live.us-east-2.aws.neon.tech',NEON_TEST_PRODUCTION_NEON_DATABASES:'live_db'};
  const expected=assertAtlasTestIdentity(env.MIGRATION_MONGO_URI,env.MIGRATION_MONGO_DATABASE,env);
  const status={authInfo:{authenticatedUsers:[{user:'fixture',db:'admin'}],authenticatedUserPrivileges:[
    {resource:{db:'fixture_db',collection:''},actions:['find','listCollections','listIndexes','insert','update','remove']}]}};
  return {env,expected,status};
}
test('default remains strict; only exact opt-in records an exception rather than a read-only pass',()=>{
  const {env,expected,status}=fixture();
  for(const flag of [undefined,'','true','YES','no']) {
    env.NEON_TEST_ALLOW_NON_READONLY_SOURCE=flag;
    assert.throws(()=>assertReadOnly(status,expected,env),/unapproved privileges/);
  }
  env.NEON_TEST_ALLOW_NON_READONLY_SOURCE='yes';
  assert.deepEqual(assertReadOnly(status,expected,env),{status:'APPROVED_TEST_ONLY_EXCEPTION',readOnlyPrivilegesVerified:false,exceptionEnabled:true});
  status.authInfo.authenticatedUserPrivileges[0].actions=['find','listCollections','listIndexes'];
  assert.equal(assertReadOnly(status,expected,env).status,'READ_ONLY_VERIFIED');
});
test('exception rejects non-test modes, missing attestation, unsafe Neon connections and identity mismatches',()=>{
  for(const mutate of [
    e=>{delete e.REHEARSAL_MODE;},e=>{e.REHEARSAL_MODE='production';},
    e=>{e.NODE_ENV='production';},
    e=>{e.REHEARSAL_ATTEST_ISOLATED_TEST='';},e=>{e.REHEARSAL_PURPOSE='setup';},
    e=>{e.REHEARSAL_PURPOSE='smoke';},e=>{e.APP_ALLOW_WRITES='yes';},
    e=>{e.NEON_EXPECTED_DATABASE='different';},e=>{e.ATLAS_TEST_EXPECTED_DATABASE='different';},
    e=>{e.DATABASE_URL=e.DATABASE_URL.replace('ep-fixture.','ep-fixture-pooler.');e.NEON_EXPECTED_HOST='ep-fixture-pooler.us-east-2.aws.neon.tech';},
    e=>{e.DATABASE_URL=e.DATABASE_URL.replace('verify-full','disable');},
    e=>{e.DATABASE_URL=e.DATABASE_URL.replace('channel_binding=require','channel_binding=prefer');},
  ]) {const {env}=fixture();mutate(env);assert.throws(()=>assertTestPrivilegeException(env));}
});
test('known production identities are denied even when also put on the test allowlist',()=>{
  for(const key of ['NEON_TEST_PRODUCTION_ATLAS_HOSTS','NEON_TEST_PRODUCTION_ATLAS_DATABASES','NEON_TEST_PRODUCTION_NEON_HOSTS','NEON_TEST_PRODUCTION_NEON_DATABASES']) {
    const {env}=fixture();
    const target={NEON_TEST_PRODUCTION_ATLAS_HOSTS:env.ATLAS_TEST_EXPECTED_HOST,
      NEON_TEST_PRODUCTION_ATLAS_DATABASES:env.ATLAS_TEST_EXPECTED_DATABASE,
      NEON_TEST_PRODUCTION_NEON_HOSTS:env.NEON_EXPECTED_HOST,
      NEON_TEST_PRODUCTION_NEON_DATABASES:env.NEON_EXPECTED_DATABASE}[key];
    env[key]='other,'+target.toUpperCase();
    assert.throws(()=>assertTestPrivilegeException(env),/Production identities/);
  }
  for(const key of ['NEON_TEST_PRODUCTION_ATLAS_HOSTS','NEON_TEST_PRODUCTION_ATLAS_DATABASES','NEON_TEST_PRODUCTION_NEON_HOSTS','NEON_TEST_PRODUCTION_NEON_DATABASES']) {
    const {env}=fixture();delete env[key];assert.throws(()=>assertTestPrivilegeException(env),/deny lists/);
  }
  const {env}=fixture();env.MIGRATION_MONGO_URI=env.MIGRATION_MONGO_URI.replace('/fixture_db','/production');
  env.MIGRATION_MONGO_DATABASE=env.ATLAS_TEST_EXPECTED_DATABASE='production';
  assert.throws(()=>assertTestPrivilegeException(env),/Production identities/);
});
test('exception still requires authenticated identity, inspectable privileges and required read grants',()=>{
  for(const mutate of [
    s=>{s.authInfo.authenticatedUsers[0].user='other';},
    s=>{s.authInfo.authenticatedUsers.push({user:'other',db:'admin'});},
    s=>{s.authInfo.authenticatedUserPrivileges=[];},
    s=>{s.authInfo.authenticatedUserPrivileges[0].actions=['insert'];},
  ]) {const {env,status,expected}=fixture();mutate(status);assert.throws(()=>assertReadOnly(status,expected,env));}
  const {env,status}=fixture();assert.throws(()=>assertReadOnly(status,undefined,env),/Verified authenticated/);
});
test('read-only source interface rejects write APIs and write aggregation stages before calling driver',()=>{
  const calls=[];
  const raw={collection:()=>({find:()=>{calls.push('find');return 'cursor';},indexes:()=>[],countDocuments:()=>0,
    aggregate:p=>{calls.push('aggregate');return p;}}),listCollections:()=>[],command:c=>{calls.push('command');return c;}};
  const source=readOnlyDatabase(raw),collection=source.collection('fixture');
  for(const name of ['insertOne','insertMany','updateOne','updateMany','deleteOne','deleteMany','bulkWrite','drop','createIndex','rename','findOneAndUpdate']) assert.throws(()=>collection[name]({}),/writes are forbidden/);
  for(const command of [{drop:'fixture'},{create:'fixture'},{insert:'fixture'}, {dbStats:1,drop:'fixture'}]) assert.throws(()=>source.command(command),/writes are forbidden/);
  assert.throws(()=>source.dropDatabase(),/writes are forbidden/);
  for(const pipeline of [[{$out:'other'}],[{$merge:'other'}],[{$facet:{nested:[{$out:'other'}]}}]]) assert.throws(()=>collection.aggregate(pipeline),/writes are forbidden/);
  assert.deepEqual(calls,[]);
  assert.equal(collection.find({}),'cursor');collection.aggregate([{$group:{_id:'$x',count:{$sum:1}}}]);
  source.command({dbStats:1,scale:1});
  assert.deepEqual(calls,['find','aggregate','command']);
});
