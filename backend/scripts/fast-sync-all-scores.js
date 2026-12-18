if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const dns = require('dns');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

async function fastSyncAllScores() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error('MONGO_URI is missing');
    process.exit(1);
  }
  if (mongoUri.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }

  console.log('Connecting to MongoDB...');
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB!');
  const db = mongoose.connection.db;

  const CHUNK_SIZE = 1000;

  async function chunkedBulkWrite(collectionName, ops) {
    if (!ops || ops.length === 0) return;
    console.log(`Writing ${ops.length} ops to ${collectionName}...`);
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const slice = ops.slice(i, i + CHUNK_SIZE);
      await db.collection(collectionName).bulkWrite(slice, { ordered: false });
    }
  }

  // 1. Sync Project Scores
  console.log('\n--- 1. Syncing Project Scores ---');
  const approvedProjects = await db.collection('projects').find(
    { status: 'APPROVED' },
    { projection: { studentId: 1, academicYear: 1, facultyApprovedScore: 1, calculatedScore: 1 } }
  ).toArray();
  console.log(`Found ${approvedProjects.length} approved projects.`);
  
  const studentProjectMap = new Map();
  for (const p of approvedProjects) {
    const sId = p.studentId.toString();
    const yr = Number(p.academicYear || 1);
    const key = `${sId}_${yr}`;
    if (!studentProjectMap.has(key)) {
      studentProjectMap.set(key, { studentId: p.studentId, academicYear: yr, totalPoints: 0 });
    }
    const scoreVal = p.facultyApprovedScore !== undefined && p.facultyApprovedScore !== null ? p.facultyApprovedScore : (p.calculatedScore || 2);
    studentProjectMap.get(key).totalPoints += scoreVal;
  }

  const projectBulk = [];
  for (const [key, data] of studentProjectMap.entries()) {
    const maxCap = (data.academicYear === 1 || data.academicYear === 2) ? 0 : (data.academicYear === 3 ? 10 : 15);
    const score = Math.min(data.totalPoints, maxCap);
    projectBulk.push({
      updateOne: {
        filter: { studentId: data.studentId, academicYear: data.academicYear },
        update: { $set: { totalPoints: data.totalPoints, score } },
        upsert: true
      }
    });
  }
  await chunkedBulkWrite('projectscores', projectBulk);

  // 2. Sync Certification Scores
  console.log('\n--- 2. Syncing Certification Scores ---');
  const approvedCerts = await db.collection('certifications').find(
    { status: 'APPROVED' },
    { projection: { studentId: 1, academicYear: 1, facultyApprovedScore: 1, calculatedScore: 1 } }
  ).toArray();
  console.log(`Found ${approvedCerts.length} approved certifications.`);
  
  const studentCertMap = new Map();
  for (const c of approvedCerts) {
    const sId = c.studentId.toString();
    const yr = Number(c.academicYear || 1);
    const key = `${sId}_${yr}`;
    if (!studentCertMap.has(key)) {
      studentCertMap.set(key, { studentId: c.studentId, academicYear: yr, totalPoints: 0 });
    }
    const scoreVal = c.facultyApprovedScore !== undefined && c.facultyApprovedScore !== null ? c.facultyApprovedScore : (c.calculatedScore || 2);
    studentCertMap.get(key).totalPoints += scoreVal;
  }

  const certBulk = [];
  for (const [key, data] of studentCertMap.entries()) {
    const maxCap = data.academicYear === 3 || data.academicYear === 4 ? 10 : 0;
    const score = Math.min(data.totalPoints, maxCap);
    certBulk.push({
      updateOne: {
        filter: { studentId: data.studentId, academicYear: data.academicYear },
        update: { $set: { totalPoints: data.totalPoints, score } },
        upsert: true
      }
    });
  }
  await chunkedBulkWrite('certificationscores', certBulk);

  // 3. Load DB records
  console.log('\n--- 3. Loading DB for Fast Recalculation ---');
  const [
    allStudents,
    allAcademics,
    allAttendances,
    allCo,
    allExtra,
    allCoding,
    allLead,
    allSports,
    allComm
  ] = await Promise.all([
    db.collection('students').find({}, { projection: { _id: 1, rollNumber: 1, year: 1 } }).toArray(),
    db.collection('academics').find({}, { projection: { studentId: 1, semester: 1, sgpa: 1, crtAttendance: 1, crtPerformance: 1 } }).toArray(),
    db.collection('attendances').find({}, { projection: { studentId: 1, semester: 1, attended: 1, total: 1 } }).toArray(),
    db.collection('cocurricularscores').find({}, { projection: { studentId: 1, academicYear: 1, score: 1 } }).toArray(),
    db.collection('extracurricularscores').find({}, { projection: { studentId: 1, academicYear: 1, score: 1 } }).toArray(),
    db.collection('codingchallengescores').find({}, { projection: { studentId: 1, academicYear: 1, score: 1 } }).toArray(),
    db.collection('leadershipscores').find({}, { projection: { studentId: 1, academicYear: 1, score: 1 } }).toArray(),
    db.collection('physicalfitnessscores').find({}, { projection: { studentId: 1, academicYear: 1, score: 1 } }).toArray(),
    db.collection('communicationscores').find({}, { projection: { studentId: 1, academicYear: 1, score: 1 } }).toArray(),
  ]);

  console.log(`Loaded ${allStudents.length} students, ${allAcademics.length} academics, ${allAttendances.length} attendances.`);

  const academicMap = new Map();
  allAcademics.forEach(a => {
    const sid = a.studentId.toString();
    if (!academicMap.has(sid)) academicMap.set(sid, []);
    academicMap.get(sid).push(a);
  });

  const attendanceMap = new Map();
  allAttendances.forEach(a => {
    const sid = a.studentId.toString();
    if (!attendanceMap.has(sid)) attendanceMap.set(sid, []);
    attendanceMap.get(sid).push(a);
  });

  const projsMap = new Map();
  approvedProjects.forEach(p => {
    const k = `${p.studentId.toString()}_${p.academicYear}`;
    const sc = p.facultyApprovedScore !== undefined && p.facultyApprovedScore !== null ? p.facultyApprovedScore : (p.calculatedScore || 2);
    projsMap.set(k, (projsMap.get(k) || 0) + sc);
  });

  const certsMap = new Map();
  approvedCerts.forEach(c => {
    const k = `${c.studentId.toString()}_${c.academicYear}`;
    const sc = c.facultyApprovedScore !== undefined && c.facultyApprovedScore !== null ? c.facultyApprovedScore : (c.calculatedScore || 2);
    certsMap.set(k, (certsMap.get(k) || 0) + sc);
  });

  const makeScoreMap = (list) => {
    const m = new Map();
    list.forEach(i => m.set(`${i.studentId.toString()}_${i.academicYear}`, i.score || 0));
    return m;
  };

  const coMap = makeScoreMap(allCo);
  const extraMap = makeScoreMap(allExtra);
  const codingMap = makeScoreMap(allCoding);
  const leadMap = makeScoreMap(allLead);
  const sportsMap = makeScoreMap(allSports);
  const commMap = makeScoreMap(allComm);

  const weights = {
    1: { cgpa: 50, attendance: 15, communication: 10, coding: 0, extracurricular: 10, certifications: 0, projects: 0, cocurricular: 10, leadership: 5, sports: 0, publications: 0, crtAttendance: 0, crtPerformance: 0, placementPrep: 0 },
    2: { cgpa: 40, attendance: 10, communication: 10, coding: 10, extracurricular: 10, certifications: 0, projects: 0, cocurricular: 10, leadership: 5, sports: 0, publications: 0, crtAttendance: 5, crtPerformance: 0, placementPrep: 0 },
    3: { cgpa: 30, attendance: 10, communication: 0, coding: 5, extracurricular: 5, certifications: 10, projects: 10, cocurricular: 5, leadership: 5, sports: 0, publications: 10, crtAttendance: 5, crtPerformance: 5, placementPrep: 0 },
    4: { cgpa: 30, attendance: 0, communication: 0, coding: 10, extracurricular: 5, certifications: 10, projects: 15, cocurricular: 5, leadership: 0, sports: 0, publications: 10, crtAttendance: 0, crtPerformance: 0, placementPrep: 15 }
  };

  const getCgpaPct = (cgpa) => {
    if (!cgpa || cgpa <= 0) return 0;
    if (cgpa >= 8.5) return 100;
    if (cgpa >= 7.5) return 90;
    if (cgpa >= 7.0) return 80;
    return 70;
  };

  const getAttPct = (pct) => {
    if (!pct || pct <= 0) return 0;
    if (pct > 90) return 100;
    if (pct >= 80) return 90;
    if (pct >= 75) return 80;
    if (pct >= 70) return 70;
    if (pct >= 65) return 60;
    return 50;
  };

  const getCrtAttMult = (pct) => {
    if (pct > 90) return 1.0;
    if (pct >= 80) return 0.8;
    if (pct >= 70) return 0.6;
    return 0.5;
  };

  const getCrtPerfMult = (score) => {
    if (score > 90) return 1.0;
    if (score >= 80) return 0.9;
    if (score >= 70) return 0.8;
    if (score >= 60) return 0.7;
    return 0.0;
  };

  const studentBulkOps = [];

  for (const student of allStudents) {
    const sIdStr = student._id.toString();
    const academics = academicMap.get(sIdStr) || [];
    const attendances = attendanceMap.get(sIdStr) || [];

    // Calculate Cumulative CGPA (prioritize official CGPA if present, else calculate)
    const validSgpas = academics.map(a => a.sgpa).filter(val => val !== undefined && val !== null && Number(val) > 0);
    const calculatedCgpa = validSgpas.length > 0 ? Number((validSgpas.reduce((a, b) => a + Number(b), 0) / validSgpas.length).toFixed(2)) : 0;
    const cumulativeCgpa = (student.cgpa !== undefined && student.cgpa !== null && Number(student.cgpa) > 0) ? Number(student.cgpa) : calculatedCgpa;

    // Calculate Current Academic Year Attendance Percentage
    const studentYear = Number(student.year || 1);
    const curSems = [studentYear * 2 - 1, studentYear * 2];
    let curAttendances = attendances.filter(a => curSems.includes(Number(a.semester)));
    if (curAttendances.length === 0) curAttendances = attendances;
    const curTotal = curAttendances.reduce((acc, curr) => acc + (Number(curr.total) || 0), 0);
    const curAttended = curAttendances.reduce((acc, curr) => acc + (Number(curr.attended) || 0), 0);
    const curAttendancePct = curTotal > 0 ? Number(((curAttended / curTotal) * 100).toFixed(1)) : 0;

    const yearScores = [];

    for (let yr = 1; yr <= 4; yr++) {
      const yw = weights[yr];
      const sems = [yr * 2 - 1, yr * 2];
      const yrAcademics = academics.filter(a => sems.includes(a.semester));
      const yrAttendances = attendances.filter(a => sems.includes(a.semester));

      const breakdown = {
        cgpa: 0,
        attendance: 0,
        communication: 0,
        coding: 0,
        extracurricular: 0,
        certifications: 0,
        projects: 0,
        cocurricular: 0,
        leadership: 0,
        sports: 0,
        publications: 0,
        crtAttendance: 0,
        crtPerformance: 0,
        placementPrep: 0
      };

      // CGPA
      if (yw.cgpa > 0) {
        const cgpas = yrAcademics.map(a => a.sgpa).filter(val => val !== undefined && val !== null && val > 0);
        if (cgpas.length > 0) {
          const avg = cgpas.reduce((a, b) => a + b, 0) / cgpas.length;
          breakdown.cgpa = Number(((getCgpaPct(avg) / 100) * yw.cgpa).toFixed(2));
        }
      }

      // Attendance
      if (yw.attendance > 0) {
        const total = yrAttendances.reduce((acc, curr) => acc + (Number(curr.total) || 0), 0);
        const attended = yrAttendances.reduce((acc, curr) => acc + (Number(curr.attended) || 0), 0);
        if (total > 0) {
          const pct = (attended / total) * 100;
          breakdown.attendance = Number(((getAttPct(pct) / 100) * yw.attendance).toFixed(2));
        }
      }

      // CRT Attendance
      if (yw.crtAttendance > 0) {
        const crtAtts = yrAcademics.map(a => a.crtAttendance).filter(v => v !== undefined && v !== null);
        if (crtAtts.length > 0) {
          const avg = crtAtts.reduce((a, b) => a + b, 0) / crtAtts.length;
          breakdown.crtAttendance = Number((getCrtAttMult(avg) * yw.crtAttendance).toFixed(2));
        }
      }

      // CRT Performance
      if (yw.crtPerformance > 0) {
        const crtPerfs = yrAcademics.map(a => a.crtPerformance).filter(v => v !== undefined && v !== null);
        if (crtPerfs.length > 0) {
          const avg = crtPerfs.reduce((a, b) => a + b, 0) / crtPerfs.length;
          breakdown.crtPerformance = Number((getCrtPerfMult(avg) * yw.crtPerformance).toFixed(2));
        }
      }

      // Activities
      const key = `${sIdStr}_${yr}`;
      if (yw.communication > 0) breakdown.communication = Math.min(commMap.get(key) || 0, yw.communication);
      if (yw.coding > 0) breakdown.coding = Math.min(codingMap.get(key) || 0, yw.coding);
      if (yw.extracurricular > 0) breakdown.extracurricular = Math.min(extraMap.get(key) || 0, yw.extracurricular);
      if (yw.certifications > 0) breakdown.certifications = Math.min(certsMap.get(key) || 0, yw.certifications);
      if (yw.projects > 0) breakdown.projects = Math.min(projsMap.get(key) || 0, yw.projects);
      if (yw.cocurricular > 0) breakdown.cocurricular = Math.min(coMap.get(key) || 0, yw.cocurricular);
      if (yw.leadership > 0) breakdown.leadership = Math.min(leadMap.get(key) || 0, yw.leadership);
      if (yw.sports > 0) breakdown.sports = Math.min(sportsMap.get(key) || 0, yw.sports);

      const rawAcademicPoints = (breakdown.cgpa || 0) + (breakdown.attendance || 0) + (breakdown.crtAttendance || 0) + (breakdown.crtPerformance || 0);
      const maxAcademicWeight = (yw.cgpa || 0) + (yw.attendance || 0) + (yw.crtAttendance || 0) + (yw.crtPerformance || 0);
      const normalizedAcademicScore = maxAcademicWeight > 0 ? (rawAcademicPoints / maxAcademicWeight) * 72.5 : 0;
      const activityPoints = (breakdown.communication || 0) + (breakdown.coding || 0) + (breakdown.extracurricular || 0) + (breakdown.certifications || 0) + (breakdown.projects || 0) + (breakdown.cocurricular || 0) + (breakdown.leadership || 0) + (breakdown.sports || 0) + (breakdown.publications || 0) + (breakdown.placementPrep || 0);

      const yrScore = Math.min(100, Number((normalizedAcademicScore + activityPoints).toFixed(2)));
      yearScores.push({
        year: yr,
        score: yrScore,
        breakdown
      });
    }

    const activeYearScores = yearScores.filter(y => y.score > 0);
    const toAvg = activeYearScores.length > 0 ? activeYearScores : yearScores;
    const overallScore = toAvg.length > 0 ? Number((toAvg.reduce((a, b) => a + b.score, 0) / toAvg.length).toFixed(2)) : 0;

    studentBulkOps.push({
      updateOne: {
        filter: { _id: student._id },
        update: { $set: { cgpa: cumulativeCgpa, attendancePct: curAttendancePct, overallScore, yearScores } }
      }
    });
  }

  await chunkedBulkWrite('students', studentBulkOps);

  // Verify Bandaru Akash
  const akash = await db.collection('students').findOne({ rollNumber: '231FA04867' });
  console.log('\n================ BANDARU AKASH VERIFICATION ================');
  console.log('Roll Number:', akash.rollNumber);
  console.log('Overall Score:', akash.overallScore);
  console.log('Year Scores:', JSON.stringify(akash.yearScores, null, 2));

  await mongoose.disconnect();
  console.log('\nAll scores successfully synchronized!');
}

if (require.main === module) {
  fastSyncAllScores().catch(err => {
    console.error('Sync failed:', err);
    process.exit(1);
  });
}

module.exports = { fastSyncAllScores };

