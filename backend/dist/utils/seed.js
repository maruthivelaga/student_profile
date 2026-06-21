"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const User_1 = __importDefault(require("../models/User"));
const Student_1 = __importDefault(require("../models/Student"));
const Profile_1 = __importDefault(require("../models/Profile"));
const Academic_1 = __importDefault(require("../models/Academic"));
const Attendance_1 = __importDefault(require("../models/Attendance"));
const Achievement_1 = __importDefault(require("../models/Achievement"));
const Company_1 = __importDefault(require("../models/Company"));
const Notification_1 = __importDefault(require("../models/Notification"));
const dns_1 = __importDefault(require("dns"));
dotenv_1.default.config({ path: path_1.default.join(__dirname, '../../.env') });
const MONGODB_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/edupulse';
const seedData = async () => {
    try {
        console.log('🔄 Connecting to database for seeding...');
        if (MONGODB_URI.startsWith('mongodb+srv://')) {
            console.log('🌐 MongoDB SRV URL detected: Overriding DNS servers with public DNS (8.8.8.8, 1.1.1.1) to avoid queryTxt lookup timeouts...');
            dns_1.default.setServers(['8.8.8.8', '1.1.1.1']);
        }
        await mongoose_1.default.connect(MONGODB_URI);
        console.log('📡 Connected to MongoDB.');
        // Clean existing data
        console.log('🧹 Clearing old collections...');
        await User_1.default.deleteMany({});
        await Student_1.default.deleteMany({});
        await Profile_1.default.deleteMany({});
        await Academic_1.default.deleteMany({});
        await Attendance_1.default.deleteMany({});
        await Achievement_1.default.deleteMany({});
        await Company_1.default.deleteMany({});
        await Notification_1.default.deleteMany({});
        console.log('🌱 Seeding institutional personnel...');
        // 1. Create Admins, HOD, Faculty, Placement Officer
        const admin = await User_1.default.create({
            name: 'Dr. Ramesh Kumar (Admin)',
            email: 'admin@institution.edu',
            password: 'password123',
            role: 'ADMIN',
            isProfileSetup: true,
        });
        const hod = await User_1.default.create({
            name: 'Dr. Priya Sharma (HOD CSE)',
            email: 'hod.cse@institution.edu',
            password: 'password123',
            role: 'HOD',
            isProfileSetup: true,
        });
        const faculty = await User_1.default.create({
            name: 'Prof. Amit Verma (Faculty)',
            email: 'faculty@institution.edu',
            password: 'password123',
            role: 'FACULTY',
            isProfileSetup: true,
        });
        const placementOfficer = await User_1.default.create({
            name: 'Mr. Sanjay Sen (Placement Officer)',
            email: 'placement@institution.edu',
            password: 'password123',
            role: 'PLACEMENT_OFFICER',
            isProfileSetup: true,
        });
        console.log('🌱 Seeding student users...');
        // 2. Create Students
        const studentData = [
            {
                name: 'Rahul Dravid',
                email: 'rahul.cse21@institution.edu',
                rollNumber: '21CSE01',
                branch: 'CSE',
                department: 'Computer Science & Engineering',
                year: 3,
                section: 'A',
                contactNumber: '9876543210',
                skills: {
                    technical: ['React.js', 'Node.js', 'TypeScript', 'MongoDB', 'Python'],
                    soft: ['Problem Solving', 'Public Speaking', 'Team Leadership'],
                },
                profiles: {
                    github: 'https://github.com/rahul-dravid',
                    linkedin: 'https://linkedin.com/in/rahul-dravid',
                    leetcode: 'https://leetcode.com/rahul-dravid',
                    hackerrank: 'https://hackerrank.com/rahul-dravid',
                    portfolio: 'https://rahuldravid.dev',
                },
                profileCompletion: 90,
            },
            {
                name: 'Sneha Patel',
                email: 'sneha.ece21@institution.edu',
                rollNumber: '21ECE04',
                branch: 'ECE',
                department: 'Electronics & Communication Engineering',
                year: 3,
                section: 'B',
                contactNumber: '8765432109',
                skills: {
                    technical: ['Embedded Systems', 'IoT', 'C++', 'MATLAB'],
                    soft: ['Analytical Thinking', 'Technical Writing'],
                },
                profiles: {
                    github: 'https://github.com/sneha-patel',
                    linkedin: 'https://linkedin.com/in/sneha-patel',
                    hackerrank: 'https://hackerrank.com/sneha-patel',
                },
                profileCompletion: 75,
            },
            {
                name: 'Aditya Birla',
                email: 'aditya.cse21@institution.edu',
                rollNumber: '21CSE12',
                branch: 'CSE',
                department: 'Computer Science & Engineering',
                year: 3,
                section: 'A',
                contactNumber: '7654321098',
                skills: {
                    technical: ['Java', 'SQL', 'C++'],
                    soft: ['Critical Thinking', 'Collaboration'],
                },
                profiles: {
                    github: 'https://github.com/aditya-birla',
                    linkedin: 'https://linkedin.com/in/aditya-birla',
                },
                profileCompletion: 60,
            },
            {
                name: 'Priya Iyer',
                email: 'priya.it22@institution.edu',
                rollNumber: '22IT32',
                branch: 'IT',
                department: 'Information Technology',
                year: 2,
                section: 'A',
                contactNumber: '6543210987',
                skills: {
                    technical: ['HTML/CSS', 'Javascript', 'SQL'],
                    soft: ['Communication', 'Time Management'],
                },
                profiles: {
                    github: 'https://github.com/priya-iyer',
                    linkedin: 'https://linkedin.com/in/priya-iyer',
                },
                profileCompletion: 60,
            },
        ];
        const students = [];
        for (const item of studentData) {
            const user = await User_1.default.create({
                name: item.name,
                email: item.email,
                password: 'password123',
                role: 'STUDENT',
                isProfileSetup: true,
            });
            const student = await Student_1.default.create({
                userId: user._id,
                rollNumber: item.rollNumber,
                branch: item.branch,
                department: item.department,
                year: item.year,
                section: item.section,
                contactNumber: item.contactNumber,
            });
            const profile = await Profile_1.default.create({
                studentId: student._id,
                skills: item.skills,
                profiles: item.profiles,
                resumeUrl: 'http://localhost:5000/uploads/dummy_resume.pdf',
                profileCompletion: item.profileCompletion,
            });
            students.push({ student, profile, user });
        }
        console.log('🌱 Seeding academic marks and attendance...');
        // 3. Seed Attendance & Academics for students
        // Subjects list
        const subjectsList = [
            { code: 'CS301', name: 'Database Management Systems' },
            { code: 'CS302', name: 'Computer Networks' },
            { code: 'CS303', name: 'Software Engineering' },
            { code: 'CS304', name: 'Design and Analysis of Algorithms' },
            { code: 'CS305', name: 'Web Technology' },
        ];
        // Seed for Rahul (Student 0 - High Attendance, High GPA)
        const rahul = students[0].student;
        for (const sub of subjectsList) {
            await Attendance_1.default.create({
                studentId: rahul._id,
                semester: 5,
                subjectCode: sub.code,
                subjectName: sub.name,
                attended: 36,
                total: 40, // 90% attendance
            });
        }
        await Academic_1.default.create({
            studentId: rahul._id,
            semester: 4,
            sgpa: 9.2,
            subjects: subjectsList.map(s => ({
                code: s.code,
                name: s.name,
                internalMarks: 27,
                externalMarks: 65,
                totalMarks: 92,
                grade: 'O',
            })),
            activeBacklogs: 0,
        });
        await Academic_1.default.create({
            studentId: rahul._id,
            semester: 5,
            sgpa: 9.5,
            subjects: subjectsList.map(s => ({
                code: s.code,
                name: s.name,
                internalMarks: 29,
                externalMarks: 66,
                totalMarks: 95,
                grade: 'O',
            })),
            activeBacklogs: 0,
        });
        // Seed for Sneha (Student 1 - Good Stats)
        const sneha = students[1].student;
        for (const sub of subjectsList) {
            await Attendance_1.default.create({
                studentId: sneha._id,
                semester: 5,
                subjectCode: sub.code.replace('CS', 'EC'),
                subjectName: sub.name + ' (ECE)',
                attended: 32,
                total: 40, // 80% attendance
            });
        }
        await Academic_1.default.create({
            studentId: sneha._id,
            semester: 5,
            sgpa: 8.4,
            subjects: subjectsList.map(s => ({
                code: s.code.replace('CS', 'EC'),
                name: s.name + ' (ECE)',
                internalMarks: 24,
                externalMarks: 60,
                totalMarks: 84,
                grade: 'A+',
            })),
            activeBacklogs: 0,
        });
        // Seed for Aditya (Student 2 - Low Attendance & Low GPA - At Risk Student)
        const aditya = students[2].student;
        for (const sub of subjectsList) {
            await Attendance_1.default.create({
                studentId: aditya._id,
                semester: 5,
                subjectCode: sub.code,
                subjectName: sub.name,
                attended: 22,
                total: 40, // 55% attendance (at risk)
            });
        }
        await Academic_1.default.create({
            studentId: aditya._id,
            semester: 5,
            sgpa: 5.6, // Low GPA (at risk)
            subjects: subjectsList.map(s => ({
                code: s.code,
                name: s.name,
                internalMarks: 16,
                externalMarks: 40,
                totalMarks: 56,
                grade: 'C',
            })),
            activeBacklogs: 1, // Has active backlog
        });
        // Seed for Priya (Student 3 - Normal IT Student)
        const priya = students[3].student;
        for (const sub of subjectsList) {
            await Attendance_1.default.create({
                studentId: priya._id,
                semester: 3,
                subjectCode: sub.code.replace('CS', 'IT'),
                subjectName: sub.name + ' (IT)',
                attended: 30,
                total: 40, // 75% attendance
            });
        }
        await Academic_1.default.create({
            studentId: priya._id,
            semester: 3,
            sgpa: 7.2,
            subjects: subjectsList.map(s => ({
                code: s.code.replace('CS', 'IT'),
                name: s.name + ' (IT)',
                internalMarks: 21,
                externalMarks: 51,
                totalMarks: 72,
                grade: 'A',
            })),
            activeBacklogs: 0,
        });
        console.log('🌱 Seeding student achievements...');
        // 4. Seed Achievements
        await Achievement_1.default.create({
            studentId: rahul._id,
            type: 'CERTIFICATION',
            title: 'AWS Certified Cloud Practitioner',
            issuer: 'Amazon Web Services (AWS)',
            description: 'Acquired core knowledge of cloud concepts, security, technology, and billing models.',
            date: new Date('2025-11-12'),
            fileUrl: 'http://localhost:5000/uploads/aws_cert.pdf',
            status: 'VERIFIED',
            remarks: 'Excellent certification, verified from official portal.',
            verifiedBy: faculty._id,
        });
        await Achievement_1.default.create({
            studentId: rahul._id,
            type: 'INTERNSHIP',
            title: 'Software Developer Intern',
            issuer: 'Google',
            description: 'Worked on modernizing search backend pipelines using Go and Kubernetes.',
            date: new Date('2026-03-01'),
            fileUrl: 'http://localhost:5000/uploads/google_internship.pdf',
            status: 'VERIFIED',
            remarks: 'Outstanding internship. Keep it up!',
            verifiedBy: faculty._id,
        });
        await Achievement_1.default.create({
            studentId: rahul._id,
            type: 'PROJECT',
            title: 'Smart Institutional Portal',
            issuer: 'EduPulse Team',
            description: 'A platform to track student academic and extracurricular submissions.',
            date: new Date('2026-05-15'),
            fileUrl: 'http://localhost:5000/uploads/project.pdf',
            status: 'PENDING',
        });
        await Achievement_1.default.create({
            studentId: sneha._id,
            type: 'HACKATHON',
            title: 'Smart India Hackathon 2025 Winner',
            issuer: 'Ministry of Education',
            description: 'Developed an IoT-enabled waste monitoring system for rural sectors.',
            date: new Date('2025-10-05'),
            fileUrl: 'http://localhost:5000/uploads/sih_cert.pdf',
            status: 'VERIFIED',
            remarks: 'Congratulations on the SIH win!',
            verifiedBy: faculty._id,
        });
        await Achievement_1.default.create({
            studentId: aditya._id,
            type: 'CERTIFICATION',
            title: 'SQL Fundamentals Course',
            issuer: 'Udemy',
            description: 'Basic SQL queries and database schemas.',
            date: new Date('2026-01-20'),
            fileUrl: 'http://localhost:5000/uploads/udemy_sql.pdf',
            status: 'PENDING',
        });
        console.log('🌱 Seeding corporate drives and applications...');
        // 5. Seed Companies & Applications (Placement Officer)
        const company1 = await Company_1.default.create({
            name: 'TCS',
            role: 'System Engineer',
            packageAmount: 7.5,
            eligibilityCriteria: {
                minCGPA: 6.0,
                minAttendance: 75.0,
                allowedBranches: ['CSE', 'IT', 'ECE'],
                activeBacklogsAllowed: 0,
            },
            dateOfVisit: new Date('2026-08-10'),
            status: 'UPCOMING',
            applicants: [
                { studentId: rahul._id, status: 'APPLIED' },
                { studentId: sneha._id, status: 'APPLIED' },
            ],
        });
        const company2 = await Company_1.default.create({
            name: 'Microsoft',
            role: 'Software Development Engineer (SDE-1)',
            packageAmount: 24.5,
            eligibilityCriteria: {
                minCGPA: 8.0,
                minAttendance: 75.0,
                allowedBranches: ['CSE', 'IT'],
                activeBacklogsAllowed: 0,
            },
            dateOfVisit: new Date('2026-07-05'),
            status: 'ACTIVE',
            applicants: [
                { studentId: rahul._id, status: 'SELECTED' }, // Placed student!
                { studentId: sneha._id, status: 'SHORTLISTED' },
            ],
        });
        console.log('🌱 Seeding notifications...');
        // 6. Seed notifications for Rahul
        await Notification_1.default.create({
            userId: rahul.userId,
            title: 'Achievement Approved',
            message: 'Your achievement "AWS Certified Cloud Practitioner" has been verified by Prof. Amit Verma.',
            type: 'VERIFICATION_UPDATE',
            isRead: true,
        });
        await Notification_1.default.create({
            userId: rahul.userId,
            title: 'Offer Selected',
            message: 'Congratulations! You have been selected for SDE-1 at Microsoft with a package of 24.5 LPA.',
            type: 'PLACEMENT_ALERT',
            isRead: false,
        });
        await Notification_1.default.create({
            userId: aditya.userId,
            title: 'Low Attendance Alert',
            message: 'Your attendance in Design and Analysis of Algorithms is 55%, which is below the 75% limit.',
            type: 'DEADLINE',
            isRead: false,
        });
        console.log('✅ Seeding completed successfully!');
        mongoose_1.default.connection.close();
    }
    catch (error) {
        console.error('❌ Seeding failed:', error);
        process.exit(1);
    }
};
seedData();
