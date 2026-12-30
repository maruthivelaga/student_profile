'use strict';
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_DRIVER: 'postgres',
  APP_ALLOW_WRITES: '',
  REDIS_DISABLED: 'true',
  JWT_SECRET: 'synthetic-student-agent-test-secret',
  CURRENT_ACADEMIC_YEAR: '2026',
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../database/pool');
const { load } = require('../database/catalog');
const { schemaSQL } = require('../database/schema');

test('student information agent answers guided queries within each role scope', async t => {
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
    const model = name => require(`../dist/models/${name}`).default;
    const User = model('User');
    const Student = model('Student');
    const Attendance = model('Attendance');
    const Academic = model('Academic');

    const staff = async (role, extra = {}) =>
      User.create({ name: `${role} user`, email: `${role.toLowerCase()}@agent.test`, password: 'secret', role, ...extra });
    const admin = await staff('ADMIN');
    const hod = await staff('HOD', { department: 'CSE' });
    const counsellor = await staff('COUNSELLOR', { empCode: 'C1' });
    const unassigned = await staff('FACULTY');
    const deo = await staff('DEO');

    const student = async (name, rollNumber, extra) => {
      const user = await User.create({ name, email: `${rollNumber}@agent.test`, password: 'secret', role: 'STUDENT' });
      return Student.create({ userId: user._id, rollNumber, branch: extra.department, year: 3, section: 'A', ...extra });
    };
    const alice = await student('Alice Kumar', 'R001', { department: 'CSE', counselorEmpCode: 'C1' });
    const bob = await student('Bob Rao', 'R002', { department: 'CSE' });
    const carol = await student('Carol Devi', 'R003', { department: 'ECE' });

    for (const [s, semester, attended] of [[alice, 3, 90], [bob, 3, 50], [carol, 3, 80], [alice, 5, 10]]) {
      await Attendance.create({ studentId: s._id, semester, subjectCode: 'CS1', subjectName: 'Data Structures', attended, total: 100 });
    }
    await Academic.create({ studentId: alice._id, semester: 3, sgpa: 9, activeBacklogs: 0,
      subjects: [{ code: 'CS1', name: 'Data Structures', internalMarks: 40, externalMarks: 50, totalMarks: 90, grade: 'A' }] });
    await Academic.create({ studentId: bob._id, semester: 3, sgpa: 5, activeBacklogs: 2, subjects: [] });

    const app = express();
    app.use('/mad/agent', require('../dist/routes/agentRoutes').default);
    server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const base = `http://127.0.0.1:${server.address().port}/mad/agent`;
    const get = async (user, path) => {
      const headers = user ? { Authorization: `Bearer ${jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET)}` } : {};
      const response = await fetch(base + path, { headers });
      return { status: response.status, body: await response.json() };
    };
    // Students now in Year 3 were in Year 2 during 2025-26.
    const cohort = 'academicYear=2025&year=2&semester=3&department=ALL&section=ALL';
    const rolls = body => body.tables.find(table => /All students|Students|Semester results/.test(table.title)).rows.map(r => r.rollNumber);

    await t.test('requires a staff login', async () => {
      assert.equal((await get(null, '/context')).status, 401);
      assert.equal((await get(deo, '/context')).status, 403);
    });

    await t.test('walks the guided steps', async () => {
      const context = await get(admin, '/context');
      assert.equal(context.body.studentCount, 3);
      assert.deepEqual(context.body.academicYears[1], { value: 2025, label: '2025-26', years: [1, 2, 3] });
      const options = await get(admin, '/options?academicYear=2025&year=2&department=CSE');
      assert.deepEqual(options.body.departments, [{ value: 'CSE', count: 2 }, { value: 'ECE', count: 1 }]);
      assert.deepEqual(options.body.sections, [{ value: 'A', count: 2 }]);
    });

    await t.test('reports every category from the selected semester only', async () => {
      const attendance = await get(admin, `/report?category=attendance&${cohort}`);
      assert.equal(attendance.status, 200);
      assert.equal(attendance.body.tables[0].title, 'Below 75%');
      assert.deepEqual(attendance.body.tables[0].rows.map(r => [r.rollNumber, r.pct]), [['R002', 50]]);
      const marks = await get(admin, `/report?category=marks&${cohort}`);
      assert.equal(marks.body.tables[0].rows[0].sgpa3, 9);
      assert.equal(marks.body.tables[1].rows[0].grades, 'A: 1');
      const performance = await get(admin, `/report?category=performance&${cohort}`);
      assert.equal(performance.body.summary.find(s => s.label === 'Average CGPA').value, 7);
      const details = await get(admin, `/report?category=details&${cohort}`);
      assert.deepEqual(rolls(details.body), ['R001', 'R002', 'R003']);
    });

    await t.test('limits each role to its own students', async () => {
      const path = `/report?category=details&${cohort}`;
      assert.deepEqual(rolls((await get(hod, path)).body), ['R001', 'R002']);
      assert.deepEqual(rolls((await get(counsellor, path)).body), ['R001']);
      assert.equal((await get(unassigned, path)).body.tables.length, 0);
      assert.equal((await get(hod, path.replace('department=ALL', 'department=ECE'))).body.tables.length, 0);
      assert.equal((await get(hod, `/students/${carol._id}`)).status, 404);
      assert.equal((await get(counsellor, '/students?q=R00')).body.matches.length, 1);
    });

    await t.test('finds a student by name or number and returns the full record', async () => {
      assert.deepEqual((await get(admin, '/students?q=carol')).body.matches.map(m => m.rollNumber), ['R003']);
      assert.equal((await get(admin, '/students?q=r00')).body.matches.length, 3);
      assert.equal((await get(admin, '/students?q=.*')).body.matches.length, 0);
      const profile = await get(admin, `/students/${alice._id}`);
      assert.equal(profile.body.title, 'Alice Kumar (R001)');
      assert.ok(profile.body.tables.some(table => table.title === 'Subject marks'));
      assert.ok(!JSON.stringify(profile.body).includes('password'));
    });

    await t.test('serves a student page read-only and within scope', async () => {
      const Profile = model('Profile');
      const page = await get(counsellor, `/students/${alice._id}/profile`);
      assert.equal(page.body.user.name, 'Alice Kumar');
      assert.equal(page.body.student.rollNumber, 'R001');
      assert.ok(!JSON.stringify(page.body).includes('password'));
      assert.equal(await Profile.countDocuments({}), 0, 'viewing must not create a profile');
      const dashboard = await get(counsellor, `/students/${alice._id}/dashboard?year=2`);
      assert.equal(dashboard.status, 200);
      assert.equal(dashboard.body.summary.attendancePct, 90);
      assert.equal((await get(counsellor, `/students/${alice._id}/score`)).status, 200);
      for (const part of ['profile', 'dashboard', 'score']) {
        assert.equal((await get(hod, `/students/${carol._id}/${part}`)).status, 404, part);
        assert.equal((await get(deo, `/students/${alice._id}/${part}`)).status, 403, part);
      }
      assert.deepEqual((await get(hod, '/context')).body.departments, ['CSE']);

      await model('Project').create({ studentId: alice._id, projectTitle: 'Alice project', projectDescription: 'x',
        academicYear: 2, projectLevel: 'Department', studentSelectedLevel: 'Department', projectDuration: '1 month', teamMembers: '1' });
      await model('Project').create({ studentId: carol._id, projectTitle: 'Carol project', projectDescription: 'x',
        academicYear: 2, projectLevel: 'Department', studentSelectedLevel: 'Department', projectDuration: '1 month', teamMembers: '1' });
      const own = await get(counsellor, `/students/${alice._id}/achievements?studentId=${carol._id}`);
      assert.equal(own.status, 200);
      assert.deepEqual(own.body.achievements.map(a => a.title), ['Alice project']);
      assert.equal((await get(hod, `/students/${carol._id}/achievements`)).status, 404);
    });

    await t.test('summarizes a section without identifying the student', async () => {
      delete process.env.ANTHROPIC_API_KEY;
      const summary = section => get(counsellor, `/students/${alice._id}/summary?section=${section}`);
      for (const section of ['dashboard', 'personal', 'skills', 'marks', 'attendance', 'achievements',
        'projects', 'certifications', 'coCurricular', 'extraCurricular', 'coding', 'leadership', 'sports', 'placements']) {
        const result = await summary(section);
        assert.equal(result.status, 200, section);
        assert.equal(result.body.source, 'records');
        assert.ok(result.body.lines.length, section);
        assert.ok(!/Alice Kumar|R001|@agent\.test/.test(JSON.stringify(result.body)), section);
      }
      assert.match((await summary('projects')).body.lines.join(' '), /1 project submission.*Alice project/);
      assert.match((await summary('certifications')).body.lines[0], /No certification/);
      assert.match((await summary('marks')).body.lines[0], /CGPA 9/);
      assert.equal((await summary('nope')).status, 400);
      assert.equal((await get(hod, `/students/${carol._id}/summary?section=marks`)).status, 404);
    });

    await t.test('rejects invalid selections', async () => {
      for (const path of [
        `/report?category=nope&${cohort}`,
        '/report?category=marks&academicYear=2023&year=2&semester=3&department=ALL&section=ALL',
        '/report?category=marks&academicYear=2025&year=2&semester=5&department=ALL&section=ALL',
        '/students?q=a',
        '/students/not-an-id',
      ]) assert.equal((await get(admin, path)).status, 400, path);
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.close();
  }
});
