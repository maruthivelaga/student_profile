'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startDemo } = require('../scripts/local-demo');

test('the loopback demo supports login, proof approval, isolated uploads and persistent restart without an external database', async () => {
  const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'profile-local-demo-test-'));
  let demo;
  try {
    process.env.DATABASE_URL = 'postgresql://do-not-connect.invalid/production';
    process.env.SERVER_MIGRATION_PROFILE_FILE = 'do-not-read.env';
    demo = await startDemo({ dataRoot, port: 0 });
    assert.equal(demo.server.address().address, '127.0.0.1');
    assert.equal(process.env.DATABASE_URL, '');
    assert.equal(process.env.APP_ALLOW_WRITES, '');
    assert.equal(process.env.REDIS_DISABLED, 'true');
    assert.equal(require('../database/pool').syntheticWritesEnabled(), true);
    await assert.rejects(() => startDemo({ dataRoot, port: 0 }), /already running/);
    async function api(route, token, body, method = body === undefined ? 'GET' : 'POST') {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
      const response = await fetch(`http://127.0.0.1:${demo.port}${route}`, { method, headers,
        body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) });
      const data = await response.json();
      assert.equal(response.status, 200, JSON.stringify(data));
      return data;
    }
    assert.equal((await api('/health')).status, 'OK');
    const admin = await api('/mad/auth/login', null, demo.credentials.admin);
    assert.equal(admin.user.role, 'ADMIN');
    const student = await api('/mad/auth/login', null, demo.credentials.student);
    const counsellor = await api('/mad/auth/login', null, { email: demo.credentials.counsellor.empCode, password: demo.credentials.counsellor.password });
    let queue = await api('/mad/counsellor/dashboard', counsellor.accessToken);
    assert.equal(queue.pendingQueue.length, 2);
    assert.equal(queue.students.length, 1);
    const document = queue.pendingQueue.find(doc => doc.docType === 'tenthMarks');
    await api('/mad/counsellor/approve', counsellor.accessToken,
      { moduleType: 'profile_doc', itemId: document.id, revision: document.revision }, 'PUT');
    const reviewed = await api('/mad/students/profile', student.accessToken);
    assert.equal(reviewed.profileDocuments.find(doc => doc.docType === 'tenthMarks').status, 'APPROVED');
    const image = fs.readFileSync(path.join(dataRoot, 'uploads/demo-inter.png'));
    const form = new FormData();
    form.append('docType', 'tenthMarks');
    form.append('marksOrRank', '98%');
    form.append('document', new Blob([image], { type: 'image/png' }), 'replacement.png');
    const uploaded = await api('/mad/students/upload-document', student.accessToken, form);
    assert.equal(uploaded.profileDocuments.find(doc => doc.docType === 'tenthMarks').status, 'PENDING');
    assert(fs.existsSync(path.join(dataRoot, 'uploads', path.basename(uploaded.fileUrl))));
    assert.equal(require('../dist/config/uploadStorage').getUploadDirectory(), path.join(dataRoot, 'uploads'));
    const served = await fetch(`http://127.0.0.1:${demo.port}/uploads/${path.basename(uploaded.fileUrl)}`);
    assert.equal(served.status, 200);
    assert.deepEqual(Buffer.from(await served.arrayBuffer()), image);
    await demo.stop();
    demo = await startDemo({ dataRoot, port: 0 });
    const persisted = await api('/mad/students/profile', student.accessToken);
    assert.equal(persisted.profile.tenthMarksImageUrl, uploaded.fileUrl);
    assert.equal(persisted.profile.tenthMarks, '98%');
    queue = await api('/mad/counsellor/dashboard', counsellor.accessToken);
    assert.equal(queue.pendingQueue.length, 2);
    assert.equal(queue.students.length, 1);
  } finally {
    if (demo) await demo.stop();
    const absoluteRoot = path.resolve(dataRoot);
    assert(absoluteRoot.startsWith(path.resolve(os.tmpdir()) + path.sep));
    assert(path.basename(absoluteRoot).startsWith('profile-local-demo-test-'));
    fs.rmSync(absoluteRoot, { recursive: true, force: true });
  }
});
