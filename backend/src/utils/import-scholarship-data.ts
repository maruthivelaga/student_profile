if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import dns from 'dns';
import XLSX from 'xlsx';

import Student from '../models/Student';
import Academic from '../models/Academic';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';
if (MONGO_URI.startsWith('mongodb+srv://')) {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

const filePaths = [
  path.join(process.cwd(), 'scholarship data.xlsx'),
  path.join(process.cwd(), '..', 'scholarship data.xlsx'),
  path.join(__dirname, '../../../scholarship data.xlsx'),
  '/app/project_root/scholarship data.xlsx',
];

function findExistingFile(paths: string[]): string | null {
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export const importScholarshipData = async (isDirectRun = true) => {
  try {
    console.log('==================================================');
    console.log('🎓 Starting Scholarship & Concession Import Script');
    console.log('==================================================');

    if (mongoose.connection.readyState !== 1) {
      console.log(`Connecting to MongoDB: ${MONGO_URI}...`);
      await mongoose.connect(MONGO_URI);
      console.log('✅ Connected to MongoDB successfully.\n');
    }

    const excelPath = findExistingFile(filePaths);
    if (!excelPath) {
      console.error('❌ Error: Could not find "scholarship data.xlsx".');
      if (isDirectRun) process.exit(1);
      return;
    }

    console.log(`📄 Found Excel file: ${excelPath}`);
    const wb = XLSX.readFile(excelPath);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    const scholarshipMap = new Map<string, number>();
    rows.forEach((r, idx) => {
      if (idx < 5 || !r || !r[1]) return;
      const regNo = String(r[1]).trim().toUpperCase();
      if (!regNo.match(/^[0-9]{2}[0-9A-Z]+/)) return;
      const initialConcession = Number(r[6] || 0);
      scholarshipMap.set(regNo, initialConcession);
    });

    console.log(`📊 Loaded ${scholarshipMap.size} student concession records from Excel.\n`);

    const students = await Student.find({}, { _id: 1, rollNumber: 1, year: 1 }).lean();
    console.log(`👥 Loaded ${students.length} student records from database.`);

    const allAcademics = await Academic.find({ sgpa: { $gt: 0 } }).lean();
    const acMap = new Map<string, any[]>();
    allAcademics.forEach(a => {
      const sId = a.studentId.toString();
      if (!acMap.has(sId)) acMap.set(sId, []);
      acMap.get(sId)!.push(a);
    });

    let updatedCount = 0;
    let totalRecipients = 0;
    let currentlyEligibleCount = 0;
    let currentlyLostCount = 0;

    const bulkOps: any[] = [];

    for (const s of students) {
      const roll = s.rollNumber ? s.rollNumber.trim().toUpperCase() : '';
      const initialConcession = scholarshipMap.get(roll) || 0;

      const studentAcs = (acMap.get(s._id.toString()) || []).sort((a, b) => Number(a.semester) - Number(b.semester));
      
      let isEligible = initialConcession > 0;
      let currentConcession = initialConcession;
      const history: any[] = [];

      studentAcs.forEach(ac => {
        const sem = Number(ac.semester);
        const sgpa = Number(ac.sgpa || 0);
        const backlogs = Number(ac.activeBacklogs || 0);

        let reason = '';
        if (initialConcession > 0) {
          if (isEligible) {
            if (sgpa < 7.0 || backlogs > 0) {
              isEligible = false;
              currentConcession = 0;
              reason = `Suspended (SGPA ${sgpa.toFixed(2)} < 7.0 ${backlogs > 0 ? `& ${backlogs} Active Backlog(s)` : ''})`;
            } else {
              reason = `Maintained (${initialConcession}% Concession - SGPA ${sgpa.toFixed(2)} >= 7.0 & 0 Backlogs)`;
            }
          } else {
            if (sgpa >= 7.0 && backlogs === 0) {
              isEligible = true;
              currentConcession = initialConcession;
              reason = `Restored (${initialConcession}% Concession - SGPA ${sgpa.toFixed(2)} >= 7.0 & 0 Backlogs)`;
            } else {
              reason = `Suspended (SGPA ${sgpa.toFixed(2)} < 7.0 ${backlogs > 0 ? `& ${backlogs} Active Backlog(s)` : ''})`;
            }
          }
        } else {
          isEligible = false;
          currentConcession = 0;
          reason = 'No Initial Concession';
        }

        history.push({
          semester: sem,
          sgpa,
          activeBacklogs: backlogs,
          eligible: isEligible,
          concessionPercentage: currentConcession,
          reason,
        });
      });

      if (initialConcession > 0) {
        totalRecipients++;
        if (isEligible) currentlyEligibleCount++;
        else currentlyLostCount++;
      }

      bulkOps.push({
        updateOne: {
          filter: { _id: s._id },
          update: {
            $set: {
              initialConcession,
              concessionPercentage: isEligible ? initialConcession : 0,
              scholarshipEligible: isEligible,
              scholarshipStatusHistory: history,
            },
          },
        },
      });
      updatedCount++;
    }

    if (bulkOps.length > 0) {
      console.log(`\nBulk updating ${bulkOps.length} student documents in MongoDB...`);
      const chunkSize = 1000;
      for (let i = 0; i < bulkOps.length; i += chunkSize) {
        await Student.bulkWrite(bulkOps.slice(i, i + chunkSize));
      }
    }

    console.log('\n==================================================');
    console.log('🎉 SUCCESS: Scholarship Import Completed!');
    console.log(`🎓 Total Scholarship Recipients (>0%): ${totalRecipients}`);
    console.log(`✅ Currently Maintaining Scholarship: ${currentlyEligibleCount}`);
    console.log(`⚠️ Currently Suspended Scholarship: ${currentlyLostCount}`);
    console.log('==================================================');

    if (isDirectRun) process.exit(0);
    return { totalRecipients, currentlyEligibleCount, currentlyLostCount };
  } catch (error: any) {
    console.error('❌ Error importing scholarship data:', error.message);
    if (isDirectRun) process.exit(1);
    throw error;
  }
};

if (require.main === module) {
  void importScholarshipData(true);
}

export default importScholarshipData;
