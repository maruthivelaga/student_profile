'use strict';
const fs=require('node:fs');
const path=require('node:path');
const profile=require('../../database/server-migration-profile');
const db=require('../../database/pool');
const {catalog,load}=require('../../database/catalog');
const {plain}=require('../../database/codec');
function fail(message){throw Object.assign(new Error(message),{code:'SERVER_MIGRATION_CHECK'});}
function requireConfirmations(config,{schema=false,recovery=false}={}) {
  const e=config.env;
  if(e.SERVER_MIGRATION_BACKUP_CONFIRMED!=='yes')fail('Confirm an independent MongoDB backup and its tested restore procedure first');
  if(e.SERVER_MIGRATION_CAPACITY_CONFIRMED!=='yes')fail('Confirm RAM, CPU, disk, inode and independent backup/export headroom first');
  if(recovery?e.SERVER_RECOVERY_WRITERS_FROZEN!=='yes':e.SERVER_MIGRATION_WRITERS_FROZEN!=='yes')fail('Confirm all relevant application and scheduled-job writers are blocked; MongoDB must stay running');
  if(schema&&e.SERVER_MIGRATION_ALLOW_SCHEMA_SETUP!=='yes')fail('Set SERVER_MIGRATION_ALLOW_SCHEMA_SETUP=yes only for additive setup in a fresh destination');
  const max=Number(e.SERVER_MIGRATION_MAX_DATABASE_BYTES);
  if(!Number.isSafeInteger(max)||max<=0)fail('Set a measured positive SERVER_MIGRATION_MAX_DATABASE_BYTES budget');
  return max;
}
async function checkSource(source) {
  load();
  const descriptors=await source.database.listCollections({}, {nameOnly:false}).toArray();
  if(!descriptors.length)fail('Source has no application collections; verify the database identity');
  for(const c of descriptors) {
    if(c.type!=='collection'||c.name.startsWith('system.')||!catalog.has(c.name))fail('Unmapped, special or system source collection requires explicit mapping review');
    if(c.options?.capped||c.options?.timeseries||c.options?.clusteredIndex)fail('Special MongoDB collection options require mapping review');
    for(const index of await source.database.collection(c.name).indexes()) {
      if(index.expireAfterSeconds!==undefined)fail('TTL source requires an independent frozen snapshot; do not reconfigure MongoDB');
      if(index.unique&&index.name!=='_id_') {
        const mapped=catalog.get(c.name).indexes.some(([keys,options])=>options.unique&&JSON.stringify(Object.keys(keys))===JSON.stringify(Object.keys(index.key)));
        if(!mapped||index.sparse||index.partialFilterExpression||index.collation)fail('Unmapped MongoDB unique-index semantics require review');
      }
    }
  }
  return descriptors.map(c=>c.name).sort();
}
async function inspect({sourceRequired=true,grantsRequired=false}={}) {
  const state=profile.assertEnvironment();let source,client;
  const report={mode:'server-local',sourceDatabase:state.config.source.database,targetDatabase:state.identity.database,applicationWritesEnabled:false,
    legacyCounsellorPreservationRequested:state.preserveLegacyCounsellorOrphans===true,
    legacyProfilePreservationRequested:state.preserveLegacyProfileOrphans===true,
    operatorConfirmations:{backup:state.config.env.SERVER_MIGRATION_BACKUP_CONFIRMED==='yes',capacity:state.config.env.SERVER_MIGRATION_CAPACITY_CONFIRMED==='yes',sourceWritersFrozen:state.config.env.SERVER_MIGRATION_WRITERS_FROZEN==='yes'}};
  try {
    if(sourceRequired) {
      source=await require('./source').openSource();
      report.source={identityFingerprint:source.identity,permission:source.sourcePermission,topology:source.topology,collections:await checkSource(source)};
      try {const s=await source.database.command({dbStats:1,scale:1});report.source.stats={dataSize:Number(plain(s.dataSize)),storageSize:Number(plain(s.storageSize)),indexSize:Number(plain(s.indexSize))};}
      catch {report.source.stats={unavailable:'Existing read-only account cannot inspect dbStats; verify source storage manually'};}
    }
    client=await db.getPool().connect();
    // inet::text can include /32 or /128; host(inet) extracts the address only.
    const row=(await client.query(`SELECT current_database() AS database,current_user AS username,current_setting('server_version_num')::int AS version,
      current_setting('listen_addresses') AS listen_addresses,host(inet_server_addr()) AS server_address,current_setting('port')::int AS server_port,
      has_database_privilege(current_user,current_database(),'CREATE') AS can_create,
      pg_database_size(current_database())::text AS database_bytes`)).rows[0];
    if(!row||row.database!==state.identity.database||row.username!==state.identity.user)fail('PostgreSQL authenticated database or role differs from the configured identity');
    if(row.version<150000)fail('PostgreSQL 15 or newer is required');
    if(state.postgresContainer)report.docker=await require('./docker-postgres').verifyEndpoint(state,row);
    else if(!['127.0.0.1','::1'].includes(row.server_address)||!row.listen_addresses.split(',').every(a=>['localhost','127.0.0.1','::1'].includes(a.trim())))fail('PostgreSQL must listen only on loopback addresses; for a loopback-published Docker database use --postgres-container NAME');
    if(state.config.env.SERVER_PG_SSL_MODE==='verify-full'&&(!client.connection?.stream?.encrypted||client.connection.stream.authorized!==true))fail('Configured PostgreSQL TLS was not verified');
    if(state.purpose==='setup'&&!row.can_create)fail('Setup role lacks CREATE permission on the dedicated destination database');
    report.postgres={version:row.version,identityVerified:true,loopbackOnly:true,tls:state.config.env.SERVER_PG_SSL_MODE,databaseBytes:Number(row.database_bytes),storageBudget:state.config.simple?'operator-confirmed; no manual database-size cap':'configured maximum'};
    const max=Number(state.config.env.SERVER_MIGRATION_MAX_DATABASE_BYTES);
    if(Number.isSafeInteger(max)&&max>0&&report.postgres.databaseBytes>max)fail('PostgreSQL database already exceeds the operator-configured storage budget');
    if(grantsRequired) {
      if(!(await client.query("SELECT to_regclass('migration.runs') IS NOT NULL AND to_regclass('app.users_documents') IS NOT NULL AS ready")).rows[0].ready)fail('Migration schema missing; run schema setup and apply reviewed grants first');
      const grant=(await client.query(`SELECT bool_and(has_schema_privilege(current_user,n.oid,'USAGE') AND has_table_privilege(current_user,c.oid,'SELECT')
        AND (c.relkind IN ('v','m') OR c.relname IN ('change_journal','approvals') OR has_table_privilege(current_user,c.oid,'INSERT'))
        AND (n.nspname<>'migration' OR c.relname NOT IN ('runs','checkpoints','failures') OR has_table_privilege(current_user,c.oid,'UPDATE'))) AS permitted
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('app','migration') AND c.relkind IN ('r','p','v','m')`)).rows[0];
      if(!grant.permitted)fail('Migration role lacks required schema/table grants; review the generated grants SQL');
      const invalid=Number((await client.query(`SELECT (
        (SELECT count(*) FROM pg_index i JOIN pg_class t ON t.oid=i.indrelid JOIN pg_namespace n ON n.oid=t.relnamespace
          WHERE n.nspname IN ('app','migration') AND (NOT i.indisvalid OR NOT i.indisready))+
        (SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace
          WHERE n.nspname IN ('app','migration') AND NOT c.convalidated))::int AS n`)).rows[0].n);
      if(invalid)fail('Destination has invalid indexes or unvalidated constraints');
      report.migrationGrants='VERIFIED';
    }
    report.status='PREFLIGHT_PASSED';return report;
  } finally {if(client)client.release();if(source)await source.client.close();}
}
async function assertFreshDestination() {
  const n=Number((await db.query(`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp_%'
      AND c.relkind IN ('r','p','v','m','S','f')`)).rows[0].n);
  if(n)fail('Destination is not empty; use a fresh dedicated database. Nothing will be dropped or cleared');
}
async function storageBudget() {
  const state=profile.assertEnvironment(),max=Number(state.config.env.SERVER_MIGRATION_MAX_DATABASE_BYTES);
  const bytes=Number((await db.query('SELECT pg_database_size(current_database())::text AS n')).rows[0].n);
  if(bytes>max)fail('PostgreSQL migration storage budget exceeded; keep checkpoints and add capacity before resuming');
  if(state.config.simple) {
    let parent=state.config.env.SERVER_MIGRATION_OUTPUT_DIR;
    while(!fs.existsSync(parent))parent=path.dirname(parent);
    const stat=fs.statfsSync(parent);
    if(stat.bavail*stat.bsize<64*1024*1024)fail('Migration report/export filesystem has less than 64 MiB free; add space before resuming');
  }
  return bytes;
}
function save(name,report) {
  const dir=profile.assertEnvironment().config.env.SERVER_MIGRATION_OUTPUT_DIR;
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const filename=path.join(dir,name+'-'+Date.now()+'-'+require('node:crypto').randomBytes(3).toString('hex')+'.json');
  fs.writeFileSync(filename,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  return filename;
}
module.exports={inspect,assertFreshDestination,requireConfirmations,storageBudget,save};
