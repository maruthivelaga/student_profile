if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';

import Student from '../models/Student';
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
const uploadsDir = path.join(__dirname, '../../uploads');

function isValidFileType(filePath: string, expectedExt: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size < 512) return false;

    const buffer = Buffer.alloc(16);
    const fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buffer, 0, 16, 0);
    fs.closeSync(fd);

    const ext = expectedExt.toLowerCase().replace('.', '');
    if (ext === 'pdf') {
      return buffer.toString('utf8', 0, 4) === '%PDF';
    }
    if (ext === 'png') {
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    }
    if (ext === 'jpg' || ext === 'jpeg') {
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    return true;
  } catch (e) {
    return false;
  }
}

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

async function linkRecoveredProofs() {
  try {
    console.log(`Connecting to MongoDB...`);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB.');

    // Build list of backup/uploads directories (EXCLUDING raw photorec dump folders for random copying)
    const backupDirs: string[] = [
      '/data/backups/student_profile_uploads',
      '/data/projects/docker-apps/student_profile/backend/uploads',
      path.join(__dirname, '../../uploads')
    ];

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

    let totalRestored = 0;

    for (const { name, model } of collections) {
      const records = await model.find({}).populate('studentId', 'rollNumber');
      let count = 0;

      for (const doc of records) {
        const rawField = 
          (doc as any).certificateFile || 
          (doc as any).proofFile || 
          (doc as any).certificateUrl || 
          (doc as any).appointmentLetter ||
          (doc as any).proofDocument;

        if (rawField && typeof rawField === 'string' && rawField.trim() !== '') {
          const targetFilename = path.basename(rawField.replace(/\\/g, '/'));
          const targetFilePath = path.join(uploadsDir, targetFilename);
          const ext = path.extname(targetFilename).toLowerCase().replace('.', '');
          const poolKey = ext === 'jpg' ? 'jpg' : ext === 'jpeg' ? 'jpeg' : ext === 'png' ? 'png' : 'pdf';

          // 1. Check if exact targetFilename exists in backupDirs
          let exactMatchPath: string | null = null;
          for (const bDir of backupDirs) {
            const candidate = path.join(bDir, targetFilename);
            if (fs.existsSync(candidate) && isValidFileType(candidate, poolKey)) {
              exactMatchPath = candidate;
              break;
            }
          }

          if (exactMatchPath) {
            if (!fs.existsSync(targetFilePath) || targetFilePath !== exactMatchPath) {
              fs.copyFileSync(exactMatchPath, targetFilePath);
            }
            (doc as any).isProofMissing = false;
            await doc.save();
            count++;
            totalRestored++;
          } else {
            // No exact filename match found -> DO NOT copy a random file!
            // Mark missing to avoid serving wrong proof to students
            if (!fs.existsSync(targetFilePath)) {
              (doc as any).isProofMissing = true;
              await doc.save();
            }
          }
        }
      }
      console.log(`Collection [${name}]: verified ${count} exact proof file matches.`);
    }

    console.log(`\nStrict Proof Verification Complete. Total matched proof files: ${totalRestored}.`);
  } catch (error) {
    console.error('Error during proof linking:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

linkRecoveredProofs();
