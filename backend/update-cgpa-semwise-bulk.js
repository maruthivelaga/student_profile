if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
/**
 * update-cgpa-semwise-bulk.js  <- FASTER bulk-write version
 * Updates Academic (semester-wise SGPA), hostelerStatus, gender
 * for Year 2, 3, 4 students from "CGPA List.xlsx"
 *
 * Run from backend/ directory: node update-cgpa-semwise-bulk.js
 */

'use strict';

const path = require('path');
const XLSX  = require('xlsx');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const mongoose = require('mongoose');
const { Schema } = mongoose;

const StudentSchema = new Schema({
  userId:         { type: Schema.Types.ObjectId, ref: 'User' },
  rollNumber:     String,
  branch:         String,
  department:     String,
  year:           Number,
  section:        String,
  hostelerStatus: { type: String, default: '' },
  gender:         { type: String, default: '' },
  overallScore:   Number,
}, { strict: false, timestamps: true, collection: 'students' });

const AcademicSchema = new Schema({
  studentId:       { type: Schema.Types.ObjectId, ref: 'Student' },
  semester:        Number,
  sgpa:            Number,
  activeBacklogs:  { type: Number, default: 0 },
  clearedBacklogs: { type: Number, default: 0 },
  rGradeCount:     { type: Number, default: 0 },
  iGradeCount:     { type: Number, default: 0 },
  crtAttendance:   { type: Number, default: 0 },
  crtPerformance:  { type: Number, default: 0 },
  subjects:        { type: Array,  default: [] },
}, { strict: false, timestamps: true, collection: 'academics' });

const cleanRoll       = v => String(v || '').trim().toUpperCase();
const cleanSGPA       = v => {
  const n = parseFloat(String(v || '').replace(/[^0-9.]/g, ''));
  return isNaN(n) || n <= 0 ? null : Number(n.toFixed(2));
};
const normalizeGender = v => {
  const s = String(v || '').trim().toUpperCase();
  return s === 'M' ? 'M' : s === 'F' ? 'F' : '';
};
const normalizeHost   = v => {
  const s = String(v || '').trim().toUpperCase();
  return s === 'H' ? 'H' : s === 'D' ? 'D' : '';
};

// col indices (0-based, header:1 mode):
const SHEET_CFG = {
  IV:  { rollCol: 1, sems: { 1:5, 2:6, 3:7, 4:8, 5:9, 6:10 }, hostCol: 12, genCol: 13 },
  III: { rollCol: 1, sems: { 1:5, 2:6, 3:7, 4:8             }, hostCol: 10, genCol: 11 },
  II:  { rollCol: 1, sems: { 1:5, 2:6                        }, hostCol:  8, genCol:  9 },
};

async function main () {
  const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!MONGO_URI) { console.error('MONGO_URI not set'); process.exit(1); }

  console.log('Connecting...');
  await mongoose.connect(MONGO_URI);
  console.log('Connected\n');

  const Student = mongoose.model('Student', StudentSchema);
  const Academic = mongoose.model('Academic', AcademicSchema);

  const wb = XLSX.readFile(path.join(__dirname, '..', 'CGPA List.xlsx'));

  // Collect all roll numbers across sheets
  const allRolls = new Set();
  const sheetRows = {};

  for (const sheetName of wb.SheetNames) {
    const cfg = SHEET_CFG[sheetName];
    if (!cfg) continue;
    const ws  = wb.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const rows = raw.slice(4).filter(r => r[cfg.rollCol] && String(r[cfg.rollCol]).trim());
    sheetRows[sheetName] = rows;
    rows.forEach(r => allRolls.add(cleanRoll(r[cfg.rollCol])));
  }

  console.log(`Total unique rolls to look up: ${allRolls.size}`);

  // Fetch all matching students in bulk chunks
  const rollArr = [...allRolls];
  const CHUNK = 500;
  const rollToStudent = new Map();

  for (let i = 0; i < rollArr.length; i += CHUNK) {
    const chunk = rollArr.slice(i, i + CHUNK);
    const found = await Student.find({ rollNumber: { $in: chunk } }).select('_id rollNumber').lean();
    found.forEach(s => rollToStudent.set(s.rollNumber.toUpperCase(), s));

    const foundSet = new Set(found.map(s => s.rollNumber.toUpperCase()));
    const missing  = chunk.filter(r => !foundSet.has(r));
    if (missing.length) {
      const byRegex = await Student.find({
        rollNumber: { $in: missing.map(r => new RegExp(`^${r.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}$`, 'i')) }
      }).select('_id rollNumber').lean();
      byRegex.forEach(s => rollToStudent.set(s.rollNumber.toUpperCase(), s));
    }
  }

  console.log(`Matched ${rollToStudent.size} / ${allRolls.size} students in DB\n`);

  let totalStudentUpdate = 0, totalAcademic = 0, totalNotFound = 0;
  const notFound = [];

  for (const sheetName of wb.SheetNames) {
    const cfg  = SHEET_CFG[sheetName];
    if (!cfg) continue;
    const rows = sheetRows[sheetName];

    const studentBulk  = [];
    const academicBulk = [];
    let   sheetNF      = 0;

    for (const row of rows) {
      const roll       = cleanRoll(row[cfg.rollCol]);
      const studentDoc = rollToStudent.get(roll);
      if (!studentDoc) { sheetNF++; notFound.push(roll); continue; }

      const gender   = normalizeGender(row[cfg.genCol]);
      const hosteler = normalizeHost(row[cfg.hostCol]);
      const patch    = {};
      if (gender)   patch.gender        = gender;
      if (hosteler) patch.hostelerStatus = hosteler;

      if (Object.keys(patch).length) {
        studentBulk.push({
          updateOne: { filter: { _id: studentDoc._id }, update: { $set: patch } }
        });
      }

      for (const [semStr, colIdx] of Object.entries(cfg.sems)) {
        const sgpa    = cleanSGPA(row[colIdx]);
        if (sgpa === null) continue;
        const semester = parseInt(semStr, 10);

        academicBulk.push({
          updateOne: {
            filter: { studentId: studentDoc._id, semester },
            update: {
              $set:         { sgpa },
              $setOnInsert: {
                studentId: studentDoc._id, semester,
                activeBacklogs: 0, clearedBacklogs: 0,
                rGradeCount: 0, iGradeCount: 0,
                crtAttendance: 0, crtPerformance: 0, subjects: [],
              },
            },
            upsert: true,
          }
        });
      }
    }

    if (studentBulk.length) {
      const r = await Student.bulkWrite(studentBulk, { ordered: false });
      totalStudentUpdate += r.modifiedCount;
      console.log(`Sheet ${sheetName}: Student demographics updated: ${r.modifiedCount}`);
    }
    if (academicBulk.length) {
      const r = await Academic.bulkWrite(academicBulk, { ordered: false });
      const count = r.upsertedCount + r.modifiedCount;
      totalAcademic += count;
      console.log(`Sheet ${sheetName}: Academic records upserted: ${r.upsertedCount}, updated: ${r.modifiedCount}`);
    }
    totalNotFound += sheetNF;
    console.log(`Sheet ${sheetName}: Not found in DB: ${sheetNF}\n`);
  }

  console.log('=========================================');
  console.log(`Student demographics updated : ${totalStudentUpdate}`);
  console.log(`Academic semester records    : ${totalAcademic}`);
  console.log(`Roll numbers not in DB       : ${totalNotFound}`);
  if (notFound.length) {
    console.log('\nFirst 30 not found:');
    notFound.slice(0, 30).forEach(r => console.log('  ', r));
  }

  await mongoose.disconnect();
  console.log('\nDisconnected. Done.');
}

main().catch(err => { console.error('Fatal:', err.message); process.exit(1); });
