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
import Achievement from '../models/Achievement';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';
const uploadsDir = path.join(__dirname, '../../uploads');

async function smartMatchPDFProofs() {
  try {
    console.log(`Connecting to MongoDB...`);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB.');

    // Fetch all students to build roll number & name list
    const rawStudents = await Student.find({}, 'rollNumber rollNo name').lean();
    const studentList = rawStudents
      .map(s => ({
        doc: s,
        roll: String((s as any).rollNumber || (s as any).rollNo || '').trim(),
        name: String((s as any).name || '').trim()
      }))
      .filter(s => s.roll || (s.name && s.name.length > 3));

    console.log(`Loaded ${studentList.length} student profiles for Roll Number & Name matching.`);

    // Find all recup directories
    const rootDir = '/root';
    const recupDirs = fs.readdirSync(rootDir).filter(d => d.startsWith('recup_dir'));
    console.log(`Found ${recupDirs.length} PhotoRec recovery directories in /root.`);

    let matchedCount = 0;

    const collections: Array<{ name: string; model: mongoose.Model<any> }> = [
      { name: 'Certifications', model: Certification },
      { name: 'CodingChallenges', model: CodingChallenge },
      { name: 'Projects', model: Project },
      { name: 'CambridgeCertifications', model: CambridgeCertification },
      { name: 'CoCurricularActivities', model: CoCurricularActivity },
      { name: 'ExtraCurricularActivities', model: ExtraCurricularActivity },
      { name: 'PhysicalFitnessActivities', model: PhysicalFitnessActivity },
      { name: 'LeadershipActivities', model: LeadershipActivity },
      { name: 'Achievements', model: Achievement }
    ];

    // Scan recup dirs for PDFs
    for (const recupDir of recupDirs) {
      const dirPath = path.join(rootDir, recupDir);
      const files = fs.readdirSync(dirPath).filter(f => f.toLowerCase().endsWith('.pdf'));

      for (const file of files) {
        const filePath = path.join(dirPath, file);
        try {
          const content = fs.readFileSync(filePath, 'utf8');
          const contentUpper = content.toUpperCase();

          for (const student of studentList) {
            const rollMatch = student.roll && student.roll.length > 3 && contentUpper.includes(student.roll.toUpperCase());
            const nameMatch = student.name && student.name.length > 3 && contentUpper.includes(student.name.toUpperCase());

            if (rollMatch || nameMatch) {
              const matchType = rollMatch ? 'Roll Number' : 'Student Name';
              console.log(`[MATCH FOUND] PDF ${file} matched: ${student.name} (${student.roll}) via ${matchType}`);

              // Copy file to target student uploads if matching record exists
              for (const { model } of collections) {
                const docs = await model.find({ studentId: student.doc._id });
                for (const doc of docs) {
                  const rawField = (doc as any).certificateFile || (doc as any).proofFile || (doc as any).appointmentLetter;
                  if (rawField && typeof rawField === 'string') {
                    const targetFilename = path.basename(rawField.replace(/\\/g, '/'));
                    const targetPath = path.join(uploadsDir, targetFilename);
                    
                    fs.copyFileSync(filePath, targetPath);
                    (doc as any).isProofMissing = false;
                    await doc.save();
                    matchedCount++;
                  }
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

    console.log(`\nSmart Match Complete! Matched and restored ${matchedCount} student certificate PDFs by Roll Number & Name.`);
  } catch (error) {
    console.error('Error during smart matching:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

smartMatchPDFProofs();
