'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const dotenv = require('dotenv');
let loaded;
let loadedFile;
const MODE = 'neon-test';
const PURPOSES = new Set(['setup','migration','smoke','recovery']);
function fail(message) { throw Object.assign(new Error(message), { code:'REHEARSAL_POLICY' }); }
function parseURL(value) {
  try { return new URL(value); } catch { fail('Invalid private database URL; value suppressed'); }
}
function validateProfile(env) {
  const pinned=require('./pinned-test-targets').assertPinnedTestTargets(env);
  if(pinned) require('../scripts/migration/source').assertAtlasTestIdentity(env.MIGRATION_MONGO_URI,env.MIGRATION_MONGO_DATABASE,env);
  if (env.REHEARSAL_MODE !== MODE || env.REHEARSAL_ATTEST_ISOLATED_TEST !== 'yes') fail('An explicitly attested isolated test profile is required');
  if (!PURPOSES.has(env.REHEARSAL_PURPOSE)) fail('Invalid rehearsal purpose');
  if (env.APP_ALLOW_WRITES) fail('Application writes must remain disabled in rehearsal');
  if(env.NODE_TLS_REJECT_UNAUTHORIZED==='0' || env.PGOPTIONS || env.PGREPLICATION) fail('Unsafe inherited TLS/startup overrides are not permitted');
  if(env.REHEARSAL_PURPOSE==='smoke' && (!env.JWT_SECRET || !env.JWT_REFRESH_SECRET)) fail('Smoke tests require separate private test-only JWT secrets');
  const roleKeys=['NEON_SETUP_ROLE','NEON_MIGRATION_ROLE','NEON_RUNTIME_ROLE'];
  const roles=roleKeys.map(k=>env[k]);
  const sharedTestOwner=env.REHEARSAL_ALLOW_SHARED_TEST_OWNER==='yes' && env.REHEARSAL_PURPOSE!=='smoke';
  if (sharedTestOwner) {
    if(roles.slice(0,2).some(r=>!r || /REPLACE|PLACEHOLDER/.test(r))) fail('Explicit setup and migration roles are required');
  } else if (roles.some(r=>!r || /REPLACE|PLACEHOLDER/.test(r)) || new Set(roles).size!==3) fail('Three distinct explicit setup, migration and runtime roles are required');
  const url=parseURL(env.DATABASE_URL);
  if (!['postgres:','postgresql:'].includes(url.protocol)) fail('PostgreSQL URL required');
  if (!/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.tech$/.test(url.hostname) || url.hostname!==env.NEON_EXPECTED_HOST) fail('Neon host does not match the private test allowlist');
  if (url.hostname.split('.')[0].endsWith('-pooler')) fail('Use the direct Neon endpoint for rehearsal operations');
  let database,user;
  try { database=decodeURIComponent(url.pathname.slice(1));user=decodeURIComponent(url.username); } catch { fail('Invalid URL encoding; value suppressed'); }
  if (!database || database!==env.NEON_EXPECTED_DATABASE) fail('Neon database does not match the private test allowlist');
  const expectedRole=env.REHEARSAL_PURPOSE==='setup'?roles[0]:env.REHEARSAL_PURPOSE==='smoke'?roles[2]:roles[1];
  if (user!==expectedRole || !url.password) fail('Private role credentials do not match this profile purpose');
  if (url.port && url.port!=='5432') fail('Unexpected Neon port');
  if (!['require','verify-full'].includes(url.searchParams.get('sslmode')) || url.searchParams.get('channel_binding')!=='require') fail('Explicit verified TLS and required channel binding are mandatory');
  for (const key of url.searchParams.keys()) if (!['sslmode','channel_binding'].includes(key)) fail('Unsupported URL option in private test profile');
  return { host:url.hostname,database,user,password:decodeURIComponent(url.password),purpose:env.REHEARSAL_PURPOSE,
    fingerprint:createHash('sha256').update([url.hostname,database,user,env.REHEARSAL_PURPOSE].join('\n')).digest('hex') };
}
function loadProfile(filename=process.env.REHEARSAL_PROFILE_FILE) {
  if (loaded) {
    if(filename!==loadedFile) fail('Use a new process when changing private profiles');
    return loaded;
  }
  if (!filename || !path.isAbsolute(filename)) fail('Use an absolute REHEARSAL_PROFILE_FILE outside the repository');
  const root=fs.realpathSync(path.join(__dirname,'../..'));
  const resolved=fs.realpathSync(filename);
  const relative=path.relative(root,resolved);
  if (!relative.startsWith('..'+path.sep) && !path.isAbsolute(relative)) fail('Private profiles must be outside the repository');
  const env=dotenv.parse(fs.readFileSync(resolved));
  if(process.platform!=='win32' && (fs.statSync(resolved).mode&0o077)) fail('Private profile permissions must be 0600');
  // Connection approval belongs to the invoking shell, never to a persisted profile.
  if ('REHEARSAL_CONNECT_APPROVED' in env || 'REHEARSAL_EXECUTE_APPROVED' in env) fail('Do not persist connection or copy approval in profile files');
  if (process.env.APP_ALLOW_WRITES) fail('Clear inherited application-write enablement before loading a test profile');
  const identity=validateProfile(env);
  if(identity.purpose==='migration') require('../scripts/migration/source').assertAtlasTestIdentity(env.MIGRATION_MONGO_URI,env.MIGRATION_MONGO_DATABASE,env);
  require('../scripts/migration/source').assertTestPrivilegeException(env);
  const controls=['MIGRATION_ALLOW_SCHEMA_SETUP','MIGRATION_APPROVE','MIGRATION_WRITES_FROZEN','RECOVERY_WRITES_FROZEN'];
  const overrides=Object.fromEntries(controls.filter(key=>process.env[key]!==undefined).map(key=>[key,process.env[key]]));
  for (const key of ['DATABASE_URL','MIGRATION_MONGO_URI','MIGRATION_MONGO_DATABASE','PG_APPROVED_RUN_ID','JWT_SECRET','JWT_REFRESH_SECRET',
    'ATLAS_TEST_EXPECTED_HOST','ATLAS_TEST_EXPECTED_DATABASE','ATLAS_TEST_EXPECTED_USER','ATLAS_TEST_AUTH_SOURCE',
    'PGOPTIONS','PGREPLICATION','RECOVERY_OUTPUT_DIR','NEON_TEST_ALLOW_NON_READONLY_SOURCE','NEON_TEST_PINNED_TARGETS_ONLY',
    'NEON_TEST_PRODUCTION_ATLAS_HOSTS','NEON_TEST_PRODUCTION_ATLAS_DATABASES',
    'NEON_TEST_PRODUCTION_NEON_HOSTS','NEON_TEST_PRODUCTION_NEON_DATABASES',...controls]) delete process.env[key];
  Object.assign(process.env,env,overrides,{APP_ALLOW_WRITES:'',DATABASE_DRIVER:'postgres',AUTO_SEED:'false',AUTO_WARMUP_SCORES:'false',REDIS_DISABLED:'true',
    MONGO_URI:'mongodb://127.0.0.1:1/rehearsal-disabled'});
  loaded=identity;
  loadedFile=filename;
  return identity;
}
function active() { return process.env.REHEARSAL_MODE===MODE; }
function assertConnectionApproval() {
  if(!process.env.REHEARSAL_PROFILE_FILE) fail('An explicit private profile file is required before connecting');
  loadProfile();
  if(validateProfile(process.env).fingerprint!==loaded.fingerprint) fail('Private profile identity changed within this process');
  if (process.env.REHEARSAL_CONNECT_APPROVED!=='I_APPROVE_TEST_DATABASE_CONNECTIONS') fail('Test database connection approval is absent; no connection opened');
}
function assertPurpose(...purposes) {
  const identity=validateProfile(process.env);
  if (!purposes.includes(identity.purpose)) fail('This private profile cannot perform the requested operation');
  return identity;
}
module.exports={MODE,active,loadProfile,validateProfile,assertConnectionApproval,assertPurpose,parseURL};
