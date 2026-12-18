if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';

import Student from '../models/Student';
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
    } catch (e) {
      // Ignore non-zlib streams
    }
  }
  return result;
}

async function smartMatchPDFProofs() {
  try {
    console.log(`Connecting to MongoDB...`);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB.');

    // 1. Map student Roll Numbers & Names to Student ID
    const rawStudents = await Student.find({}, 'rollNumber rollNo name').lean();
    const rollToStudentMap: Record<string, any> = {};
    const nameToStudentMap: Record<string, any> = {};

    for (const s of rawStudents) {
      const roll = String((s as any).rollNumber || (s as any).rollNo || '').trim().toUpperCase();
      const name = String((s as any).name || '').trim().toUpperCase();

      if (roll && roll.length > 3) {
        rollToStudentMap[roll] = s;
      }
      if (name && name.length > 3) {
        nameToStudentMap[name] = s;
      }
    }
    console.log(`Loaded ${Object.keys(rollToStudentMap).length} student roll numbers & names into hashmap.`);

    // 2. Pre-fetch all submission documents from 9 collections into memory
    const collections: Array<{ name: string; model: mongoose.Model<any> }> = [
      { name: 'Certifications', model: Certification },
      { name: 'CodingChallenges', model: CodingChallenge },
      { name: 'Projects', model: Project },
      { name: 'CambridgeCertifications', model: CambridgeCertification },
      { name: 'CoCurricularActivities', model: CoCurricularActivity },
      { name: 'ExtraCurricularActivities', model: ExtraCurricularActivity },
      { name: 'PhysicalFitnessActivities', model: PhysicalFitnessActivity },
      { name: 'LeadershipActivities', model: LeadershipActivity }
    ];

    const studentDocsMap: Record<string, any[]> = {};
    for (const { model } of collections) {
      const docs = await model.find({}).lean();
      for (const doc of docs) {
        const sId = String((doc as any).studentId);
        if (!studentDocsMap[sId]) studentDocsMap[sId] = [];
        studentDocsMap[sId].push(doc);
      }
    }
    console.log(`Pre-loaded all submission documents into memory.`);

    // 3. Scan PhotoRec recup dirs with FlateDecode decompression
    const rootDir = '/root';
    const recupDirs = fs.readdirSync(rootDir).filter(d => d.startsWith('recup_dir'));
    console.log(`Scanning ${recupDirs.length} PhotoRec directories...`);

    const rollRegex = /\b([0-9]{2}[A-Za-z]{2}[0-9A-Za-z]{4,6})\b/g;
    let matchedCount = 0;

    for (const recupDir of recupDirs) {
      const dirPath = path.join(rootDir, recupDir);
      if (!fs.existsSync(dirPath)) continue;
      const files = fs.readdirSync(dirPath).filter(f => f.toLowerCase().endsWith('.pdf'));

      for (const file of files) {
        const filePath = path.join(dirPath, file);
        try {
          const buffer = fs.readFileSync(filePath);
          const fullText = extractTextFromPDFBuffer(buffer).toUpperCase();

          let foundStudent: any = null;

          // Check Roll Number regex matches
          const matches = fullText.match(rollRegex);
          if (matches) {
            for (const rawRoll of matches) {
              const rollUpper = rawRoll.toUpperCase();
              if (rollToStudentMap[rollUpper]) {
                foundStudent = rollToStudentMap[rollUpper];
                console.log(`[MATCH FOUND BY ROLL] PDF ${file} -> Roll No: ${rollUpper} (${foundStudent.name})`);
                break;
              }
            }
          }

          // If no roll number match, check Student Names
          if (!foundStudent) {
            for (const [studentName, sDoc] of Object.entries(nameToStudentMap)) {
              if (fullText.includes(studentName)) {
                foundStudent = sDoc;
                console.log(`[MATCH FOUND BY NAME] PDF ${file} -> Name: ${studentName}`);
                break;
              }
            }
          }

          if (foundStudent) {
            const userDocs = studentDocsMap[String(foundStudent._id)] || [];
            for (const doc of userDocs) {
              const rawField = (doc as any).certificateFile || (doc as any).proofFile || (doc as any).appointmentLetter;
              if (rawField && typeof rawField === 'string') {
                const targetFilename = path.basename(rawField.replace(/\\/g, '/'));
                const targetPath = path.join(uploadsDir, targetFilename);

                fs.copyFileSync(filePath, targetPath);
                matchedCount++;
              }
            }
          }
        } catch (e) {
          // Ignore corrupt PDFs
        }
      }
    }

    console.log(`\nDecompressed Stream Match Complete! Matched & restored ${matchedCount} PDFs by Roll Number & Name.`);
  } catch (error) {
    console.error('Error during decompressed matching:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

smartMatchPDFProofs();
