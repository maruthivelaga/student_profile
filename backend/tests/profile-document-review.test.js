'use strict';
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_DRIVER: 'postgres', APP_ALLOW_WRITES: '', REDIS_DISABLED: 'true',
  JWT_SECRET: 'synthetic-profile-review-test-secret',
});
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const express = require('express');
const jwt = require('jsonwebtoken');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../database/pool');
const { load, catalog, q } = require('../database/catalog');
const { schemaSQL } = require('../database/schema');

test('personal and entrance details complete the counsellor review lifecycle over the real API routes', async t => {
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
  const uploadedFiles = [];
  try {
    await pg.exec(schemaSQL());
    await t.test('an existing profiles table and view upgrade additively and repeatably', async () => {
      const entry = catalog.get('profiles');
      const fields = Object.keys(entry.fields).filter(key => key !== 'profileDocumentReviews');
      const selected = ['t._present', 't._extra', 't._deleted', 't.legacy_student_id',
        ...fields.map(key => key === 'studentId' ? 'COALESCE(t."studentId",t.legacy_student_id) AS "studentId"' : `t.${q(key)}`)];
      await pg.exec('DROP VIEW app.profiles_documents; ALTER TABLE app.profiles DROP COLUMN "profileDocumentReviews"');
      await pg.exec(`CREATE VIEW app.profiles_documents AS SELECT ${selected.join(',')},
        ${require('../database/storage').documentExpression(entry)} AS document FROM app.profiles t WHERE NOT t._deleted`);
      await pg.exec(schemaSQL());
      await pg.exec(schemaSQL());
    });
    const User = require('../dist/models/User').default;
    const Student = require('../dist/models/Student').default;
    const Profile = require('../dist/models/Profile').default;
    const Counsellor = require('../dist/models/Counsellor').default;
    const Notification = require('../dist/models/Notification').default;
    const studentUser = await User.create({ name: 'Review Student', email: 'review-student@fixture.test', password: 'fixture', role: 'STUDENT' });
    const student = await Student.create({ userId: studentUser._id, rollNumber: 'REVIEW001', branch: 'CSE', department: 'CSE', year: 2, section: 'A' });
    const staff = await User.create({ name: 'Assigned Counsellor', email: 'review-staff@fixture.test', password: 'fixture', role: 'COUNSELLOR', empCode: 'REVIEW001' });
    const outsider = await User.create({ name: 'Other Counsellor', email: 'other-staff@fixture.test', password: 'fixture', role: 'COUNSELLOR', empCode: 'OTHER001' });
    await Counsellor.create({ userId: staff._id, name: staff.name, empCode: staff.empCode, phone: '0000000000', assignedStudentIds: [student._id] });
    await Counsellor.create({ userId: outsider._id, name: outsider.name, empCode: outsider.empCode, phone: '0000000000' });
    // Simulate a pre-feature profile whose review metadata is absent.
    const profile = await Profile.create({ studentId: student._id, dateOfBirth: '2005-04-03', tenthMarks: '95%', tenthMarksImageUrl: '/uploads/legacy-memo.pdf',
      interMarks: '960/1000', interMarksImageUrl: '/uploads/inter.pdf', vsatRank: '123', vsatRankImageUrl: '/uploads/vsat.pdf',
      eamcetRank: '456', eamcetRankImageUrl: '/uploads/eamcet.pdf', jeeMainsImageUrl: '/uploads/jee.pdf' });
    await db.query('UPDATE app.profiles SET _present=array_remove(_present,$2), "profileDocumentReviews"=NULL WHERE "_id"=$1', [String(profile._id), 'profileDocumentReviews']);
    const app = express();
    app.use(express.json());
    app.use(require('../dist/middleware/databaseTransaction').databaseTransaction);
    app.use('/students', require('../dist/routes/studentRoutes').default);
    app.use('/counsellor', require('../dist/routes/counsellorRoutes').default);
    server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
    const base = `http://127.0.0.1:${server.address().port}`;
    async function api(route, user = staff, body, method = body === undefined ? 'GET' : 'PUT') {
      const headers = user ? { Authorization: `Bearer ${jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET)}` } : {};
      if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
      const response = await fetch(base + route, { method, headers, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) });
      return { status: response.status, data: await response.json() };
    }
    async function dashboard(user = staff) {
      const result = await api('/counsellor/dashboard', user);
      assert.equal(result.status, 200, JSON.stringify(result.data));
      return result.data;
    }
    const reviewBody = item => ({ moduleType: 'profile_doc', itemId: item.id, revision: item.revision });
    const item = (data, type) => data.allSubmissions.find(doc => doc.docType === type);
    let initial;
    await t.test('legacy uploads and DOB appear pending with usable review IDs and proof links', async () => {
      initial = await dashboard();
      assert.equal(initial.pendingQueue.length, 6);
      assert.equal(initial.stats.pendingApprovals, 6);
      assert.equal(initial.students[0].pendingUploads, 6);
      assert.equal(item(initial, 'dateOfBirth').proofUrl, '/uploads/legacy-memo.pdf');
      const normalized = require('./helpers/counsellor-ui').normalizeCounsellorDashboard(initial);
      assert.equal(normalized.pendingQueue[0]._moduleType, 'profile_doc');
      assert.equal(normalized.pendingQueue[0].revision, initial.pendingQueue[0].revision);
      const own = await api('/students/profile', studentUser);
      assert.equal(own.data.profileDocuments.length, 6);
    });
    await t.test('authentication, roles and counsellor assignments protect both review actions', async () => {
      assert.equal((await api('/counsellor/dashboard', null)).status, 401);
      assert.equal((await api('/counsellor/approve', studentUser, reviewBody(item(initial, 'tenthMarks')))).status, 403);
      assert.equal((await dashboard(outsider)).allSubmissions.length, 0);
      for (const action of ['approve', 'reject']) {
        assert.equal((await api(`/counsellor/${action}`, outsider, { ...reviewBody(item(initial, 'tenthMarks')), remarks: 'Wrong assignment' })).status, 403);
      }
      assert.equal(await Notification.countDocuments({ userId: studentUser._id }), 0);
    });
    await t.test('all six fields approve, persist review audit, notify the student and move to history without points', async () => {
      for (const doc of initial.pendingQueue) {
        const result = await api('/counsellor/approve', staff, { ...reviewBody(doc), facultyApprovedScore: 999 });
        assert.equal(result.status, 200, JSON.stringify(result.data));
        assert.equal(result.data.item.status, 'APPROVED');
        assert.equal(result.data.item.reviewedBy, String(staff._id));
        assert(result.data.item.reviewedAt);
      }
      const data = await dashboard();
      assert.equal(data.pendingQueue.length, 0);
      assert.equal(data.historyQueue.length, 6);
      assert.equal(await Notification.countDocuments({ userId: studentUser._id }), 6);
      assert.equal((await Student.findById(student._id)).overallScore, student.overallScore);
      assert.equal((await api('/students/profile', studentUser)).data.profileDocuments[0].status, 'APPROVED');
    });
    await t.test('an unchanged save preserves approvals; editing one value resubmits only that field', async () => {
      const saved = await api('/students/profile', studentUser, { tenthMarks: '95%', dateOfBirth: '2005-04-03' });
      assert.equal(saved.status, 200);
      assert(saved.data.profileDocuments.every(doc => doc.status === 'APPROVED'));
      const changed = await api('/students/profile', studentUser, { tenthMarks: '96%' });
      assert.equal(changed.status, 200);
      assert.equal(changed.data.profileDocuments.find(doc => doc.docType === 'tenthMarks').status, 'PENDING');
      assert.equal(changed.data.profileDocuments.find(doc => doc.docType === 'dateOfBirth').status, 'APPROVED');
      for (const action of ['approve', 'reject']) {
        assert.equal((await api(`/counsellor/${action}`, staff, { ...reviewBody(item(initial, 'tenthMarks')), remarks: 'Stale review' })).status, 409);
      }
    });
    await t.test('rejection requires a note and displays it on the student profile', async () => {
      const doc = item(await dashboard(), 'tenthMarks');
      for (const remarks of ['', '   ', 123, {}]) {
        assert.equal((await api('/counsellor/reject', staff, { ...reviewBody(doc), remarks })).status, 400);
      }
      const result = await api('/counsellor/reject', staff, { ...reviewBody(doc), remarks: ' Please upload a clearer memo. ' });
      assert.equal(result.status, 200);
      const own = await api('/students/profile', studentUser);
      const rejected = own.data.profileDocuments.find(doc => doc.docType === 'tenthMarks');
      assert.equal(rejected.status, 'REJECTED');
      assert.equal(rejected.remarks, 'Please upload a clearer memo.');
    });
    await t.test('replacing a proof saves the visible marks and resets both its review and DOB verification', async () => {
      const before = item(await dashboard(), 'dateOfBirth');
      const form = new FormData();
      form.append('docType', 'tenthMarks');
      form.append('marksOrRank', '97%');
      form.append('document', new Blob(['%PDF-1.4 synthetic fixture'], { type: 'application/pdf' }), 'review-fixture.pdf');
      const result = await api('/students/upload-document', studentUser, form, 'POST');
      assert.equal(result.status, 200, JSON.stringify(result.data));
      uploadedFiles.push(path.join(__dirname, '../uploads', path.basename(result.data.fileUrl)));
      assert.equal(result.data.profile.tenthMarks, '97%');
      for (const type of ['tenthMarks', 'dateOfBirth']) {
        const doc = result.data.profileDocuments.find(doc => doc.docType === type);
        assert.equal(doc.status, 'PENDING');
        assert.equal(doc.remarks, '');
        assert.equal(doc.reviewedBy, undefined);
        assert.equal(doc.proofUrl, result.data.fileUrl);
      }
      assert.equal((await api('/counsellor/approve', staff, reviewBody(before))).status, 409);
      assert.equal((await dashboard()).pendingQueue.length, 2);
    });
    await t.test('clearing and restoring a value never resurrects an old approval', async () => {
      const before = item(await dashboard(), 'dateOfBirth');
      assert.equal((await api('/counsellor/approve', staff, reviewBody(before))).status, 200);
      const cleared = await api('/students/profile', studentUser, { dateOfBirth: '' });
      assert.equal(cleared.status, 200);
      assert(!cleared.data.profileDocuments.some(doc => doc.docType === 'dateOfBirth'));
      const restored = await api('/students/profile', studentUser, { dateOfBirth: '2005-04-03' });
      const doc = restored.data.profileDocuments.find(doc => doc.docType === 'dateOfBirth');
      assert.equal(doc.status, 'PENDING');
      assert.notEqual(doc.revision, before.revision);
    });
    await t.test('missing proof blocks approval and malformed review identifiers are rejected', async () => {
      await Profile.updateOne({ _id: profile._id }, { $set: { vsatRankImageUrl: '' } });
      const doc = item(await dashboard(), 'vsatRank');
      assert.equal(doc.status, 'PENDING');
      assert.equal((await api('/counsellor/approve', staff, reviewBody(doc))).status, 400);
      for (const body of [
        { moduleType: 'profile_doc', itemId: 'bad' },
        { moduleType: 'profile_doc', itemId: `${profile._id}:__proto__`, revision: 'x' },
        { moduleType: 'profile_doc', itemId: `${profile._id}:vsatRank:extra`, revision: doc.revision },
        { moduleType: 'profile_doc', itemId: doc.id },
      ]) assert.equal((await api('/counsellor/approve', staff, body)).status, 400);
    });
    await t.test('each documented assignment mechanism permits the review', async () => {
      const { isAssignedStudent } = require('../dist/services/profileDocumentService');
      assert(isAssignedStudent({ assignedStudentIds: [student._id] }, student));
      assert(isAssignedStudent({ assignedRollNumbers: [student.rollNumber] }, student));
      assert(isAssignedStudent({ empCode: 'CODE' }, { ...student.toObject(), counselorEmpCode: 'CODE' }));
      assert(!isAssignedStudent({}, student));
    });
    await t.test('two proof photos with blank marks still create exactly two pending submissions', async () => {
      const photoUser = await User.create({ name: 'Photo Only Student', email: 'photo-only@fixture.test', password: 'fixture', role: 'STUDENT' });
      const photoStudent = await Student.create({ userId: photoUser._id, rollNumber: 'PHOTO001', branch: 'CSE', department: 'CSE', year: 4, section: 'A' });
      await Counsellor.updateOne({ userId: staff._id }, { $push: { assignedStudentIds: photoStudent._id } });
      for (const type of ['tenthMarks', 'interMarks']) {
        const form = new FormData();
        form.append('docType', type);
        form.append('marksOrRank', '');
        form.append('document', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM1sAAAAASUVORK5CYII=', 'base64')], { type: 'image/png' }), 'photo-fixture.png');
        const uploaded = await api('/students/upload-document', photoUser, form, 'POST');
        assert.equal(uploaded.status, 200, JSON.stringify(uploaded.data));
        uploadedFiles.push(path.join(__dirname, '../uploads', path.basename(uploaded.data.fileUrl)));
        const doc = uploaded.data.profileDocuments.find(doc => doc.docType === type);
        assert.equal(doc.status, 'PENDING');
        assert.equal(doc.marksOrRank, '');
      }
      const saved = await api('/students/profile', photoUser, { dateOfBirth: '', tenthMarks: '', interMarks: '' });
      assert.equal(saved.status, 200);
      assert.equal(saved.data.profileDocuments.length, 2);
      const data = await dashboard();
      const photos = data.pendingQueue.filter(doc => doc.rollNumber === photoStudent.rollNumber);
      assert.equal(photos.length, 2);
      assert.deepEqual(photos.map(doc => doc.docType).sort(), ['interMarks', 'tenthMarks']);
      assert(photos.every(doc => doc.status === 'PENDING' && doc.proofUrl.endsWith('.png')));
      assert.equal(data.students.find(row => row.rollNumber === photoStudent.rollNumber).pendingUploads, 2);
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    for (const filename of uploadedFiles) if (fs.existsSync(filename)) fs.unlinkSync(filename);
    await db.close();
  }
});
