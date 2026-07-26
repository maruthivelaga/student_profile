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

    // 1. Fetch all students
    const rawStudents = await Student.find({}, 'rollNumber rollNo name').lean();
    const studentList = rawStudents
      .map(s => ({
        id: String(s._id),
        roll: String((s as any).rollNumber || (s as any).rollNo || '').trim(),
        name: String((s as any).name || '').trim()
      }))
      .filter(s => s.roll || (s.name && s.name.length > 3));

    console.log(`Loaded ${studentList.length} student profiles.`);

    // 2. Pre-fetch all records from all 9 collections into memory ONCE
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

    // 3. Find recup dirs
    const rootDir = '/root';
    const recupDirs = fs.readdirSync(rootDir).filter(d => d.startsWith('recup_dir'));
    console.log(`Scanning ${recupDirs.length} PhotoRec directories...`);

    let matchedCount = 0;

    for (const recupDir of recupDirs) {
      const dirPath = path.join(rootDir, recupDir);
      if (!fs.existsSync(dirPath)) continue;
      const files = fs.readdirSync(dirPath).filter(f => f.toLowerCase().endsWith('.pdf'));

      for (const file of files) {
        const filePath = path.join(dirPath, file);
        try {
          const content = fs.readFileSync(filePath, 'utf8').toUpperCase();

          for (const student of studentList) {
            const rollMatch = student.roll && student.roll.length > 3 && content.includes(student.roll.toUpperCase());
            const nameMatch = student.name && student.name.length > 3 && content.includes(student.name.toUpperCase());

            if (rollMatch || nameMatch) {
              const userDocs = studentDocsMap[student.id] || [];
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
        } catch (e) {
          // Ignore unreadable binary PDFs
        }
      }
    }

    console.log(`\nFast Smart Match Complete! Matched & restored ${matchedCount} PDFs in seconds.`);
  } catch (error) {
    console.error('Error during fast smart matching:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

smartMatchPDFProofs();
