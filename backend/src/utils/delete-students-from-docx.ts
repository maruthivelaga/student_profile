if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Import all models
import Student from '../models/Student';
import User from '../models/User';
import Academic from '../models/Academic';
import Attendance from '../models/Attendance';
import Profile from '../models/Profile';
import Achievement from '../models/Achievement';
import Certification from '../models/Certification';
import Project from '../models/Project';
import CambridgeCertification from '../models/CambridgeCertification';
import CoCurricularActivity from '../models/CoCurricularActivity';
import ExtraCurricularActivity from '../models/ExtraCurricularActivity';
import PhysicalFitnessActivity from '../models/PhysicalFitnessActivity';
import CodingChallenge from '../models/CodingChallenge';
import LeadershipActivity from '../models/LeadershipActivity';
import CertificationScore from '../models/CertificationScore';
import CodingChallengeScore from '../models/CodingChallengeScore';
import ProjectScore from '../models/ProjectScore';
import LeadershipScore from '../models/LeadershipScore';
import CommunicationScore from '../models/CommunicationScore';
import CoCurricularScore from '../models/CoCurricularScore';
import ExtraCurricularScore from '../models/ExtraCurricularScore';
import PhysicalFitnessScore from '../models/PhysicalFitnessScore';
import ActivityCertification from '../models/ActivityCertification';
import ActivityScore from '../models/ActivityScore';
import Notification from '../models/Notification';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGODB_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';
const JSON_FILE_PATH = path.join(__dirname, 'students-to-delete.json');

const run = async () => {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('📡 Connected to MongoDB.');

    if (!fs.existsSync(JSON_FILE_PATH)) {
      console.error(`Error: JSON file not found at ${JSON_FILE_PATH}`);
      return;
    }

    const regNumbers: string[] = JSON.parse(fs.readFileSync(JSON_FILE_PATH, 'utf-8'));
    console.log(`Loaded ${regNumbers.length} registration numbers from JSON.`);

    // Find the student records
    const students = await Student.find({
      rollNumber: { $in: regNumbers }
    }).populate('userId', 'name');

    console.log(`Found ${students.length} matching student records in DB.`);
    
    if (students.length === 0) {
      console.log('No matching students found to delete.');
      return;
    }

    const studentIds = students.map(s => s._id);
    const userIds = students.map(s => s.userId ? (s.userId as any)._id || s.userId : null).filter(Boolean);

    console.log('\nStudents to delete:');
    students.forEach((s: any, i) => {
      console.log(`${i + 1}. ${s.rollNumber} - Name: ${s.userId?.name || 'N/A'}`);
    });

    console.log('\n--- Starting deletion ---');

    // 1. Delete dependent models by studentId
    const dependentModels = [
      { name: 'Academic', model: Academic },
      { name: 'Attendance', model: Attendance },
      { name: 'Profile', model: Profile },
      { name: 'Achievement', model: Achievement },
      { name: 'Certification', model: Certification },
      { name: 'Project', model: Project },
      { name: 'CambridgeCertification', model: CambridgeCertification },
      { name: 'CoCurricularActivity', model: CoCurricularActivity },
      { name: 'ExtraCurricularActivity', model: ExtraCurricularActivity },
      { name: 'PhysicalFitnessActivity', model: PhysicalFitnessActivity },
      { name: 'CodingChallenge', model: CodingChallenge },
      { name: 'LeadershipActivity', model: LeadershipActivity },
      { name: 'CertificationScore', model: CertificationScore },
      { name: 'CodingChallengeScore', model: CodingChallengeScore },
      { name: 'ProjectScore', model: ProjectScore },
      { name: 'LeadershipScore', model: LeadershipScore },
      { name: 'CommunicationScore', model: CommunicationScore },
      { name: 'CoCurricularScore', model: CoCurricularScore },
      { name: 'ExtraCurricularScore', model: ExtraCurricularScore },
      { name: 'PhysicalFitnessScore', model: PhysicalFitnessScore },
      { name: 'ActivityCertification', model: ActivityCertification },
      { name: 'ActivityScore', model: ActivityScore },
    ];

    for (const dep of dependentModels) {
      const res = await dep.model.deleteMany({ studentId: { $in: studentIds } } as any);
      console.log(`Deleted ${res.deletedCount} records from ${dep.name}`);
    }

    // Delete Notifications
    const notifRes = await Notification.deleteMany({ userId: { $in: userIds } } as any);
    console.log(`Deleted ${notifRes.deletedCount} records from Notification`);

    // 2. Delete Student records
    const studentRes = await Student.deleteMany({ _id: { $in: studentIds } } as any);
    console.log(`Deleted ${studentRes.deletedCount} records from Student`);

    // 3. Delete User records
    const userRes = await User.deleteMany({ _id: { $in: userIds } } as any);
    console.log(`Deleted ${userRes.deletedCount} records from User`);

    console.log('\n🎉 Deletion complete!');
  } catch (error) {
    console.error('Error executing deletion script:', error);
  } finally {
    await mongoose.disconnect();
  }
};

run();
