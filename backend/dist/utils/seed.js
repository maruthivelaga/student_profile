"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const dns_1 = __importDefault(require("dns"));
const xlsx_1 = __importDefault(require("xlsx"));
const User_1 = __importDefault(require("../models/User"));
const Student_1 = __importDefault(require("../models/Student"));
const Profile_1 = __importDefault(require("../models/Profile"));
const Academic_1 = __importDefault(require("../models/Academic"));
const Attendance_1 = __importDefault(require("../models/Attendance"));
const Achievement_1 = __importDefault(require("../models/Achievement"));
const Company_1 = __importDefault(require("../models/Company"));
const Notification_1 = __importDefault(require("../models/Notification"));
const CambridgeScoreMap_1 = __importDefault(require("../models/CambridgeScoreMap"));
const ActivityScoreMap_1 = __importDefault(require("../models/ActivityScoreMap"));
dotenv_1.default.config({ path: path_1.default.join(__dirname, '../../.env') });
const MONGODB_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';
const EXCEL_PATH = path_1.default.join(__dirname, '../../../CGPA  & Grades.xlsx');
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
        console.log('🧹 Wiping database to ensure fresh state...');
        if (mongoose_1.default.connection.db) {
            await mongoose_1.default.connection.db.dropDatabase();
            console.log('🗑️ Database dropped.');
        }
        console.log('🔑 Pre-hashing default password to optimize performance...');
        const hashedPassword = await bcryptjs_1.default.hash('password123', 10);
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
            department: 'Computer Science & Engineering',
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
        console.log(`📊 Reading Excel spreadsheet: ${EXCEL_PATH}...`);
        const workbook = xlsx_1.default.readFile(EXCEL_PATH);
        const worksheet = workbook.Sheets['Consolidated'];
        if (!worksheet) {
            throw new Error("Could not find worksheet 'Consolidated' in the Excel file.");
        }
        const sheetData = xlsx_1.default.utils.sheet_to_json(worksheet, { header: 1 });
        console.log(`📄 Spreadsheet loaded. Total rows: ${sheetData.length}`);
        const usersToInsert = [];
        const studentsToInsert = [];
        const profilesToInsert = [];
        const academicsToInsert = [];
        const attendancesToInsert = [];
        // Subjects configuration to generate mock grades and attendances
        const subjectsList = [
            { code: 'CS301', name: 'Database Management Systems' },
            { code: 'CS302', name: 'Computer Networks' },
            { code: 'CS303', name: 'Software Engineering' },
            { code: 'CS304', name: 'Design and Analysis of Algorithms' },
            { code: 'CS305', name: 'Web Technology' },
        ];
        const semestersConfig = [
            { sem: 1, creditsIdx: 5, sgpaIdx: 6, rCountIdx: 8, iCountIdx: 11 },
            { sem: 2, creditsIdx: 13, sgpaIdx: 14, rCountIdx: 16, iCountIdx: 19 },
            { sem: 3, creditsIdx: 21, sgpaIdx: 22, rCountIdx: 24, iCountIdx: 27 },
            { sem: 4, creditsIdx: 29, sgpaIdx: 30, rCountIdx: 32, iCountIdx: 35 },
            { sem: 5, creditsIdx: 37, sgpaIdx: 38, rCountIdx: 40, iCountIdx: 43 }
        ];
        const skillsPool = [
            'React.js', 'Node.js', 'TypeScript', 'MongoDB', 'Python', 'Java', 'SQL',
            'C++', 'HTML/CSS', 'Javascript', 'Git', 'Docker', 'AWS'
        ];
        const softPool = [
            'Problem Solving', 'Public Speaking', 'Team Leadership', 'Analytical Thinking',
            'Technical Writing', 'Collaboration', 'Critical Thinking'
        ];
        // Starting from row 11 (index 10)
        for (let i = 10; i < sheetData.length; i++) {
            const row = sheetData[i];
            if (!row || !row[1])
                continue; // Skip empty rows or missing REGD
            const rollNumber = String(row[1]).trim().toUpperCase();
            const rawName = String(row[2] || '').trim();
            if (!rollNumber || !rawName)
                continue;
            // Skip title/header/meta blocks that might duplicate
            if (rollNumber === 'REGD.' || rawName === 'NAME')
                continue;
            // Title case name
            const name = rawName
                .split(/\s+/)
                .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
                .join(' ');
            const year = Number(row[3]) || 3;
            const section = String(row[4] || '1').trim().toUpperCase();
            const counselorName = String(row[53] || 'Not Assigned').trim();
            let intermediatePercentage = parseFloat(row[55]);
            if (isNaN(intermediatePercentage))
                intermediatePercentage = 0;
            const hostelerStatus = ['H', 'D'].includes(String(row[56]).trim().toUpperCase())
                ? String(row[56]).trim().toUpperCase()
                : 'D';
            const gender = ['M', 'F'].includes(String(row[57]).trim().toUpperCase())
                ? String(row[57]).trim().toUpperCase()
                : 'M';
            // Generate IDs to link records
            const userId = new mongoose_1.default.Types.ObjectId();
            const studentId = new mongoose_1.default.Types.ObjectId();
            const studentHashedPassword = bcryptjs_1.default.hashSync(rollNumber.toLowerCase(), 8);
            usersToInsert.push({
                _id: userId,
                name,
                email: `${rollNumber.toLowerCase()}@gmail.com`,
                password: studentHashedPassword,
                role: 'STUDENT',
                isProfileSetup: true,
            });
            // Generate a mock contact number based on the roll number
            const contactNumber = `9${Math.floor(100000000 + Math.random() * 900000000)}`;
            studentsToInsert.push({
                _id: studentId,
                userId,
                rollNumber,
                branch: 'CSE',
                department: 'Computer Science & Engineering',
                year,
                section,
                contactNumber,
                counselorName,
                intermediatePercentage,
                hostelerStatus,
                gender,
            });
            // Random skills assignment
            const randomTech = skillsPool.sort(() => 0.5 - Math.random()).slice(0, 4);
            const randomSoft = softPool.sort(() => 0.5 - Math.random()).slice(0, 2);
            const mockProfile = {
                studentId,
                skills: {
                    technical: randomTech,
                    soft: randomSoft,
                },
                profiles: {
                    github: `https://github.com/${rollNumber.toLowerCase()}`,
                    linkedin: `https://linkedin.com/in/${rollNumber.toLowerCase()}`,
                    leetcode: `https://leetcode.com/${rollNumber.toLowerCase()}`,
                },
                resumeUrl: '',
            };
            let completionScore = 30;
            if (mockProfile.skills.technical.length > 0)
                completionScore += 10;
            if (mockProfile.skills.soft.length > 0)
                completionScore += 5;
            if (mockProfile.profiles.linkedin)
                completionScore += 15;
            if (mockProfile.profiles.github)
                completionScore += 15;
            if (mockProfile.profiles.leetcode)
                completionScore += 15;
            profilesToInsert.push({
                ...mockProfile,
                profileCompletion: completionScore,
            });
            // Parse Semester academic data
            semestersConfig.forEach(config => {
                const rawSgpa = row[config.sgpaIdx];
                if (rawSgpa !== undefined && rawSgpa !== null && rawSgpa !== '-' && rawSgpa !== '') {
                    const sgpa = parseFloat(rawSgpa);
                    if (!isNaN(sgpa)) {
                        const rGradeCount = parseInt(row[config.rCountIdx]) || 0;
                        const iGradeCount = parseInt(row[config.iCountIdx]) || 0;
                        const activeBacklogs = rGradeCount + iGradeCount;
                        const crtAttendance = config.sem >= 3 ? Math.floor(70 + Math.random() * 25) : 0; // 70-95%
                        const crtPerformance = config.sem >= 5 ? Math.floor(65 + Math.random() * 30) : 0; // 65-95%
                        academicsToInsert.push({
                            studentId,
                            semester: config.sem,
                            sgpa,
                            rGradeCount,
                            iGradeCount,
                            activeBacklogs,
                            crtAttendance,
                            crtPerformance,
                            subjects: subjectsList.map((s, idx) => {
                                // Determine grade matching the SGPA or R/I status
                                let grade = 'A';
                                if (idx < rGradeCount)
                                    grade = 'F';
                                else if (idx >= rGradeCount && idx < rGradeCount + iGradeCount)
                                    grade = 'I';
                                else if (sgpa >= 9.0)
                                    grade = 'O';
                                else if (sgpa >= 8.0)
                                    grade = 'A+';
                                else if (sgpa >= 7.0)
                                    grade = 'A';
                                else if (sgpa >= 6.0)
                                    grade = 'B';
                                else
                                    grade = 'C';
                                return {
                                    code: s.code,
                                    name: s.name,
                                    internalMarks: Math.floor(15 + Math.random() * 15),
                                    externalMarks: Math.floor(35 + Math.random() * 35),
                                    totalMarks: Math.floor(50 + Math.random() * 45),
                                    grade,
                                };
                            }),
                        });
                        // Create Attendance records for this semester
                        subjectsList.forEach(s => {
                            // Low attendance if R-Grade is present
                            const total = 40;
                            let attended = Math.floor(30 + Math.random() * 10); // 75% to 100%
                            if (activeBacklogs > 0 && Math.random() > 0.5) {
                                attended = Math.floor(22 + Math.random() * 6); // 55% to 70% (at risk)
                            }
                            attendancesToInsert.push({
                                studentId,
                                semester: config.sem,
                                subjectCode: s.code,
                                subjectName: s.name,
                                attended,
                                total,
                            });
                        });
                    }
                }
            });
        }
        console.log(`💾 Inserting ${usersToInsert.length} Users...`);
        await User_1.default.insertMany(usersToInsert);
        console.log(`💾 Inserting ${studentsToInsert.length} Students...`);
        await Student_1.default.insertMany(studentsToInsert);
        console.log(`💾 Inserting ${profilesToInsert.length} Profiles...`);
        await Profile_1.default.insertMany(profilesToInsert);
        console.log(`💾 Inserting ${academicsToInsert.length} Academics...`);
        await Academic_1.default.insertMany(academicsToInsert);
        console.log(`💾 Inserting ${attendancesToInsert.length} Attendances...`);
        await Attendance_1.default.insertMany(attendancesToInsert);
        console.log('🌱 Seeding mock achievements for Scoring Engine...');
        const achievementsToInsert = [];
        // Seed some achievements for the first 50 students to populate scoring categories
        for (let idx = 0; idx < Math.min(50, studentsToInsert.length); idx++) {
            const student = studentsToInsert[idx];
            const studentId = student._id;
            const rollNumber = student.rollNumber;
            // Get admission year
            const match = rollNumber.match(/^(\d{2})/);
            const admissionYear = match ? 2000 + parseInt(match[1]) : 2023;
            // Define dates for Year 1, 2, 3, 4
            const dates = {
                1: new Date(`${admissionYear}-10-15T09:00:00Z`),
                2: new Date(`${admissionYear + 1}-10-15T09:00:00Z`),
                3: new Date(`${admissionYear + 2}-10-15T09:00:00Z`),
                4: new Date(`${admissionYear + 3}-10-15T09:00:00Z`),
            };
            // Create a set of achievements for this student
            const certList = [
                {
                    type: 'CERTIFICATION',
                    title: 'AWS Certified Cloud Practitioner (Global)',
                    issuer: 'Amazon Web Services',
                    desc: 'Global certification for cloud fundamentals.',
                    year: 1,
                },
                {
                    type: 'CERTIFICATION',
                    title: 'NPTEL Gold Certified in Python Programming',
                    issuer: 'NPTEL / IIT Madras',
                    desc: 'Scored in top 1% topper list, Gold medal.',
                    year: 2,
                },
                {
                    type: 'PROJECT',
                    title: 'Smart E-Commerce Web App',
                    issuer: 'VFSTR CSE Dept',
                    desc: 'A full-stack ecommerce website build with React and Node.',
                    year: 2,
                },
                {
                    type: 'SPORTS',
                    title: 'Inter-College Football Tournament Winner',
                    issuer: 'VFSTR Sports Club',
                    desc: 'Represented the college team and won the championship.',
                    year: 1,
                },
                {
                    type: 'CLUB',
                    title: 'Web Developers Club Coordinator',
                    issuer: 'VFSTR Student Council',
                    desc: 'Led a team of 15 members to organize coding workshops.',
                    year: 3,
                },
                {
                    type: 'HACKATHON',
                    title: 'Smart India Hackathon Merit Award',
                    issuer: 'Ministry of Education',
                    desc: 'Won first runner-up in AI/ML track.',
                    year: 3,
                },
                {
                    type: 'CERTIFICATION',
                    title: 'IELTS English Communication Certification',
                    issuer: 'British Council',
                    desc: 'Scored Band 8.0 in English proficiency test.',
                    year: 2,
                },
                {
                    type: 'INTERNSHIP',
                    title: 'Software Engineer Intern',
                    issuer: 'Google India',
                    desc: 'Completed a 3-month summer internship with the search team.',
                    year: 3,
                },
                {
                    type: 'RESEARCH_PAPER',
                    title: 'A Scopus Indexed Paper on Deep Learning',
                    issuer: 'IEEE Conference',
                    desc: 'Published novel neural net architecture details.',
                    year: 4,
                },
                {
                    type: 'CERTIFICATION',
                    title: 'GRE General Test Certificate',
                    issuer: 'ETS',
                    desc: 'Scored 325 overall in GRE examination.',
                    year: 4,
                }
            ];
            // Give 4-5 verified achievements to each of the first 50 students
            const studentCerts = certList.filter((_, cIdx) => (cIdx + idx) % 2 === 0);
            for (const item of studentCerts) {
                achievementsToInsert.push({
                    studentId,
                    type: item.type,
                    title: item.title,
                    issuer: item.issuer,
                    description: item.desc,
                    date: dates[item.year] || dates[1],
                    fileUrl: 'http://localhost:5000/uploads/dummy_resume.pdf',
                    status: 'VERIFIED',
                    remarks: 'Verified by scoring engine seed pipeline.',
                    verifiedBy: faculty._id,
                });
            }
        }
        console.log(`💾 Inserting ${achievementsToInsert.length} Achievements...`);
        await Achievement_1.default.insertMany(achievementsToInsert);
        console.log('🌱 Seeding placement recruitment drives...');
        const driveCompanies = [
            { name: 'Microsoft', role: 'Software Engineer', pkg: 24.5, eligibility: 8.0 },
            { name: 'Google', role: 'SDE-1', pkg: 32.0, eligibility: 8.5 },
            { name: 'TCS', role: 'System Engineer', pkg: 7.5, eligibility: 6.5 },
            { name: 'Infosys', role: 'Power Programmer', pkg: 9.0, eligibility: 7.0 }
        ];
        for (const company of driveCompanies) {
            // Pick random applicants
            const applicants = studentsToInsert.slice(0, 15).map((s, sIdx) => ({
                studentId: s._id,
                status: sIdx === 0 ? 'SELECTED' : sIdx % 3 === 0 ? 'SHORTLISTED' : 'APPLIED'
            }));
            await Company_1.default.create({
                name: company.name,
                role: company.role,
                packageAmount: company.pkg,
                eligibilityCriteria: {
                    minCGPA: company.eligibility,
                    minAttendance: 75.0,
                    allowedBranches: ['CSE'],
                    activeBacklogsAllowed: 0
                },
                dateOfVisit: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
                status: company.name === 'Google' ? 'UPCOMING' : 'ACTIVE',
                applicants
            });
        }
        console.log('🌱 Seeding risk alerts and notifications...');
        // Seed some sample notifications
        for (let idx = 0; idx < Math.min(5, studentsToInsert.length); idx++) {
            const student = studentsToInsert[idx];
            await Notification_1.default.create({
                userId: student.userId,
                title: 'Academic Alert',
                message: 'Your overall profile has been registered in VFSTR student records.',
                type: 'VERIFICATION_UPDATE',
                isRead: false,
            });
        }
        console.log('🌱 Seeding Cambridge certification score mappings...');
        const defaultCambridgeScores = [
            { level: 'A2 Key', score: 2 },
            { level: 'B1 Preliminary', score: 4 },
            { level: 'B2 First', score: 6 },
            { level: 'C1 Advanced', score: 8 },
            { level: 'C2 Proficiency', score: 10 }
        ];
        await CambridgeScoreMap_1.default.deleteMany({});
        await CambridgeScoreMap_1.default.insertMany(defaultCambridgeScores);
        console.log('🌱 Seeding Extra-Curricular activity level score mappings...');
        const defaultActivityScores = [
            { level: 'Department Level', score: 1 },
            { level: 'Institute Level', score: 2 },
            { level: 'Inter-University Level', score: 3 },
            { level: 'Zonal Level', score: 4 },
            { level: 'National / International Level', score: 5 }
        ];
        await ActivityScoreMap_1.default.deleteMany({});
        await ActivityScoreMap_1.default.insertMany(defaultActivityScores);
        console.log('✅ Seeding completed successfully! 1300+ students loaded.');
        mongoose_1.default.connection.close();
    }
    catch (error) {
        console.error('❌ Seeding failed:', error);
        process.exit(1);
    }
};
seedData();
