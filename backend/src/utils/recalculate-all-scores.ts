if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import Student from '../models/Student';
import { calculateOverallScore } from '../services/scoringEngine';

import dns from 'dns';
import fs from 'fs';

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
try {
  if (fs.existsSync('/root/student_profile_server.env')) {
    dotenv.config({ path: '/root/student_profile_server.env' });
  }
} catch (_) {}

const recalculateAll = async () => {
  try {
    const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/student_profile';
    if (mongoUri.startsWith('mongodb+srv://')) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    }
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    const students = await Student.find({}).select('_id rollNumber');
    console.log(`Found ${students.length} total students. Recalculating scores with updated weights...`);

    const BATCH_SIZE = 50;
    let processed = 0;
    for (let i = 0; i < students.length; i += BATCH_SIZE) {
      const batch = students.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(s => calculateOverallScore(s._id.toString()).catch(err => {
          console.error(`Failed score calc for ${s.rollNumber}:`, err.message);
        }))
      );
      processed += batch.length;
      console.log(`Processed ${processed}/${students.length} students...`);
    }

    console.log('Successfully recalculated overall scores for all students in MongoDB!');
    await mongoose.disconnect(); 
    process.exit(0);
  } catch (err: any) {
    console.error('Error during score recalculation:', err);
    process.exit(1);
  }
};

recalculateAll();
