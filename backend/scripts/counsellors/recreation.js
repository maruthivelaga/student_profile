'use strict';
const db=require('../../database/pool'),{q}=require('../../database/catalog');
async function userReferences(){
  const rows=(await db.query(`SELECT n.nspname AS schema_name,c.relname AS table_name,a.attname AS column_name,
    cardinality(f.conkey)::int AS columns FROM pg_constraint f JOIN pg_class c ON c.oid=f.conrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=f.conkey[1]
    WHERE f.contype='f' AND f.confrelid='app.users'::regclass ORDER BY n.nspname,c.relname,a.attname`)).rows;
  if(rows.some(r=>r.schema_name!=='app'||r.columns!==1))throw Error('Account recreation has unsupported external or composite references');
  return rows;
}
async function inspectReferences(plan,refs){
  const ids=plan.users.filter(u=>u.replaceUserId).map(u=>u.replaceUserId),summary=[];
  for(const ref of refs){
    const count=Number((await db.query(`SELECT count(*) AS n FROM ${q(ref.schema_name)}.${q(ref.table_name)} WHERE ${q(ref.column_name)}=ANY($1::text[])`,[ids])).rows[0].n);
    summary.push({table:ref.table_name,column:ref.column_name,records:count});
    if(count&&!(ref.table_name==='counsellors'&&ref.column_name==='userId'))plan.issues.push({kind:'ACCOUNT_RECREATION_HAS_EXTERNAL_REFERENCES',table:ref.table_name,column:ref.column_name,records:count});
  }
  if(ids.length&&!(await db.query("SELECT has_table_privilege(current_user,'app.users','DELETE') AS permitted")).rows[0].permitted)plan.issues.push({kind:'ACCOUNT_RECREATION_REQUIRES_DELETE_PERMISSION'});
  plan.accountReferences=summary;plan.summary.blockers=plan.issues.length;
}
module.exports={userReferences,inspectReferences};
