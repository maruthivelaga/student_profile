'use strict';

function integer(name, fallback, min, max) {
  const value = process.env[name] === undefined ? fallback : Number(process.env[name]);
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Invalid ${name}`);
  return value;
}

function postgresConfig() {
  if(require('./server-migration-profile').active()) {
    return {...require('./server-migration-profile').postgresConfig(),
      max:integer('PG_POOL_MAX',3,2,10),connectionTimeoutMillis:integer('PG_CONNECTION_TIMEOUT_MS',10000,100,120000),
      idleTimeoutMillis:30000,statement_timeout:integer('PG_STATEMENT_TIMEOUT_MS',30000,100,600000),
      query_timeout:integer('PG_QUERY_TIMEOUT_MS',35000,100,600000),keepAlive:true,keepAliveInitialDelayMillis:10000,application_name:'student_profile_server_migration'};
  }
  if(process.env.REHEARSAL_PROFILE_FILE) require('./environment').loadEnvironment();
  if(require('./rehearsal-profile').active()) {
    const identity=require('./rehearsal-profile').validateProfile(process.env);
    return {host:identity.host,port:5432,database:identity.database,user:identity.user,password:identity.password,
      ssl:{rejectUnauthorized:true,minVersion:'TLSv1.2',servername:identity.host},enableChannelBinding:true,
      Client:require('./neon-client').VerifiedNeonClient,
      max:integer('PG_POOL_MAX',3,2,10),connectionTimeoutMillis:integer('PG_CONNECTION_TIMEOUT_MS',30000,100,120000),
      idleTimeoutMillis:integer('PG_IDLE_TIMEOUT_MS',30000,100,300000),
      query_timeout:integer('PG_QUERY_TIMEOUT_MS',35000,100,600000),keepAlive:true,keepAliveInitialDelayMillis:10000,
      statement_timeout:integer('PG_STATEMENT_TIMEOUT_MS',30000,100,600000),application_name:'student_profile_neon_rehearsal'};
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required; no production connection defaults are provided');
  const url = require('./rehearsal-profile').parseURL(process.env.DATABASE_URL);
  if(url.hostname.endsWith('.neon.tech')) throw new Error('Neon rehearsal requires a separate explicit private test profile');
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('DATABASE_URL must use PostgreSQL');
  return {
    connectionString: process.env.DATABASE_URL,
    max: integer('PG_POOL_MAX', 10, 1, 30),
    connectionTimeoutMillis: integer('PG_CONNECTION_TIMEOUT_MS',5000,100,120000),
    idleTimeoutMillis: integer('PG_IDLE_TIMEOUT_MS', 240000, 100, 300000),
    keepAlive: true,
    statement_timeout: integer('PG_STATEMENT_TIMEOUT_MS', 30000, 100, 600000),
    application_name: 'student_profile',
  };
}

module.exports = { integer, postgresConfig };
