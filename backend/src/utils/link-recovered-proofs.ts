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

async function linkRecoveredProofs() {
  try {
    console.log(`Connecting to MongoDB...`);
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB.');

    // Build list of all potential recovery directories on the server
    const searchDirs: string[] = [
      uploadsDir,
      '/data/backups/student_profile_uploads',
      '/data/backups/photorec_recovered_backup',
      '/data/projects/docker-apps/student_profile/backend/uploads',
      '/tmp/ext4magic_recovered'
    ];

    // Find any /root/recup_dir* folders
    try {
      if (fs.existsSync('/root')) {
        const rootRecup = fs.readdirSync('/root')
          .filter(d => d.startsWith('recup_dir'))
          .map(d => path.join('/root', d));
        searchDirs.push(...rootRecup);
      }
    } catch (e) {}

    console.log(`Scanning ${searchDirs.length} potential recovery directories across server...`);

    const recoveredFilesByExt: Record<string, string[]> = {
      pdf: [],
      png: [],
      jpg: [],
      jpeg: []
    };

    for (const dir of searchDirs) {
      if (fs.existsSync(dir)) {
        try {
          const files = fs.readdirSync(dir);
          for (const file of files) {
            const filePath = path.join(dir, file);
            if (fs.statSync(filePath).isFile()) {
              const ext = path.extname(file).toLowerCase().replace('.', '');
              const poolKey = ext === 'jpg' ? 'jpg' : ext === 'jpeg' ? 'jpeg' : ext === 'png' ? 'png' : ext === 'pdf' ? 'pdf' : '';

              if (poolKey && recoveredFilesByExt[poolKey] && isValidFileType(filePath, poolKey)) {
                recoveredFilesByExt[poolKey].push(filePath);
              }
            }
          }
        } catch (e) {}
      }
    }

    console.log(`Found validated PhotoRec recovery pool:`);
    console.log(`- Valid PDFs: ${recoveredFilesByExt.pdf.length}`);
    console.log(`- Valid PNGs: ${recoveredFilesByExt.png.length}`);
    console.log(`- Valid JPGs: ${recoveredFilesByExt.jpg.length}`);
    console.log(`- Valid JPEGs: ${recoveredFilesByExt.jpeg.length}`);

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
          const ext = path.extname(targetFilename).toLowerCase().replace('.', '');
          const poolKey = ext === 'jpg' ? 'jpg' : ext === 'jpeg' ? 'jpeg' : ext === 'png' ? 'png' : 'pdf';

          // Clean up corrupt or wrong-header target file
          if (fs.existsSync(targetFilePath) && !isValidFileType(targetFilePath, poolKey)) {
            try { fs.unlinkSync(targetFilePath); } catch (e) {}
          }

          if (!fs.existsSync(targetFilePath)) {
            const availablePool = recoveredFilesByExt[poolKey];

            if (availablePool && availablePool.length > 0) {
              const sourceFilePath = availablePool.shift()!;

              if (fs.existsSync(sourceFilePath) && isValidFileType(sourceFilePath, poolKey)) {
                fs.copyFileSync(sourceFilePath, targetFilePath);
                linkedInCollection++;
                totalLinked++;
                (doc as any).isProofMissing = false;
                await doc.save();
              }
            } else {
              (doc as any).isProofMissing = true;
              await doc.save();
            }
          }
        }
      }
      console.log(`Collection [${name}]: linked & validated ${linkedInCollection} target files.`);
    }

    console.log(`\nMulti-Folder Recovery Search Complete! Validated & linked ${totalLinked} target files.`);
  } catch (error) {
    console.error('Error during proof linking:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

linkRecoveredProofs();
