if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const XLSX = require('xlsx');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function verify() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  console.log('Connecting to MongoDB...');
  await mongoose.connect(uri);
  const Student = mongoose.model('Student', new mongoose.Schema({}, { strict: false }), 'students');
  const Academic = mongoose.model('Academic', new mongoose.Schema({}, { strict: false }), 'academics');

  // Query only academic records with activeBacklogs > 0
  console.log('Fetching active backlog records from DB...');
  const activeRecords = await Academic.find({ activeBacklogs: { $gt: 0 } }).lean();
  console.log(`Found ${activeRecords.length} academic records with active backlogs.`);

  const studentIds = activeRecords.map(a => a.studentId);
  const students = await Student.find({ _id: { $in: studentIds } }).select('_id rollNumber year section').lean();
  const studentById = new Map();
  students.forEach(s => studentById.set(s._id.toString(), s));

  const dbSummaryByYear = {
    2: { studentsWithBacklogs: 0, totalBacklogs: 0, totalR: 0, totalI: 0 },
    3: { studentsWithBacklogs: 0, totalBacklogs: 0, totalR: 0, totalI: 0 },
    4: { studentsWithBacklogs: 0, totalBacklogs: 0, totalR: 0, totalI: 0 },
  };

  activeRecords.forEach(ac => {
    const s = studentById.get(ac.studentId.toString());
    const yr = s ? s.year : (ac.semester <= 2 ? 2 : ac.semester <= 4 ? 3 : 4);
    if (dbSummaryByYear[yr]) {
      dbSummaryByYear[yr].studentsWithBacklogs++;
      dbSummaryByYear[yr].totalBacklogs += ac.activeBacklogs || 0;
      dbSummaryByYear[yr].totalR += ac.rGradeCount || 0;
      dbSummaryByYear[yr].totalI += ac.iGradeCount || 0;
    }
  });

  console.log('\n================ DB ACTIVE BACKLOGS SUMMARY ================');
  console.log(JSON.stringify(dbSummaryByYear, null, 2));

  // Check Excel summary
  const wb = XLSX.readFile(path.join(__dirname, '../../II,III&IV B.Tech backlog details.xls'));
  const excelSummaryByYear = {
    2: { studentsWithBacklogs: 0, totalBacklogs: 0, totalR: 0, totalI: 0 },
    3: { studentsWithBacklogs: 0, totalBacklogs: 0, totalR: 0, totalI: 0 },
    4: { studentsWithBacklogs: 0, totalBacklogs: 0, totalR: 0, totalI: 0 },
  };

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
    const yr = sheetName.includes('II') && !sheetName.includes('III') ? 2 : sheetName.includes('III') ? 3 : 4;
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row[1] || String(row[1]).trim().length < 5) continue;
      const r = Number(row[6]) || 0;
      const ic = Number(row[7]) || 0;
      const tot = Number(row[8]) || (r + ic);
      if (tot > 0) {
        excelSummaryByYear[yr].studentsWithBacklogs++;
        excelSummaryByYear[yr].totalBacklogs += tot;
        excelSummaryByYear[yr].totalR += r;
        excelSummaryByYear[yr].totalI += ic;
      }
    }
  }

  console.log('\n================ EXCEL BACKLOGS SUMMARY ================');
  console.log(JSON.stringify(excelSummaryByYear, null, 2));

  // Compare
  let allMatched = true;
  for (const yr of [2, 3, 4]) {
    const db = dbSummaryByYear[yr];
    const ex = excelSummaryByYear[yr];
    if (db.studentsWithBacklogs !== ex.studentsWithBacklogs || db.totalBacklogs !== ex.totalBacklogs || db.totalR !== ex.totalR || db.totalI !== ex.totalI) {
      allMatched = false;
      console.error(`❌ Mismatch for Year ${yr}!`);
    } else {
      console.log(`✅ Year ${yr} perfectly matches Excel! (${db.studentsWithBacklogs} students, ${db.totalBacklogs} backlogs: ${db.totalR} R, ${db.totalI} I)`);
    }
  }

  if (allMatched) {
    console.log('\n🎯 ALL YEARS MATCH THE EXCEL FILE 100%!');
  }

  await mongoose.disconnect();
}

verify().catch(console.error);
