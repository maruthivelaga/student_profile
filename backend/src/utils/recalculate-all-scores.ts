import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import Student from '../models/Student';
import { calculateOverallScore } from '../services/scoringEngine';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const recalculateAll = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/student_profile';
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
