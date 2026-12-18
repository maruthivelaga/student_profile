if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import dns from 'dns';
import XLSX from 'xlsx';

import User from '../models/User';
import Student from '../models/Student';
import Profile from '../models/Profile';
import Academic from '../models/Academic';
import Attendance from '../models/Attendance';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const MONGODB_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';

// Determine Excel file path from CLI argument, env var, or candidate local paths
function getExcelPath(): string {
  const cliPath = process.argv.find(arg => !arg.startsWith('--') && arg.endsWith('.xlsx'));
  if (cliPath && fs.existsSync(cliPath)) {
    return path.resolve(cliPath);
  }

  if (process.env.EXCEL_PATH && fs.existsSync(process.env.EXCEL_PATH)) {
    return path.resolve(process.env.EXCEL_PATH);
  }

  const candidates = [
    path.join(__dirname, '../../../2nd year data.xlsx'),
    path.join(process.cwd(), '../2nd year data.xlsx'),
    path.join(process.cwd(), '2nd year data.xlsx'),
    path.join(__dirname, '../../2nd year data.xlsx'),
    'C:\\Users\\banda\\Desktop\\student_profile\\2nd year data.xlsx',
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Could not locate 2nd year data.xlsx spreadsheet. Please pass the path as an argument or set EXCEL_PATH env variable.`
  );
}

const isDryRun = process.argv.includes('--dry-run');

// Predefined subjects for Semesters 1, 2, and 3
const semesterSubjectsMap: Record<number, Array<{ code: string; name: string }>> = {
  1: [
    { code: 'CS101', name: 'Programming in C' },
    { code: 'MA101', name: 'Engineering Mathematics I' },
    { code: 'PH101', name: 'Engineering Physics' },
    { code: 'EE101', name: 'Basic Electrical Engineering' },
    { code: 'CS102', name: 'IT Workshop' },
  ],
  2: [
    { code: 'CS103', name: 'Data Structures' },
    { code: 'MA102', name: 'Engineering Mathematics II' },
    { code: 'CH101', name: 'Engineering Chemistry' },
    { code: 'CS104', name: 'Object Oriented Programming' },
    { code: 'EC101', name: 'Basic Electronics' },
  ],
  3: [
    { code: 'CS201', name: 'Database Management Systems' },
    { code: 'CS202', name: 'Discrete Mathematics' },
    { code: 'CS203', name: 'Digital Logic Design' },
    { code: 'CS204', name: 'Computer Organization' },
    { code: 'CS205', name: 'Data Structures & Algorithms' },
  ],
};

function formatStudentName(rawName: string): string {
  return rawName
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

const importSecondYearData = async () => {
  try {
    const excelPath = getExcelPath();
    console.log(`\n==================================================`);
    console.log(`🚀 2nd Year CSE Student Import Script`);
    console.log(`==================================================`);
    console.log(`📄 Spreadsheet path: ${excelPath}`);
    if (isDryRun) {
      console.log(`⚠️  DRY RUN MODE ENABLED - No changes will be written to MongoDB.`);
    }

    console.log(`🔄 Reading Excel workbook...`);
    const workbook = XLSX.readFile(excelPath);
    const sheetName = workbook.SheetNames.includes('2nd Year') ? '2nd Year' : workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    if (!worksheet) {
      throw new Error(`Could not find worksheet '${sheetName}' in file ${excelPath}`);
    }

    const sheetRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
    console.log(`📄 Loaded worksheet '${sheetName}' with ${sheetRows.length} total rows.`);

    // Connect to database if not dry run
    if (!isDryRun) {
      console.log(`🔄 Connecting to MongoDB...`);
      if (MONGODB_URI.startsWith('mongodb+srv://')) {
        console.log(`🌐 MongoDB SRV URL detected: Overriding DNS servers with (8.8.8.8, 1.1.1.1)...`);
        dns.setServers(['8.8.8.8', '1.1.1.1']);
      }
      await mongoose.connect(MONGODB_URI);
      console.log(`📡 Connected to MongoDB successfully.`);
    }

    // Fetch existing emails to prevent duplicate key errors
    const existingEmails = new Set<string>();
    if (!isDryRun) {
      console.log(`🔍 Checking existing users in MongoDB...`);
      const existingUserList = await User.find({}, { email: 1 }).lean();
      existingUserList.forEach((u: any) => {
        if (u.email) existingEmails.add(u.email.toLowerCase());
      });
      console.log(`ℹ️ Found ${existingEmails.size} existing user emails.`);
    }

    const usersToInsert: any[] = [];
    const studentsToInsert: any[] = [];
    const profilesToInsert: any[] = [];
    const academicsToInsert: any[] = [];
    const attendancesToInsert: any[] = [];

    const hashedPasswordMap = new Map<string, string>();
    let skippedCount = 0;
    let parsedCount = 0;

    console.log(`🛠️ Processing student rows...`);
    const defaultSalt = bcrypt.genSaltSync(6);

    for (let i = 0; i < sheetRows.length; i++) {
      const row = sheetRows[i];
      if (!row || !row[1]) continue;

      const rollNumber = String(row[1]).trim().toUpperCase();
      const rawName = String(row[2] || '').trim();
      const rawYear = row[3];
      const rawSection = row[4];

      // Header row or non-student checks
      if (
        rollNumber === 'REGD.' ||
        rollNumber === 'REGISTRATION NUMBER' ||
        rollNumber === 'S.NO.' ||
        rawName === 'NAME'
      ) {
        continue;
      }

      // Validate roll number format (alphanumeric, at least 5 chars)
      if (!/^[A-Z0-9]{5,}$/i.test(rollNumber) || !rawName) {
        continue;
      }

      parsedCount++;

      const email = `${rollNumber.toLowerCase()}@gmail.com`;

      if (existingEmails.has(email)) {
        skippedCount++;
        continue;
      }

      const formattedName = formatStudentName(rawName);
      const parsedYear = typeof rawYear === 'number' && rawYear >= 1 && rawYear <= 4 ? rawYear : 2;
      const parsedSection = rawSection !== undefined && rawSection !== null ? String(rawSection).trim() : '1';

      // Pre-hash password (roll number in lowercase)
      let hashedPassword = hashedPasswordMap.get(rollNumber.toLowerCase());
      if (!hashedPassword) {
        hashedPassword = bcrypt.hashSync(rollNumber.toLowerCase(), defaultSalt);
        hashedPasswordMap.set(rollNumber.toLowerCase(), hashedPassword);
      }

      const userId = new mongoose.Types.ObjectId();
      const studentId = new mongoose.Types.ObjectId();

      // Compile User
      usersToInsert.push({
        _id: userId,
        name: formattedName,
        email,
        password: hashedPassword,
        role: 'STUDENT',
        department: 'Computer Science & Engineering',
        isProfileSetup: true,
      });

      // Compile Student
      studentsToInsert.push({
        _id: studentId,
        userId,
        rollNumber,
        branch: 'CSE',
        department: 'Computer Science & Engineering',
        year: parsedYear,
        section: parsedSection,
        contactNumber: '9999999999',
        counselorName: '',
        intermediatePercentage: 80,
        hostelerStatus: 'D',
        gender: '',
      });

      // Compile Profile
      profilesToInsert.push({
        studentId,
        skills: {
          technical: ['C', 'Java', 'Python', 'Data Structures'],
          soft: ['Problem Solving', 'Communication'],
        },
        profiles: {
          github: '',
          linkedin: '',
          leetcode: '',
          hackerrank: '',
          codechef: '',
          portfolio: '',
        },
        resumeUrl: '',
        profileCompletion: 40,
      });

      // Compile Academic & Attendance records for semesters 1 to 3
      for (let sem = 1; sem <= 3; sem++) {
        const subjects = semesterSubjectsMap[sem] || semesterSubjectsMap[1];

        academicsToInsert.push({
          studentId,
          semester: sem,
          sgpa: 8.0,
          activeBacklogs: 0,
          clearedBacklogs: 0,
          rGradeCount: 0,
          iGradeCount: 0,
          crtAttendance: 85,
          crtPerformance: 85,
          subjects: subjects.map(s => ({
            code: s.code,
            name: s.name,
            internalMarks: 24,
            externalMarks: 56,
            totalMarks: 80,
            maxMarks: 100,
            grade: 'A',
          })),
        });

        subjects.forEach(s => {
          attendancesToInsert.push({
            studentId,
            semester: sem,
            subjectCode: s.code,
            subjectName: s.name,
            attended: 34,
            total: 40,
          });
        });
      }
    }

    console.log(`\n==================================================`);
    console.log(`📊 PARSING SUMMARY:`);
    console.log(`==================================================`);
    console.log(`Total valid records parsed from Excel : ${parsedCount}`);
    console.log(`New student accounts ready to insert  : ${usersToInsert.length}`);
    console.log(`Skipped existing accounts (duplicates): ${skippedCount}`);
    console.log(`==================================================\n`);

    if (isDryRun) {
      console.log(`✅ DRY RUN COMPLETED. No database records created.`);
      return;
    }

    if (usersToInsert.length > 0) {
      const CHUNK_SIZE = 1000;

      console.log(`💾 Bulk inserting Users (${usersToInsert.length} records)...`);
      for (let i = 0; i < usersToInsert.length; i += CHUNK_SIZE) {
        const chunk = usersToInsert.slice(i, i + CHUNK_SIZE);
        await User.insertMany(chunk);
        console.log(`   └─ Users inserted: ${Math.min(i + CHUNK_SIZE, usersToInsert.length)}/${usersToInsert.length}`);
      }

      console.log(`💾 Bulk inserting Student profiles (${studentsToInsert.length} records)...`);
      for (let i = 0; i < studentsToInsert.length; i += CHUNK_SIZE) {
        const chunk = studentsToInsert.slice(i, i + CHUNK_SIZE);
        await Student.insertMany(chunk);
        console.log(`   └─ Students inserted: ${Math.min(i + CHUNK_SIZE, studentsToInsert.length)}/${studentsToInsert.length}`);
      }

      console.log(`💾 Bulk inserting Profiles (${profilesToInsert.length} records)...`);
      for (let i = 0; i < profilesToInsert.length; i += CHUNK_SIZE) {
        const chunk = profilesToInsert.slice(i, i + CHUNK_SIZE);
        await Profile.insertMany(chunk);
        console.log(`   └─ Profiles inserted: ${Math.min(i + CHUNK_SIZE, profilesToInsert.length)}/${profilesToInsert.length}`);
      }

      console.log(`💾 Bulk inserting Academics (${academicsToInsert.length} records)...`);
      for (let i = 0; i < academicsToInsert.length; i += CHUNK_SIZE) {
        const chunk = academicsToInsert.slice(i, i + CHUNK_SIZE);
        await Academic.insertMany(chunk);
        console.log(`   └─ Academics inserted: ${Math.min(i + CHUNK_SIZE, academicsToInsert.length)}/${academicsToInsert.length}`);
      }

      console.log(`💾 Bulk inserting Attendances (${attendancesToInsert.length} records)...`);
      for (let i = 0; i < attendancesToInsert.length; i += CHUNK_SIZE) {
        const chunk = attendancesToInsert.slice(i, i + CHUNK_SIZE);
        await Attendance.insertMany(chunk);
        console.log(`   └─ Attendances inserted: ${Math.min(i + CHUNK_SIZE, attendancesToInsert.length)}/${attendancesToInsert.length}`);
      }

      console.log(`\n🎉 SUCCESS! All 2nd Year CSE student accounts and datasets created successfully.`);
    } else {
      console.log(`ℹ️ No new students to insert (all students already exist in database).`);
    }

    await mongoose.connection.close();
    console.log(`📡 MongoDB connection closed.`);
  } catch (error) {
    console.error(`❌ Import failed:`, error);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
    process.exit(1);
  }
};

importSecondYearData();
