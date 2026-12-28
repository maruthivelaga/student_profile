'use strict';
Object.assign(process.env, { NODE_ENV: 'test', DATABASE_DRIVER: 'postgres', APP_ALLOW_WRITES: '', REDIS_DISABLED: 'true' });
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { readTarget, demoClientClass, makeFixtures, fixtureSource } = require('../scripts/neon-demo');
const db = require('../database/pool');

test('Neon demo fixtures pass full migration validation before ordinary startup approval', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-demo-fixture-'));
  const pg = new PGlite();
  let tail = Promise.resolve();
  db.useTestPool({ query: (sql, args) => pg.query(sql, args), async connect() {
    const previous = tail;
    let release;
    tail = new Promise(resolve => { release = resolve; });
    await previous;
    return { query: (sql, args) => pg.query(sql, args), release };
  }, end: () => pg.close() }, { engine: pg });
  try {
    require('../database/catalog').load();
    await pg.exec(require('../database/schema').schemaSQL());
    const documents = await makeFixtures(root);
    const { EJSON, hash } = require('../database/codec');
    assert.equal(hash(documents), hash(EJSON.parse(EJSON.stringify(documents, { relaxed: false }), { relaxed: false })));
    const source = fixtureSource(documents);
    const engine = require('../scripts/migration/engine');
    const runId = 'neon-fixture-validation';
    await engine.ensureRun(runId, 'synthetic-neon-demo');
    const names = Object.keys(documents);
    await db.query('UPDATE migration.runs SET source_manifest=$2::jsonb WHERE id=$1', [runId, JSON.stringify(names)]);
    for (const name of engine.collectionOrder(names)) await engine.copyCollection(source, runId, name);
    const report = await engine.validate(source, runId, names);
    assert.equal(report.success, true, JSON.stringify(report.collections.filter(row => row.status !== 'PASS')));
    assert.equal(report.collections.length, 30);
    assert.equal((await db.query('SELECT status FROM migration.runs')).rows[0].status, 'validated');
    assert.equal((await db.query('SELECT count(*)::int AS n FROM migration.approvals')).rows[0].n, 0);
    const profile = await require('../dist/models/Profile').default.findOne({});
    const documentsForReview = require('../dist/services/profileDocumentService').getProfileDocuments(profile);
    assert.equal(documentsForReview.length, 2);
    assert(documentsForReview.every(doc => doc.status === 'PENDING'));
    const adminUser = documents.users.find(user => user.role === 'ADMIN');
    assert.equal(adminUser.email, 'admin@demo.test');
    assert(await require('bcryptjs').compare('DemoAdmin123!', adminUser.password));
    assert(await require('bcryptjs').compare('DemoStudent123!', documents.users.find(user => user.role === 'STUDENT').password));
  } finally {
    await db.close();
    const resolved = path.resolve(root);
    assert(resolved.startsWith(path.resolve(os.tmpdir()) + path.sep));
    assert(path.basename(resolved).startsWith('neon-demo-fixture-'));
    fs.rmSync(resolved, { recursive: true, force: true });
  }
});

test('the Neon demo client refuses an ordinary existing database before opening a socket', async () => {
  process.env.LOCAL_NEON_DEMO = 'true';
  const target = { host: 'ep-demo.us-east-2.aws.neon.tech', user: 'fixture' };
  const Client = demoClientClass(target, 'neondb');
  const client = new Client({ host: target.host, user: target.user, database: 'neondb' });
  await assert.rejects(() => client.connect(), /identity is invalid/);
});

test('reading the configured Neon target preserves secrets and selects verified direct transport', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-demo-target-'));
  const filename = path.join(root, '.env');
  try {
    fs.writeFileSync(filename, 'SERVER_MIGRATION_DATABASE_URL=postgresql://fixture:fixture-secret@ep-demo-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require\n');
    const target = readTarget(filename);
    assert.equal(target.host, 'ep-demo.us-east-2.aws.neon.tech');
    assert.equal(target.url.searchParams.get('sslmode'), 'verify-full');
    assert.equal(target.url.searchParams.get('channel_binding'), 'require');
    assert.equal(target.password, 'fixture-secret');
  } finally { fs.unlinkSync(filename); fs.rmdirSync(root); }
});
