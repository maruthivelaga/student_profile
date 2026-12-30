'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const dotenv = require('dotenv');
const credentials = {
  admin: { email: 'admin@demo.test', password: 'DemoAdmin123!' },
  student: { email: 'demo001@gmail.com', password: 'DemoStudent123!' },
  counsellor: { empCode: 'DEMO01', password: 'DemoCounsellor123!' },
};
const KIND = 'student-profile-neon-demo-v1';

function readTarget(filename = path.resolve(__dirname, '../.env')) {
  const values = dotenv.parse(fs.readFileSync(filename));
  const raw = values.DATABASE_URL || values.SERVER_MIGRATION_DATABASE_URL;
  let url;
  try { url = new URL(raw); } catch { throw Error('Add your Neon URL as DATABASE_URL in backend/.env.'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !/^ep-[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) || !url.username || !url.password) {
    throw Error('A complete Neon development/test PostgreSQL URL is required.');
  }
  if (url.port && url.port !== '5432') throw Error('The Neon URL must use port 5432.');
  url.hostname = url.hostname.replace(/-pooler(?=\.)/, '');
  url.search = '';
  url.searchParams.set('sslmode', 'verify-full');
  url.searchParams.set('channel_binding', 'require');
  return { url, host: url.hostname, user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)) };
}

async function createDatabase(target, database) {
  if (!/^student_profile_demo_[a-f0-9]{16}$/.test(database)) throw Error('Invalid demo database name.');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'student-neon-demo-setup-'));
  const filename = path.join(folder, 'setup.env');
  const profile = { NODE_ENV: 'test', REHEARSAL_MODE: 'neon-test', REHEARSAL_PURPOSE: 'setup',
    REHEARSAL_ATTEST_ISOLATED_TEST: 'yes', REHEARSAL_ALLOW_SHARED_TEST_OWNER: 'yes', APP_ALLOW_WRITES: '',
    DATABASE_URL: target.url.toString(), NEON_EXPECTED_HOST: target.host, NEON_EXPECTED_DATABASE: target.database,
    NEON_SETUP_ROLE: target.user, NEON_MIGRATION_ROLE: target.user };
  fs.writeFileSync(filename, Object.entries(profile).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join('\n'), { mode: 0o600 });
  Object.assign(process.env, { SERVER_MIGRATION_PROFILE_FILE: '', SERVER_MIGRATION_MODE: '', APP_ALLOW_WRITES: '',
    REHEARSAL_PROFILE_FILE: filename, REHEARSAL_CONNECT_APPROVED: 'I_APPROVE_TEST_DATABASE_CONNECTIONS' });
  let client;
  try {
    require('../database/environment').loadEnvironment();
    client = new (require('../database/neon-client').VerifiedNeonClient)(require('../database/config').postgresConfig());
    await client.connect();
    const exists = (await client.query('SELECT 1 FROM pg_database WHERE datname=$1', [database])).rows.length;
    if (!exists) {
      await client.query(`CREATE DATABASE "${database}"`);
      console.log('Created the separate Neon demo database.');
    }
  } finally {
    if (client) await client.end().catch(() => {});
    fs.unlinkSync(filename);
    fs.rmdirSync(folder);
    Object.assign(process.env, { REHEARSAL_PROFILE_FILE: '', REHEARSAL_MODE: '', REHEARSAL_PURPOSE: '' });
  }
}

// Retain verified TLS and mandatory SCRAM channel binding from the established
// Neon client. This class is restricted to the newly named demo database and
// checks its actual server identity on every connection. It cannot target neondb.
function demoClientClass(target, database) {
  const { Client } = require('pg');
  const { VerifiedNeonClient, verifyTLS } = require('../database/neon-client');
  return class NeonDemoClient extends VerifiedNeonClient {
    connect(callback) {
      if (!callback) return new Promise((resolve, reject) => this.connect(error => error ? reject(error) : resolve()));
      if (process.env.NODE_ENV !== 'test' || process.env.LOCAL_NEON_DEMO !== 'true' ||
        !/^student_profile_demo_[a-f0-9]{16}$/.test(database) ||
        this.connectionParameters.host !== target.host || this.connectionParameters.database !== database || this.connectionParameters.user !== target.user) {
        queueMicrotask(() => callback(Error('The Neon demo connection identity is invalid.')));
        return;
      }
      return Client.prototype.connect.call(this, error => {
        if (error) { callback(error); return; }
        Promise.resolve().then(async () => {
          verifyTLS(this);
          const actual = (await this.query('SELECT current_database() AS database,current_user AS username')).rows[0];
          if (actual.database !== database || actual.username !== target.user) throw Error('The Neon demo server identity differs.');
        }).then(() => callback(null)).catch(failure => { this.end().catch(() => {}); callback(failure); });
      });
    }
  };
}

function fixtureSource(documents) {
  return { collection(name) { return { find(filter = {}) {
    const rows = (documents[name] || []).filter(row => !filter._id?.$gt || String(row._id) > String(filter._id.$gt))
      .sort((a, b) => String(a._id).localeCompare(String(b._id)));
    return { sort() { return this; }, batchSize() { return this; }, async close() {}, async *[Symbol.asyncIterator]() { yield* rows; } };
  } }; } };
}

async function makeFixtures(uploadDirectory) {
  const User = require('../dist/models/User').default;
  const Student = require('../dist/models/Student').default;
  const Profile = require('../dist/models/Profile').default;
  const Counsellor = require('../dist/models/Counsellor').default;
  const bcrypt = require('bcryptjs');
  const timestamps = { createdAt: new Date(), updatedAt: new Date() };
  const adminUser = new User({ ...credentials.admin, password: await bcrypt.hash(credentials.admin.password, 10),
    name: 'Demo Admin', role: 'ADMIN', isProfileSetup: true, ...timestamps });
  const studentUser = new User({ ...credentials.student, password: await bcrypt.hash(credentials.student.password, 10), name: 'Demo Student', role: 'STUDENT', isProfileSetup: true, ...timestamps });
  const counsellorUser = new User({ email: 'counsellor@demo.test', password: await bcrypt.hash(credentials.counsellor.password, 10), empCode: credentials.counsellor.empCode,
    name: 'Demo Counsellor', role: 'COUNSELLOR', department: 'CSE', isProfileSetup: true, ...timestamps });
  const student = new Student({ userId: studentUser._id, rollNumber: 'DEMO001', branch: 'CSE', department: 'CSE', year: 4, section: 'A',
    counselorEmpCode: credentials.counsellor.empCode, counselorName: 'Demo Counsellor', ...timestamps });
  const counsellor = new Counsellor({ userId: counsellorUser._id, empCode: credentials.counsellor.empCode, name: 'Demo Counsellor', phone: '0000000000',
    assignedStudentIds: [student._id], assignedRollNumbers: [student.rollNumber], ...timestamps });
  const profile = new Profile({ studentId: student._id, tenthMarks: '95%', interMarks: '96%',
    tenthMarksImageUrl: '/student_profile/uploads/demo-tenth.png', interMarksImageUrl: '/student_profile/uploads/demo-inter.png', ...timestamps });
  require('../dist/services/profileDocumentService').syncProfileDocumentReviews(profile);
  const docs = [adminUser, studentUser, counsellorUser, student, counsellor, profile];
  for (const doc of docs) await doc.validate();
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM1sAAAAASUVORK5CYII=', 'base64');
  for (const filename of ['demo-tenth.png', 'demo-inter.png']) fs.writeFileSync(path.join(uploadDirectory, filename), image);
  const plain = doc => doc.toObject({ depopulate: true });
  return { users: [adminUser, studentUser, counsellorUser].map(plain), students: [plain(student)], counsellors: [plain(counsellor)], profiles: [plain(profile)] };
}

async function startNeonDemo() {
  const root = path.resolve(__dirname, '../.neon-demo');
  fs.mkdirSync(root, { recursive: true });
  const releaseLock = require('./local-demo').lockDemo(root);
  try { await runNeonDemo(root, releaseLock); }
  catch (error) { releaseLock(); throw error; }
}

async function runNeonDemo(root, releaseLock) {
  const target = readTarget();
  const manifestFile = path.join(root, 'demo.json');
  const fixturesFile = path.join(root, 'fixtures.ejson');
  let manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : null;
  if (manifest && (manifest.kind !== KIND || manifest.host !== target.host || manifest.user !== target.user)) throw Error('The saved demo belongs to a different Neon target.');
  manifest ||= { kind: KIND, host: target.host, user: target.user, database: `student_profile_demo_${randomBytes(8).toString('hex')}`,
    jwtSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex') };
  fs.mkdirSync(path.join(root, 'uploads'), { recursive: true });
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), { mode: 0o600 });
  await createDatabase(target, manifest.database);
  Object.assign(process.env, { NODE_ENV: 'test', DATABASE_DRIVER: 'postgres', LOCAL_DEMO_MODE: 'true', LOCAL_NEON_DEMO: 'true',
    DATABASE_URL: '', APP_ALLOW_WRITES: '', REDIS_DISABLED: 'true', AUTO_SEED: 'false', AUTO_WARMUP_SCORES: 'false',
    SERVER_MIGRATION_PROFILE_FILE: '', SERVER_MIGRATION_MODE: '', REHEARSAL_PROFILE_FILE: '', REHEARSAL_MODE: '',
    JWT_SECRET: manifest.jwtSecret, JWT_REFRESH_SECRET: manifest.refreshSecret, PORT: '6002',
    LOCAL_DEMO_UPLOAD_DIR: path.join(root, 'uploads'), UPLOAD_URL_PREFIX: '/student_profile/uploads' });
  const { Pool } = require('pg');
  const pool = new Pool({ Client: demoClientClass(target, manifest.database), host: target.host, port: 5432, user: target.user, password: target.password,
    database: manifest.database, ssl: { rejectUnauthorized: true, minVersion: 'TLSv1.2', servername: target.host }, enableChannelBinding: true,
    max: 10, connectionTimeoutMillis: 15000, statement_timeout: 30000,
    idleTimeoutMillis: 240000, keepAlive: true });
  pool.on('error', () => console.error('Neon demo connection ended.'));
  const db = require('../database/pool');
  db.useTestPool(pool); // No synthetic engine: ordinary write approval still applies.
  let server;
  try {
    require('../database/catalog').load();
    const engine = require('./migration/engine');
    const version = engine.mappingVersion();
    if (manifest.mappingVersion && manifest.mappingVersion !== version) throw Error('This demo was created for a different schema version.');
    const identity = `neon-demo:${manifest.database}`;
    const runId = 'neon-local-demo-v1';
    const installed = (await db.query("SELECT to_regclass('migration.runs') AS runs")).rows[0].runs;
    const current = installed ? (await db.query('SELECT id,status,source_identity,mapping_version FROM migration.runs')).rows : [];
    const existingObjects = Number((await db.query(`SELECT count(*) AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname IN ('app','migration') AND c.relkind IN ('r','p','v','m','S','f')`)).rows[0].n);
    if (current.length && (current.length !== 1 || current[0].id !== runId || current[0].source_identity !== identity || current[0].mapping_version !== version)) {
      throw Error('The demo database contains an unrelated migration. No records were replaced.');
    }
    if (!current.length && existingObjects) throw Error('The demo database already contains unrelated application objects.');
    await db.query(require('../database/schema').schemaSQL());
    if (!current.length || !['approved', 'approved_with_legacy_references'].includes(current[0].status)) {
      const { EJSON } = require('../database/codec');
      const documents = fs.existsSync(fixturesFile) ? EJSON.parse(fs.readFileSync(fixturesFile, 'utf8'), { relaxed: false }) : await makeFixtures(process.env.LOCAL_DEMO_UPLOAD_DIR);
      if (!fs.existsSync(fixturesFile)) fs.writeFileSync(fixturesFile, EJSON.stringify(documents, { relaxed: false }), { mode: 0o600 });
      await engine.ensureRun(runId, identity);
      const names = Object.keys(documents);
      await db.query('UPDATE migration.runs SET source_manifest=$2::jsonb WHERE id=$1', [runId, JSON.stringify(names)]);
      const source = fixtureSource(documents);
      for (const name of engine.collectionOrder(names)) await engine.copyCollection(source, runId, name, { batchSize: 10 });
      console.log('Validating the demo records across all application collections...');
      let checked = 0;
      const report = await engine.validate(source, runId, names, { onProgress: () => {
        checked++;
        if (checked % 10 === 0) console.log(`Demo validation: ${checked} collections checked.`);
      } });
      if (!report.success) throw Error('Full demo fixture validation did not pass.');
      Object.assign(process.env, { PG_APPROVED_RUN_ID: runId, MIGRATION_RUN_ID: runId, MIGRATION_APPROVE: runId,
        MIGRATION_WRITES_FROZEN: 'I_CONFIRM_ALL_WRITERS_ARE_BLOCKED' });
      const previous = process.argv[2];
      try { process.argv[2] = 'approve'; await require('./migration/cli').main(); }
      finally { process.argv[2] = previous; }
    }
    Object.assign(process.env, { PG_APPROVED_RUN_ID: runId, APP_ALLOW_WRITES: 'I_APPROVE_POSTGRES_WRITES' });
    await require('../database/runtime-approval').assertRuntimeApproval(runId, version);
    const User = require('../dist/models/User').default;
    if (!await User.findOne({ email: credentials.admin.email })) {
      await User.create({ ...credentials.admin, name: 'Demo Admin', role: 'ADMIN', isProfileSetup: true });
    }
    manifest.mappingVersion = version;
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), { mode: 0o600 });
    await require('../dist/config/db').default();
    const app = require('../dist/server').default;
    server = await new Promise((resolve, reject) => { const listener = app.listen(6002, '127.0.0.1', () => resolve(listener)); listener.once('error', reject); });
    let stopping = false;
    const shutdown = async () => {
      if (stopping) return;
      stopping = true;
      try { await new Promise(resolve => server.close(resolve)); await db.close(); }
      finally { releaseLock(); process.exit(0); }
    };
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, shutdown);
    process.on('message', message => { if (message.stop) shutdown(); });
    if (process.send) process.once('disconnect', shutdown);
    db.warm().catch(() => {});
    console.log('Neon demo API: http://127.0.0.1:6002/health');
    console.log(`Admin: ${credentials.admin.email} / ${credentials.admin.password}`);
    console.log(`Student: ${credentials.student.email} / ${credentials.student.password}`);
    console.log(`Counsellor: ${credentials.counsellor.empCode} / ${credentials.counsellor.password}`);
    console.log('The separate Neon demo database is fully validated and approved; two sample proofs start pending.');
    process.send?.({ ready: true, port: 6002 });
  } catch (error) {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.close();
    throw error;
  }
}
if (require.main === module) startNeonDemo().catch(error => {
  console.error(JSON.stringify({ status: 'NEON_DEMO_FAILED', code: error.code || 'DEMO_SETUP_FAILED',
    ...(error.code ? {} : { message: error.message }) }));
  process.exitCode = 1;
});
module.exports = { readTarget, demoClientClass, fixtureSource, makeFixtures };
