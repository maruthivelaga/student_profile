if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
/**
 * update-cgpa-semwise.js
 * Updates Academic (semester-wise SGPA), hostelerStatus, and gender
 * for Year 2, 3, 4 students from "CGPA List.xlsx"
 *
 * Run from backend/ directory: node ../update-cgpa-semwise.js
 */

'use strict';

const path = require('path');
const XLSX = require('xlsx');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const mongoose = require('mongoose');
const { Schema } = mongoose;

// ── Minimal schemas (match existing collections) ─────────────────────────────
const StudentSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User' },
  rollNumber: String,
  branch: String,
  department: String,
  year: Number,
  section: String,
  hostelerStatus: { type: String, enum: ['H', 'D', ''], default: '' },
  gender: { type: String, enum: ['M', 'F', ''], default: '' },
  overallScore: Number,
}, { strict: false, timestamps: true, collection: 'students' });

const AcademicSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: 'Student' },
  semester: Number,
  sgpa: Number,
  activeBacklogs: { type: Number, default: 0 },
  clearedBacklogs: { type: Number, default: 0 },
  rGradeCount: { type: Number, default: 0 },
  iGradeCount: { type: Number, default: 0 },
  crtAttendance: { type: Number, default: 0 },
  crtPerformance: { type: Number, default: 0 },
  subjects: { type: Array, default: [] },
}, { strict: false, timestamps: true, collection: 'academics' });

// ── Helpers ───────────────────────────────────────────────────────────────────
const cleanRoll = (v) => String(v || '').trim().toUpperCase();
const cleanSGPA = (v) => {
  const n = parseFloat(String(v || '').replace(/[^0-9.]/g, ''));
  return isNaN(n) || n <= 0 ? null : Number(n.toFixed(2));
};
const normalizeGender = (v) => {
  const s = String(v || '').trim().toUpperCase();
  if (s === 'M') return 'M';
  if (s === 'F') return 'F';
  return '';
};
const normalizeHosteler = (v) => {
  const s = String(v || '').trim().toUpperCase();
  if (s === 'H') return 'H';
  if (s === 'D') return 'D';
  return '';
};

// ── Sheet config ──────────────────────────────────────────────────────────────
// Columns (0-indexed from sheet_to_json with header:1):
//   Sheet IV  : REGD[1], Sem1[5], Sem2[6], Sem3[7], Sem4[8], Sem5[9], Sem6[10], CGPA[11], Hosteler[12], Gender[13]
//   Sheet III : REGD[1], Sem1[5], Sem2[6], Sem3[7], Sem4[8], CGPA[9], Hosteler[10], Gender[11]
//   Sheet II  : REGD[1], Sem1[5], Sem2[6], CGPA[7], Hosteler[8], Gender[9]
const SHEET_CONFIG = {
  IV:  { rollCol: 1, semesters: { 1:5, 2:6, 3:7, 4:8, 5:9, 6:10 }, hostelerCol: 12, genderCol: 13 },
  III: { rollCol: 1, semesters: { 1:5, 2:6, 3:7, 4:8             }, hostelerCol: 10, genderCol: 11 },
  II:  { rollCol: 1, semesters: { 1:5, 2:6                        }, hostelerCol:  8, genderCol:  9 },
};

async function main() {
  const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!MONGO_URI) { console.error('❌ MONGO_URI not in backend/.env'); process.exit(1); }

  console.log('🔌 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('✅ Connected\n');

  const Student = mongoose.model('Student', StudentSchema);
  const Academic = mongoose.model('Academic', AcademicSchema);

  const xlsxPath = path.join(__dirname, '..', 'CGPA List.xlsx');
  const wb = XLSX.readFile(xlsxPath);

  let totalProcessed = 0, totalNotFound = 0, semUpdated = 0, semCreated = 0;
  const notFoundRolls = [];

  for (const sheetName of wb.SheetNames) {
    const cfg = SHEET_CONFIG[sheetName];
    if (!cfg) { console.log(`⚠️  Skipping unknown sheet: ${sheetName}`); continue; }

    const ws = wb.Sheets[sheetName];
    const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    // First 4 rows are headers — skip them
    const dataRows = rawData.slice(4).filter(r => r[cfg.rollCol] && String(r[cfg.rollCol]).trim());

    console.log(`\n📋 Sheet "${sheetName}": ${dataRows.length} student rows`);
    let sheetOk = 0, sheetNF = 0;

    for (const row of dataRows) {
      const rollNumber = cleanRoll(row[cfg.rollCol]);
      if (!rollNumber) continue;

      const gender = normalizeGender(row[cfg.genderCol]);
      const hostelerStatus = normalizeHosteler(row[cfg.hostelerCol]);

      // Find student (roll numbers may differ in case)
      const student = await Student.findOne({
        rollNumber: { $regex: new RegExp(`^${rollNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
      }).lean();

      if (!student) {
        sheetNF++;
        notFoundRolls.push(rollNumber);
        continue;
      }

      // 1) Update Student demographics
      const studentPatch = {};
      if (hostelerStatus) studentPatch.hostelerStatus = hostelerStatus;
      if (gender)         studentPatch.gender         = gender;
      if (Object.keys(studentPatch).length) {
        await Student.updateOne({ _id: student._id }, { $set: studentPatch });
      }

      // 2) Update / create semester Academic records
      for (const [semNumStr, colIdx] of Object.entries(cfg.semesters)) {
        const sgpa = cleanSGPA(row[colIdx]);
        if (sgpa === null) continue; // blank or 0 — skip

        const semester = parseInt(semNumStr, 10);
        const existing = await Academic.findOne({ studentId: student._id, semester });
        if (existing) {
          await Academic.updateOne({ studentId: student._id, semester }, { $set: { sgpa } });
          semUpdated++;
        } else {
          await Academic.create({
            studentId: student._id,
            semester,
            sgpa,
            activeBacklogs: 0,
            clearedBacklogs: 0,
            rGradeCount: 0,
            iGradeCount: 0,
            crtAttendance: 0,
            crtPerformance: 0,
            subjects: [],
          });
          semCreated++;
        }
      }

      sheetOk++;
      totalProcessed++;
    }

    console.log(`   ✅ Matched & updated: ${sheetOk}   ❌ Not in DB: ${sheetNF}`);
    totalNotFound += sheetNF;
  }

  console.log('\n══════════════════════════════════════════════');
  console.log(`✅ Students processed       : ${totalProcessed}`);
  console.log(`❌ Students not found in DB : ${totalNotFound}`);
  console.log(`🔄 Semester records updated : ${semUpdated}`);
  console.log(`➕ Semester records created : ${semCreated}`);
  if (notFoundRolls.length) {
    console.log('\n⚠️  First 30 roll numbers not found:');
    notFoundRolls.slice(0, 30).forEach(r => console.log('   ', r));
  }

  await mongoose.disconnect();
  console.log('\n🔌 Disconnected. Done ✔');
}

main().catch(err => { console.error('❌ Fatal:', err.message); process.exit(1); });
