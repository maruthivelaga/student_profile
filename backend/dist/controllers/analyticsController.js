"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getInstitutionDashboard = exports.getPlacementDashboard = exports.getHODDashboard = exports.getFacultyDashboard = exports.getStudentDashboard = void 0;
const Student_1 = __importDefault(require("../models/Student"));
const Academic_1 = __importDefault(require("../models/Academic"));
const Attendance_1 = __importDefault(require("../models/Attendance"));
const Achievement_1 = __importDefault(require("../models/Achievement"));
const Profile_1 = __importDefault(require("../models/Profile"));
const Company_1 = __importDefault(require("../models/Company"));
const Project_1 = __importDefault(require("../models/Project"));
const CodingChallenge_1 = __importDefault(require("../models/CodingChallenge"));
// Helper to calculate CGPA
const calculateCGPA = (academics) => {
    if (!academics || academics.length === 0)
        return 0;
    const sum = academics.reduce((acc, curr) => acc + curr.sgpa, 0);
    return Number((sum / academics.length).toFixed(2));
};
// Helper to calculate overall attendance percentage
const calculateAttendancePct = (attendance) => {
    if (!attendance || attendance.length === 0)
        return 0;
    const totalAttended = attendance.reduce((acc, curr) => acc + curr.attended, 0);
    const totalClasses = attendance.reduce((acc, curr) => acc + curr.total, 0);
    if (totalClasses === 0)
        return 0;
    return Number(((totalAttended / totalClasses) * 100).toFixed(1));
};
// @desc    Get dashboard metrics for logged-in student
// @route   GET /api/analytics/student/dashboard
// @access  Private (Student)
const getStudentDashboard = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const student = await Student_1.default.findOne({ userId: req.user.id });
        if (!student) {
            res.status(404).json({ message: 'Student profile not found.' });
            return;
        }
        const profile = await Profile_1.default.findOne({ studentId: student._id });
        const academics = await Academic_1.default.find({ studentId: student._id }).sort({ semester: 1 });
        const attendance = await Attendance_1.default.find({ studentId: student._id });
        const achievements = await Achievement_1.default.find({ studentId: student._id }).sort({ date: -1 });
        const cgpa = calculateCGPA(academics);
        const attendancePct = calculateAttendancePct(attendance);
        const activeBacklogs = academics.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
        // Prepare chart: GPA progression
        const gpaProgression = academics.map((sem) => ({
            semester: sem.semester, // Raw number so frontend tickFormatter works correctly
            sgpa: sem.sgpa,
            gpa: sem.sgpa,
        }));
        // Prepare chart: Subject-wise attendance
        const subjectAttendance = attendance.map((sub) => ({
            subject: sub.subjectCode,
            subjectCode: sub.subjectCode,
            name: sub.subjectName,
            attended: sub.attended,
            total: sub.total,
            percentage: Number(((sub.attended / sub.total) * 100).toFixed(1)),
            attendancePct: Number(((sub.attended / sub.total) * 100).toFixed(1)),
        }));
        // Prepare achievement statistics
        const achievementsByType = achievements.reduce((acc, curr) => {
            acc[curr.type] = (acc[curr.type] || 0) + 1;
            return acc;
        }, {});
        res.status(200).json({
            summary: {
                cgpa,
                attendancePct,
                activeBacklogs,
                profileCompletion: profile?.profileCompletion || 0,
                achievementsCount: achievements.length,
                verifiedAchievementsCount: achievements.filter(a => a.status === 'VERIFIED').length,
            },
            charts: {
                gpaProgression,
                subjectAttendance,
                achievementsByType,
            },
            recentAchievements: achievements.slice(0, 5),
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getStudentDashboard = getStudentDashboard;
// @desc    Get dashboard metrics for faculty member
// @route   GET /api/analytics/faculty/dashboard
// @access  Private (Faculty, HOD, Admin)
const getFacultyDashboard = async (req, res) => {
    try {
        // 1. Total Student Count
        const totalStudents = await Student_1.default.countDocuments({});
        // 2. Pending Verification Count
        const [pendingAchievementsCount, pendingProjectsCount, pendingCodingChallengesCount] = await Promise.all([
            Achievement_1.default.countDocuments({ status: 'PENDING' }),
            Project_1.default.countDocuments({ status: 'PENDING' }),
            CodingChallenge_1.default.countDocuments({ status: 'PENDING' }),
        ]);
        const pendingVerificationsCount = pendingAchievementsCount + pendingProjectsCount + pendingCodingChallengesCount;
        // 3. Find at-risk students: Attendance < 75% or CGPA < 6.0
        // We will aggregate records to find students who match this
        const allStudents = await Student_1.default.find({}).populate('userId', 'name email').lean();
        const studentIds = allStudents.map(s => s._id);
        // Bulk fetch all academics and attendance
        const allAcademics = await Academic_1.default.find({ studentId: { $in: studentIds } }).select('studentId sgpa activeBacklogs rGradeCount iGradeCount').lean();
        const allAttendance = await Attendance_1.default.find({ studentId: { $in: studentIds } }).select('studentId attended total').lean();
        const academicsMap = new Map();
        for (const ac of allAcademics) {
            const sid = ac.studentId.toString();
            if (!academicsMap.has(sid))
                academicsMap.set(sid, []);
            academicsMap.get(sid).push(ac);
        }
        const attendanceMap = new Map();
        for (const att of allAttendance) {
            const sid = att.studentId.toString();
            if (!attendanceMap.has(sid))
                attendanceMap.set(sid, []);
            attendanceMap.get(sid).push(att);
        }
        const atRiskStudents = [];
        const gradeDistribution = { excellent: 0, good: 0, average: 0, poor: 0 };
        const attendanceRisk = { safe: 0, risk: 0 };
        for (const student of allStudents) {
            const sidStr = student._id.toString();
            const studentAttendance = attendanceMap.get(sidStr) || [];
            const attendancePct = calculateAttendancePct(studentAttendance);
            const studentAcademics = academicsMap.get(sidStr) || [];
            const cgpa = calculateCGPA(studentAcademics);
            const activeBacklogs = studentAcademics.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
            const isLowAttendance = studentAttendance.length > 0 && attendancePct < 75;
            const isLowGPA = studentAcademics.length > 0 && cgpa < 6.0;
            const hasBacklogs = activeBacklogs > 0;
            if (studentAcademics.length > 0) {
                if (cgpa >= 8.5)
                    gradeDistribution.excellent++;
                else if (cgpa >= 7.0)
                    gradeDistribution.good++;
                else if (cgpa >= 5.0)
                    gradeDistribution.average++;
                else
                    gradeDistribution.poor++;
            }
            if (studentAttendance.length > 0) {
                if (attendancePct >= 75)
                    attendanceRisk.safe++;
                else
                    attendanceRisk.risk++;
            }
            if (isLowAttendance || isLowGPA || hasBacklogs) {
                atRiskStudents.push({
                    id: student._id,
                    name: student.userId?.name || 'Unknown',
                    rollNumber: student.rollNumber,
                    branch: student.branch,
                    department: student.department,
                    year: student.year,
                    section: student.section,
                    attendancePct,
                    cgpa,
                    activeBacklogs,
                    riskFactors: [
                        isLowAttendance ? 'Low Attendance' : null,
                        isLowGPA ? 'Low CGPA' : null,
                        hasBacklogs ? 'Active Backlogs' : null,
                    ].filter(Boolean),
                });
            }
        }
        res.status(200).json({
            summary: {
                totalStudents,
                pendingVerificationsCount,
                atRiskStudentsCount: atRiskStudents.length,
            },
            atRiskStudents: atRiskStudents.slice(0, 10), // Limit dashboard display
            charts: {
                gradeDistribution,
                attendanceRisk,
            },
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getFacultyDashboard = getFacultyDashboard;
// @desc    Get dashboard metrics for HOD (department metrics)
// @route   GET /api/analytics/hod/dashboard
// @access  Private (HOD, Admin)
const getHODDashboard = async (req, res) => {
    try {
        const { department, year } = req.query;
        const filter = {};
        if (department)
            filter.department = department;
        if (year)
            filter.year = Number(year);
        const students = await Student_1.default.find(filter).populate('userId', 'name email').lean();
        const studentIds = students.map(s => s._id);
        // Bulk fetch all academics and attendance
        const allAcademics = await Academic_1.default.find({ studentId: { $in: studentIds } }).select('studentId sgpa activeBacklogs rGradeCount iGradeCount').lean();
        const allAttendance = await Attendance_1.default.find({ studentId: { $in: studentIds } }).select('studentId attended total').lean();
        const academicsMap = new Map();
        for (const ac of allAcademics) {
            const sid = ac.studentId.toString();
            if (!academicsMap.has(sid))
                academicsMap.set(sid, []);
            academicsMap.get(sid).push(ac);
        }
        const attendanceMap = new Map();
        for (const att of allAttendance) {
            const sid = att.studentId.toString();
            if (!attendanceMap.has(sid))
                attendanceMap.set(sid, []);
            attendanceMap.get(sid).push(att);
        }
        let totalAttendancePctSum = 0;
        let totalCGPASum = 0;
        let studentWithStatsCount = 0;
        let totalBacklogsCount = 0;
        let studentCountByYear = { 1: 0, 2: 0, 3: 0, 4: 0 };
        let studentsOverPerformance = { excellent: 0, good: 0, average: 0, poor: 0 };
        const cgpaVsAttendance = [];
        for (const student of students) {
            studentCountByYear[student.year] = (studentCountByYear[student.year] || 0) + 1;
            const sidStr = student._id.toString();
            const studentAttendance = attendanceMap.get(sidStr) || [];
            const attendancePct = studentAttendance.length > 0 ? calculateAttendancePct(studentAttendance) : null;
            const studentAcademics = academicsMap.get(sidStr) || [];
            const cgpa = studentAcademics.length > 0 ? calculateCGPA(studentAcademics) : null;
            const activeBacklogs = studentAcademics.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
            totalBacklogsCount += activeBacklogs;
            if (cgpa !== null || attendancePct !== null) {
                studentWithStatsCount++;
                if (cgpa !== null) {
                    totalCGPASum += cgpa;
                    if (cgpa >= 8.5)
                        studentsOverPerformance.excellent++;
                    else if (cgpa >= 7.0)
                        studentsOverPerformance.good++;
                    else if (cgpa >= 5.0)
                        studentsOverPerformance.average++;
                    else
                        studentsOverPerformance.poor++;
                }
                if (attendancePct !== null) {
                    totalAttendancePctSum += attendancePct;
                }
                if (cgpa !== null && attendancePct !== null) {
                    cgpaVsAttendance.push({
                        rollNumber: student.rollNumber,
                        name: student.userId?.name || 'Student',
                        cgpa,
                        attendance: attendancePct,
                    });
                }
            }
        }
        const avgCGPA = studentWithStatsCount > 0 ? Number((totalCGPASum / studentWithStatsCount).toFixed(2)) : 0;
        const avgAttendance = studentWithStatsCount > 0 ? Number((totalAttendancePctSum / studentWithStatsCount).toFixed(1)) : 0;
        let totalRGrades = 0;
        let totalIGrades = 0;
        for (const ac of allAcademics) {
            totalRGrades += ac.rGradeCount || 0;
            totalIGrades += ac.iGradeCount || 0;
        }
        const totalAchievements = await Achievement_1.default.countDocuments({ studentId: { $in: studentIds } });
        res.status(200).json({
            summary: {
                totalStudents: students.length,
                avgCGPA,
                avgAttendance,
                totalAchievements,
                totalBacklogs: totalBacklogsCount,
                totalRGrades,
                totalIGrades,
            },
            charts: {
                studentCountByYear,
                studentsOverPerformance,
                cgpaVsAttendance,
            },
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getHODDashboard = getHODDashboard;
// @desc    Get dashboard metrics for Placement Officer
// @route   GET /api/analytics/placement/dashboard
// @access  Private (Placement Officer, Admin)
const getPlacementDashboard = async (req, res) => {
    try {
        const students = await Student_1.default.find({}).populate('userId', 'name email');
        const eligibleStudentsList = [];
        let placedCount = 0;
        let unplacedCount = 0;
        // Fetch all profiles to check resume, coding handles
        const profiles = await Profile_1.default.find({});
        const profileMap = new Map(profiles.map(p => [p.studentId.toString(), p]));
        // Check companies
        const companies = await Company_1.default.find({});
        const totalDrives = companies.length;
        // Bulk fetch all academics and attendance
        const allAcademics = await Academic_1.default.find({});
        const allAttendance = await Attendance_1.default.find({});
        const academicsMap = new Map();
        for (const ac of allAcademics) {
            const sid = ac.studentId.toString();
            if (!academicsMap.has(sid))
                academicsMap.set(sid, []);
            academicsMap.get(sid).push(ac);
        }
        const attendanceMap = new Map();
        for (const att of allAttendance) {
            const sid = att.studentId.toString();
            if (!attendanceMap.has(sid))
                attendanceMap.set(sid, []);
            attendanceMap.get(sid).push(att);
        }
        for (const student of students) {
            const sidStr = student._id.toString();
            const studentAcademics = academicsMap.get(sidStr) || [];
            const cgpa = calculateCGPA(studentAcademics);
            const activeBacklogs = studentAcademics.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
            const studentAttendance = attendanceMap.get(sidStr) || [];
            const attendancePct = calculateAttendancePct(studentAttendance);
            const profile = profileMap.get(sidStr);
            const hasResume = !!profile?.resumeUrl;
            const hasCodingHandles = !!(profile?.profiles?.leetcode || profile?.profiles?.hackerrank || profile?.profiles?.codechef);
            const isEligible = cgpa >= 7.0 && activeBacklogs === 0 && attendancePct >= 75;
            let isPlaced = false;
            let placedCompany = '';
            let salaryPackage = 0;
            for (const comp of companies) {
                const applicant = comp.applicants.find(a => a.studentId.toString() === sidStr);
                if (applicant && applicant.status === 'SELECTED') {
                    isPlaced = true;
                    placedCompany = comp.name;
                    salaryPackage = comp.packageAmount;
                    break;
                }
            }
            if (isPlaced)
                placedCount++;
            else
                unplacedCount++;
            eligibleStudentsList.push({
                id: student._id,
                name: student.userId?.name || 'Unknown',
                rollNumber: student.rollNumber,
                branch: student.branch,
                department: student.department,
                year: student.year,
                cgpa,
                attendancePct,
                activeBacklogs,
                isEligible,
                isPlaced,
                placedCompany,
                salaryPackage,
                hasResume,
                hasCodingHandles,
            });
        }
        res.status(200).json({
            summary: {
                totalStudents: students.length,
                eligibleCount: eligibleStudentsList.filter(s => s.isEligible).length,
                placedCount,
                unplacedCount,
                placementRatePct: students.length > 0 ? Number(((placedCount / students.length) * 100).toFixed(1)) : 0,
                totalRecruitmentDrives: totalDrives,
            },
            students: eligibleStudentsList,
            upcomingDrives: companies.filter(c => c.status === 'UPCOMING'),
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getPlacementDashboard = getPlacementDashboard;
// @desc    Get dashboard metrics for institutional head (drilldown support)
// @route   GET /api/analytics/institution/dashboard
// @access  Private (Admin)
const getInstitutionDashboard = async (req, res) => {
    try {
        const students = await Student_1.default.find({}).populate('userId', 'name email');
        const companies = await Company_1.default.find({});
        const achievements = await Achievement_1.default.find({ status: 'VERIFIED' });
        let totalCGPASum = 0;
        let totalAttendanceSum = 0;
        let studentStatsCount = 0;
        let placedCount = 0;
        const deptStats = {};
        // Bulk fetch all academics and attendance
        const allAcademics = await Academic_1.default.find({});
        const allAttendance = await Attendance_1.default.find({});
        const academicsMap = new Map();
        for (const ac of allAcademics) {
            const sid = ac.studentId.toString();
            if (!academicsMap.has(sid))
                academicsMap.set(sid, []);
            academicsMap.get(sid).push(ac);
        }
        const attendanceMap = new Map();
        for (const att of allAttendance) {
            const sid = att.studentId.toString();
            if (!attendanceMap.has(sid))
                attendanceMap.set(sid, []);
            attendanceMap.get(sid).push(att);
        }
        for (const student of students) {
            const sidStr = student._id.toString();
            const studentAcademics = academicsMap.get(sidStr) || [];
            const cgpa = studentAcademics.length > 0 ? calculateCGPA(studentAcademics) : null;
            const studentAttendance = attendanceMap.get(sidStr) || [];
            const attendancePct = studentAttendance.length > 0 ? calculateAttendancePct(studentAttendance) : null;
            let isPlaced = false;
            let salaryPackage = 0;
            for (const comp of companies) {
                const applicant = comp.applicants.find(a => a.studentId.toString() === sidStr);
                if (applicant && applicant.status === 'SELECTED') {
                    isPlaced = true;
                    salaryPackage = comp.packageAmount;
                    break;
                }
            }
            if (isPlaced)
                placedCount++;
            const dept = student.department;
            if (!deptStats[dept]) {
                deptStats[dept] = {
                    name: dept,
                    studentCount: 0,
                    cgpaSum: 0,
                    cgpaCount: 0,
                    attendanceSum: 0,
                    attendanceCount: 0,
                    placedCount: 0,
                    totalSalary: 0,
                };
            }
            const dStat = deptStats[dept];
            dStat.studentCount++;
            if (cgpa !== null) {
                dStat.cgpaSum += cgpa;
                dStat.cgpaCount++;
                totalCGPASum += cgpa;
            }
            if (attendancePct !== null) {
                dStat.attendanceSum += attendancePct;
                dStat.attendanceCount++;
                totalAttendanceSum += attendancePct;
            }
            if (cgpa !== null || attendancePct !== null) {
                studentStatsCount++;
            }
            if (isPlaced) {
                dStat.placedCount++;
                dStat.totalSalary += salaryPackage;
            }
        }
        const overallCGPA = studentStatsCount > 0 ? Number((totalCGPASum / students.filter(s => s._id).length).toFixed(2)) : 0;
        const overallAttendance = studentStatsCount > 0 ? Number((totalAttendanceSum / students.filter(s => s._id).length).toFixed(1)) : 0;
        const departmentComparison = Object.keys(deptStats).map(key => {
            const d = deptStats[key];
            return {
                department: d.name,
                studentsCount: d.studentCount,
                avgCGPA: d.cgpaCount > 0 ? Number((d.cgpaSum / d.cgpaCount).toFixed(2)) : 0,
                avgAttendance: d.attendanceCount > 0 ? Number((d.attendanceSum / d.attendanceCount).toFixed(1)) : 0,
                placedCount: d.placedCount,
                placementRatePct: d.studentCount > 0 ? Number(((d.placedCount / d.studentCount) * 100).toFixed(1)) : 0,
                avgSalaryLPA: d.placedCount > 0 ? Number((d.totalSalary / d.placedCount).toFixed(2)) : 0,
            };
        });
        const studentDistribution = students.reduce((acc, curr) => {
            acc[curr.year] = (acc[curr.year] || 0) + 1;
            return acc;
        }, {});
        const achievementSummary = achievements.reduce((acc, curr) => {
            acc[curr.type] = (acc[curr.type] || 0) + 1;
            return acc;
        }, {});
        let totalRGrades = 0;
        let totalIGrades = 0;
        for (const ac of allAcademics) {
            totalRGrades += ac.rGradeCount || 0;
            totalIGrades += ac.iGradeCount || 0;
        }
        res.status(200).json({
            summary: {
                totalStudents: students.length,
                overallCGPA,
                overallAttendance,
                placementRatePct: students.length > 0 ? Number(((placedCount / students.length) * 100).toFixed(1)) : 0,
                totalAchievements: achievements.length,
                totalCompaniesVisiting: companies.length,
                totalRGrades,
                totalIGrades,
            },
            departmentComparison,
            studentDistribution,
            achievementSummary,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getInstitutionDashboard = getInstitutionDashboard;
