'use strict';
const { AsyncLocalStorage } = require('node:async_hooks');
const { postgresConfig } = require('./config');
const context = new AsyncLocalStorage();
const fenceContext = new AsyncLocalStorage();
let pool;
let syntheticEngine=false;
let syntheticWrites=false;

function getPool() {
  if (!pool) {
    if(process.env.REHEARSAL_PROFILE_FILE) require('./environment').loadEnvironment();
    if(require('./rehearsal-profile').active()) require('./rehearsal-profile').assertConnectionApproval();
    const { Pool } = require('pg');
    pool = new Pool(postgresConfig());
    // Never include connection strings, server detail or query parameters in logs.
    pool.on('error', () => console.error('PostgreSQL idle connection error'));
  }
  return pool;
}
// Standalone queries queue here rather than in the pool, whose connection timeout would fail
// the tail of a large parallel batch. One connection stays free for transactions.
let standalone=0;
const waiting=[];
async function inTurn(run) {
  const limit=Math.max(1,(getPool().options?.max || 5)-1);
  while(standalone>=limit) await new Promise(resolve=>waiting.push(resolve));
  standalone++;
  try { return await run(); }
  finally { standalone--; waiting.shift()?.(); }
}
async function query(sql, values = []) {
  const fence=fenceContext.getStore();
  if(fence && !context.getStore()) return transaction(()=>query(sql,values));
  try {
    fence?.assertAlive();
    const state=context.getStore();
    if(state && !state.active) throw Object.assign(new Error('Transaction scope has ended'),{code:'TRANSACTION_CLOSED'});
    if(state) return await state.client.query(sql, values);
    return await inTurn(()=>getPool().query(sql, values));
  }
  catch (cause) {
    const error = new Error(cause.code === '23505' ? 'A record with this unique identifier already exists.' : 'Database operation failed.');
    error.code = cause.code;
    throw error;
  }
}
async function transaction(fn) {
  const fence=fenceContext.getStore();
  fence?.assertAlive();
  if (context.getStore()) {
    if(!context.getStore().active) throw new Error('Transaction scope has ended');
    return fn();
  }
  const client = await getPool().connect();
  let broken=false,commitAttempted=false,committed=false,began=false,untrack;
  const state = { client, afterCommit:[],active:true };
  try {
    untrack=fence?.track(client);
    const smoke=require('./rehearsal-profile').active() && process.env.REHEARSAL_PURPOSE==='smoke';
    await client.query(smoke?'BEGIN READ ONLY':'BEGIN');
    began=true;
    if(fence) {
      await client.query('SELECT pg_advisory_xact_lock($1)',[fence.transactionLockKey]);
      await fence.check();
    }
    if(require('./rehearsal-profile').active()) await client.query("SELECT set_config('statement_timeout',$1,true)",[String(require('./config').integer('PG_STATEMENT_TIMEOUT_MS',30000,100,600000))]);
    const result = await context.run(state, fn);
    if(fence) await fence.check();
    commitAttempted=true;
    await client.query('COMMIT');
    committed=true;
    fence?.assertAlive();
    for (const task of state.afterCommit) context.run(undefined, () => fenceContext.run(undefined,()=>Promise.resolve().then(task).catch(() => console.error('Post-commit background task failed'))));
    return result;
  } catch (error) {
    if(began) {try { await client.query('ROLLBACK'); } catch { broken=true; }}
    else broken=true;
    if(commitAttempted && !committed && !/^(23|25|40|42)/.test(String(error.code))) {
      broken=true;
      throw Object.assign(new Error('Commit outcome is uncertain; no automatic replay. Resume from durable checkpoints.'),{code:'COMMIT_OUTCOME_UNKNOWN'});
    }
    if(fence?.lost) broken=true;
    throw error;
  } finally { state.active=false;untrack?.();client.release(broken?true:undefined); }
}
// Opens connections ahead of the first page load, which would otherwise wait for them.
async function warm() {
  const count = Math.max(1,(getPool().options?.max || 5)-1);
  await Promise.all(Array.from({ length: count }, () => query('SELECT 1')));
}
async function close() { if (pool) { await pool.end(); pool = undefined; } syntheticEngine=false;syntheticWrites=false; }
function useTestPool(value,{engine}={}) {
  if (process.env.NODE_ENV !== 'test') throw new Error('Test database injection is disabled');
  if(engine && !(engine instanceof require('@electric-sql/pglite').PGlite)) throw new Error('Synthetic write tests require an actual local PGlite engine');
  pool = value;
  syntheticEngine=!!engine;syntheticWrites=!!engine;
}
function setSyntheticWrites(value) {
  if(process.env.NODE_ENV!=='test' || !syntheticEngine) throw new Error('No local PGlite test engine is active');
  syntheticWrites=!!value;
}
function afterCommit(task) {
  const state = context.getStore();
  if (state) state.afterCommit.push(task);
  else context.run(undefined, () => Promise.resolve().then(task).catch(() => console.error('Background task failed')));
}
module.exports = { getPool, warm, query, transaction, close, useTestPool, afterCommit };
module.exports.withFence=(fence,fn)=>fenceContext.run(fence,fn);
module.exports.setSyntheticWrites=setSyntheticWrites;
module.exports.syntheticWritesEnabled=()=>process.env.NODE_ENV==='test' && syntheticEngine && syntheticWrites;
