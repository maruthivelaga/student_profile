'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {APPROVED_TEST_TARGETS:pin}=require('../database/pinned-test-targets');
const {validateProfile}=require('../database/rehearsal-profile');
const {assertTestPrivilegeException,assertReadOnly,openSource}=require('../scripts/migration/source');
function fixture(purpose='migration') {
  return {NODE_ENV:'test',REHEARSAL_MODE:'neon-test',REHEARSAL_PURPOSE:purpose,REHEARSAL_ATTEST_ISOLATED_TEST:'yes',
    APP_ALLOW_WRITES:'',NEON_TEST_PINNED_TARGETS_ONLY:'yes',NEON_TEST_ALLOW_NON_READONLY_SOURCE:purpose==='migration'?'yes':'',
    REHEARSAL_ALLOW_SHARED_TEST_OWNER:'yes',NEON_SETUP_ROLE:'fixture_owner',NEON_MIGRATION_ROLE:'fixture_owner',
    NEON_EXPECTED_HOST:pin.neonHost,NEON_EXPECTED_DATABASE:pin.neonDatabase,
    DATABASE_URL:`postgresql://fixture_owner:synthetic@${pin.neonHost}/${pin.neonDatabase}?sslmode=verify-full&channel_binding=require`,
    ATLAS_TEST_EXPECTED_HOST:pin.atlasHost,ATLAS_TEST_EXPECTED_DATABASE:pin.atlasDatabase,ATLAS_TEST_EXPECTED_USER:'fixture_reader',
    MIGRATION_MONGO_DATABASE:pin.atlasDatabase,MIGRATION_MONGO_URI:`mongodb+srv://fixture_reader:synthetic@${pin.atlasHost}/${pin.atlasDatabase}`};
}
test('explicit pinned mode accepts approved identities and empty deny lists only after opt-in',()=>{
  for(const purpose of ['setup','migration','recovery']) assert.doesNotThrow(()=>validateProfile(fixture(purpose)));
  const env=fixture();assert.equal(assertTestPrivilegeException(env),true);
  for(const flag of [undefined,'','true','YES']) {
    env.NEON_TEST_PINNED_TARGETS_ONLY=flag;assert.throws(()=>assertTestPrivilegeException(env),/deny lists/);
  }
});
test('pinned mode keeps the default read-only source gate unless its separate exception is enabled',()=>{
  const env=fixture();delete env.NEON_TEST_ALLOW_NON_READONLY_SOURCE;
  const expected={user:'fixture_reader',database:pin.atlasDatabase,authSource:'admin'};
  const status={authInfo:{authenticatedUsers:[{user:expected.user,db:'admin'}],authenticatedUserPrivileges:[
    {resource:{db:pin.atlasDatabase,collection:''},actions:['find','listCollections','listIndexes','update']}]}};
  assert.throws(()=>assertReadOnly(status,expected,env),/unapproved privileges/);
  env.NEON_TEST_ALLOW_NON_READONLY_SOURCE='yes';
  assert.equal(assertReadOnly(status,expected,env).status,'APPROVED_TEST_ONLY_EXCEPTION');
});
const mismatches=[
  e=>{e.MIGRATION_MONGO_URI=e.MIGRATION_MONGO_URI.replace(pin.atlasHost,'other.mongodb.net');},
  e=>{e.MIGRATION_MONGO_URI=e.MIGRATION_MONGO_URI.replace('/'+pin.atlasDatabase,'/other');},
  e=>{e.DATABASE_URL=e.DATABASE_URL.replace(pin.neonHost,'ep-other.us-east-2.aws.neon.tech');},
  e=>{e.DATABASE_URL=e.DATABASE_URL.replace('/'+pin.neonDatabase,'/other');},
  e=>{e.ATLAS_TEST_EXPECTED_HOST='other.mongodb.net';},e=>{e.ATLAS_TEST_EXPECTED_DATABASE='other';},
  e=>{e.NEON_EXPECTED_HOST='ep-other.us-east-2.aws.neon.tech';},e=>{e.NEON_EXPECTED_DATABASE='other';},
  e=>{e.MIGRATION_MONGO_DATABASE='other';},
  e=>{e.MIGRATION_MONGO_URI=e.MIGRATION_MONGO_URI.replace(pin.atlasHost,'other.mongodb.net');e.ATLAS_TEST_EXPECTED_HOST='other.mongodb.net';},
  e=>{e.DATABASE_URL=e.DATABASE_URL.replace(pin.neonHost,'ep-other.us-east-2.aws.neon.tech');e.NEON_EXPECTED_HOST='ep-other.us-east-2.aws.neon.tech';},
];
test('all URL and allowlist mismatches fail even if URL and allowlist are changed together',()=>{
  for(const mutate of mismatches) {const env=fixture();mutate(env);assert.throws(()=>validateProfile(env),/pinned test targets/);}
});
test('production mode and populated production deny lists always take precedence for every profile',()=>{
  for(const purpose of ['setup','migration','recovery']) {
    for(const [key,value] of Object.entries({NODE_ENV:'production',REHEARSAL_MODE:'production',
      NEON_TEST_PRODUCTION_ATLAS_HOSTS:pin.atlasHost,NEON_TEST_PRODUCTION_ATLAS_DATABASES:pin.atlasDatabase,
      NEON_TEST_PRODUCTION_NEON_HOSTS:pin.neonHost,NEON_TEST_PRODUCTION_NEON_DATABASES:pin.neonDatabase})) {
      const env=fixture(purpose);env[key]=value;assert.throws(()=>validateProfile(env));
    }
    const env=fixture(purpose);env.NEON_TEST_PRODUCTION_NEON_HOSTS=pin.neonHost.replace('.','-pooler.');
    assert.throws(()=>validateProfile(env),/Production identities/);
  }
});
test('pinned mode preserves TLS, channel binding, credentials, authenticated user allowlist and write safeguards',()=>{
  for(const mutate of [e=>{e.APP_ALLOW_WRITES='yes';},e=>{e.REHEARSAL_ATTEST_ISOLATED_TEST='';},
    e=>{e.DATABASE_URL=e.DATABASE_URL.replace('verify-full','disable');},
    e=>{e.DATABASE_URL=e.DATABASE_URL.replace('channel_binding=require','channel_binding=prefer');},
    e=>{e.MIGRATION_MONGO_URI+='?tls=false';},e=>{e.ATLAS_TEST_EXPECTED_USER='other';},
    e=>{e.DATABASE_URL=e.DATABASE_URL.replace('fixture_owner:synthetic','fixture_owner:');},
  ]) {const env=fixture();mutate(env);assert.throws(()=>validateProfile(env));}
});
test('source mismatches are refused before either database can be contacted',async()=>{
  const before={...process.env};
  const db=require('../database/pool');const originalQuery=db.query;
  const {MongoClient}=require('mongoose').mongo;const originalConnect=MongoClient.prototype.connect;
  let sockets=0;db.query=async()=>{sockets++;throw Error('Unexpected destination contact');};
  MongoClient.prototype.connect=async function(){sockets++;throw Error('Unexpected source contact');};
  try {
    delete process.env.REHEARSAL_PROFILE_FILE;
    for(const mutate of mismatches) {
      Object.assign(process.env,fixture());mutate(process.env);
      await assert.rejects(()=>openSource(),/pinned test targets/);
    }
    assert.equal(sockets,0);
  } finally {
    db.query=originalQuery;MongoClient.prototype.connect=originalConnect;
    for(const key of Object.keys(process.env)) if(!(key in before)) delete process.env[key];
    Object.assign(process.env,before);
  }
});
