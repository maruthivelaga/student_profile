if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';

import Student from '../models/Student';
import User from '../models/User';
import Achievement from '../models/Achievement';
import Certification from '../models/Certification';
import Project from '../models/Project';
import CodingChallenge from '../models/CodingChallenge';
import CambridgeCertification from '../models/CambridgeCertification';
import CoCurricularActivity from '../models/CoCurricularActivity';
import ExtraCurricularActivity from '../models/ExtraCurricularActivity';
import PhysicalFitnessActivity from '../models/PhysicalFitnessActivity';
import LeadershipActivity from '../models/LeadershipActivity';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';

const uploadsDirs = [
  path.join(__dirname, '../../uploads'),
  '/data/projects/docker-apps/student_profile/backend/uploads'
];

function extractTextFromPDFBuffer(buffer: Buffer): string {
  let result = buffer.toString('binary');
  const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
  let match;

  while ((match = streamRegex.exec(result)) !== null) {
    try {
      const rawChunk = match[1];
      const chunkBuf = Buffer.from(rawChunk, 'binary');
      const decompressed = zlib.inflateSync(chunkBuf).toString('utf8');
      result += ' ' + decompressed;
    } catch (e) {}
  }
  return result;
}

async function cleanMismatchedProofs() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB.');

    // 1. Map all students with Roll Number & Name
    const students = await Student.find({}).populate('userId', 'name').lean();
    const studentMap = new Map<string, { rollNumber: string; name: string }>();

    students.forEach((s: any) => {
      const userName = s.userId && typeof s.userId === 'object' ? (s.userId.name || '') : '';
      studentMap.set(s._id.toString(), {
        rollNumber: (s.rollNumber || '').toUpperCase().trim(),
        name: userName.toUpperCase().trim()
      });
    });

    const collections: Array<{ name: string; model: mongoose.Model<any> }> = [
      { name: 'Certifications', model: Certification },
      { name: 'Projects', model: Project },
      { name: 'CodingChallenges', model: CodingChallenge },
      { name: 'CambridgeCertifications', model: CambridgeCertification },
      { name: 'CoCurricularActivities', model: CoCurricularActivity },
      { name: 'ExtraCurricularActivities', model: ExtraCurricularActivity },
      { name: 'PhysicalFitnessActivities', model: PhysicalFitnessActivity },
      { name: 'LeadershipActivities', model: LeadershipActivity },
      { name: 'Achievements', model: Achievement }
    ];

    let totalChecked = 0;
    let totalVerifiedValid = 0;
    let totalCleanedMismatches = 0;

    for (const { name, model } of collections) {
      const records = await model.find({});
      let collectionMismatches = 0;

      for (const doc of records) {
        const sId = (doc as any).studentId ? (doc as any).studentId.toString() : '';
        const student = studentMap.get(sId);
        if (!student) continue;

        const rawField =
          (doc as any).certificateFile ||
          (doc as any).proofFile ||
          (doc as any).certificateUrl ||
          (doc as any).appointmentLetter ||
          (doc as any).proofDocument;

        if (rawField && typeof rawField === 'string' && rawField.trim() !== '') {
          const filename = path.basename(rawField.replace(/\\/g, '/'));
          totalChecked++;

          for (const uDir of uploadsDirs) {
            if (!fs.existsSync(uDir)) continue;
            const filePath = path.join(uDir, filename);

            if (fs.existsSync(filePath) && filename.toLowerCase().endsWith('.pdf')) {
              try {
                const buf = fs.readFileSync(filePath);
                const text = extractTextFromPDFBuffer(buf).toUpperCase();

                const rollMatch = student.rollNumber && student.rollNumber.length >= 6 && text.includes(student.rollNumber);
                const nameMatch = student.name && student.name.length >= 4 && text.includes(student.name);

                // If PDF text is readable and contains NEITHER student's Roll Number NOR Name, it is mismatched!
                if (text.length > 100 && !rollMatch && !nameMatch) {
                  // Check if text actually contains another roll number or name
                  const rollRegex = /\b([0-9]{2}[A-Za-z]{2}[0-9A-Za-z]{4,6})\b/g;
                  const hasOtherRoll = text.match(rollRegex);

                  if (hasOtherRoll) {
                    console.log(`⚠️ Cleaning mismatched file for Student ${student.rollNumber} (${student.name}): ${filename} (contains ${hasOtherRoll[0]})`);
                    try { fs.unlinkSync(filePath); } catch (e) {}
                    (doc as any).isProofMissing = true;
                    await doc.save();
                    collectionMismatches++;
                    totalCleanedMismatches++;
                  }
                } else if (rollMatch || nameMatch) {
                  totalVerifiedValid++;
                }
              } catch (e) {}
            }
          }
        }
      }
      console.log(`Collection [${name}]: checked records, cleaned ${collectionMismatches} mismatched files.`);
    }

    console.log(`\n========================================`);
    console.log(`🎉 MISMATCH CLEANUP SUMMARY:`);
    console.log(`========================================`);
    console.log(`Total Proof Documents Checked : ${totalChecked}`);
    console.log(`Verified Correct Certificates : ${totalVerifiedValid}`);
    console.log(`Cleaned Mismatched Files      : ${totalCleanedMismatches}`);
    console.log(`========================================\n`);

  } catch (err) {
    console.error('Error during cleanup:', err);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

cleanMismatchedProofs();
