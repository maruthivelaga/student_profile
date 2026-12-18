if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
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

async function checkMissingProofs() {
  try {
    console.log(`Connecting to MongoDB...`);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB.');

    console.log(`Scanning uploads directory: ${uploadsDir}`);
    const existingFiles = new Set(fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : []);
    console.log(`Found ${existingFiles.size} physical files in uploads directory.`);

    let totalChecked = 0;
    let totalMissing = 0;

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

    for (const { name, model } of collections) {
      const records = await model.find({});
      let missingCount = 0;

      for (const doc of records) {
        totalChecked++;
        const proofField = (doc as any).proofFile || (doc as any).certificateUrl || (doc as any).proofDocument;

        if (proofField && typeof proofField === 'string') {
          // Extract filename from URL or path
          const filename = path.basename(proofField);
          const fileExists = existingFiles.has(filename);

          if (!fileExists) {
            missingCount++;
            totalMissing++;
            (doc as any).isProofMissing = true;
            await doc.save();
          } else if ((doc as any).isProofMissing) {
            (doc as any).isProofMissing = false;
            await doc.save();
          }
        }
      }
      console.log(`Collection [${name}]: checked ${records.length} items, marked ${missingCount} as missing proof.`);
    }

    console.log(`\nScan Complete! Checked ${totalChecked} records total. Marked ${totalMissing} items as missing proof file.`);
  } catch (error) {
    console.error('Error during proof check scan:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

checkMissingProofs();
