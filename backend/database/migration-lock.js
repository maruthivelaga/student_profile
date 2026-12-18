'use strict';
const SESSION_KEY=728192;
const TRANSACTION_KEY=728193;
class MigrationFence {
  constructor(client,{timeoutMs=require('./config').integer('PG_LOCK_HEARTBEAT_TIMEOUT_MS',5000,100,120000)}={}) {
    this.client=client;this.lost=false;this.active=true;this.workers=new Set();this.transactionLockKey=TRANSACTION_KEY;
    this.onLoss=()=>this.lose();
    this.timeoutMs=timeoutMs;
    client.on('error',this.onLoss);client.on('end',this.onLoss);
  }
  assertAlive() { if(this.lost || !this.active) throw Object.assign(new Error('Migration lock session lost; operation aborted'),{code:'MIGRATION_LOCK_LOST'}); }
  lose() {
    if(this.lost) return;
    this.lost=true;
    for(const worker of this.workers) worker.connection?.stream?.destroy();
    this.client.connection?.stream?.destroy();
  }
  track(client) { this.assertAlive();this.workers.add(client);return ()=>this.workers.delete(client); }
  async check() {
    this.assertAlive();
    if(!this.checking) this.checking=(async()=>{
      let deadline;
      try {
        const result=await Promise.race([this.client.query(`SELECT EXISTS(SELECT 1 FROM pg_locks WHERE locktype='advisory'
          AND pid=pg_backend_pid() AND classid=0 AND objid=$1 AND objsubid=1 AND granted) AS held`,[SESSION_KEY]),
          new Promise((_,reject)=>{deadline=setTimeout(()=>reject(new Error('Advisory heartbeat timed out')),this.timeoutMs);})]);
        if(!result.rows[0]?.held) this.lose();
      } catch { this.lose(); } finally {clearTimeout(deadline);}
      this.assertAlive();
    })().finally(()=>{this.checking=null;});
    return this.checking;
  }
  dispose() { this.active=false;this.client.removeListener('error',this.onLoss);this.client.removeListener('end',this.onLoss); }
}
async function withMigrationLock(fn,pool=require('./pool').getPool()) {
  const client=await pool.connect();
  const fence=new MigrationFence(client);
  let acquired=false;
  try {
    acquired=!!(await client.query('SELECT pg_try_advisory_lock($1) AS acquired',[SESSION_KEY])).rows[0]?.acquired;
    if(!acquired) throw new Error('Another migration holds the destination lock');
    // Drain an old runner's in-flight data transaction before a resumed runner starts.
    // This also handles an uncertain COMMIT after the old session lock was lost.
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)',[TRANSACTION_KEY]);
    await client.query('COMMIT');
    await fence.check();
    const interval=setInterval(()=>fence.check().catch(()=>{}),1000);interval.unref();
    try { return await require('./pool').withFence(fence,()=>fn(fence)); }
    finally { clearInterval(interval); }
  } finally {
    if(acquired && !fence.lost) {
      try { await client.query('SELECT pg_advisory_unlock($1)',[SESSION_KEY]); } catch { fence.lose(); }
    }
    const broken=fence.lost;fence.dispose();client.release(broken?true:undefined);
  }
}
module.exports={MigrationFence,withMigrationLock,SESSION_KEY,TRANSACTION_KEY};
