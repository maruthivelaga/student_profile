'use strict';
const db=require('../../database/pool');
const policy=require('../../database/rehearsal-profile');
async function assertFreshDestination(query=db.query) {
  policy.assertPurpose('setup');
  const result=await query(`SELECT count(*)::int AS objects FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('app','migration') AND c.relkind IN ('r','p','v','m','S','f')`);
  if(Number(result.rows[0]?.objects)!==0) throw new Error('Destination contains application/migration objects; use another fresh test database or branch');
}
async function inspectDestination() {
  policy.assertConnectionApproval();
  const client=await db.getPool().connect();
  try {
    const counts=(await client.query(`SELECT n.nspname AS schema,c.relkind,count(*)::int AS count FROM pg_class c
      JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('app','migration') GROUP BY n.nspname,c.relkind ORDER BY 1,2`)).rows;
    const constraints=(await client.query(`SELECT n.nspname AS schema,c.contype,count(*)::int AS count,
      bool_and(c.convalidated) AS validated FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace
      WHERE n.nspname IN ('app','migration') GROUP BY n.nspname,c.contype ORDER BY 1,2`)).rows;
    const sequences=(await client.query(`SELECT count(*)::int AS sequences,
      count(*) FILTER(WHERE has_sequence_privilege(current_user,c.oid,'USAGE'))::int AS usable
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='app' AND c.relkind='S'`)).rows[0];
    const indexes=(await client.query(`SELECT n.nspname AS schema,t.relname AS table_name,i.relname AS index_name,x.indisunique,x.indisvalid,x.indisready
      FROM pg_index x JOIN pg_class t ON t.oid=x.indrelid JOIN pg_class i ON i.oid=x.indexrelid JOIN pg_namespace n ON n.oid=t.relnamespace
      WHERE n.nspname IN ('app','migration') ORDER BY 1,2,3`)).rows;
    const columns=(await client.query(`SELECT n.nspname AS schema,c.relname AS table_name,a.attname AS column_name,a.attnotnull AS not_null,
      format_type(a.atttypid,a.atttypmod) AS type FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname IN ('app','migration') AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,2,a.attnum`)).rows;
    const foreignKeys=(await client.query(`SELECT n.nspname AS schema,t.relname AS table_name,c.conname,c.condeferrable,c.condeferred,c.convalidated
      FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=c.connamespace
      WHERE n.nspname='app' AND c.contype='f'`)).rows;
    return {connection:client.neonEvidence,objects:counts,constraints,indexes,columns,foreignKeys,sequences,applicationWritesEnabled:!!process.env.APP_ALLOW_WRITES};
  } finally {client.release();}
}
module.exports={assertFreshDestination,inspectDestination};
