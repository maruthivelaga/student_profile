'use strict';
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_DRIVER: 'postgres',
  APP_ALLOW_WRITES: '',
  REDIS_DISABLED: 'true',
  JWT_SECRET: 'synthetic-certificate-monitor-test-secret',
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../database/pool');
const { load } = require('../database/catalog');
const { schemaSQL } = require('../database/schema');

test('admin certificate uploads monitor reports counts, sections, and upload statuses accurately', async t => {
  load();
  const pg = new PGlite();
  let tail = Promise.resolve();
  db.useTestPool({
    query: (sql, args) => pg.query(sql, args),
    async connect() {
      const previous = tail;
      let release;
      tail = new Promise(resolve => { release = resolve; });
      await previous;
      return { query: (sql, args) => pg.query(sql, args), release };
    },
    end: () => pg.close(),
  }, { engine: pg });

  let server;
  try {
    await pg.exec(schemaSQL());

    const User = require('../dist/models/User').default;
    const Student = require('../dist/models/Student').default;
    const Profile = require('../dist/models/Profile').default;

    const admin = await User.create({ name: 'Portal Admin', email: 'admin@cert.test', password: 'secret', role: 'ADMIN' });
    const faculty = await User.create({ name: 'Faculty Member', email: 'faculty@cert.test', password: 'secret', role: 'FACULTY' });
    const hod = await User.create({ name: 'HOD User', email: 'hod@cert.test', password: 'secret', role: 'HOD' });
    const counsellor = await User.create({ name: 'Counsellor User', email: 'counsellor@cert.test', password: 'secret', role: 'COUNSELLOR' });

    const s1User = await User.create({ name: 'Alice All', email: 'alice@cert.test', password: 'secret', role: 'STUDENT' });
    const s2User = await User.create({ name: 'Bob Partial', email: 'bob@cert.test', password: 'secret', role: 'STUDENT' });
    const s3User = await User.create({ name: 'Carol None', email: 'carol@cert.test', password: 'secret', role: 'STUDENT' });
    const s4User = await User.create({ name: 'Dave Year3', email: 'dave@cert.test', password: 'secret', role: 'STUDENT' });

    const s1 = await Student.create({ userId: s1User._id, rollNumber: '23CS001', branch: 'CSE', department: 'CSE', year: 2, section: 'A', contactNumber: '9000000001' });
    const s2 = await Student.create({ userId: s2User._id, rollNumber: '23CS002', branch: 'CSE', department: 'CSE', year: 2, section: 'A', contactNumber: '9000000002' });
    const s3 = await Student.create({ userId: s3User._id, rollNumber: '23CS003', branch: 'CSE', department: 'CSE', year: 2, section: 'B', contactNumber: '9000000003' });
    const s4 = await Student.create({ userId: s4User._id, rollNumber: '22IT001', branch: 'IT', department: 'IT', year: 3, section: 'A', contactNumber: '9000000004' });

    // s1: all 3 uploaded with mixed review statuses
    await Profile.create({
      studentId: s1._id,
      tenthMarks: '95%',
      tenthMarksImageUrl: '/uploads/s1-10th.pdf',
      interMarks: '960/1000',
      interMarksImageUrl: '/uploads/s1-inter.pdf',
      eamcetRank: '1200',
      eamcetRankImageUrl: '/uploads/s1-eamcet.pdf',
      profileDocumentReviews: {
        tenthMarks: { revision: 'r1', status: 'APPROVED', marksOrRank: '95%', proofUrl: '/uploads/s1-10th.pdf', remarks: 'Verified' },
        interMarks: { revision: 'r2', status: 'REJECTED', marksOrRank: '960/1000', proofUrl: '/uploads/s1-inter.pdf', remarks: 'Blurry scan' },
        eamcetRank: { revision: 'r3', status: 'PENDING', marksOrRank: '1200', proofUrl: '/uploads/s1-eamcet.pdf', remarks: '' },
      },
    });

    // s2: 10th uploaded, Inter marks-only (no file!), EAMCET missing
    await Profile.create({
      studentId: s2._id,
      tenthMarks: '90%',
      tenthMarksImageUrl: '/uploads/s2-10th.jpg',
      interMarks: '910/1000',
      interMarksImageUrl: '',
      eamcetRank: '',
      eamcetRankImageUrl: '',
    });

    // s3: no Profile document at all -> all 3 missing

    // s4: Year 3 Section A (different cohort from Year 2 Section A), Inter + EAMCET uploaded
    await Profile.create({
      studentId: s4._id,
      tenthMarks: '',
      tenthMarksImageUrl: '',
      interMarks: '940/1000',
      interMarksImageUrl: '/uploads/s4-inter.pdf',
      eamcetRank: '3400',
      eamcetRankImageUrl: '/uploads/s4-eamcet.pdf',
    });

    const app = express();
    app.use(express.json());
    app.use(require('../dist/middleware/databaseTransaction').databaseTransaction);
    app.use('/analytics', require('../dist/routes/analyticsRoutes').default);
    server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
    const base = `http://127.0.0.1:${server.address().port}`;

    const fetchMonitor = async (user, query = '') => {
      const headers = user ? { Authorization: `Bearer ${jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET)}` } : {};
      const res = await fetch(`${base}/analytics/certificate-uploads${query}`, { headers });
      return { status: res.status, data: await res.json() };
    };

    await t.test('only ADMIN can access certificate upload monitor', async () => {
      assert.equal((await fetchMonitor(null)).status, 401);
      for (const nonAdmin of [s1User, faculty, hod, counsellor]) {
        assert.equal((await fetchMonitor(nonAdmin)).status, 403);
      }
      assert.equal((await fetchMonitor(admin)).status, 200);
    });

    await t.test('returns accurate overall summary and year-section breakdown', async () => {
      const { status, data } = await fetchMonitor(admin);
      assert.equal(status, 200);
      assert.deepEqual(data.summary, {
        totalStudents: 4,
        allUploadedCount: 1,
        partialUploadedCount: 2,
        noneUploadedCount: 1,
        uploadedAnyCount: 3,
        tenthUploadedCount: 2,
        tenthMissingCount: 2,
        interUploadedCount: 2,
        interMissingCount: 2,
        eamcetUploadedCount: 2,
        eamcetMissingCount: 2,
        totalCertificatesUploaded: 6,
        totalCertificatesExpected: 12,
        overallCompletionPct: 50,
      });

      assert.deepEqual(data.availableSections, ['A', 'B']);
      assert.deepEqual(data.availableDepartments, ['CSE', 'IT']);
      assert.equal(data.sectionBreakdown.length, 3);

      const y2a = data.sectionBreakdown.find(r => r.key === '2-A');
      assert.equal(y2a.totalStudents, 2);
      assert.equal(y2a.tenthUploaded, 2);
      assert.equal(y2a.interUploaded, 1);
      assert.equal(y2a.interMissing, 1);
      assert.equal(y2a.eamcetUploaded, 1);
      assert.equal(y2a.allUploaded, 1);
      assert.equal(y2a.partialUploaded, 1);
      assert.equal(y2a.noneUploaded, 0);

      const y3a = data.sectionBreakdown.find(r => r.key === '3-A');
      assert.equal(y3a.totalStudents, 1);
      assert.equal(y3a.tenthUploaded, 0);
      assert.equal(y3a.interUploaded, 1);
      assert.equal(y3a.eamcetUploaded, 1);

      const alice = data.students.find(s => s.rollNumber === '23CS001');
      assert.equal(alice.overallStatus, 'ALL_UPLOADED');
      assert.equal(alice.certificates.tenthMarks.reviewStatus, 'APPROVED');
      assert.equal(alice.certificates.interMarks.reviewStatus, 'REJECTED');
      assert.equal(alice.certificates.eamcetRank.reviewStatus, 'PENDING');
      assert.equal('password' in alice, false);

      const bob = data.students.find(s => s.rollNumber === '23CS002');
      assert.equal(bob.overallStatus, 'PARTIAL');
      assert.equal(bob.uploadedCount, 1);
      assert.equal(bob.certificates.interMarks.uploaded, false);
      assert.equal(bob.certificates.interMarks.hasValueWithoutProof, true);
      assert.equal(bob.certificates.interMarks.value, '910/1000');
      assert.deepEqual(bob.missingCertificates, ['Inter', 'EAMCET']);

      const carol = data.students.find(s => s.rollNumber === '23CS003');
      assert.equal(carol.overallStatus, 'NONE_UPLOADED');
      assert.equal(carol.uploadedCount, 0);
      assert.deepEqual(carol.missingCertificates, ['10th', 'Inter', 'EAMCET']);
    });

    await t.test('filters cleanly by year, section, department, and empty cohorts', async () => {
      const y2a = await fetchMonitor(admin, '?year=2&section=a');
      assert.equal(y2a.status, 200);
      assert.equal(y2a.data.students.length, 2);
      assert.deepEqual(y2a.data.students.map(s => s.rollNumber), ['23CS001', '23CS002']);

      const itOnly = await fetchMonitor(admin, '?department=IT');
      assert.equal(itOnly.data.students.length, 1);
      assert.equal(itOnly.data.students[0].rollNumber, '22IT001');

      const empty = await fetchMonitor(admin, '?year=4&section=Z');
      assert.equal(empty.status, 200);
      assert.equal(empty.data.summary.totalStudents, 0);
      assert.deepEqual(empty.data.sectionBreakdown, []);
      assert.deepEqual(empty.data.students, []);
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.close();
  }
});
