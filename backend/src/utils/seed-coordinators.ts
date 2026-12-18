if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import dns from 'dns';
import bcrypt from 'bcryptjs';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGODB_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';

const coordinators = [
  // 2nd Year Coordinators
  { empCode: '3059', name: 'Dr. Phanindra Thota', rawPassword: '8096465667', assignedYear: 2 },
  { empCode: '1238', name: 'Mrs. Sd. Shareefunnisa', rawPassword: '8074308730', assignedYear: 2 },
  { empCode: '1201', name: 'Mrs. M. Bhargavi', rawPassword: '7095812130', assignedYear: 2 },

  // 3rd Year Coordinators
  { empCode: '2472', name: 'Dr. Vinoj J', rawPassword: '9751489857', assignedYear: 3 },
  { empCode: '2495', name: 'Dr. R. Renugadevi', rawPassword: '9342247173', assignedYear: 3 },
  { empCode: '1920', name: 'Mrs. Anusha Viswanadapalli', rawPassword: '9704754065', assignedYear: 3 },

  // 4th Year Coordinators
  { empCode: '646',  name: 'Ms. G. Parimala',  rawPassword: '9177649711', assignedYear: 4 },
  { empCode: '1913', name: 'Mr. Kirankumar Kaveti', rawPassword: '8019419813', assignedYear: 4 },
  { empCode: '1988', name: 'Ms. Ch. Pushya', rawPassword: '7780112971', assignedYear: 4 },
];

const seedCoordinators = async () => {
  try {
    console.log('🔄 Connecting to MongoDB for seeding Year Coordinators...');
    if (MONGODB_URI.startsWith('mongodb+srv://')) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    }
    await mongoose.connect(MONGODB_URI);
    const db = mongoose.connection.db!;
    const usersCol = db.collection('users');

    console.log('📡 Connected to MongoDB.');

    for (const coord of coordinators) {
      const email = `${coord.empCode.toLowerCase()}@vignan.ac.in`;
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(coord.rawPassword, salt);

      const existingUser = await usersCol.findOne({
        $or: [
          { email },
          { empCode: coord.empCode }
        ]
      });

      if (existingUser) {
        await usersCol.updateOne(
          { _id: existingUser._id },
          {
            $set: {
              name: coord.name,
              email,
              password: hashedPassword,
              role: 'FACULTY',
              department: 'Computer Science & Engineering',
              empCode: coord.empCode,
              assignedYear: coord.assignedYear,
              isProfileSetup: true,
              updatedAt: new Date(),
            }
          }
        );
        console.log(`✅ Updated Coordinator cleanly: ${coord.name} - Emp ${coord.empCode} (Year ${coord.assignedYear})`);
      } else {
        await usersCol.insertOne({
          name: coord.name,
          email,
          password: hashedPassword,
          role: 'FACULTY',
          department: 'Computer Science & Engineering',
          empCode: coord.empCode,
          assignedYear: coord.assignedYear,
          isProfileSetup: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        console.log(`✨ Created Coordinator cleanly: ${coord.name} - Emp ${coord.empCode} (Year ${coord.assignedYear})`);
      }
    }

    console.log('\n🎉 Year Coordinators Seeding completed successfully!');
    await mongoose.connection.close();
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
    process.exit(1);
  }
};

seedCoordinators();
