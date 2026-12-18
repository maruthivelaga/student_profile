if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';

import Student from '../models/Student';
import User from '../models/User';
import Certification from '../models/Certification';
import Project from '../models/Project';
import CodingChallenge from '../models/CodingChallenge';
import CambridgeCertification from '../models/CambridgeCertification';
import CoCurricularActivity from '../models/CoCurricularActivity';
import ExtraCurricularActivity from '../models/ExtraCurricularActivity';
import PhysicalFitnessActivity from '../models/PhysicalFitnessActivity';
import LeadershipActivity from '../models/LeadershipActivity';
import Achievement from '../models/Achievement';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';
const uploadsDir = path.join(__dirname, '../../uploads');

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

async function auditProofMatches() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB.');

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
  let totalValidMatch = 0;
  let totalMismatch = 0;
  let totalMissing = 0;

  for (const { name, model } of collections) {
    const records = await model.find({}).lean();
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

      if (rawField && typeof rawField === 'string' && rawField.trim()) {
        const filename = path.basename(rawField.replace(/\\/g, '/'));
        const filePath = path.join(uploadsDir, filename);

        totalChecked++;

        if (!fs.existsSync(filePath)) {
          totalMissing++;
          continue;
        }

        if (filename.toLowerCase().endsWith('.pdf')) {
          try {
            const buf = fs.readFileSync(filePath);
            const text = extractTextFromPDFBuffer(buf).toUpperCase();

            const rollMatch = student.rollNumber && text.includes(student.rollNumber);
            const nameMatch = student.name && student.name.length > 3 && text.includes(student.name);

            if (rollMatch || nameMatch) {
              totalValidMatch++;
            } else {
              totalMismatch++;
              if (totalMismatch <= 10) {
                console.log(`❌ MISMATCH in [${name}]: docId=${doc._id}, Roll=${student.rollNumber}, StudentName="${student.name}", File=${filename}`);
              }
            }
          } catch (e) {
            // Cannot parse PDF
          }
        }
      }
    }
  }

  console.log(`\n========================================`);
  console.log(`📊 PROOF AUDIT RESULTS:`);
  console.log(`========================================`);
  console.log(`Total Proof Documents Checked : ${totalChecked}`);
  console.log(`Valid Roll/Name Matches       : ${totalValidMatch}`);
  console.log(`Mismatched (Wrong Certificate): ${totalMismatch}`);
  console.log(`Missing Files                 : ${totalMissing}`);
  console.log(`========================================\n`);

  await mongoose.disconnect();
}

auditProofMatches().catch(err => console.error(err));
