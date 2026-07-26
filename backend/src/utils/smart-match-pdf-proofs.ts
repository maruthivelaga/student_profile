import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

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

async function smartMatchPDFProofs() {
  try {
    console.log(`Connecting to MongoDB...`);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB.');

    // 1. Map student Roll Numbers to Student ID
    const rawStudents = await Student.find({}, 'rollNumber rollNo name').lean();
    const rollToStudentMap: Record<string, any> = {};
    for (const s of rawStudents) {
      const roll = String((s as any).rollNumber || (s as any).rollNo || '').trim().toUpperCase();
      if (roll) {
        rollToStudentMap[roll] = s;
      }
    }
    console.log(`Loaded ${Object.keys(rollToStudentMap).length} student roll numbers into O(1) hashmap.`);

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

    // 3. Scan PhotoRec recup dirs using instant Regex O(1) lookup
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
          const content = fs.readFileSync(filePath, 'utf8');
          const matches = content.match(rollRegex);

          if (matches) {
            for (const rawRoll of matches) {
              const rollUpper = rawRoll.toUpperCase();
              const student = rollToStudentMap[rollUpper];

              if (student) {
                console.log(`[MATCH FOUND] PDF ${file} -> Roll No: ${rollUpper} (${(student as any).name})`);
                const userDocs = studentDocsMap[String(student._id)] || [];
                
                for (const doc of userDocs) {
                  const rawField = (doc as any).certificateFile || (doc as any).proofFile || (doc as any).appointmentLetter;
                  if (rawField && typeof rawField === 'string') {
                    const targetFilename = path.basename(rawField.replace(/\\/g, '/'));
                    const targetPath = path.join(uploadsDir, targetFilename);

                    fs.copyFileSync(filePath, targetPath);
                    matchedCount++;
                  }
                }
                break;
              }
            }
          }
        } catch (e) {
          // Ignore unreadable binary PDFs
        }
      }
    }

    console.log(`\nFast Regex Match Complete! Matched & restored ${matchedCount} PDFs in seconds.`);
  } catch (error) {
    console.error('Error during fast regex matching:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

smartMatchPDFProofs();
