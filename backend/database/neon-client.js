'use strict';
const {Client}=require('pg');
const policy=require('./rehearsal-profile');
function policyError(message) { return Object.assign(new Error(message),{code:'NEON_VERIFICATION'}); }
function verifyTLS(client) {
  const stream=client.connection?.stream;
  if(!stream?.encrypted || stream.authorized!==true || stream.authorizationError || client.connectionParameters.ssl?.rejectUnauthorized!==true) throw policyError('Verified TLS is required');
  const protocol=stream.getProtocol?.();
  if(!['TLSv1.2','TLSv1.3'].includes(protocol)) throw policyError('TLS 1.2 or newer is required');
  if(client._neonAuthMechanism!=='SCRAM-SHA-256-PLUS' || !client._neonAuthenticationVerified) throw policyError('Verified SCRAM channel binding is required');
  return protocol;
}
async function verifyConnected(client,env=process.env) {
  const identity=policy.validateProfile(env);
  const protocol=verifyTLS(client);
  const row=(await client.query(`SELECT current_setting('server_version_num')::int AS version,
    current_database() AS database,current_user AS username,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls
    FROM pg_roles WHERE rolname=current_user`)).rows[0];
  if(!row || Number(row.version)<150000) throw policyError('PostgreSQL 15 or newer is required');
  if(row.database!==identity.database || row.username!==identity.user) throw policyError('Server database or role identity differs from the test profile');
  if(identity.purpose==='smoke') {
    if(['rolsuper','rolcreatedb','rolcreaterole','rolreplication','rolbypassrls'].some(k=>row[k])) throw policyError('Smoke role has administrative privileges');
    const privilege=(await client.query(`SELECT has_database_privilege(current_user,current_database(),'CREATE') OR EXISTS(
      SELECT 1 FROM pg_namespace n WHERE n.nspname IN ('app','migration','public') AND has_schema_privilege(current_user,n.oid,'CREATE')) OR EXISTS(
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname IN ('app','migration') AND c.relkind IN ('r','p','v','m','f') AND
      (has_table_privilege(current_user,c.oid,'INSERT') OR has_table_privilege(current_user,c.oid,'UPDATE') OR
       has_table_privilege(current_user,c.oid,'DELETE') OR has_table_privilege(current_user,c.oid,'TRUNCATE'))) OR EXISTS(
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('app','migration') AND c.relkind='S'
      AND (has_sequence_privilege(current_user,c.oid,'USAGE') OR has_sequence_privilege(current_user,c.oid,'UPDATE'))) AS writable`)).rows[0];
    if(privilege?.writable) throw policyError('Smoke role must be SELECT-only and cannot own writable application objects');
    await client.query('SET default_transaction_read_only=on');
  }
  client.neonEvidence={postgresVersionNum:Number(row.version),tlsProtocol:protocol,channelBinding:'SCRAM-SHA-256-PLUS',
    purpose:identity.purpose,identityFingerprint:identity.fingerprint};
  return client.neonEvidence;
}
// pg's documented flag enables PLUS when offered; these overrides also reject fallback.
// Driver-internal hooks are guarded by dedicated offline tests and pinned by the lockfile.
class VerifiedNeonClient extends Client {
  _rejectAuthentication() { this.connection.emit('error',policyError('Server did not offer verified SCRAM channel binding')); }
  _handleAuthCleartextPassword() { this._rejectAuthentication(); }
  _handleAuthMD5Password() { this._rejectAuthentication(); }
  _handleAuthSASL(message) {
    if(!message.mechanisms?.includes('SCRAM-SHA-256-PLUS') || !this.connection.stream?.encrypted || this.connection.stream.authorized!==true) return this._rejectAuthentication();
    this._neonAuthMechanism='SCRAM-SHA-256-PLUS';
    super._handleAuthSASL({...message,mechanisms:['SCRAM-SHA-256-PLUS']});
  }
  _handleAuthSASLFinal(message) {
    super._handleAuthSASLFinal(message);
    this._neonAuthenticationVerified=this.saslSession===null && this._neonAuthMechanism==='SCRAM-SHA-256-PLUS';
  }
  connect(callback) {
    try { policy.assertConnectionApproval(); } catch(error) {
      if(callback) { queueMicrotask(()=>callback(error));return; }
      return Promise.reject(error);
    }
    if(!callback) return new Promise((resolve,reject)=>this.connect(error=>error?reject(error):resolve()));
    return super.connect(error=>{
      if(error) return callback(error);
      verifyConnected(this).then(()=>callback(null)).catch(failure=>{this.end().catch(()=>{});callback(failure);});
    });
  }
}
module.exports={VerifiedNeonClient,verifyTLS,verifyConnected};
