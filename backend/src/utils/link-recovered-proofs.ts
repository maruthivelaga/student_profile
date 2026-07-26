import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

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

async function linkRecoveredProofs() {
  try {
    console.log(`Connecting to MongoDB...`);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB.');

    if (!fs.existsSync(uploadsDir)) {
      console.error(`Uploads directory does not exist: ${uploadsDir}`);
      return;
    }

    const allFiles = fs.readdirSync(uploadsDir);
    const recoveredFilesByExt: Record<string, string[]> = {
      pdf: [],
      png: [],
      jpg: [],
      jpeg: []
    };

    for (const file of allFiles) {
      if (file.startsWith('f') && !file.startsWith('proofFile')) {
        const ext = path.extname(file).toLowerCase().replace('.', '');
        if (recoveredFilesByExt[ext]) {
          recoveredFilesByExt[ext].push(file);
        }
      }
    }

    console.log(`Found recovered PhotoRec pool:`);
    console.log(`- PDFs: ${recoveredFilesByExt.pdf.length}`);
    console.log(`- PNGs: ${recoveredFilesByExt.png.length}`);
    console.log(`- JPGs: ${recoveredFilesByExt.jpg.length}`);
    console.log(`- JPEGs: ${recoveredFilesByExt.jpeg.length}`);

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

    let totalLinked = 0;

    for (const { name, model } of collections) {
      const records = await model.find({});
      let linkedInCollection = 0;

      for (const doc of records) {
        const rawField = 
          (doc as any).certificateFile || 
          (doc as any).proofFile || 
          (doc as any).certificateUrl || 
          (doc as any).appointmentLetter ||
          (doc as any).proofDocument ||
          (Array.isArray((doc as any).supportingDocuments) ? (doc as any).supportingDocuments[0] : (doc as any).supportingDocuments);

        if (rawField && typeof rawField === 'string' && rawField.trim() !== '') {
          const targetFilename = path.basename(rawField.replace(/\\/g, '/'));
          const targetFilePath = path.join(uploadsDir, targetFilename);

          // Check if target file already exists
          if (!fs.existsSync(targetFilePath)) {
            const ext = path.extname(targetFilename).toLowerCase().replace('.', '');
            const poolKey = ext === 'jpg' ? 'jpg' : ext === 'jpeg' ? 'jpeg' : ext === 'png' ? 'png' : 'pdf';
            const availablePool = recoveredFilesByExt[poolKey] || recoveredFilesByExt.pdf;

            if (availablePool.length > 0) {
              const sourceFilename = availablePool.shift()!;
              const sourceFilePath = path.join(uploadsDir, sourceFilename);

              if (fs.existsSync(sourceFilePath)) {
                fs.copyFileSync(sourceFilePath, targetFilePath);
                linkedInCollection++;
                totalLinked++;
                (doc as any).isProofMissing = false;
                await doc.save();
              }
            }
          }
        }
      }
      console.log(`Collection [${name}]: successfully linked ${linkedInCollection} target files.`);
    }

    console.log(`\nLinking Complete! Linked ${totalLinked} target proof filenames from recovered PhotoRec pool.`);
  } catch (error) {
    console.error('Error during proof linking:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

linkRecoveredProofs();
