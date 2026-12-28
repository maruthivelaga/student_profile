'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const KIND = 'student-profile-local-demo-v1';
const credentials = {
  admin: { email: 'admin@demo.test', password: 'DemoAdmin123!' },
  student: { email: 'demo001@gmail.com', password: 'DemoStudent123!' },
  counsellor: { empCode: 'DEMO01', password: 'DemoCounsellor123!' },
};

function lockDemo(dataRoot) {
  const filename = path.join(dataRoot, 'server.lock');
  if (fs.existsSync(filename)) {
    const pid = Number(fs.readFileSync(filename, 'utf8'));
    if (!Number.isSafeInteger(pid) || pid <= 0) throw Error('The demo lock file is invalid. Check that no demo is running before removing it.');
    try { process.kill(pid, 0); }
    catch (error) {
      if (error.code !== 'ESRCH') throw Error('The local demo is already running.');
      fs.unlinkSync(filename);
    }
  }
  let handle;
  try { handle = fs.openSync(filename, 'wx'); }
  catch { throw Error('The local demo is already running.'); }
  fs.writeFileSync(handle, String(process.pid));
  return () => {
    fs.closeSync(handle);
    if (fs.existsSync(filename) && fs.readFileSync(filename, 'utf8') === String(process.pid)) fs.unlinkSync(filename);
  };
}

async function startDemo({ dataRoot = path.resolve(__dirname, '../.local-demo'), port = 6002 } = {}) {
  const markerFile = path.join(dataRoot, 'demo.json');
  const databasePath = path.join(dataRoot, 'database');
  let marker = fs.existsSync(markerFile) ? JSON.parse(fs.readFileSync(markerFile, 'utf8')) : null;
  if (marker && marker.kind !== KIND) throw Error('The selected folder is not a local demo database.');
  if (!marker && fs.existsSync(databasePath)) throw Error('The demo database has no matching manifest. Use a new empty demo folder.');
  marker ||= { kind: KIND, jwtSecret: randomBytes(32).toString('hex'), refreshSecret: randomBytes(32).toString('hex') };

  // Configure an isolated process before importing any application models. A
  // real database URL or migration profile from .env cannot be used by this demo.
  Object.assign(process.env, {
    NODE_ENV: 'test', DATABASE_DRIVER: 'postgres', LOCAL_DEMO_MODE: 'true',
    DATABASE_URL: '', PG_APPROVED_RUN_ID: '', APP_ALLOW_WRITES: '',
    SERVER_MIGRATION_PROFILE_FILE: '', SERVER_MIGRATION_MODE: '',
    REHEARSAL_PROFILE_FILE: '', REHEARSAL_MODE: '',
    REDIS_DISABLED: 'true', AUTO_SEED: 'false', AUTO_WARMUP_SCORES: 'false',
    JWT_SECRET: marker.jwtSecret, JWT_REFRESH_SECRET: marker.refreshSecret,
    LOCAL_DEMO_UPLOAD_DIR: path.join(dataRoot, 'uploads'),
    UPLOAD_URL_PREFIX: '/student_profile/uploads', PORT: String(port),
  });
  const { load } = require('../database/catalog');
  load();
  const version = require('./migration/engine').mappingVersion();
  if (marker.mappingVersion && marker.mappingVersion !== version) throw Error('The demo schema has changed. Use a new empty demo folder for this build.');
  fs.mkdirSync(dataRoot, { recursive: true });
  const releaseLock = lockDemo(dataRoot);
  fs.mkdirSync(process.env.LOCAL_DEMO_UPLOAD_DIR, { recursive: true });
  const { PGlite } = require('@electric-sql/pglite');
  const pg = new PGlite(databasePath);
  const db = require('../database/pool');
  let tail = Promise.resolve();
  db.useTestPool({ query: (sql, args) => pg.query(sql, args), async connect() {
    const previous = tail;
    let release;
    tail = new Promise(resolve => { release = resolve; });
    await previous;
    return { query: (sql, args) => pg.query(sql, args), release };
  }, end: () => pg.close() }, { engine: pg });

  let server;
  try {
    await pg.exec(require('../database/schema').schemaSQL());
    const User = require('../dist/models/User').default;
    const Student = require('../dist/models/Student').default;
    const Profile = require('../dist/models/Profile').default;
    const Counsellor = require('../dist/models/Counsellor').default;
    await db.transaction(async () => {
      if (!await User.findOne({ email: credentials.admin.email })) {
        await User.create({ ...credentials.admin, name: 'Demo Admin', role: 'ADMIN', isProfileSetup: true });
      }
      if (await User.findOne({ email: credentials.student.email })) return;
      const studentUser = await User.create({ ...credentials.student, name: 'Demo Student', role: 'STUDENT', isProfileSetup: true });
      const counsellorUser = await User.create({ email: 'counsellor@demo.test', password: credentials.counsellor.password,
        empCode: credentials.counsellor.empCode, name: 'Demo Counsellor', role: 'COUNSELLOR', department: 'CSE', isProfileSetup: true });
      const student = await Student.create({ userId: studentUser._id, rollNumber: 'DEMO001', branch: 'CSE', department: 'CSE',
        year: 4, section: 'A', counselorEmpCode: credentials.counsellor.empCode, counselorName: 'Demo Counsellor' });
      await Counsellor.create({ userId: counsellorUser._id, empCode: credentials.counsellor.empCode, name: 'Demo Counsellor',
        phone: '0000000000', assignedStudentIds: [student._id], assignedRollNumbers: [student.rollNumber] });
      const sampleImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM1sAAAAASUVORK5CYII=', 'base64');
      for (const filename of ['demo-tenth.png', 'demo-inter.png']) fs.writeFileSync(path.join(process.env.LOCAL_DEMO_UPLOAD_DIR, filename), sampleImage);
      const profile = new Profile({ studentId: student._id, tenthMarks: '95%', interMarks: '96%',
        tenthMarksImageUrl: '/student_profile/uploads/demo-tenth.png', interMarksImageUrl: '/student_profile/uploads/demo-inter.png' });
      require('../dist/services/profileDocumentService').syncProfileDocumentReviews(profile);
      await profile.save();
    });
    marker.mappingVersion = version;
    fs.writeFileSync(markerFile, JSON.stringify(marker, null, 2) + '\n', { mode: 0o600 });
    const app = require('../dist/server').default;
    server = await new Promise((resolve, reject) => {
      const listener = app.listen(port, '127.0.0.1', () => resolve(listener));
      listener.once('error', reject);
    });
    let stopped = false;
    return { server, credentials, dataRoot, port: server.address().port, async stop() {
      if (stopped) return;
      stopped = true;
      await new Promise(resolve => server.close(resolve));
      await db.close();
      releaseLock();
    } };
  } catch (error) {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.close();
    releaseLock();
    throw error;
  }
}

if (require.main === module) startDemo().then(demo => {
  console.log(`Local demo API: http://127.0.0.1:${demo.port}/health`);
  console.log(`Admin: ${credentials.admin.email} / ${credentials.admin.password}`);
  console.log(`Student: ${credentials.student.email} / ${credentials.student.password}`);
  console.log(`Counsellor: ${credentials.counsellor.empCode} / ${credentials.counsellor.password}`);
  console.log('Demo records and uploads persist in backend/.local-demo. Two sample proofs start pending.');
  process.send?.({ ready: true, port: demo.port });
  const shutdown = () => demo.stop().then(() => process.exit(0));
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, shutdown);
  process.on('message', message => { if (message.stop) shutdown(); });
  if (process.send) process.once('disconnect', shutdown);
}).catch(error => {
  console.error(error.code === 'EADDRINUSE' ? 'Port 6002 is already in use. Stop the other local backend first.' : `Local demo startup failed: ${error.message}`);
  process.exitCode = 1;
});
module.exports = { startDemo, lockDemo };
