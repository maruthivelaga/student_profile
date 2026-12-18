'use strict';
const { MongoClient } = require('mongoose').mongo;
const { createHash } = require('node:crypto');

const READ_ACTIONS = new Set(['find','listCollections','listIndexes','collStats','dbStats','listDatabases',
  'changeStream','killCursors','getMore','serverStatus','replSetGetStatus','connectionStatus','getLog','inprog','top',
  'planCacheRead','dbHash','listSearchIndexes']);
function assertTestPrivilegeException(env=process.env) {
  const policy=require('../../database/rehearsal-profile');
  const pinned=require('../../database/pinned-test-targets').assertPinnedTestTargets(env);
  if(env.NEON_TEST_ALLOW_NON_READONLY_SOURCE!=='yes') return false;
  if(env.NODE_ENV==='production' || env.REHEARSAL_MODE!=='neon-test' || env.REHEARSAL_PURPOSE!=='migration') throw new Error('Source privilege exception requires an isolated test migration profile');
  const destination=policy.validateProfile(env);
  const source=assertAtlasTestIdentity(env.MIGRATION_MONGO_URI,env.MIGRATION_MONGO_DATABASE,env);
  const lists={};
  for(const key of ['NEON_TEST_PRODUCTION_ATLAS_HOSTS','NEON_TEST_PRODUCTION_ATLAS_DATABASES','NEON_TEST_PRODUCTION_NEON_HOSTS','NEON_TEST_PRODUCTION_NEON_DATABASES']) {
    lists[key]=(env[key]||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    if((!pinned && !lists[key].length) || lists[key].some(x=>/replace|placeholder/.test(x))) throw new Error('Explicit production identity deny lists are required for the test source privilege exception');
  }
  const pairs=[['NEON_TEST_PRODUCTION_ATLAS_HOSTS',env.ATLAS_TEST_EXPECTED_HOST],['NEON_TEST_PRODUCTION_ATLAS_DATABASES',source.database],['NEON_TEST_PRODUCTION_NEON_HOSTS',destination.host],['NEON_TEST_PRODUCTION_NEON_DATABASES',destination.database]];
  if(pairs.some(([key,value])=>lists[key].includes(value.toLowerCase())) || [source.database,destination.database,env.ATLAS_TEST_EXPECTED_HOST,destination.host].some(v=>/(^|[._-])prod(?:uction)?($|[._-])/i.test(v))) throw new Error('Production identities cannot use the source privilege exception');
  return true;
}
function assertReadOnly(status,expected,env=process.env) {
  const exception=assertTestPrivilegeException(env);
  const serverException=require('../../database/server-migration-profile').sourcePrivilegeException(expected);
  const info = status?.authInfo;
  if (!info?.authenticatedUsers?.length || !Array.isArray(info.authenticatedUserPrivileges) || !info.authenticatedUserPrivileges.length) {
    throw new Error('Existing authenticated read-only MongoDB credentials with inspectable effective privileges are required');
  }
  let broader=false;
  for (const privilege of info.authenticatedUserPrivileges) {
    for (const action of privilege.actions || []) {
      if (!READ_ACTIONS.has(action)) {
        if(!exception&&!serverException) throw new Error('MongoDB migration credentials include unapproved privileges; use an existing read-only account');
        broader=true;
      }
    }
  }
  if(expected) {
    if(info.authenticatedUsers.length!==1 || info.authenticatedUsers[0].user!==expected.user || info.authenticatedUsers[0].db!==expected.authSource) throw new Error('Authenticated MongoDB identity differs from the configured source');
    for(const action of ['find','listCollections','listIndexes']) {
      if(!info.authenticatedUserPrivileges.some(p=>p.resource && [expected.database,''].includes(p.resource.db) && p.resource.collection==='' && p.actions?.includes(action))) throw new Error('MongoDB account lacks required database-wide read permissions');
    }
  }
  if(exception && (!expected || expected.database!==env.ATLAS_TEST_EXPECTED_DATABASE || expected.user!==env.ATLAS_TEST_EXPECTED_USER || expected.authSource!==(env.ATLAS_TEST_AUTH_SOURCE||'admin'))) throw new Error('Verified authenticated Atlas test identity is required for the exception');
  return {status:broader?(serverException?'APPROVED_SERVER_PRIVILEGE_EXCEPTION':'APPROVED_TEST_ONLY_EXCEPTION'):'READ_ONLY_VERIFIED',readOnlyPrivilegesVerified:!broader,exceptionEnabled:exception||serverException};
}
function assertReadPipeline(value) {
  if(!value || typeof value!=='object') return;
  for(const [key,child] of Object.entries(value)) {
    if(key==='$out'||key==='$merge') throw new Error('MongoDB migration source writes are forbidden');
    assertReadPipeline(child);
  }
}
function readOnlyDatabase(database) {
  const denied=()=>{throw new Error('MongoDB migration source writes are forbidden');};
  return new Proxy({}, {get(_target,key) {
    if(key==='listCollections') return database.listCollections.bind(database);
    if(key==='command') return command=>{
      const allowed={dbStats:['dbStats','scale'],hello:['hello'],connectionStatus:['connectionStatus','showPrivileges']};
      const keys=Object.keys(command||{}),first=keys[0];
      if(!allowed[first] || keys.some(k=>!allowed[first].includes(k))) return denied();
      return database.command(command);
    };
    if(key==='collection') return name=>new Proxy({}, {get(_t,method) {
      if(!['find','indexes','countDocuments','aggregate'].includes(method)) return denied;
      return (...args)=>{if(method==='aggregate') assertReadPipeline(args[0]);return database.collection(name)[method](...args);};
    }});
    return denied;
  }});
}
function assertAtlasTestIdentity(uri,name,env=process.env) {
  const url=require('../../database/rehearsal-profile').parseURL(uri);
  if(url.protocol!=='mongodb+srv:' || !url.hostname.endsWith('.mongodb.net') || url.hostname!==env.ATLAS_TEST_EXPECTED_HOST) throw new Error('Atlas test host does not match the private allowlist');
  const database=decodeURIComponent(url.pathname.slice(1));
  const user=decodeURIComponent(url.username),authSource=url.searchParams.get('authSource')||'admin';
  if(!name || database!==name || name!==env.ATLAS_TEST_EXPECTED_DATABASE || user!==env.ATLAS_TEST_EXPECTED_USER || !user || !url.password || authSource!==(env.ATLAS_TEST_AUTH_SOURCE||'admin')) throw new Error('Explicit Atlas test database and account identity are required');
  for(const key of ['tls','ssl']) if(url.searchParams.get(key)==='false') throw new Error('Atlas TLS cannot be disabled');
  for(const key of ['tlsAllowInvalidCertificates','tlsAllowInvalidHostnames','tlsInsecure']) if(url.searchParams.get(key)==='true') throw new Error('Atlas certificate validation cannot be disabled');
  return {database,user,authSource};
}
async function openSource() {
  const policy=require('../../database/rehearsal-profile');
  if(process.env.REHEARSAL_PROFILE_FILE||process.env.SERVER_MIGRATION_PROFILE_FILE) require('../../database/environment').loadEnvironment();
  let expected;
  const server=require('../../database/server-migration-profile');
  if(server.active()) {
    const profile=server.assertEnvironment();
    await server.prepareConnections();
    expected={database:profile.config.source.database,user:profile.config.source.user,authSource:profile.config.source.authSource};
  }
  if(policy.active()) {
    policy.assertPurpose('migration');policy.assertConnectionApproval();
    expected=assertAtlasTestIdentity(process.env.MIGRATION_MONGO_URI,process.env.MIGRATION_MONGO_DATABASE);
  }
  // Validate any exception before opening a socket, even outside rehearsal mode.
  if(assertTestPrivilegeException()) {
    // VerifiedNeonClient checks the live destination identity, PG15+, TLS and
    // SCRAM-PLUS before a broader-privileged Atlas account may be opened.
    await require('../../database/pool').query('SELECT 1');
  }
  const uri = process.env.MIGRATION_MONGO_URI;
  const name = process.env.MIGRATION_MONGO_DATABASE;
  if (!uri || !name) throw new Error('MIGRATION_MONGO_URI and MIGRATION_MONGO_DATABASE are required; application credentials are never reused');
  const client = new MongoClient(uri, { maxPoolSize:2,serverSelectionTimeoutMS:5000,appName:'student-profile-read-only-migration',retryWrites:false,
    promoteValues:false,promoteLongs:false,...(server.active()?{directConnection:true,tlsAllowInvalidCertificates:false,tlsAllowInvalidHostnames:false,...server.mongoOptions()}:expected?{tls:true,tlsAllowInvalidCertificates:false,tlsAllowInvalidHostnames:false}:{}) });
  try {
    await client.connect();
    const database = client.db(name);
    const sourcePermission=assertReadOnly(await database.command({ connectionStatus:1,showPrivileges:true }),expected);
    const hello = await database.command({ hello:1 });
    // Hash endpoint and database identity, without storing credentials.
    const url = uri.replace(/\/\/[^/@]+@/,'//').split('?')[0];
    const identity = createHash('sha256').update(url + '\n' + name + '\n' + (hello.setName || 'standalone')).digest('hex');
    return { client:{close:()=>client.close()},database:readOnlyDatabase(database),identity,sourcePermission,topology:hello.msg === 'isdbgrid' ? 'sharded' : hello.setName ? 'replica-set' : 'standalone' };
  } catch (error) { await client.close(); throw error; }
}
module.exports = { openSource,assertReadOnly,assertAtlasTestIdentity,assertTestPrivilegeException,readOnlyDatabase };
