'use strict';
const fs=require('node:fs');
const path=require('node:path');
const dotenv=require('dotenv');
let loaded;
function fail(message){throw Object.assign(new Error(message),{code:'SERVER_MIGRATION_POLICY'});}
function url(value){try{return new URL(value);}catch{fail('A database URL is missing or invalid; value suppressed');}}
function local(host){return ['127.0.0.1','[::1]'].includes(host);}
function required(value){return typeof value==='string'&&value.length>0&&!/REPLACE_|PLACEHOLDER/.test(value);}
function simpleDefaults(input) {
  const source=url(input.SERVER_MIGRATION_MONGO_URI),pg=url(input.SERVER_MIGRATION_DATABASE_URL);
  if(!source.port)source.port='27017';
  if(!pg.port)pg.port='5432';
  if(!source.searchParams.has('authSource'))source.searchParams.set('authSource',decodeURIComponent(source.pathname.slice(1)));
  if(!source.searchParams.has('directConnection'))source.searchParams.set('directConnection','true');
  for(const key of pg.searchParams.keys())if(!['sslmode','sslrootcert'].includes(key))fail('Unsupported PostgreSQL URL option');
  const ssl=pg.searchParams.get('sslmode')||'disable',ca=pg.searchParams.get('sslrootcert')||'';
  if(!['disable','verify-full'].includes(ssl)||ca&&ssl!=='verify-full')fail('Local PostgreSQL TLS must be disable or verify-full with an optional trusted sslrootcert');
  pg.search='';
  const id='local-'+require('node:crypto').createHash('sha256').update([source.host,source.pathname,pg.host,pg.pathname].join('\n')).digest('hex').slice(0,24);
  const state=path.join(require('node:os').homedir(),'.local','state','student-profile-migration',id);
  return {...input,SERVER_MIGRATION_MONGO_URI:source.toString(),SERVER_MIGRATION_DATABASE_URL:pg.toString(),
    SERVER_SETUP_DATABASE_URL:pg.toString(),SERVER_MIGRATION_SOURCE_DATABASE:input.SERVER_MIGRATION_SOURCE_DATABASE??decodeURIComponent(source.pathname.slice(1)),
    SERVER_MIGRATION_TARGET_DATABASE:input.SERVER_MIGRATION_TARGET_DATABASE??decodeURIComponent(pg.pathname.slice(1)),
    SERVER_PG_SSL_MODE:input.SERVER_PG_SSL_MODE??ssl,SERVER_PG_SSL_CA_FILE:input.SERVER_PG_SSL_CA_FILE??ca,
    SERVER_MIGRATION_RUN_ID:input.SERVER_MIGRATION_RUN_ID??id,SERVER_MIGRATION_OUTPUT_DIR:input.SERVER_MIGRATION_OUTPUT_DIR??path.join(state,'reports'),
    SERVER_RECOVERY_OUTPUT_DIR:input.SERVER_RECOVERY_OUTPUT_DIR??path.join(state,'recovery-'+Date.now()+'-'+require('node:crypto').randomBytes(3).toString('hex')),
    SERVER_MIGRATION_MAX_DATABASE_BYTES:input.SERVER_MIGRATION_MAX_DATABASE_BYTES??String(Number.MAX_SAFE_INTEGER)};
}
function validateConfig(input) {
  const simple=!input.SERVER_SETUP_DATABASE_URL;
  const env=simple?simpleDefaults(input):input;
  if(env.APP_ALLOW_WRITES)fail('APP_ALLOW_WRITES must be empty');
  if(Object.entries(env).some(([k,v])=>v&&/^(NEON_TEST_|ATLAS_TEST_|REHEARSAL_)/.test(k)))fail('Remove Neon/Atlas rehearsal configuration before using server-local migration');
  if(env.NODE_TLS_REJECT_UNAUTHORIZED==='0'||env.PGOPTIONS||env.PGREPLICATION)fail('Unsafe TLS or PostgreSQL startup overrides are forbidden');
  const source=url(env.SERVER_MIGRATION_MONGO_URI);
  if(source.protocol!=='mongodb:'||!local(source.hostname))fail('MongoDB source must use mongodb://127.0.0.1 or mongodb://[::1]; remote hosts and SRV are forbidden');
  const sourceName=decodeURIComponent(source.pathname.slice(1));
  if(!required(env.SERVER_MIGRATION_SOURCE_DATABASE)||sourceName!==env.SERVER_MIGRATION_SOURCE_DATABASE||['admin','local','config'].includes(sourceName))fail('Explicit application MongoDB identity must match the URI; system databases are forbidden');
  if(!required(source.username)||!required(source.password)||!required(source.searchParams.get('authSource'))||source.searchParams.get('directConnection')!=='true')fail('MongoDB requires existing read-only credentials, explicit authSource and directConnection=true');
  const mongoOptions=new Set(['authSource','directConnection','tls','ssl','tlsCAFile','tlsCertificateKeyFile','authMechanism','replicaSet','readPreference','retryWrites']);
  for(const key of source.searchParams.keys())if(!mongoOptions.has(key))fail('Unsupported MongoDB connection option; proxies and discovery overrides are forbidden');
  if(source.searchParams.has('authMechanism')&&!['SCRAM-SHA-256','SCRAM-SHA-1'].includes(source.searchParams.get('authMechanism')))fail('Only local SCRAM MongoDB authentication is supported');
  for(const key of ['tlsAllowInvalidCertificates','tlsAllowInvalidHostnames','tlsInsecure','retryWrites'])if(source.searchParams.get(key)==='true')fail('Unsafe MongoDB TLS or retry-write options are forbidden');
  const target={};
  for(const [purpose,key] of [['setup','SERVER_SETUP_DATABASE_URL'],['migration','SERVER_MIGRATION_DATABASE_URL']]) {
    const parsed=url(env[key]);
    if(!['postgres:','postgresql:'].includes(parsed.protocol)||!local(parsed.hostname))fail('PostgreSQL must use a numeric loopback endpoint; Neon and other remote hosts are forbidden');
    if([...parsed.searchParams].length)fail('Configure PostgreSQL TLS using SERVER_PG_SSL_MODE, not URL options');
    const name=decodeURIComponent(parsed.pathname.slice(1));
    if(!required(env.SERVER_MIGRATION_TARGET_DATABASE)||name!==env.SERVER_MIGRATION_TARGET_DATABASE||['postgres','template0','template1'].includes(name))fail('Explicit dedicated PostgreSQL database identity must match both role URLs');
    if(!required(parsed.username)||!required(parsed.password))fail('Fill the dedicated PostgreSQL role credentials privately');
    target[purpose]={host:parsed.hostname.replace(/^\[|\]$/g,''),port:Number(parsed.port||5432),database:name,user:decodeURIComponent(parsed.username),password:decodeURIComponent(parsed.password),url:env[key]};
  }
  if(target.setup.host!==target.migration.host||target.setup.port!==target.migration.port)fail('Setup and migration URLs must identify the same local PostgreSQL endpoint');
  if(!simple&&target.setup.user===target.migration.user)fail('Use separate setup and dedicated migration PostgreSQL roles');
  if(!['disable','verify-full'].includes(env.SERVER_PG_SSL_MODE))fail('Explicit SERVER_PG_SSL_MODE=disable (loopback only) or verify-full is required');
  for(const [key,min,max] of [['SERVER_MIGRATION_BATCH_SIZE',1,1000],['SERVER_RECOVERY_BATCH_SIZE',1,1000],['SERVER_PG_POOL_MAX',2,10],
    ['SERVER_PG_CONNECTION_TIMEOUT_MS',100,120000],['SERVER_PG_STATEMENT_TIMEOUT_MS',100,600000],['SERVER_PG_QUERY_TIMEOUT_MS',100,600000]]) {
    if(env[key]&&(!Number.isInteger(Number(env[key]))||Number(env[key])<min||Number(env[key])>max))fail('Invalid numeric server setting: '+key);
  }
  if(!required(env.SERVER_MIGRATION_RUN_ID)||!/^[a-zA-Z0-9_-]{1,80}$/.test(env.SERVER_MIGRATION_RUN_ID))fail('Set an explicit unique SERVER_MIGRATION_RUN_ID; retain it when resuming');
  const root=fs.realpathSync(path.join(__dirname,'../..'));
  const directories=[env.SERVER_MIGRATION_OUTPUT_DIR,env.SERVER_RECOVERY_OUTPUT_DIR];
  for(const dir of directories) {
    if(!required(dir)||!path.isAbsolute(dir))fail('Report and recovery directories must be explicit absolute paths');
    let parent=path.resolve(dir),tail=[];
    while(!fs.existsSync(parent)){tail.unshift(path.basename(parent));const next=path.dirname(parent);if(next===parent)fail('Output directory has no accessible parent');parent=next;}
    const resolved=path.resolve(fs.realpathSync(parent),...tail),relative=path.relative(root,resolved);
    if(relative===''||(!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative)))fail('Report and recovery directories must be outside the repository/application data');
  }
  const [out,recovery]=directories.map(d=>path.resolve(d));
  if(out===recovery||out.startsWith(recovery+path.sep)||recovery.startsWith(out+path.sep))fail('Reports and recovery exports must use separate directories');
  return {simple,source:{uri:env.SERVER_MIGRATION_MONGO_URI,database:sourceName,user:decodeURIComponent(source.username),authSource:source.searchParams.get('authSource')},target,env};
}
function active(){return process.env.SERVER_MIGRATION_MODE==='server-local';}
function assertEnvironment() {
  if(!loaded||!process.env.SERVER_MIGRATION_PROFILE_FILE)fail('Use the explicit server migration entry point');
  if(process.env.APP_ALLOW_WRITES||process.env.DATABASE_URL!==loaded.identity.url||process.env.MIGRATION_MONGO_URI!==loaded.config.source.uri||
    process.env.MIGRATION_MONGO_DATABASE!==loaded.config.source.database||process.env.REHEARSAL_PROFILE_FILE||process.env.REHEARSAL_MODE||process.env.NEON_TEST_ALLOW_NON_READONLY_SOURCE==='yes')fail('Server migration identity or safety settings changed within this process');
  return loaded;
}
function loadProfile(filename=process.env.SERVER_MIGRATION_PROFILE_FILE,purpose=process.env.SERVER_MIGRATION_PURPOSE||'migration') {
  if(loaded){if(filename!==loaded.filename||purpose!==loaded.purpose)fail('Use a new process to change server profiles or role purposes');assertEnvironment();return loaded;}
  if(!filename||!path.isAbsolute(filename)||!['setup','migration','recovery'].includes(purpose))fail('Explicit absolute server environment file and valid purpose required');
  if(process.env.APP_ALLOW_WRITES||process.env.REHEARSAL_PROFILE_FILE||process.env.REHEARSAL_MODE||process.env.NEON_TEST_ALLOW_NON_READONLY_SOURCE==='yes')fail('Clear inherited application-write or test-rehearsal flags before server migration');
  if(process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0'||process.env.PGOPTIONS||process.env.PGREPLICATION)fail('Clear unsafe inherited TLS or PostgreSQL startup overrides');
  const resolved=fs.realpathSync(filename);
  if(process.platform!=='win32'&&(fs.statSync(resolved).mode&0o077))fail('Private server environment file must have permissions 0600');
  const config=validateConfig(dotenv.parse(fs.readFileSync(resolved))),env=config.env,identity=config.target[purpose==='setup'?'setup':'migration'];
  for(const key of Object.keys(process.env))if(/^(REHEARSAL_|NEON_TEST_|ATLAS_TEST_)/.test(key))delete process.env[key];
  Object.assign(process.env,{
    SERVER_MIGRATION_PROFILE_FILE:filename,SERVER_MIGRATION_PURPOSE:purpose,SERVER_MIGRATION_MODE:'server-local',
    DATABASE_URL:identity.url,DATABASE_DRIVER:'postgres',APP_ALLOW_WRITES:'',AUTO_SEED:'false',AUTO_WARMUP_SCORES:'false',REDIS_DISABLED:'true',
    MONGO_URI:'mongodb://127.0.0.1:1/migration-disabled',MIGRATION_MONGO_URI:config.source.uri,MIGRATION_MONGO_DATABASE:config.source.database,
    MIGRATION_RUN_ID:env.SERVER_MIGRATION_RUN_ID,MIGRATION_OUTPUT_DIR:env.SERVER_MIGRATION_OUTPUT_DIR,RECOVERY_OUTPUT_DIR:env.SERVER_RECOVERY_OUTPUT_DIR,
    MIGRATION_BATCH_SIZE:env.SERVER_MIGRATION_BATCH_SIZE||'100',RECOVERY_BATCH_SIZE:env.SERVER_RECOVERY_BATCH_SIZE||'100',
    PG_POOL_MAX:env.SERVER_PG_POOL_MAX||'3',PG_CONNECTION_TIMEOUT_MS:env.SERVER_PG_CONNECTION_TIMEOUT_MS||'10000',
    PG_STATEMENT_TIMEOUT_MS:env.SERVER_PG_STATEMENT_TIMEOUT_MS||'30000',PG_QUERY_TIMEOUT_MS:env.SERVER_PG_QUERY_TIMEOUT_MS||'35000',
    MIGRATION_WRITES_FROZEN:env.SERVER_MIGRATION_WRITERS_FROZEN==='yes'?'I_CONFIRM_ALL_WRITERS_ARE_BLOCKED':'',
    RECOVERY_WRITES_FROZEN:env.SERVER_RECOVERY_WRITERS_FROZEN==='yes'?'I_CONFIRM_POSTGRES_WRITERS_ARE_BLOCKED':'',
    MIGRATION_ALLOW_SCHEMA_SETUP:env.SERVER_MIGRATION_ALLOW_SCHEMA_SETUP==='yes'?'yes':'',MIGRATION_APPROVE:'',
  });
  loaded={filename,purpose,config,identity};return loaded;
}
function postgresConfig() {
  const {config,identity}=assertEnvironment();const env=config.env;
  const ssl=env.SERVER_PG_SSL_MODE==='verify-full'?{rejectUnauthorized:true,minVersion:'TLSv1.2',...(env.SERVER_PG_SSL_CA_FILE?{ca:fs.readFileSync(env.SERVER_PG_SSL_CA_FILE,'utf8')}:{})}:false;
  return {host:identity.host,port:identity.port,database:identity.database,user:identity.user,password:identity.password,ssl};
}
module.exports={validateConfig,loadProfile,active,assertEnvironment,postgresConfig};
