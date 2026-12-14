"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getYearCoordinatorStats = exports.getSemesterAspectsTrend = exports.getHODCgpaTrend = exports.getHODEnterpriseSearch = exports.getInstitutionKpiStudentProfile = exports.getInstitutionKpiStudents = exports.getInstitutionKpiDepartmentDetails = exports.getInstitutionKpiDepartments = exports.getInstitutionKpiSummary = exports.clearInstitutionKpiCache = exports.getInstitutionDrilldown = exports.getInstitutionDashboard = exports.getPlacementDashboard = exports.getHODDashboard = exports.getFacultyDashboard = exports.getStudentDashboard = void 0;
exports.bustInstitutionCache = bustInstitutionCache;
const mongoose_1 = require("mongoose");
const Student_1 = __importDefault(require("../models/Student"));
const Academic_1 = __importDefault(require("../models/Academic"));
const Attendance_1 = __importDefault(require("../models/Attendance"));
const Achievement_1 = __importDefault(require("../models/Achievement"));
const Profile_1 = __importDefault(require("../models/Profile"));
const Company_1 = __importDefault(require("../models/Company"));
const User_1 = __importDefault(require("../models/User"));
const Project_1 = __importDefault(require("../models/Project"));
const CodingChallenge_1 = __importDefault(require("../models/CodingChallenge"));
const LeadershipActivity_1 = __importDefault(require("../models/LeadershipActivity"));
const CoCurricularActivity_1 = __importDefault(require("../models/CoCurricularActivity"));
const ExtraCurricularActivity_1 = __importDefault(require("../models/ExtraCurricularActivity"));
const PhysicalFitnessActivity_1 = __importDefault(require("../models/PhysicalFitnessActivity"));
const CambridgeCertification_1 = __importDefault(require("../models/CambridgeCertification"));
const Certification_1 = __importDefault(require("../models/Certification"));
const ActivityCertification_1 = __importDefault(require("../models/ActivityCertification"));
const CertificationScore_1 = __importDefault(require("../models/CertificationScore"));
const CodingChallengeScore_1 = __importDefault(require("../models/CodingChallengeScore"));
const ProjectScore_1 = __importDefault(require("../models/ProjectScore"));
const LeadershipScore_1 = __importDefault(require("../models/LeadershipScore"));
const CommunicationScore_1 = __importDefault(require("../models/CommunicationScore"));
const CoCurricularScore_1 = __importDefault(require("../models/CoCurricularScore"));
const ExtraCurricularScore_1 = __importDefault(require("../models/ExtraCurricularScore"));
const PhysicalFitnessScore_1 = __importDefault(require("../models/PhysicalFitnessScore"));
const Counsellor_1 = __importDefault(require("../models/Counsellor"));
// ─── Redis & In-Memory Cache ──────────────────────────────────────────────────
const redisCache_1 = require("../services/redisCache");
const TTL_5MIN = 300; // seconds
const TTL_10MIN = 600;
const TTL_1MIN = 60;
async function cacheGet(key) {
    return await (0, redisCache_1.redisGet)(key);
}
async function cacheSet(key, data, ttlSecOrMs = 300) {
    const ttlSec = ttlSecOrMs > 1000 ? Math.round(ttlSecOrMs / 1000) : ttlSecOrMs;
    await (0, redisCache_1.redisSet)(key, data, ttlSec);
}
/** Call this to bust analytics dashboard caches (e.g. after approving an achievement) */
async function bustInstitutionCache() {
    await (0, redisCache_1.bustAllAnalyticsCache)();
}
// ─────────────────────────────────────────────────────────────────────────────
// ─── Quick Insights Helper ────────────────────────────────────────────────────
/**
 * Computes the 6 "Quick Insight" student lists requested by the chairperson.
 * Called from both getHODDashboard and getInstitutionDashboard so both roles
 * (HOD and Admin/Institution) get the same one-click analytics.
 */
function computeQuickInsights(students, academicsMap, attendanceMap, allProjects, allCertifications, allCodingChallenges, codingScoresMap) {
    // ─── Build per-student project / cert / coding counts ─────────────────────
    const projectCountMap = new Map();
    for (const p of allProjects) {
        if (['APPROVED', 'VERIFIED'].includes(String(p.status || '').toUpperCase())) {
            const sid = p.studentId.toString();
            projectCountMap.set(sid, (projectCountMap.get(sid) || 0) + 1);
        }
    }
    const certCountMap = new Map();
    for (const c of allCertifications) {
        if (['APPROVED', 'VERIFIED'].includes(String(c.status || '').toUpperCase())) {
            const sid = c.studentId.toString();
            certCountMap.set(sid, (certCountMap.get(sid) || 0) + 1);
        }
    }
    const codingCountMap = new Map();
    for (const ch of allCodingChallenges) {
        if (['APPROVED', 'VERIFIED'].includes(String(ch.status || '').toUpperCase())) {
            const sid = ch.studentId.toString();
            codingCountMap.set(sid, (codingCountMap.get(sid) || 0) + 1);
        }
    }
    // ─── Build per-student summary rows ───────────────────────────────────────
    const rows = students.map((student) => {
        const sId = student._id.toString();
        const studentAc = academicsMap.get(sId) || [];
        const studentAtt = attendanceMap.get(sId) || [];
        // CGPA (average of all positive SGPAs)
        const sgpas = studentAc.map((r) => Number(r.sgpa || 0)).filter(v => v > 0);
        const cgpa = sgpas.length > 0
            ? Number((sgpas.reduce((a, b) => a + b, 0) / sgpas.length).toFixed(2))
            : 0;
        // Semester-ordered SGPAs for improvement/deterioration checks
        const semSgpas = studentAc
            .filter((r) => r.sgpa > 0)
            .map((r) => ({ sem: Number(r.semester), sgpa: Number(r.sgpa) }))
            .sort((a, b) => a.sem - b.sem);
        // Improvement: max semester-over-semester CGPA jump & transition points
        let maxCgpaJump = 0;
        let hikeFromSgpa = null;
        let hikeToSgpa = null;
        let hikeFromSem = null;
        let hikeToSem = null;
        let prevSgpa = null;
        let prevSem = null;
        for (const { sem, sgpa } of semSgpas) {
            if (prevSgpa !== null) {
                const jump = Number((sgpa - prevSgpa).toFixed(2));
                if (jump > maxCgpaJump) {
                    maxCgpaJump = jump;
                    hikeFromSgpa = prevSgpa;
                    hikeToSgpa = sgpa;
                    hikeFromSem = prevSem;
                    hikeToSem = sem;
                }
            }
            prevSgpa = sgpa;
            prevSem = sem;
        }
        // Deterioration: max semester-over-semester CGPA drop & transition points
        let maxCgpaDrop = 0;
        let dropFromSgpa = null;
        let dropToSgpa = null;
        let dropFromSem = null;
        let dropToSem = null;
        prevSgpa = null;
        prevSem = null;
        for (const { sem, sgpa } of semSgpas) {
            if (prevSgpa !== null) {
                const drop = Number((prevSgpa - sgpa).toFixed(2));
                if (drop > maxCgpaDrop) {
                    maxCgpaDrop = drop;
                    dropFromSgpa = prevSgpa;
                    dropToSgpa = sgpa;
                    dropFromSem = prevSem;
                    dropToSem = sem;
                }
            }
            prevSgpa = sgpa;
            prevSem = sem;
        }
        // Attendance for Current Academic Year (Option 2)
        const currentYearSemesters = Number(student.year) === 1 ? [1, 2] : Number(student.year) === 2 ? [3, 4] : Number(student.year) === 3 ? [5, 6] : [7, 8];
        const yearAttRecords = studentAtt.filter((a) => currentYearSemesters.includes(Number(a.semester)));
        const activeAttList = yearAttRecords.length > 0 ? yearAttRecords : studentAtt;
        const totalClasses = activeAttList.reduce((acc, a) => acc + (Number(a.total) || 0), 0);
        const totalAttended = activeAttList.reduce((acc, a) => acc + (Number(a.attended) || 0), 0);
        const attendancePct = totalClasses > 0
            ? Number(((totalAttended / totalClasses) * 100).toFixed(1))
            : 0;
        const missedClasses = totalClasses - totalAttended;
        // Active backlogs
        const activeBacklogs = studentAc.reduce((acc, r) => acc + (r.activeBacklogs || 0), 0);
        // Coding score (highest year score found)
        let codingScore = 0;
        for (let yr = 1; yr <= 4; yr++) {
            const cs = codingScoresMap?.get(`${sId}-${yr}`);
            if (cs && cs.score > codingScore)
                codingScore = cs.score;
        }
        const codingChallengeCount = codingCountMap.get(sId) || 0;
        const projectCount = projectCountMap.get(sId) || 0;
        const certCount = certCountMap.get(sId) || 0;
        return {
            id: student._id,
            name: student.userId?.name || 'Unknown',
            email: student.userId?.email || '',
            rollNumber: student.rollNumber,
            department: student.department,
            section: student.section,
            year: student.year,
            counselorName: student.counselorName || '',
            counselorEmpCode: student.counselorEmpCode || '',
            cgpa,
            attendancePct,
            missedClasses,
            activeBacklogs,
            maxCgpaJump,
            hikeFromSgpa,
            hikeToSgpa,
            hikeFromSem,
            hikeToSem,
            maxCgpaDrop,
            dropFromSgpa,
            dropToSgpa,
            dropFromSem,
            dropToSem,
            codingScore,
            codingChallengeCount,
            projectCount,
            certCount,
            overallScore: Number(student.overallScore || 0),
        };
    });
    // ─── 1. Top 10% Excellent Students (top 10% by Profile Score desc) ───────────
    const count10Pct = rows.length > 0 ? Math.max(1, Math.ceil(rows.length * 0.1)) : 0;
    const topExcellent = [...rows]
        .sort((a, b) => b.overallScore - a.overallScore || b.cgpa - a.cgpa)
        .slice(0, count10Pct)
        .map((r, i) => ({ ...r, rank: i + 1 }));
    // ─── 2. Top 10% Lowest Performance Students (bottom 10% by Profile Score asc) ───────────────
    const lowestPerformers = [...rows]
        .sort((a, b) => a.overallScore - b.overallScore || a.cgpa - b.cgpa)
        .slice(0, count10Pct)
        .map((r, i) => ({ ...r, rank: i + 1 }));
    // ─── 3. Improved Exceptionally (sem-over-sem CGPA jump ≥ 1.0) ─────────────
    const improvedExceptionally = [...rows]
        .filter(r => r.maxCgpaJump >= 1.0)
        .sort((a, b) => b.maxCgpaJump - a.maxCgpaJump)
        .map((r, i) => ({
        ...r,
        rank: i + 1,
        fromScore: r.hikeFromSgpa,
        toScore: r.hikeToSgpa,
        fromSem: r.hikeFromSem,
        toSem: r.hikeToSem,
        improvementJump: Number(r.maxCgpaJump.toFixed(2)),
        scoreTransition: r.hikeFromSgpa && r.hikeToSgpa ? `${r.hikeFromSgpa.toFixed(2)} → ${r.hikeToSgpa.toFixed(2)} (+${r.maxCgpaJump.toFixed(2)})` : '',
    }));
    // ─── 4. Deteriorated Students (sem-over-sem CGPA drop ≥ 0.5 or drop ≥ 0.3 with low attendance) ─────────────
    const deteriorated = [...rows]
        .filter(r => r.maxCgpaDrop >= 0.5 || (r.attendancePct > 0 && r.attendancePct < 75 && r.maxCgpaDrop >= 0.3))
        .sort((a, b) => b.maxCgpaDrop - a.maxCgpaDrop || a.attendancePct - b.attendancePct)
        .map((r, i) => ({
        ...r,
        rank: i + 1,
        fromScore: r.dropFromSgpa,
        toScore: r.dropToSgpa,
        fromSem: r.dropFromSem,
        toSem: r.dropToSem,
        cgpaDrop: Number(r.maxCgpaDrop.toFixed(2)),
        scoreTransition: r.dropFromSgpa && r.dropToSgpa ? `${r.dropFromSgpa.toFixed(2)} → ${r.dropToSgpa.toFixed(2)} (-${r.maxCgpaDrop.toFixed(2)})` : '',
    }));
    // ─── 5. Students with No Projects ─────────────────────────────────────────
    const noProjects = [...rows]
        .filter(r => r.projectCount === 0)
        .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber))
        .map((r, i) => ({ ...r, rank: i + 1 }));
    // ─── 6. Multi-Project Stars (students with ≥ 1 project, filterable by 1, 2, 3+) ──────
    const multiProjectStars = [...rows]
        .filter(r => r.projectCount >= 1)
        .sort((a, b) => b.projectCount - a.projectCount || b.overallScore - a.overallScore)
        .map((r, i) => ({ ...r, rank: i + 1 }));
    // ─── 7. Top 20–30 Students with Highest Number of Courses/Certifications ──────
    const topCertified = [...rows]
        .filter(r => r.certCount > 0)
        .sort((a, b) => b.certCount - a.certCount || b.overallScore - a.overallScore)
        .slice(0, 30)
        .map((r, i) => ({ ...r, rank: i + 1 }));
    // ─── 8. Scholarship & Fee Concession Summary ────────────────────────────────
    let scholarshipRecipientsCount = 0;
    let scholarshipEligibleCount = 0;
    let scholarshipLostCount = 0;
    const lostInLastUpdatedSemByYear = { year2: 0, year3: 0, year4: 0 };
    const lostStudentsList = [];
    students.forEach((s) => {
        const initialConcession = Number(s.initialConcession || 0);
        if (initialConcession > 0) {
            scholarshipRecipientsCount++;
            if (s.scholarshipEligible !== false) {
                scholarshipEligibleCount++;
            }
            else {
                scholarshipLostCount++;
            }
            const history = s.scholarshipStatusHistory || [];
            if (history.length > 0) {
                const lastEntry = history[history.length - 1];
                if (lastEntry && !lastEntry.eligible) {
                    const yr = Number(s.year);
                    if (yr === 2)
                        lostInLastUpdatedSemByYear.year2++;
                    else if (yr === 3)
                        lostInLastUpdatedSemByYear.year3++;
                    else if (yr === 4)
                        lostInLastUpdatedSemByYear.year4++;
                    const uName = s.userId?.name || s.name || 'Unknown';
                    lostStudentsList.push({
                        id: s._id,
                        rollNumber: s.rollNumber,
                        name: uName,
                        branch: s.branch,
                        department: s.department,
                        year: s.year,
                        section: s.section,
                        counselorName: s.counselorName || '',
                        counselorEmpCode: s.counselorEmpCode || '',
                        lastSemester: lastEntry.semester,
                        sgpa: lastEntry.sgpa,
                        activeBacklogs: lastEntry.activeBacklogs,
                        initialConcession: s.initialConcession,
                        currentConcession: s.concessionPercentage,
                        reason: lastEntry.reason,
                        scholarshipEligible: s.scholarshipEligible,
                    });
                }
            }
        }
    });
    const scholarshipSummary = {
        totalRecipients: scholarshipRecipientsCount,
        currentlyEligibleCount: scholarshipEligibleCount,
        currentlyLostCount: scholarshipLostCount,
        eligiblePct: scholarshipRecipientsCount > 0 ? Number(((scholarshipEligibleCount / scholarshipRecipientsCount) * 100).toFixed(1)) : 0,
        lostPct: scholarshipRecipientsCount > 0 ? Number(((scholarshipLostCount / scholarshipRecipientsCount) * 100).toFixed(1)) : 0,
        lostInLastUpdatedSemByYear,
        lostStudentsList,
    };
    return {
        topExcellent,
        lowestPerformers,
        improvedExceptionally,
        deteriorated,
        noProjects,
        multiProjectStars,
        topCertified,
        scholarshipSummary,
    };
}
// ─────────────────────────────────────────────────────────────────────────────
// Helper to calculate CGPA
const calculateCGPA = (academics) => {
    if (!academics || academics.length === 0)
        return 0;
    const valid = academics.filter((a) => a.sgpa !== undefined && a.sgpa !== null && Number(a.sgpa) > 0);
    if (valid.length === 0)
        return 0;
    const sum = valid.reduce((acc, curr) => acc + Number(curr.sgpa), 0);
    return Number((sum / valid.length).toFixed(2));
};
// Helper to get semester numbers for a given academic year
const getSemestersForYear = (year) => {
    const y = Number(year);
    if (y === 1)
        return [1, 2];
    if (y === 2)
        return [3, 4];
    if (y === 3)
        return [5, 6];
    if (y === 4)
        return [7, 8];
    return [];
};
// Helper to calculate attendance percentage (Option 2: Current Academic Year attendance with fallback)
const calculateAttendancePct = (attendance, year) => {
    if (!attendance || attendance.length === 0)
        return 0;
    let records = attendance;
    if (year) {
        const sems = getSemestersForYear(year);
        const yrRecords = attendance.filter((a) => sems.includes(Number(a.semester)));
        if (yrRecords.length > 0) {
            records = yrRecords;
        }
    }
    const totalAttended = records.reduce((acc, curr) => acc + (Number(curr.attended) || 0), 0);
    const totalClasses = records.reduce((acc, curr) => acc + (Number(curr.total) || 0), 0);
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
        const academicYearHeader = req.headers['x-academic-year'];
        const academicYear = academicYearHeader ? Number(academicYearHeader) : (student.year || 1);
        const semestersOfActiveYear = [(academicYear * 2) - 1, academicYear * 2];
        const [profile, academics, attendance, achievements, certifications, cambridgeCerts, extraCurriculars, coCurriculars, sports, leadership, projects, coding] = await Promise.all([
            Profile_1.default.findOne({ studentId: student._id }),
            Academic_1.default.find({ studentId: student._id }).sort({ semester: 1 }),
            Attendance_1.default.find({ studentId: student._id }),
            Achievement_1.default.find({ studentId: student._id }).sort({ date: -1 }),
            Certification_1.default.find({ studentId: student._id }),
            CambridgeCertification_1.default.find({ studentId: student._id }),
            ExtraCurricularActivity_1.default.find({ studentId: student._id }),
            CoCurricularActivity_1.default.find({ studentId: student._id }),
            PhysicalFitnessActivity_1.default.find({ studentId: student._id }),
            LeadershipActivity_1.default.find({ studentId: student._id }),
            Project_1.default.find({ studentId: student._id }),
            CodingChallenge_1.default.find({ studentId: student._id }),
        ]);
        const allSubmissions = [
            ...achievements,
            ...certifications,
            ...cambridgeCerts,
            ...extraCurriculars,
            ...coCurriculars,
            ...sports,
            ...leadership,
            ...projects,
            ...coding,
        ];
        const isVerifiedStatus = (status) => ['VERIFIED', 'APPROVED'].includes(String(status || '').toUpperCase());
        const totalAchievementsCount = allSubmissions.length;
        const verifiedAchievementsCount = allSubmissions.filter((item) => isVerifiedStatus(item.status)).length;
        const cgpa = calculateCGPA(academics);
        // Calculate attendance percentage for the active academic year semesters
        const activeYearAttendance = attendance.filter((a) => semestersOfActiveYear.includes(a.semester));
        const attendancePct = calculateAttendancePct(activeYearAttendance.length > 0 ? activeYearAttendance : attendance);
        const activeBacklogs = academics.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
        // Prepare chart: GPA progression up to completed semesters only
        const gpaProgression = academics
            .filter((sem) => sem.sgpa > 0)
            .map((sem) => ({
            semester: sem.semester,
            sgpa: sem.sgpa,
            gpa: sem.sgpa,
        }));
        // Prepare chart: Subject-wise attendance for the active academic year (grouped by subject code to remove duplicates)
        const attendanceMap = new Map();
        for (const sub of activeYearAttendance) {
            const code = sub.subjectCode;
            const existing = attendanceMap.get(code);
            if (existing) {
                existing.attended += sub.attended;
                existing.total += sub.total;
            }
            else {
                attendanceMap.set(code, {
                    subjectCode: code,
                    name: sub.subjectName,
                    attended: sub.attended,
                    total: sub.total,
                });
            }
        }
        const subjectAttendance = Array.from(attendanceMap.values()).map((sub) => ({
            subject: sub.subjectCode,
            subjectCode: sub.subjectCode,
            name: sub.name,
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
        const rejectedSubmissions = allSubmissions
            .filter((item) => String(item.status).toUpperCase() === 'REJECTED')
            .map((item) => ({
            _id: item._id,
            title: item.title || item.certificateName || item.projectTitle || item.eventName || item.activityName || 'Submission',
            type: item.type || 'ACHIEVEMENT',
            remarks: item.remarks || 'No rejection note provided by reviewer.',
            updatedAt: item.updatedAt,
        }));
        res.status(200).json({
            summary: {
                cgpa,
                attendancePct,
                activeBacklogs,
                profileCompletion: profile?.profileCompletion || 0,
                achievementsCount: totalAchievementsCount,
                verifiedAchievementsCount,
                hasResume: !!profile?.resumeUrl,
            },
            charts: {
                gpaProgression,
                subjectAttendance,
                achievementsByType,
            },
            recentAchievements: achievements.slice(0, 5),
            rejectedSubmissions,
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
        const assignedYear = req.user?.assignedYear;
        const studentFilter = assignedYear ? { year: Number(assignedYear) } : {};
        // 1. Total Student Count
        const totalStudents = await Student_1.default.countDocuments(studentFilter);
        // 3. Find at-risk students
        const allStudents = await Student_1.default.find(studentFilter).populate('userId', 'name email').lean();
        const studentIds = allStudents.map(s => s._id);
        const pendingFilter = assignedYear ? { status: 'PENDING', studentId: { $in: studentIds } } : { status: 'PENDING' };
        // 2. Pending Verification Count
        const [pendingAchievementsCount, pendingProjectsCount, pendingCodingChallengesCount, pendingLeadershipCount, pendingCoCurricularCount, pendingExtraCurricularCount, pendingPhysicalFitnessCount,] = await Promise.all([
            Achievement_1.default.countDocuments(pendingFilter),
            Project_1.default.countDocuments(pendingFilter),
            CodingChallenge_1.default.countDocuments(pendingFilter),
            LeadershipActivity_1.default.countDocuments(pendingFilter),
            CoCurricularActivity_1.default.countDocuments(pendingFilter),
            ExtraCurricularActivity_1.default.countDocuments(pendingFilter),
            PhysicalFitnessActivity_1.default.countDocuments(pendingFilter),
        ]);
        const pendingVerificationsCount = pendingAchievementsCount +
            pendingProjectsCount +
            pendingCodingChallengesCount +
            pendingLeadershipCount +
            pendingCoCurricularCount +
            pendingExtraCurricularCount +
            pendingPhysicalFitnessCount;
        // Bulk fetch all academics and attendance
        const allAcademics = await Academic_1.default.find({ studentId: { $in: studentIds } }).select('studentId sgpa activeBacklogs rGradeCount iGradeCount').lean();
        const allAttendance = await Attendance_1.default.find({ studentId: { $in: studentIds } }).select('studentId semester attended total').lean();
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
        const cacheKey = `hod:dashboard:${department || ''}:${year || ''}`;
        const cached = await cacheGet(cacheKey);
        if (cached) {
            res.status(200).json(cached);
            return;
        }
        const filter = {
            ...buildDeptQuery(department ? String(department) : undefined)
        };
        if (year)
            filter.year = Number(year);
        const students = await Student_1.default.find(filter).populate('userId', 'name email').lean();
        const studentIds = students.map(s => s._id);
        const studentIdsSet = new Set(studentIds.map(id => id.toString()));
        const [allAcademics, allAttendance, allAchievements, allCertifications, allProjects, allCambridge, allCoCurricular, allExtraCurricular, allSports, allCoding, allLeadership, certScores, codingScores, projScores, leadScores, commScores, coScores, extraScores, fitScores, companies] = await Promise.all([
            Academic_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Attendance_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Achievement_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Certification_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Project_1.default.find({ studentId: { $in: studentIds } }).lean(),
            CambridgeCertification_1.default.find({ studentId: { $in: studentIds } }).lean(),
            CoCurricularActivity_1.default.find({ studentId: { $in: studentIds } }).lean(),
            ExtraCurricularActivity_1.default.find({ studentId: { $in: studentIds } }).lean(),
            PhysicalFitnessActivity_1.default.find({ studentId: { $in: studentIds } }).lean(),
            CodingChallenge_1.default.find({ studentId: { $in: studentIds } }).lean(),
            LeadershipActivity_1.default.find({ studentId: { $in: studentIds } }).lean(),
            CertificationScore_1.default.find({ studentId: { $in: studentIds } }).lean(),
            CodingChallengeScore_1.default.find({ studentId: { $in: studentIds } }).lean(),
            ProjectScore_1.default.find({ studentId: { $in: studentIds } }).lean(),
            LeadershipScore_1.default.find({ studentId: { $in: studentIds } }).lean(),
            CommunicationScore_1.default.find({ studentId: { $in: studentIds } }).lean(),
            CoCurricularScore_1.default.find({ studentId: { $in: studentIds } }).lean(),
            ExtraCurricularScore_1.default.find({ studentId: { $in: studentIds } }).lean(),
            PhysicalFitnessScore_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Company_1.default.find({}).lean()
        ]);
        const placedStudentIdsSet = new Set();
        for (const comp of companies) {
            if (comp.applicants) {
                for (const applicant of comp.applicants) {
                    if (applicant.status === 'SELECTED' && applicant.studentId) {
                        placedStudentIdsSet.add(applicant.studentId.toString());
                    }
                }
            }
        }
        const extraCurricularList = allExtraCurricular;
        const leadershipList = allLeadership;
        const certificationsList = allCertifications;
        const academicsMap = new Map();
        allAcademics.forEach(ac => {
            const sid = ac.studentId.toString();
            if (!academicsMap.has(sid))
                academicsMap.set(sid, []);
            academicsMap.get(sid).push(ac);
        });
        const attendanceMap = new Map();
        allAttendance.forEach(att => {
            const sid = att.studentId.toString();
            if (!attendanceMap.has(sid))
                attendanceMap.set(sid, []);
            attendanceMap.get(sid).push(att);
        });
        const achievementsMap = new Map();
        allAchievements.forEach(ach => {
            const sid = ach.studentId.toString();
            if (!achievementsMap.has(sid))
                achievementsMap.set(sid, []);
            achievementsMap.get(sid).push(ach);
        });
        const certScoresMap = new Map();
        certScores.forEach(c => certScoresMap.set(`${c.studentId.toString()}-${c.academicYear}`, c));
        const codingScoresMap = new Map();
        codingScores.forEach(c => codingScoresMap.set(`${c.studentId.toString()}-${c.academicYear}`, c));
        const projScoresMap = new Map();
        projScores.forEach(p => projScoresMap.set(`${p.studentId.toString()}-${p.academicYear}`, p));
        const leadScoresMap = new Map();
        leadScores.forEach(l => leadScoresMap.set(`${l.studentId.toString()}-${l.academicYear}`, l));
        const commScoresMap = new Map();
        commScores.forEach(c => commScoresMap.set(`${c.studentId.toString()}-${c.academicYear}`, c));
        const coScoresMap = new Map();
        coScores.forEach(c => coScoresMap.set(`${c.studentId.toString()}-${c.academicYear}`, c));
        const extraScoresMap = new Map();
        extraScores.forEach(e => extraScoresMap.set(`${e.studentId.toString()}-${e.academicYear}`, e));
        const fitScoresMap = new Map();
        fitScores.forEach(f => fitScoresMap.set(`${f.studentId.toString()}-${f.academicYear}`, f));
        const weights = {
            1: { cgpa: 50, attendance: 15, communication: 10, coding: 0, extracurricular: 10, certifications: 0, projects: 0, cocurricular: 10, leadership: 5, sports: 0, publications: 0, crtAttendance: 0, crtPerformance: 0, placementPrep: 0 },
            2: { cgpa: 40, attendance: 10, communication: 10, coding: 10, extracurricular: 10, certifications: 0, projects: 0, cocurricular: 10, leadership: 5, sports: 0, publications: 0, crtAttendance: 5, crtPerformance: 0, placementPrep: 0 },
            3: { cgpa: 30, attendance: 10, communication: 0, coding: 5, extracurricular: 5, certifications: 10, projects: 10, cocurricular: 5, leadership: 5, sports: 0, publications: 10, crtAttendance: 5, crtPerformance: 5, placementPrep: 0 },
            4: { cgpa: 30, attendance: 0, communication: 0, coding: 10, extracurricular: 5, certifications: 10, projects: 15, cocurricular: 5, leadership: 0, sports: 0, publications: 10, crtAttendance: 0, crtPerformance: 0, placementPrep: 15 }
        };
        const getCgpaLookupPct = (cgpa) => {
            if (!cgpa || cgpa <= 0)
                return 0;
            if (cgpa >= 8.5)
                return 100;
            if (cgpa >= 7.5)
                return 90;
            if (cgpa >= 7.0)
                return 80;
            return 70;
        };
        const getAttendanceLookupPct = (pct) => {
            if (pct > 90)
                return 100;
            if (pct >= 80)
                return 90;
            if (pct >= 75)
                return 80;
            if (pct >= 70)
                return 70;
            if (pct >= 65)
                return 60;
            return 50;
        };
        const getCrtAttendanceMult = (pct) => {
            if (pct > 90)
                return 1.0;
            if (pct >= 80)
                return 0.8;
            if (pct >= 70)
                return 0.6;
            return 0.5;
        };
        const getCrtPerformanceMult = (score) => {
            if (score > 90)
                return 1.0;
            if (score >= 80)
                return 0.9;
            if (score >= 70)
                return 0.8;
            if (score >= 60)
                return 0.7;
            return 0.0;
        };
        const computeYearScoreVal = (sId, roll, y) => {
            const semesters = [2 * y - 1, 2 * y];
            const studentAc = academicsMap.get(sId)?.filter(ac => semesters.includes(ac.semester)) || [];
            const studentAtt = attendanceMap.get(sId)?.filter(att => semesters.includes(att.semester)) || [];
            const match = roll.match(/^(\d{2})/);
            const admissionYear = match ? 2000 + parseInt(match[1]) : new Date().getFullYear() - 3;
            const startDate = new Date(`${admissionYear + y - 1}-07-01T00:00:00.000Z`);
            const endDate = new Date(`${admissionYear + y}-06-30T23:59:59.999Z`);
            const studentAch = achievementsMap.get(sId)?.filter(ach => ach.date >= startDate && ach.date <= endDate) || [];
            const yearWeights = weights[y];
            const breakdown = {};
            if (yearWeights.cgpa > 0) {
                const sgpas = studentAc.map(r => r.sgpa).filter(Boolean);
                const avgCgpa = sgpas.length > 0 ? sgpas.reduce((a, b) => a + b, 0) / sgpas.length : 0;
                const lookupPct = getCgpaLookupPct(avgCgpa);
                breakdown.cgpa = Number(((lookupPct / 100) * yearWeights.cgpa).toFixed(2));
            }
            else {
                breakdown.cgpa = 0;
            }
            if (yearWeights.attendance > 0) {
                const totalClasses = studentAtt.reduce((acc, curr) => acc + curr.total, 0);
                const totalAttended = studentAtt.reduce((acc, curr) => acc + curr.attended, 0);
                const attendancePct = totalClasses > 0 ? (totalAttended / totalClasses) * 100 : 0;
                const lookupPct = getAttendanceLookupPct(attendancePct);
                breakdown.attendance = Number(((lookupPct / 100) * yearWeights.attendance).toFixed(2));
            }
            else {
                breakdown.attendance = 0;
            }
            breakdown.communication = yearWeights.communication > 0 ? (commScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.coding = yearWeights.coding > 0 ? (codingScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.extracurricular = yearWeights.extracurricular > 0 ? (extraScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.certifications = yearWeights.certifications > 0 ? Math.min(certScoresMap.get(`${sId}-${y}`)?.score || 0, yearWeights.certifications) : 0;
            breakdown.projects = yearWeights.projects > 0 ? Math.min(projScoresMap.get(`${sId}-${y}`)?.score || 0, yearWeights.projects) : 0;
            breakdown.cocurricular = yearWeights.cocurricular > 0 ? (coScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.leadership = yearWeights.leadership > 0 ? (leadScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.sports = yearWeights.sports > 0 ? (fitScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            if (yearWeights.publications > 0) {
                let pubPoints = 0;
                studentAch.forEach(ach => {
                    if (ach.type === 'RESEARCH_PAPER' || ach.type === 'INTERNSHIP')
                        pubPoints += 5;
                });
                breakdown.publications = Math.min(pubPoints, yearWeights.publications);
            }
            else {
                breakdown.publications = 0;
            }
            if (yearWeights.crtAttendance > 0) {
                const crtAttends = studentAc.map(r => r.crtAttendance).filter(val => val !== undefined && val !== null);
                const avgCrtAtt = crtAttends.length > 0 ? crtAttends.reduce((a, b) => a + b, 0) / crtAttends.length : 0;
                const multiplier = getCrtAttendanceMult(avgCrtAtt);
                breakdown.crtAttendance = Number((multiplier * yearWeights.crtAttendance).toFixed(2));
            }
            else {
                breakdown.crtAttendance = 0;
            }
            if (yearWeights.crtPerformance > 0) {
                const crtPerfList = studentAc.map(r => r.crtPerformance).filter(val => val !== undefined && val !== null);
                const avgCrtPerf = crtPerfList.length > 0 ? crtPerfList.reduce((a, b) => a + b, 0) / crtPerfList.length : 0;
                const multiplier = getCrtPerformanceMult(avgCrtPerf);
                breakdown.crtPerformance = Number((multiplier * yearWeights.crtPerformance).toFixed(2));
            }
            else {
                breakdown.crtPerformance = 0;
            }
            if (yearWeights.placementPrep > 0) {
                const hasPrep = studentAch.some(ach => {
                    const text = `${ach.title} ${ach.description}`.toLowerCase();
                    return text.match(/gre|gate|toefl|ielts|placement|offer letter|selected|hired/i);
                });
                breakdown.placementPrep = hasPrep ? yearWeights.placementPrep : 0;
            }
            else {
                breakdown.placementPrep = 0;
            }
            const rawAcademicPoints = (breakdown.cgpa || 0) + (breakdown.attendance || 0) + (breakdown.crtAttendance || 0) + (breakdown.crtPerformance || 0);
            const maxAcademicWeight = (yearWeights.cgpa || 0) + (yearWeights.attendance || 0) + (yearWeights.crtAttendance || 0) + (yearWeights.crtPerformance || 0);
            const normalizedAcademicScore = maxAcademicWeight > 0 ? (rawAcademicPoints / maxAcademicWeight) * 72.5 : 0;
            const activityPoints = (breakdown.communication || 0) + (breakdown.coding || 0) + (breakdown.extracurricular || 0) + (breakdown.certifications || 0) + (breakdown.projects || 0) + (breakdown.cocurricular || 0) + (breakdown.leadership || 0) + (breakdown.sports || 0) + (breakdown.publications || 0) + (breakdown.placementPrep || 0);
            const score = Math.min(100, Number((normalizedAcademicScore + activityPoints).toFixed(2)));
            return score;
        };
        const computeOverallScoreVal = (sId, roll) => {
            const studentAc = academicsMap.get(sId) || [];
            if (studentAc.length === 0)
                return 0;
            const validAc = studentAc.filter(a => (a.sgpa && a.sgpa > 0) || (a.activeBacklogs && a.activeBacklogs > 0) || (Array.isArray(a.subjects) && a.subjects.length > 0));
            const studentSemesters = validAc.length > 0 ? validAc.map(a => a.semester) : studentAc.map(a => a.semester);
            const completedYears = [];
            if (studentSemesters.some(s => s === 1 || s === 2))
                completedYears.push(1);
            if (studentSemesters.some(s => s === 3 || s === 4))
                completedYears.push(2);
            if (studentSemesters.some(s => s === 5 || s === 6))
                completedYears.push(3);
            if (studentSemesters.some(s => s === 7 || s === 8))
                completedYears.push(4);
            if (completedYears.length === 0)
                return 0;
            const yearScores = completedYears.map(yr => computeYearScoreVal(sId, roll, yr));
            const activeScores = yearScores.filter(s => s > 0);
            const scoresToAvg = activeScores.length > 0 ? activeScores : yearScores;
            const sum = scoresToAvg.reduce((a, b) => a + b, 0);
            return Number((sum / scoresToAvg.length).toFixed(2));
        };
        let totalCGPASum = 0;
        let totalAttendancePctSum = 0;
        let studentWithStatsCount = 0;
        let totalBacklogsCount = 0;
        let totalRGrades = 0;
        let totalIGrades = 0;
        let studentsWithBacklogs = 0;
        let studentsWithIGrades = 0;
        let studentsWithRGrades = 0;
        let studentCountByYear = { 1: 0, 2: 0, 3: 0, 4: 0 };
        let studentsOverPerformance = { excellent: 0, good: 0, average: 0, poor: 0 };
        const cgpaVsAttendance = [];
        const cgpaBins = { '9-10': 0, '8-9': 0, '7-8': 0, '6-7': 0, '<6': 0 };
        const attendanceBySem = {};
        let attHigh = 0, attMod = 0, attGood = 0;
        let cgpaHigh = 0, cgpaMod = 0, cgpaGood = 0;
        let iHigh = 0, iMod = 0, iGood = 0;
        let rHigh = 0, rMod = 0, rGood = 0;
        let crtHigh = 0, crtMod = 0, crtGood = 0;
        let placedCount = 0;
        let placementReadyCount = 0;
        let certScoreSum = 0, certScoreCount = 0;
        let codingScoreSum = 0, codingScoreCount = 0;
        let projectScoreSum = 0, projectScoreCount = 0;
        let leadershipScoreSum = 0, leadershipScoreCount = 0;
        let commScoreSum = 0, commScoreCount = 0;
        let coScoreSum = 0, coScoreCount = 0;
        let extraScoreSum = 0, extraScoreCount = 0;
        let sportsScoreSum = 0, sportsScoreCount = 0;
        let profileScoreSum = 0;
        for (const student of students) {
            studentCountByYear[student.year] = (studentCountByYear[student.year] || 0) + 1;
            const sIdStr = student._id.toString();
            const studentAc = academicsMap.get(sIdStr) || [];
            const sgpas = studentAc.map(r => r.sgpa).filter(val => val !== undefined && val !== null && Number(val) > 0);
            const cgpa = sgpas.length > 0 ? Number((sgpas.reduce((a, b) => a + b, 0) / sgpas.length).toFixed(2)) : null;
            const activeBacklogs = studentAc.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
            const rGrades = studentAc.reduce((acc, curr) => acc + (curr.rGradeCount || 0), 0);
            const iGrades = studentAc.reduce((acc, curr) => acc + (curr.iGradeCount || 0), 0);
            totalBacklogsCount += activeBacklogs;
            totalRGrades += rGrades;
            totalIGrades += iGrades;
            if (activeBacklogs > 0)
                studentsWithBacklogs++;
            if (iGrades > 0)
                studentsWithIGrades++;
            if (rGrades > 0)
                studentsWithRGrades++;
            const studentAtt = attendanceMap.get(sIdStr) || [];
            const curYearSems = [student.year * 2 - 1, student.year * 2];
            const curYearAtt = studentAtt.filter((a) => curYearSems.includes(Number(a.semester)));
            const curAttSrc = curYearAtt.length > 0 ? curYearAtt : studentAtt;
            const totalClasses = curAttSrc.reduce((acc, curr) => acc + curr.total, 0);
            const totalAttended = curAttSrc.reduce((acc, curr) => acc + curr.attended, 0);
            const attendancePct = totalClasses > 0 ? Number(((totalAttended / totalClasses) * 100).toFixed(1)) : null;
            studentAtt.forEach(att => {
                if (!attendanceBySem[att.semester]) {
                    attendanceBySem[att.semester] = { attended: 0, total: 0 };
                }
                attendanceBySem[att.semester].attended += att.attended;
                attendanceBySem[att.semester].total += att.total;
            });
            if (cgpa !== null) {
                totalCGPASum += cgpa;
                if (cgpa >= 9.0)
                    cgpaBins['9-10']++;
                else if (cgpa >= 8.0)
                    cgpaBins['8-9']++;
                else if (cgpa >= 7.0)
                    cgpaBins['7-8']++;
                else if (cgpa >= 6.0)
                    cgpaBins['6-7']++;
                else
                    cgpaBins['<6']++;
                if (cgpa >= 8.5)
                    studentsOverPerformance.excellent++;
                else if (cgpa >= 7.0)
                    studentsOverPerformance.good++;
                else if (cgpa >= 5.0)
                    studentsOverPerformance.average++;
                else
                    studentsOverPerformance.poor++;
            }
            else {
                cgpaBins['<6']++;
                studentsOverPerformance.poor++;
            }
            if (attendancePct !== null) {
                totalAttendancePctSum += attendancePct;
            }
            if (cgpa !== null || attendancePct !== null) {
                studentWithStatsCount++;
                if (cgpa !== null && attendancePct !== null) {
                    cgpaVsAttendance.push({
                        rollNumber: student.rollNumber,
                        name: student.userId?.name || 'Student',
                        cgpa,
                        attendance: attendancePct,
                    });
                }
            }
            const isPlaced = placedStudentIdsSet.has(sIdStr);
            if (isPlaced)
                placedCount++;
            let overallProfileScore = student.overallScore;
            if (!overallProfileScore) {
                overallProfileScore = computeOverallScoreVal(sIdStr, student.rollNumber);
            }
            profileScoreSum += overallProfileScore;
            const hasBacklogs = activeBacklogs > 0;
            const isLowAttendance = attendancePct !== null && attendancePct < 75;
            const isLowCGPA = cgpa !== null && cgpa < 7.0;
            if (overallProfileScore >= 40) {
                placementReadyCount++;
            }
            if (attendancePct !== null) {
                if (attendancePct < 75)
                    attHigh++;
                else if (attendancePct < 85)
                    attMod++;
                else
                    attGood++;
            }
            else {
                attGood++;
            }
            if (cgpa !== null) {
                if (cgpa < 6.5)
                    cgpaHigh++;
                else if (cgpa < 7.5)
                    cgpaMod++;
                else
                    cgpaGood++;
            }
            else {
                cgpaGood++;
            }
            if (iGrades > 2)
                iHigh++;
            else if (iGrades >= 1)
                iMod++;
            else
                iGood++;
            if (rGrades > 1)
                rHigh++;
            else if (rGrades === 1)
                rMod++;
            else
                rGood++;
            const crtPerfs = studentAc.map(r => r.crtPerformance).filter(val => val !== undefined && val !== null);
            const avgCrtPerf = crtPerfs.length > 0 ? crtPerfs.reduce((a, b) => a + b, 0) / crtPerfs.length : 0;
            if (avgCrtPerf > 0) {
                if (avgCrtPerf < 50)
                    crtHigh++;
                else if (avgCrtPerf < 70)
                    crtMod++;
                else
                    crtGood++;
            }
            else {
                crtGood++;
            }
            const keys = Array.from({ length: 4 }, (_, index) => `${sIdStr}-${index + 1}`);
            keys.forEach(k => {
                const cert = certScoresMap.get(k);
                if (cert) {
                    certScoreSum += cert.score;
                    certScoreCount++;
                }
                const coding = codingScoresMap.get(k);
                if (coding) {
                    codingScoreSum += coding.score;
                    codingScoreCount++;
                }
                const proj = projScoresMap.get(k);
                if (proj) {
                    projectScoreSum += proj.score;
                    projectScoreCount++;
                }
                const lead = leadScoresMap.get(k);
                if (lead) {
                    leadershipScoreSum += lead.score;
                    leadershipScoreCount++;
                }
                const comm = commScoresMap.get(k);
                if (comm) {
                    commScoreSum += comm.score;
                    commScoreCount++;
                }
                const co = coScoresMap.get(k);
                if (co) {
                    coScoreSum += co.score;
                    coScoreCount++;
                }
                const extra = extraScoresMap.get(k);
                if (extra) {
                    extraScoreSum += extra.score;
                    extraScoreCount++;
                }
                const sports = fitScoresMap.get(k);
                if (sports) {
                    sportsScoreSum += sports.score;
                    sportsScoreCount++;
                }
            });
        }
        const totalStudents = students.length;
        const avgCGPA = studentWithStatsCount > 0 ? Number((totalCGPASum / studentWithStatsCount).toFixed(2)) : 0;
        const avgAttendance = studentWithStatsCount > 0 ? Number((totalAttendancePctSum / studentWithStatsCount).toFixed(1)) : 0;
        const avgProfileScore = totalStudents > 0 ? Number((profileScoreSum / totalStudents).toFixed(2)) : 0;
        const avgCertificationScore = certScoreCount > 0 ? Number((certScoreSum / certScoreCount).toFixed(2)) : 0;
        const avgCodingScore = codingScoreCount > 0 ? Number((codingScoreSum / codingScoreCount).toFixed(2)) : 0;
        const avgProjectScore = projectScoreCount > 0 ? Number((projectScoreSum / projectScoreCount).toFixed(2)) : 0;
        const avgLeadershipScore = leadershipScoreCount > 0 ? Number((leadershipScoreSum / leadershipScoreCount).toFixed(2)) : 0;
        const avgCommunicationScore = commScoreCount > 0 ? Number((commScoreSum / commScoreCount).toFixed(2)) : 0;
        const avgCoCurricularScore = coScoreCount > 0 ? Number((coScoreSum / coScoreCount).toFixed(2)) : 0;
        const avgExtraCurricularScore = extraScoreCount > 0 ? Number((extraScoreSum / extraScoreCount).toFixed(2)) : 0;
        const avgPhysicalFitnessScore = sportsScoreCount > 0 ? Number((sportsScoreSum / sportsScoreCount).toFixed(2)) : 0;
        const countStatusInArray = (arr, statusList) => {
            const filtered = arr.filter(item => studentIdsSet.has(item.studentId.toString()));
            return filtered.filter(item => statusList.includes(String(item.status).toUpperCase())).length;
        };
        const pendingApprovals = countStatusInArray(allAchievements, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allCertifications, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allProjects, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allCambridge, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allCoCurricular, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allExtraCurricular, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allSports, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allCoding, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allLeadership, ['PENDING', 'UNDER_REVIEW']);
        const approvedAchievements = countStatusInArray(allAchievements, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allCertifications, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allProjects, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allCambridge, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allCoCurricular, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allExtraCurricular, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allSports, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allCoding, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allLeadership, ['APPROVED', 'VERIFIED']);
        const rejectedAchievements = countStatusInArray(allAchievements, ['REJECTED']) +
            countStatusInArray(allCertifications, ['REJECTED']) +
            countStatusInArray(allProjects, ['REJECTED']) +
            countStatusInArray(allCambridge, ['REJECTED']) +
            countStatusInArray(allCoCurricular, ['REJECTED']) +
            countStatusInArray(allExtraCurricular, ['REJECTED']) +
            countStatusInArray(allSports, ['REJECTED']) +
            countStatusInArray(allCoding, ['REJECTED']) +
            countStatusInArray(allLeadership, ['REJECTED']);
        const totalAchievements = pendingApprovals + approvedAchievements + rejectedAchievements;
        const totalExtraCurricular = countStatusInArray(allExtraCurricular, ['APPROVED', 'VERIFIED']);
        const totalCoCurricular = countStatusInArray(allCoCurricular, ['APPROVED', 'VERIFIED']);
        const totalSports = countStatusInArray(allSports, ['APPROVED', 'VERIFIED']);
        const totalNssNcc = extraCurricularList.filter(c => studentIdsSet.has(c.studentId.toString()) &&
            ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase()) &&
            String(c.activityName || c.description || '').match(/nss|ncc/i)).length;
        const totalManagerial = leadershipList.filter(c => studentIdsSet.has(c.studentId.toString()) &&
            ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase()) &&
            String(c.role || c.description || '').match(/coordinator|lead|president|secretary/i)).length;
        const starCodersList = new Set();
        codingScores.forEach(c => {
            if (studentIdsSet.has(c.studentId.toString()) && c.score >= 8) {
                starCodersList.add(c.studentId.toString());
            }
        });
        const totalStarCoders = starCodersList.size;
        const totalGreIelts = certificationsList.filter(c => studentIdsSet.has(c.studentId.toString()) &&
            ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase()) &&
            String(c.title || c.issuer || '').match(/gre|ielts|toefl|gate/i)).length;
        const certStudentIdsSet = new Set();
        allCertifications.forEach(c => {
            if (studentIdsSet.has(c.studentId.toString()) && ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase())) {
                certStudentIdsSet.add(c.studentId.toString());
            }
        });
        allAchievements.forEach(a => {
            if (studentIdsSet.has(a.studentId.toString()) && ['APPROVED', 'VERIFIED'].includes(String(a.status).toUpperCase()) && a.type === 'CERTIFICATION') {
                certStudentIdsSet.add(a.studentId.toString());
            }
        });
        const totalCertificationParticipants = certStudentIdsSet.size;
        const totalCertifications = countStatusInArray(allCertifications, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allAchievements.filter(a => a.type === 'CERTIFICATION'), ['APPROVED', 'VERIFIED']);
        const totalProjects = countStatusInArray(allProjects, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allAchievements.filter(a => a.type === 'PROJECT'), ['APPROVED', 'VERIFIED']);
        const crtPerfs = allAcademics.filter(r => studentIdsSet.has(r.studentId.toString())).map(r => r.crtPerformance).filter(val => val !== undefined && val !== null && val > 0);
        const avgCrtPerformance = crtPerfs.length > 0 ? Math.round(crtPerfs.reduce((a, b) => a + b, 0) / crtPerfs.length) : 0;
        const avgProjectScoreScaled = avgProjectScore > 0 ? (avgProjectScore / 15) * 100 : 0;
        const avgCertificationScoreScaled = avgCertificationScore > 0 ? (avgCertificationScore / 10) * 100 : 0;
        const avgCodingScoreScaled = avgCodingScore > 0 ? (avgCodingScore / 10) * 100 : 0;
        const grePct = totalStudents > 0 ? (totalGreIelts / totalStudents) * 100 : 0;
        const employabilityIndex = Math.round((avgCrtPerformance * 0.3) +
            (avgProjectScoreScaled * 0.25) +
            (avgCertificationScoreScaled * 0.2) +
            (avgCodingScoreScaled * 0.1) +
            (grePct * 0.15));
        const employabilityBreakdown = [
            { name: 'CRT Performance', value: Math.round(avgCrtPerformance * 0.3), color: '#3b82f6' },
            { name: 'Projects', value: Math.round(avgProjectScoreScaled * 0.25), color: '#10b981' },
            { name: 'Certifications', value: Math.round(avgCertificationScoreScaled * 0.2), color: '#f59e0b' },
            { name: 'Star Coder', value: Math.round(avgCodingScoreScaled * 0.1), color: '#8b5cf6' },
            { name: 'GRE / IELTS', value: Math.round(grePct * 0.15), color: '#ec4899' }
        ];
        let employabilityLabel = 'Poor';
        if (employabilityIndex >= 85)
            employabilityLabel = 'Excellent';
        else if (employabilityIndex >= 70)
            employabilityLabel = 'Good';
        else if (employabilityIndex >= 50)
            employabilityLabel = 'Average';
        const placementReadiness = totalStudents > 0 ? Math.round((placementReadyCount / totalStudents) * 100) : 0;
        const higherStudiesPct = totalStudents > 0 ? Math.round((totalGreIelts / totalStudents) * 100) : 0;
        const cgpaDistribution = [
            { name: '9-10', count: cgpaBins['9-10'] },
            { name: '8-9', count: cgpaBins['8-9'] },
            { name: '7-8', count: cgpaBins['7-8'] },
            { name: '6-7', count: cgpaBins['6-7'] },
            { name: '<6', count: cgpaBins['<6'] }
        ];
        // Real semester-by-semester metrics calculation directly from MongoDB
        const realSemMap = new Map();
        students.forEach((s) => {
            const sIdStr = s._id.toString();
            const studentAc = academicsMap.get(sIdStr) || [];
            const studentAtt = attendanceMap.get(sIdStr) || [];
            studentAc.forEach((ac) => {
                const sem = Number(ac.semester);
                if (sem >= 1 && sem <= 6) {
                    const sgpa = Number(ac.sgpa || 0);
                    const backlogs = Number(ac.activeBacklogs || 0);
                    if (!realSemMap.has(sem)) {
                        realSemMap.set(sem, {
                            sgpas: [],
                            backlogs: [],
                            iGrades: 0,
                            rGrades: 0,
                            crtPerfs: [],
                            attended: 0,
                            totalClasses: 0,
                            excellentCount: 0,
                            moderateCount: 0,
                            strugglingCount: 0,
                        });
                    }
                    const target = realSemMap.get(sem);
                    if (sgpa > 0) {
                        target.sgpas.push(sgpa);
                        if (sgpa >= 8.5)
                            target.excellentCount++;
                        else if (sgpa >= 5.0 && backlogs === 0)
                            target.moderateCount++;
                        else
                            target.strugglingCount++;
                    }
                    target.backlogs.push(backlogs);
                    target.iGrades += Number(ac.iGradeCount || 0);
                    target.rGrades += Number(ac.rGradeCount || 0);
                    if (ac.crtPerformance && ac.crtPerformance > 0) {
                        target.crtPerfs.push(Number(ac.crtPerformance));
                    }
                }
            });
            studentAtt.forEach((att) => {
                const sem = Number(att.semester);
                if (sem >= 1 && sem <= 6) {
                    if (!realSemMap.has(sem)) {
                        realSemMap.set(sem, {
                            sgpas: [],
                            backlogs: [],
                            iGrades: 0,
                            rGrades: 0,
                            crtPerfs: [],
                            attended: 0,
                            totalClasses: 0,
                            excellentCount: 0,
                            moderateCount: 0,
                            strugglingCount: 0,
                        });
                    }
                    const target = realSemMap.get(sem);
                    target.attended += Number(att.attended || 0);
                    target.totalClasses += Number(att.total || 0);
                }
            });
        });
        const scholarshipSemMap = new Map();
        for (let sem = 1; sem <= 6; sem++) {
            scholarshipSemMap.set(sem, { eligible: 0, lost: 0, total: 0 });
        }
        students.forEach((s) => {
            const history = s.scholarshipStatusHistory || [];
            history.forEach((h) => {
                const sem = Number(h.semester);
                if (sem >= 1 && sem <= 6 && scholarshipSemMap.has(sem)) {
                    const target = scholarshipSemMap.get(sem);
                    target.total++;
                    if (h.eligible)
                        target.eligible++;
                    else
                        target.lost++;
                }
            });
        });
        const attendanceTrend = Array.from(realSemMap.keys()).sort((a, b) => a - b).map((sem) => {
            const data = realSemMap.get(sem);
            const count = data.sgpas.length;
            const avgCgpa = count > 0 ? Number((data.sgpas.reduce((a, b) => a + b, 0) / count).toFixed(2)) : 0;
            const pct = data.totalClasses > 0 ? Number(((data.attended / data.totalClasses) * 100).toFixed(1)) : 0;
            const totalBacklogs = data.backlogs.reduce((a, b) => a + b, 0);
            const studentsWithBacklogs = data.backlogs.filter(b => b > 0).length;
            const totalStudentsInSem = data.backlogs.length || count || 1;
            const backlogPct = Number(((studentsWithBacklogs / totalStudentsInSem) * 100).toFixed(1));
            const crtAvg = data.crtPerfs.length > 0 ? Number((data.crtPerfs.reduce((a, b) => a + b, 0) / data.crtPerfs.length).toFixed(1)) : 0;
            const excellentPct = count > 0 ? Number(((data.excellentCount / count) * 100).toFixed(1)) : 0;
            const moderatePct = count > 0 ? Number(((data.moderateCount / count) * 100).toFixed(1)) : 0;
            const poorPct = count > 0 ? Number(((data.strugglingCount / count) * 100).toFixed(1)) : 0;
            const schData = scholarshipSemMap.get(sem) || { eligible: 0, lost: 0, total: 0 };
            const scholarshipEligibleCount = schData.eligible;
            const scholarshipLostCount = schData.lost;
            const scholarshipEligiblePct = schData.total > 0 ? Number(((schData.eligible / schData.total) * 100).toFixed(1)) : 0;
            const scholarshipLostPct = schData.total > 0 ? Number(((schData.lost / schData.total) * 100).toFixed(1)) : 0;
            return {
                sem: `Sem ${sem}`,
                label: `Sem ${sem}`,
                year: `Sem ${sem}`,
                pct,
                avgCgpa,
                avgAttendance: pct,
                avgProfileScore: avgProfileScore || 68,
                backlogs: totalBacklogs,
                totalBacklogs,
                studentsWithBacklogs,
                backlogPct,
                iGrades: data.iGrades,
                rGrades: data.rGrades,
                crtAvg,
                certifications: 0,
                excellentPct,
                moderatePct,
                poorPct,
                scholarshipEligiblePct,
                scholarshipLostPct,
                scholarshipEligibleCount,
                scholarshipLostCount,
            };
        });
        const yearMetricsMap = new Map();
        [1, 2, 3, 4].forEach((yr) => {
            yearMetricsMap.set(yr, {
                iGrades: 0,
                rGrades: 0,
                backlogs: 0,
                profileSum: 0,
                profileCount: 0,
                crtSum: 0,
                crtCount: 0,
                certifications: 0,
            });
        });
        const studentMap = new Map();
        students.forEach((s) => {
            studentMap.set(s._id.toString(), s);
            const yr = Number(s.year);
            if (yearMetricsMap.has(yr)) {
                const target = yearMetricsMap.get(yr);
                const profile = Number(s.overallScore || 0);
                if (profile > 0) {
                    target.profileSum += profile;
                    target.profileCount++;
                }
            }
        });
        allAcademics.forEach((ac) => {
            if (studentIdsSet.has(ac.studentId.toString())) {
                const s = studentMap.get(ac.studentId.toString());
                const yr = s ? Number(s.year) : 0;
                if (yearMetricsMap.has(yr)) {
                    const target = yearMetricsMap.get(yr);
                    target.iGrades += Number(ac.iGradeCount || 0);
                    target.rGrades += Number(ac.rGradeCount || 0);
                    target.backlogs += Number(ac.activeBacklogs || 0);
                    if (ac.crtPerformance && ac.crtPerformance > 0) {
                        target.crtSum += Number(ac.crtPerformance);
                        target.crtCount++;
                    }
                }
            }
        });
        students.forEach((s) => {
            const yr = Number(s.year);
            if (yr >= 1 && yr <= 4 && yearMetricsMap.has(yr)) {
                const target = yearMetricsMap.get(yr);
                let score = Number(s.overallScore || 0);
                if (!score) {
                    score = computeOverallScoreVal(s._id.toString(), s.rollNumber);
                }
                if (score > 0) {
                    target.profileSum += score;
                    target.profileCount++;
                }
            }
        });
        allCertifications.forEach((c) => {
            if (studentIdsSet.has(c.studentId.toString()) && ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase())) {
                const s = studentMap.get(c.studentId.toString());
                const yr = s ? Number(s.year) : 0;
                if (yearMetricsMap.has(yr)) {
                    const target = yearMetricsMap.get(yr);
                    target.certifications++;
                }
            }
        });
        const byYearBreakdown = [1, 2, 3, 4].map((yr) => {
            const d = yearMetricsMap.get(yr);
            const label = `${yr}${yr === 1 ? 'st' : yr === 2 ? 'nd' : yr === 3 ? 'rd' : 'th'} Year`;
            const avgProfileScore = d.profileCount > 0 ? Number((d.profileSum / d.profileCount).toFixed(1)) : 0;
            const crtAvg = d.crtCount > 0 ? Number((d.crtSum / d.crtCount).toFixed(1)) : 0;
            return {
                label,
                year: yr,
                iGrades: d.iGrades,
                rGrades: d.rGrades,
                totalBacklogs: d.backlogs,
                avgProfileScore,
                crtAvg,
                certifications: d.certifications,
            };
        });
        const participationOverview = [
            { name: 'Co-Curricular', count: totalCoCurricular },
            { name: 'Extra-Curricular', count: totalExtraCurricular },
            { name: 'Sports', count: totalSports },
            { name: 'NSS / NCC', count: totalNssNcc },
            { name: 'Managerial', count: totalManagerial }
        ];
        const totalVer = approvedAchievements || 1;
        const activityPercentage = [
            { name: 'Co-Curricular', value: Number(((totalCoCurricular / totalVer) * 100).toFixed(1)), color: '#3b82f6' },
            { name: 'Extra-Curricular', value: Number(((totalExtraCurricular / totalVer) * 100).toFixed(1)), color: '#ec4899' },
            { name: 'Sports', value: Number(((totalSports / totalVer) * 100).toFixed(1)), color: '#10b981' },
            { name: 'NSS / NCC', value: Number(((totalNssNcc / totalVer) * 100).toFixed(1)), color: '#06b6d4' },
            { name: 'Managerial', value: Number(((totalManagerial / totalVer) * 100).toFixed(1)), color: '#f59e0b' },
            { name: 'Others', value: Number(((Math.max(0, approvedAchievements - (totalCoCurricular + totalExtraCurricular + totalSports)) / totalVer) * 100).toFixed(1)), color: '#8b5cf6' }
        ];
        const goodCgpaCount = students.filter(s => {
            const studentAc = academicsMap.get(s._id.toString()) || [];
            const sgpas = studentAc.map(r => r.sgpa).filter(Boolean);
            const cgpa = sgpas.length > 0 ? sgpas.reduce((a, b) => a + b, 0) / sgpas.length : 0;
            return cgpa >= 7.0 && cgpa < 8.0;
        }).length;
        const avgCgpaCount = students.filter(s => {
            const studentAc = academicsMap.get(s._id.toString()) || [];
            const sgpas = studentAc.map(r => r.sgpa).filter(Boolean);
            const cgpa = sgpas.length > 0 ? sgpas.reduce((a, b) => a + b, 0) / sgpas.length : 0;
            return cgpa >= 6.0 && cgpa < 7.0;
        }).length;
        const poorCgpaCount = students.filter(s => {
            const studentAc = academicsMap.get(s._id.toString()) || [];
            const sgpas = studentAc.map(r => r.sgpa).filter(Boolean);
            const cgpa = sgpas.length > 0 ? sgpas.reduce((a, b) => a + b, 0) / sgpas.length : 0;
            return cgpa > 0 && cgpa < 6.0;
        }).length;
        const totalMix = (totalIGrades + totalRGrades + goodCgpaCount + avgCgpaCount + poorCgpaCount) || 1;
        const academicPerformanceMix = [
            { name: 'I Grades', value: Number(((totalIGrades / totalMix) * 100).toFixed(1)), color: '#3b82f6' },
            { name: 'R Grades', value: Number(((totalRGrades / totalMix) * 100).toFixed(1)), color: '#ef4444' },
            { name: 'Good (7-8)', value: Number(((goodCgpaCount / totalMix) * 100).toFixed(1)), color: '#f59e0b' },
            { name: 'Average (6-7)', value: Number(((avgCgpaCount / totalMix) * 100).toFixed(1)), color: '#10b981' },
            { name: 'Needs Improvement (<6)', value: Number(((poorCgpaCount / totalMix) * 100).toFixed(1)), color: '#8b5cf6' }
        ];
        const crtBins = { '90-100': 0, '80-90': 0, '70-80': 0, '60-70': 0, '<60': 0 };
        students.forEach(s => {
            const sIdStr = s._id.toString();
            const studentAc = academicsMap.get(sIdStr) || [];
            const crtPerfs = studentAc
                .map((r) => r.crtPerformance)
                .filter((val) => val !== undefined && val !== null && Number(val) > 0);
            if (crtPerfs.length > 0) {
                const avgCrt = crtPerfs.reduce((a, b) => a + b, 0) / crtPerfs.length;
                if (avgCrt >= 90)
                    crtBins['90-100']++;
                else if (avgCrt >= 80)
                    crtBins['80-90']++;
                else if (avgCrt >= 70)
                    crtBins['70-80']++;
                else if (avgCrt >= 60)
                    crtBins['60-70']++;
                else
                    crtBins['<60']++;
            }
        });
        const crtPerformanceDistribution = [
            { range: '90-100', count: crtBins['90-100'] },
            { range: '80-90', count: crtBins['80-90'] },
            { range: '70-80', count: crtBins['70-80'] },
            { range: '60-70', count: crtBins['60-70'] },
            { range: '<60', count: crtBins['<60'] }
        ];
        const riskAnalysis = {
            attendance: {
                highCount: attHigh,
                highPct: totalStudents > 0 ? Number(((attHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: attMod,
                modPct: totalStudents > 0 ? Number(((attMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: attGood,
                goodPct: totalStudents > 0 ? Number(((attGood / totalStudents) * 100).toFixed(1)) : 0,
            },
            cgpa: {
                highCount: cgpaHigh,
                highPct: totalStudents > 0 ? Number(((cgpaHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: cgpaMod,
                modPct: totalStudents > 0 ? Number(((cgpaMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: cgpaGood,
                goodPct: totalStudents > 0 ? Number(((cgpaGood / totalStudents) * 100).toFixed(1)) : 0,
            },
            igrades: {
                highCount: iHigh,
                highPct: totalStudents > 0 ? Number(((iHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: iMod,
                modPct: totalStudents > 0 ? Number(((iMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: iGood,
                goodPct: totalStudents > 0 ? Number(((iGood / totalStudents) * 100).toFixed(1)) : 0,
            },
            rgrades: {
                highCount: rHigh,
                highPct: totalStudents > 0 ? Number(((rHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: rMod,
                modPct: totalStudents > 0 ? Number(((rMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: rGood,
                goodPct: totalStudents > 0 ? Number(((rGood / totalStudents) * 100).toFixed(1)) : 0,
            },
            crt: {
                highCount: crtHigh,
                highPct: totalStudents > 0 ? Number(((crtHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: crtMod,
                modPct: totalStudents > 0 ? Number(((crtMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: crtGood,
                goodPct: totalStudents > 0 ? Number(((crtGood / totalStudents) * 100).toFixed(1)) : 0,
            },
        };
        let scholarshipRecipientsCount = 0;
        let scholarshipEligibleCount = 0;
        let scholarshipLostCount = 0;
        const lostInLastUpdatedSemByYear = { year2: 0, year3: 0, year4: 0 };
        const lostStudentsList = [];
        students.forEach((s) => {
            const initialConcession = Number(s.initialConcession || 0);
            if (initialConcession > 0) {
                scholarshipRecipientsCount++;
                if (s.scholarshipEligible !== false) {
                    scholarshipEligibleCount++;
                }
                else {
                    scholarshipLostCount++;
                }
                const history = s.scholarshipStatusHistory || [];
                if (history.length > 0) {
                    const lastEntry = history[history.length - 1];
                    if (lastEntry && !lastEntry.eligible) {
                        const yr = Number(s.year);
                        if (yr === 2)
                            lostInLastUpdatedSemByYear.year2++;
                        else if (yr === 3)
                            lostInLastUpdatedSemByYear.year3++;
                        else if (yr === 4)
                            lostInLastUpdatedSemByYear.year4++;
                        const uName = s.userId?.name || 'Unknown';
                        lostStudentsList.push({
                            id: s._id,
                            rollNumber: s.rollNumber,
                            name: uName,
                            branch: s.branch,
                            department: s.department,
                            year: s.year,
                            section: s.section,
                            lastSemester: lastEntry.semester,
                            sgpa: lastEntry.sgpa,
                            activeBacklogs: lastEntry.activeBacklogs,
                            initialConcession: s.initialConcession,
                            currentConcession: s.concessionPercentage,
                            reason: lastEntry.reason,
                        });
                    }
                }
            }
        });
        const scholarshipSummary = {
            totalRecipients: scholarshipRecipientsCount,
            currentlyEligibleCount: scholarshipEligibleCount,
            currentlyLostCount: scholarshipLostCount,
            eligiblePct: scholarshipRecipientsCount > 0 ? Number(((scholarshipEligibleCount / scholarshipRecipientsCount) * 100).toFixed(1)) : 0,
            lostPct: scholarshipRecipientsCount > 0 ? Number(((scholarshipLostCount / scholarshipRecipientsCount) * 100).toFixed(1)) : 0,
            lostInLastUpdatedSemByYear,
            lostStudentsList,
        };
        const resultData = {
            summary: {
                totalStudents,
                avgCGPA,
                avgAttendance,
                avgProfileScore,
                scholarshipSummary,
                placementRatePct: totalStudents > 0 ? Number(((placedCount / totalStudents) * 100).toFixed(1)) : 0,
                totalAchievements,
                totalBacklogs: totalBacklogsCount,
                studentsWithBacklogs,
                studentsWithIGrades,
                studentsWithRGrades,
                iGradeStudentsCount: studentsWithIGrades,
                rGradeStudentsCount: studentsWithRGrades,
                totalRGrades,
                totalIGrades,
                totalExtraCurricular,
                totalCoCurricular,
                totalSports,
                totalNssNcc,
                totalManagerial,
                totalStarCoders,
                totalGreIelts,
                totalCertifications,
                totalCertificationParticipants,
                totalCertificationsParticipants: totalCertificationParticipants,
                totalProjects,
                avgCrtPerformance,
                employabilityIndex,
                employabilityLabel,
                placementReadiness,
                placementReadyCount,
                higherStudiesPct,
                pendingApprovals,
                approvedAchievements,
                rejectedAchievements
            },
            charts: {
                studentCountByYear,
                studentsOverPerformance,
                cgpaVsAttendance,
                cgpaDistribution,
                attendanceTrend,
                byYearBreakdown,
                employabilityBreakdown,
                participationOverview,
                activityPercentage,
                academicPerformanceMix,
                crtPerformanceDistribution
            },
            riskAnalysis,
            quickInsights: computeQuickInsights(students, academicsMap, attendanceMap, allProjects, allCertifications, allCoding, codingScoresMap),
            lastUpdated: new Date().toLocaleString()
        };
        await cacheSet(cacheKey, resultData, TTL_5MIN);
        res.status(200).json(resultData);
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
        const students = await Student_1.default.find({}).populate('userId', 'name email').lean();
        const eligibleStudentsList = [];
        let placedCount = 0;
        let unplacedCount = 0;
        // Fetch all profiles to check resume, coding handles
        const profiles = await Profile_1.default.find({}).lean();
        const profileMap = new Map(profiles.map(p => [p.studentId.toString(), p]));
        // Check companies
        const companies = await Company_1.default.find({}).lean();
        const totalDrives = companies.length;
        // Bulk fetch all academics and attendance
        const allAcademics = await Academic_1.default.find({}).lean();
        const allAttendance = await Attendance_1.default.find({}).lean();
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
                const applicant = comp.applicants?.find((a) => a.studentId.toString() === sidStr);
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
        const { department, year, section, type } = req.query;
        // ── Cache check ────────────────────────────────────────────────────────
        const cacheKey = `inst:dashboard:${department || ''}:${year || ''}:${section || ''}:${type || ''}`;
        const cached = await cacheGet(cacheKey);
        if (cached) {
            res.status(200).json(cached);
            return;
        }
        // ────────────────────────────────────────────────────────────────────────
        if (type === 'registry') {
            // 1. DRILLDOWN REGISTRY QUERY
            const filter = {
                ...buildDeptQuery(department ? String(department) : undefined),
            };
            if (year && !isNaN(Number(year))) {
                filter.year = Number(year);
            }
            if (section && typeof section === 'string' && section !== 'ALL' && section.trim() !== '') {
                const sections = section.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
                if (sections.length === 1)
                    filter.section = sections[0];
                else if (sections.length > 1)
                    filter.section = { $in: sections };
            }
            const students = await Student_1.default.find(filter).populate('userId', 'name email').lean();
            const studentIds = students.map(s => s._id);
            const [academics, attendance, profiles, companies] = await Promise.all([
                Academic_1.default.find({ studentId: { $in: studentIds } }).lean(),
                Attendance_1.default.find({ studentId: { $in: studentIds } }).lean(),
                Profile_1.default.find({ studentId: { $in: studentIds } }).lean(),
                Company_1.default.find({}).lean()
            ]);
            const academicsMap = new Map();
            academics.forEach(ac => {
                const sid = ac.studentId.toString();
                if (!academicsMap.has(sid))
                    academicsMap.set(sid, []);
                academicsMap.get(sid).push(ac);
            });
            const attendanceMap = new Map();
            attendance.forEach(att => {
                const sid = att.studentId.toString();
                if (!attendanceMap.has(sid))
                    attendanceMap.set(sid, []);
                attendanceMap.get(sid).push(att);
            });
            const profilesMap = new Map();
            profiles.forEach(p => profilesMap.set(p.studentId.toString(), p));
            const drilldownStudents = students.map(student => {
                const sIdStr = student._id.toString();
                const studentAc = academicsMap.get(sIdStr) || [];
                const sgpas = studentAc.map(r => r.sgpa).filter(val => val !== undefined && val !== null && Number(val) > 0);
                const cgpa = sgpas.length > 0 ? Number((sgpas.reduce((a, b) => a + b, 0) / sgpas.length).toFixed(2)) : 0;
                const activeBacklogs = studentAc.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
                const studentAtt = attendanceMap.get(sIdStr) || [];
                const totalClasses = studentAtt.reduce((acc, curr) => acc + curr.total, 0);
                const totalAttended = studentAtt.reduce((acc, curr) => acc + curr.attended, 0);
                const attendancePct = totalClasses > 0 ? Number(((totalAttended / totalClasses) * 100).toFixed(1)) : 0;
                let isPlaced = false;
                let placedCompany = '';
                let salaryPackage = 0;
                for (const comp of companies) {
                    const applicant = comp.applicants?.find((a) => a.studentId.toString() === sIdStr);
                    if (applicant && applicant.status === 'SELECTED') {
                        isPlaced = true;
                        placedCompany = comp.name;
                        salaryPackage = comp.packageAmount;
                        break;
                    }
                }
                const isEligible = cgpa >= 7.0 && activeBacklogs === 0 && attendancePct >= 75;
                const profileObj = profilesMap.get(sIdStr);
                const skillsCount = (profileObj?.skills?.technical?.length || 0) + (profileObj?.skills?.soft?.length || 0);
                return {
                    _id: student._id,
                    rollNumber: student.rollNumber,
                    name: student.userId?.name || 'Unknown',
                    cgpa,
                    attendancePct,
                    activeBacklogs,
                    isEligible,
                    isPlaced,
                    placedCompany,
                    salaryPackage,
                    skillsCount
                };
            });
            const registryResult = { drilldownStudents };
            await cacheSet(cacheKey, registryResult, 120); // 2-min cache for registry
            res.status(200).json(registryResult);
            return;
        }
        // 2. OVERVIEW METRICS QUERY
        const filter = {
            ...buildDeptQuery(department ? String(department) : undefined),
        };
        if (year && !isNaN(Number(year)))
            filter.year = Number(year);
        if (section && typeof section === 'string' && section !== 'ALL' && section.trim() !== '') {
            const sections = section.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
            if (sections.length === 1)
                filter.section = sections[0];
            else if (sections.length > 1)
                filter.section = { $in: sections };
        }
        const students = await Student_1.default.find(filter).populate('userId', 'name email').lean();
        const studentIds = students.map(s => s._id);
        const studentIdFilter = studentIds.length > 0 ? { studentId: { $in: studentIds } } : { studentId: { $in: [] } };
        const [totalFaculty, totalHODs, companies, allAcademics, allAttendance, allAchievements, allCertifications, allProjects, allCambridge, allCoCurricular, allExtraCurricular, allSports, allCoding, allLeadership, certScores, codingScores, projScores, leadScores, commScores, coScores, extraScores, fitScores] = await Promise.all([
            User_1.default.countDocuments({ role: 'FACULTY' }),
            User_1.default.countDocuments({ role: 'HOD' }),
            Company_1.default.find({}).lean(),
            Academic_1.default.find(studentIdFilter).lean(),
            Attendance_1.default.find(studentIdFilter).lean(),
            Achievement_1.default.find(studentIdFilter).lean(),
            Certification_1.default.find(studentIdFilter).lean(),
            Project_1.default.find(studentIdFilter).lean(),
            CambridgeCertification_1.default.find(studentIdFilter).lean(),
            CoCurricularActivity_1.default.find(studentIdFilter).lean(),
            ExtraCurricularActivity_1.default.find(studentIdFilter).lean(),
            PhysicalFitnessActivity_1.default.find(studentIdFilter).lean(),
            CodingChallenge_1.default.find(studentIdFilter).lean(),
            LeadershipActivity_1.default.find(studentIdFilter).lean(),
            CertificationScore_1.default.find(studentIdFilter).lean(),
            CodingChallengeScore_1.default.find(studentIdFilter).lean(),
            ProjectScore_1.default.find(studentIdFilter).lean(),
            LeadershipScore_1.default.find(studentIdFilter).lean(),
            CommunicationScore_1.default.find(studentIdFilter).lean(),
            CoCurricularScore_1.default.find(studentIdFilter).lean(),
            ExtraCurricularScore_1.default.find(studentIdFilter).lean(),
            PhysicalFitnessScore_1.default.find(studentIdFilter).lean()
        ]);
        const studentIdsSet = new Set(students.map(s => s._id.toString()));
        const certsCountMap = new Map();
        allCertifications.forEach((c) => {
            if (['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase())) {
                const sid = c.studentId.toString();
                certsCountMap.set(sid, (certsCountMap.get(sid) || 0) + 1);
            }
        });
        const projsCountMap = new Map();
        allProjects.forEach((p) => {
            if (['APPROVED', 'VERIFIED'].includes(String(p.status).toUpperCase())) {
                const sid = p.studentId.toString();
                projsCountMap.set(sid, (projsCountMap.get(sid) || 0) + 1);
            }
        });
        const researchCountMap = new Map();
        allAchievements.forEach((a) => {
            if (a.type === 'RESEARCH_PAPER' && ['APPROVED', 'VERIFIED'].includes(String(a.status).toUpperCase())) {
                const sid = a.studentId.toString();
                researchCountMap.set(sid, (researchCountMap.get(sid) || 0) + 1);
            }
        });
        const extraCurricularList = allExtraCurricular;
        const leadershipList = allLeadership;
        const certificationsList = allCertifications;
        const academicsMap = new Map();
        allAcademics.forEach(ac => {
            const sid = ac.studentId.toString();
            if (!studentIdsSet.has(sid))
                return;
            if (!academicsMap.has(sid))
                academicsMap.set(sid, []);
            academicsMap.get(sid).push(ac);
        });
        const attendanceMap = new Map();
        allAttendance.forEach(att => {
            const sid = att.studentId.toString();
            if (!studentIdsSet.has(sid))
                return;
            if (!attendanceMap.has(sid))
                attendanceMap.set(sid, []);
            attendanceMap.get(sid).push(att);
        });
        const achievementsMap = new Map();
        allAchievements.forEach(ach => {
            const sid = ach.studentId.toString();
            if (!studentIdsSet.has(sid))
                return;
            if (!achievementsMap.has(sid))
                achievementsMap.set(sid, []);
            achievementsMap.get(sid).push(ach);
        });
        const certScoresMap = new Map();
        certScores.forEach(c => {
            if (studentIdsSet.has(c.studentId.toString())) {
                certScoresMap.set(`${c.studentId.toString()}-${c.academicYear}`, c);
            }
        });
        const codingScoresMap = new Map();
        codingScores.forEach(c => {
            if (studentIdsSet.has(c.studentId.toString())) {
                codingScoresMap.set(`${c.studentId.toString()}-${c.academicYear}`, c);
            }
        });
        const projScoresMap = new Map();
        projScores.forEach(p => {
            if (studentIdsSet.has(p.studentId.toString())) {
                projScoresMap.set(`${p.studentId.toString()}-${p.academicYear}`, p);
            }
        });
        const leadScoresMap = new Map();
        leadScores.forEach(l => {
            if (studentIdsSet.has(l.studentId.toString())) {
                leadScoresMap.set(`${l.studentId.toString()}-${l.academicYear}`, l);
            }
        });
        const commScoresMap = new Map();
        commScores.forEach(c => {
            if (studentIdsSet.has(c.studentId.toString())) {
                commScoresMap.set(`${c.studentId.toString()}-${c.academicYear}`, c);
            }
        });
        const coScoresMap = new Map();
        coScores.forEach(c => {
            if (studentIdsSet.has(c.studentId.toString())) {
                coScoresMap.set(`${c.studentId.toString()}-${c.academicYear}`, c);
            }
        });
        const extraScoresMap = new Map();
        extraScores.forEach(e => {
            if (studentIdsSet.has(e.studentId.toString())) {
                extraScoresMap.set(`${e.studentId.toString()}-${e.academicYear}`, e);
            }
        });
        const fitScoresMap = new Map();
        fitScores.forEach(f => {
            if (studentIdsSet.has(f.studentId.toString())) {
                fitScoresMap.set(`${f.studentId.toString()}-${f.academicYear}`, f);
            }
        });
        const weights = {
            1: { cgpa: 50, attendance: 15, communication: 10, coding: 0, extracurricular: 10, certifications: 0, projects: 0, cocurricular: 10, leadership: 5, sports: 0, publications: 0, crtAttendance: 0, crtPerformance: 0, placementPrep: 0 },
            2: { cgpa: 40, attendance: 10, communication: 10, coding: 10, extracurricular: 10, certifications: 0, projects: 0, cocurricular: 10, leadership: 5, sports: 0, publications: 0, crtAttendance: 5, crtPerformance: 0, placementPrep: 0 },
            3: { cgpa: 30, attendance: 10, communication: 0, coding: 5, extracurricular: 5, certifications: 10, projects: 10, cocurricular: 5, leadership: 5, sports: 0, publications: 10, crtAttendance: 5, crtPerformance: 5, placementPrep: 0 },
            4: { cgpa: 30, attendance: 0, communication: 0, coding: 10, extracurricular: 5, certifications: 10, projects: 15, cocurricular: 5, leadership: 0, sports: 0, publications: 10, crtAttendance: 0, crtPerformance: 0, placementPrep: 15 }
        };
        const getCgpaLookupPct = (cgpa) => {
            if (!cgpa || cgpa <= 0)
                return 0;
            if (cgpa >= 8.5)
                return 100;
            if (cgpa >= 7.5)
                return 90;
            if (cgpa >= 7.0)
                return 80;
            return 70;
        };
        const getAttendanceLookupPct = (pct) => {
            if (pct > 90)
                return 100;
            if (pct >= 80)
                return 90;
            if (pct >= 75)
                return 80;
            if (pct >= 70)
                return 70;
            if (pct >= 65)
                return 60;
            return 50;
        };
        const getCrtAttendanceMult = (pct) => {
            if (pct > 90)
                return 1.0;
            if (pct >= 80)
                return 0.8;
            if (pct >= 70)
                return 0.6;
            return 0.5;
        };
        const getCrtPerformanceMult = (score) => {
            if (score > 90)
                return 1.0;
            if (score >= 80)
                return 0.9;
            if (score >= 70)
                return 0.8;
            if (score >= 60)
                return 0.7;
            return 0.0;
        };
        const computeYearScoreVal = (sId, roll, y) => {
            const semesters = [2 * y - 1, 2 * y];
            const studentAc = academicsMap.get(sId)?.filter(ac => semesters.includes(ac.semester)) || [];
            const studentAtt = attendanceMap.get(sId)?.filter(att => semesters.includes(att.semester)) || [];
            const match = roll.match(/^(\d{2})/);
            const admissionYear = match ? 2000 + parseInt(match[1]) : new Date().getFullYear() - 3;
            const startDate = new Date(`${admissionYear + y - 1}-07-01T00:00:00.000Z`);
            const endDate = new Date(`${admissionYear + y}-06-30T23:59:59.999Z`);
            const studentAch = achievementsMap.get(sId)?.filter(ach => ach.date >= startDate && ach.date <= endDate) || [];
            const yearWeights = weights[y];
            const breakdown = {};
            if (yearWeights.cgpa > 0) {
                const sgpas = studentAc.map(r => r.sgpa).filter(Boolean);
                const avgCgpa = sgpas.length > 0 ? sgpas.reduce((a, b) => a + b, 0) / sgpas.length : 0;
                const lookupPct = getCgpaLookupPct(avgCgpa);
                breakdown.cgpa = Number(((lookupPct / 100) * yearWeights.cgpa).toFixed(2));
            }
            else {
                breakdown.cgpa = 0;
            }
            if (yearWeights.attendance > 0) {
                const totalClasses = studentAtt.reduce((acc, curr) => acc + curr.total, 0);
                const totalAttended = studentAtt.reduce((acc, curr) => acc + curr.attended, 0);
                const attendancePct = totalClasses > 0 ? (totalAttended / totalClasses) * 100 : 0;
                const lookupPct = getAttendanceLookupPct(attendancePct);
                breakdown.attendance = Number(((lookupPct / 100) * yearWeights.attendance).toFixed(2));
            }
            else {
                breakdown.attendance = 0;
            }
            breakdown.communication = yearWeights.communication > 0 ? (commScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.coding = yearWeights.coding > 0 ? (codingScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.extracurricular = yearWeights.extracurricular > 0 ? (extraScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.certifications = yearWeights.certifications > 0 ? Math.min(certScoresMap.get(`${sId}-${y}`)?.score || 0, yearWeights.certifications) : 0;
            breakdown.projects = yearWeights.projects > 0 ? Math.min(projScoresMap.get(`${sId}-${y}`)?.score || 0, yearWeights.projects) : 0;
            breakdown.cocurricular = yearWeights.cocurricular > 0 ? (coScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.leadership = yearWeights.leadership > 0 ? (leadScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            breakdown.sports = yearWeights.sports > 0 ? (fitScoresMap.get(`${sId}-${y}`)?.score || 0) : 0;
            if (yearWeights.publications > 0) {
                let pubPoints = 0;
                studentAch.forEach(ach => {
                    if (ach.type === 'RESEARCH_PAPER' || ach.type === 'INTERNSHIP')
                        pubPoints += 5;
                });
                breakdown.publications = Math.min(pubPoints, yearWeights.publications);
            }
            else {
                breakdown.publications = 0;
            }
            if (yearWeights.crtAttendance > 0) {
                const crtAttends = studentAc.map(r => r.crtAttendance).filter(val => val !== undefined && val !== null);
                const avgCrtAtt = crtAttends.length > 0 ? crtAttends.reduce((a, b) => a + b, 0) / crtAttends.length : 0;
                const multiplier = getCrtAttendanceMult(avgCrtAtt);
                breakdown.crtAttendance = Number((multiplier * yearWeights.crtAttendance).toFixed(2));
            }
            else {
                breakdown.crtAttendance = 0;
            }
            if (yearWeights.crtPerformance > 0) {
                const crtPerfList = studentAc.map(r => r.crtPerformance).filter(val => val !== undefined && val !== null);
                const avgCrtPerf = crtPerfList.length > 0 ? crtPerfList.reduce((a, b) => a + b, 0) / crtPerfList.length : 0;
                const multiplier = getCrtPerformanceMult(avgCrtPerf);
                breakdown.crtPerformance = Number((multiplier * yearWeights.crtPerformance).toFixed(2));
            }
            else {
                breakdown.crtPerformance = 0;
            }
            if (yearWeights.placementPrep > 0) {
                const hasPrep = studentAch.some(ach => {
                    const text = `${ach.title} ${ach.description}`.toLowerCase();
                    return text.match(/gre|gate|toefl|ielts|placement|offer letter|selected|hired/i);
                });
                breakdown.placementPrep = hasPrep ? yearWeights.placementPrep : 0;
            }
            else {
                breakdown.placementPrep = 0;
            }
            const rawAcademicPoints = (breakdown.cgpa || 0) + (breakdown.attendance || 0) + (breakdown.crtAttendance || 0) + (breakdown.crtPerformance || 0);
            const maxAcademicWeight = (yearWeights.cgpa || 0) + (yearWeights.attendance || 0) + (yearWeights.crtAttendance || 0) + (yearWeights.crtPerformance || 0);
            const normalizedAcademicScore = maxAcademicWeight > 0 ? (rawAcademicPoints / maxAcademicWeight) * 72.5 : 0;
            const activityPoints = (breakdown.communication || 0) + (breakdown.coding || 0) + (breakdown.extracurricular || 0) + (breakdown.certifications || 0) + (breakdown.projects || 0) + (breakdown.cocurricular || 0) + (breakdown.leadership || 0) + (breakdown.sports || 0) + (breakdown.publications || 0) + (breakdown.placementPrep || 0);
            const score = Math.min(100, Number((normalizedAcademicScore + activityPoints).toFixed(2)));
            return score;
        };
        const computeOverallScoreVal = (sId, roll) => {
            const studentAc = academicsMap.get(sId) || [];
            if (studentAc.length === 0)
                return 0;
            const validAc = studentAc.filter(a => (a.sgpa && a.sgpa > 0) || (a.activeBacklogs && a.activeBacklogs > 0) || (Array.isArray(a.subjects) && a.subjects.length > 0));
            const studentSemesters = validAc.length > 0 ? validAc.map(a => a.semester) : studentAc.map(a => a.semester);
            const completedYears = [];
            if (studentSemesters.some(s => s === 1 || s === 2))
                completedYears.push(1);
            if (studentSemesters.some(s => s === 3 || s === 4))
                completedYears.push(2);
            if (studentSemesters.some(s => s === 5 || s === 6))
                completedYears.push(3);
            if (studentSemesters.some(s => s === 7 || s === 8))
                completedYears.push(4);
            if (completedYears.length === 0)
                return 0;
            const yearScores = completedYears.map(yr => computeYearScoreVal(sId, roll, yr));
            const activeScores = yearScores.filter(s => s > 0);
            const scoresToAvg = activeScores.length > 0 ? activeScores : yearScores;
            const sum = scoresToAvg.reduce((a, b) => a + b, 0);
            return Number((sum / scoresToAvg.length).toFixed(2));
        };
        let totalCGPASum = 0;
        let totalAttendancePctSum = 0;
        let studentWithStatsCount = 0;
        let totalBacklogsCount = 0;
        let totalRGrades = 0;
        let totalIGrades = 0;
        let studentsWithBacklogs = 0;
        let studentsWithIGrades = 0;
        let studentsWithRGrades = 0;
        let highestCGPA = 0;
        let lowestCGPA = 10;
        let studentCountByYear = { 1: 0, 2: 0, 3: 0, 4: 0 };
        let studentsOverPerformance = { excellent: 0, good: 0, average: 0, poor: 0 };
        const cgpaVsAttendance = [];
        const cgpaBins = { '9-10': 0, '8-9': 0, '7-8': 0, '6-7': 0, '<6': 0 };
        const attendanceBySem = {};
        let attHigh = 0, attMod = 0, attGood = 0;
        let cgpaHigh = 0, cgpaMod = 0, cgpaGood = 0;
        let iHigh = 0, iMod = 0, iGood = 0;
        let rHigh = 0, rMod = 0, rGood = 0;
        let crtHigh = 0, crtMod = 0, crtGood = 0;
        let placedCount = 0;
        let placementReadyCount = 0;
        let certScoreSum = 0, certScoreCount = 0;
        let codingScoreSum = 0, codingScoreCount = 0;
        let projectScoreSum = 0, projectScoreCount = 0;
        let leadershipScoreSum = 0, leadershipScoreCount = 0;
        let commScoreSum = 0, commScoreCount = 0;
        let coScoreSum = 0, coScoreCount = 0;
        let extraScoreSum = 0, extraScoreCount = 0;
        let sportsScoreSum = 0, sportsScoreCount = 0;
        let profileScoreSum = 0;
        const deptStats = {};
        for (const student of students) {
            studentCountByYear[student.year] = (studentCountByYear[student.year] || 0) + 1;
            const sIdStr = student._id.toString();
            const studentAc = academicsMap.get(sIdStr) || [];
            const sgpas = studentAc.map(r => r.sgpa).filter(val => val !== undefined && val !== null && Number(val) > 0);
            const cgpa = sgpas.length > 0 ? Number((sgpas.reduce((a, b) => a + b, 0) / sgpas.length).toFixed(2)) : null;
            const activeBacklogs = studentAc.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
            const rGrades = studentAc.reduce((acc, curr) => acc + (curr.rGradeCount || 0), 0);
            const iGrades = studentAc.reduce((acc, curr) => acc + (curr.iGradeCount || 0), 0);
            totalBacklogsCount += activeBacklogs;
            totalRGrades += rGrades;
            totalIGrades += iGrades;
            if (activeBacklogs > 0)
                studentsWithBacklogs++;
            if (iGrades > 0)
                studentsWithIGrades++;
            if (rGrades > 0)
                studentsWithRGrades++;
            const studentAtt = attendanceMap.get(sIdStr) || [];
            const totalClasses = studentAtt.reduce((acc, curr) => acc + curr.total, 0);
            const totalAttended = studentAtt.reduce((acc, curr) => acc + curr.attended, 0);
            const attendancePct = totalClasses > 0 ? Number(((totalAttended / totalClasses) * 100).toFixed(1)) : null;
            studentAtt.forEach(att => {
                if (!attendanceBySem[att.semester]) {
                    attendanceBySem[att.semester] = { attended: 0, total: 0 };
                }
                attendanceBySem[att.semester].attended += att.attended;
                attendanceBySem[att.semester].total += att.total;
            });
            if (cgpa !== null) {
                totalCGPASum += cgpa;
                if (cgpa > highestCGPA)
                    highestCGPA = cgpa;
                if (cgpa < lowestCGPA)
                    lowestCGPA = cgpa;
                if (cgpa >= 9.0)
                    cgpaBins['9-10']++;
                else if (cgpa >= 8.0)
                    cgpaBins['8-9']++;
                else if (cgpa >= 7.0)
                    cgpaBins['7-8']++;
                else if (cgpa >= 6.0)
                    cgpaBins['6-7']++;
                else
                    cgpaBins['<6']++;
            }
            else {
                cgpaBins['<6']++;
            }
            if (attendancePct !== null) {
                totalAttendancePctSum += attendancePct;
            }
            if (cgpa !== null || attendancePct !== null) {
                studentWithStatsCount++;
                if (cgpa !== null && attendancePct !== null) {
                    cgpaVsAttendance.push({
                        rollNumber: student.rollNumber,
                        name: student.userId?.name || 'Student',
                        cgpa,
                        attendance: attendancePct,
                    });
                }
            }
            let isPlaced = false;
            let salaryPackage = 0;
            for (const comp of companies) {
                const applicant = comp.applicants?.find((a) => a.studentId.toString() === sIdStr);
                if (applicant && applicant.status === 'SELECTED') {
                    isPlaced = true;
                    salaryPackage = comp.packageAmount;
                    break;
                }
            }
            if (isPlaced)
                placedCount++;
            let overallProfileScore = student.overallScore;
            if (!overallProfileScore) {
                overallProfileScore = computeOverallScoreVal(sIdStr, student.rollNumber);
            }
            profileScoreSum += overallProfileScore;
            if (overallProfileScore >= 40) {
                placementReadyCount++;
            }
            if (attendancePct !== null) {
                if (attendancePct < 75)
                    attHigh++;
                else if (attendancePct < 85)
                    attMod++;
                else
                    attGood++;
            }
            else {
                attGood++;
            }
            if (cgpa !== null) {
                if (cgpa < 6.5)
                    cgpaHigh++;
                else if (cgpa < 7.5)
                    cgpaMod++;
                else
                    cgpaGood++;
            }
            else {
                cgpaGood++;
            }
            if (iGrades > 2)
                iHigh++;
            else if (iGrades >= 1)
                iMod++;
            else
                iGood++;
            if (rGrades > 1)
                rHigh++;
            else if (rGrades === 1)
                rMod++;
            else
                rGood++;
            const crtPerfs = studentAc.map(r => r.crtPerformance).filter(val => val !== undefined && val !== null);
            const avgCrtPerf = crtPerfs.length > 0 ? crtPerfs.reduce((a, b) => a + b, 0) / crtPerfs.length : 0;
            if (avgCrtPerf > 0) {
                if (avgCrtPerf < 50)
                    crtHigh++;
                else if (avgCrtPerf < 70)
                    crtMod++;
                else
                    crtGood++;
            }
            else {
                crtGood++;
            }
            const keys = Array.from({ length: 4 }, (_, index) => `${sIdStr}-${index + 1}`);
            keys.forEach(k => {
                const cert = certScoresMap.get(k);
                if (cert) {
                    certScoreSum += cert.score;
                    certScoreCount++;
                }
                const coding = codingScoresMap.get(k);
                if (coding) {
                    codingScoreSum += coding.score;
                    codingScoreCount++;
                }
                const proj = projScoresMap.get(k);
                if (proj) {
                    projectScoreSum += proj.score;
                    projectScoreCount++;
                }
                const lead = leadScoresMap.get(k);
                if (lead) {
                    leadershipScoreSum += lead.score;
                    leadershipScoreCount++;
                }
                const comm = commScoresMap.get(k);
                if (comm) {
                    commScoreSum += comm.score;
                    commScoreCount++;
                }
                const co = coScoresMap.get(k);
                if (co) {
                    coScoreSum += co.score;
                    coScoreCount++;
                }
                const extra = extraScoresMap.get(k);
                if (extra) {
                    extraScoreSum += extra.score;
                    extraScoreCount++;
                }
                const sports = fitScoresMap.get(k);
                if (sports) {
                    sportsScoreSum += sports.score;
                    sportsScoreCount++;
                }
            });
            // Dept comparisons stats calculation
            const certCount = certsCountMap.get(sIdStr) || 0;
            const projCount = projsCountMap.get(sIdStr) || 0;
            const researchCount = researchCountMap.get(sIdStr) || 0;
            const dept = student.department || 'Other';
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
                    overallScoreSum: 0,
                    projectsCountSum: 0,
                    certificationsCountSum: 0,
                    researchCountSum: 0,
                };
            }
            const dStat = deptStats[dept];
            dStat.studentCount++;
            dStat.overallScoreSum += overallProfileScore;
            dStat.projectsCountSum += projCount;
            dStat.certificationsCountSum += certCount;
            dStat.researchCountSum += researchCount;
            if (cgpa !== null) {
                dStat.cgpaSum += cgpa;
                dStat.cgpaCount++;
            }
            if (attendancePct !== null) {
                dStat.attendanceSum += attendancePct;
                dStat.attendanceCount++;
            }
            if (isPlaced) {
                dStat.placedCount++;
                dStat.totalSalary += salaryPackage;
            }
        }
        const departmentsComparison = Object.keys(deptStats).map(key => {
            const d = deptStats[key];
            return {
                department: d.name,
                studentsCount: d.studentCount,
                avgCGPA: d.cgpaCount > 0 ? Number((d.cgpaSum / d.cgpaCount).toFixed(2)) : 0,
                avgAttendance: d.attendanceCount > 0 ? Number((d.attendanceSum / d.attendanceCount).toFixed(1)) : 0,
                placedCount: d.placedCount,
                placementRatePct: d.studentCount > 0 ? Number(((d.placedCount / d.studentCount) * 100).toFixed(1)) : 0,
                avgSalaryLPA: d.placedCount > 0 ? Number((d.totalSalary / d.placedCount).toFixed(2)) : 0,
                avgProfileScore: d.studentCount > 0 ? Number((d.overallScoreSum / d.studentCount).toFixed(2)) : 0,
                avgProjects: d.studentCount > 0 ? Number((d.projectsCountSum / d.studentCount).toFixed(2)) : 0,
                avgCertifications: d.studentCount > 0 ? Number((d.certificationsCountSum / d.studentCount).toFixed(2)) : 0,
                avgResearch: d.studentCount > 0 ? Number((d.researchCountSum / d.studentCount).toFixed(2)) : 0,
            };
        });
        const totalStudents = students.length;
        const avgCGPA = studentWithStatsCount > 0 ? Number((totalCGPASum / studentWithStatsCount).toFixed(2)) : 0;
        const avgAttendance = studentWithStatsCount > 0 ? Number((totalAttendancePctSum / studentWithStatsCount).toFixed(1)) : 0;
        const avgProfileScore = totalStudents > 0 ? Number((profileScoreSum / totalStudents).toFixed(2)) : 0;
        const avgCertificationScore = certScoreCount > 0 ? Number((certScoreSum / certScoreCount).toFixed(2)) : 0;
        const avgCodingScore = codingScoreCount > 0 ? Number((codingScoreSum / codingScoreCount).toFixed(2)) : 0;
        const avgProjectScore = projectScoreCount > 0 ? Number((projectScoreSum / projectScoreCount).toFixed(2)) : 0;
        const avgLeadershipScore = leadershipScoreCount > 0 ? Number((leadershipScoreSum / leadershipScoreCount).toFixed(2)) : 0;
        const avgCommunicationScore = commScoreCount > 0 ? Number((commScoreSum / commScoreCount).toFixed(2)) : 0;
        const avgCoCurricularScore = coScoreCount > 0 ? Number((coScoreSum / coScoreCount).toFixed(2)) : 0;
        const avgExtraCurricularScore = extraScoreCount > 0 ? Number((extraScoreSum / extraScoreCount).toFixed(2)) : 0;
        const avgPhysicalFitnessScore = sportsScoreCount > 0 ? Number((sportsScoreSum / sportsScoreCount).toFixed(2)) : 0;
        const countStatusInArray = (arr, statusList) => {
            const filtered = arr.filter(item => studentIdsSet.has(item.studentId.toString()));
            return filtered.filter(item => statusList.includes(String(item.status).toUpperCase())).length;
        };
        const pendingApprovals = countStatusInArray(allAchievements, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allCertifications, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allProjects, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allCambridge, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allCoCurricular, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allExtraCurricular, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allSports, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allCoding, ['PENDING', 'UNDER_REVIEW']) +
            countStatusInArray(allLeadership, ['PENDING', 'UNDER_REVIEW']);
        const approvedAchievements = countStatusInArray(allAchievements, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allCertifications, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allProjects, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allCambridge, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allCoCurricular, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allExtraCurricular, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allSports, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allCoding, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allLeadership, ['APPROVED', 'VERIFIED']);
        const rejectedAchievements = countStatusInArray(allAchievements, ['REJECTED']) +
            countStatusInArray(allCertifications, ['REJECTED']) +
            countStatusInArray(allProjects, ['REJECTED']) +
            countStatusInArray(allCambridge, ['REJECTED']) +
            countStatusInArray(allCoCurricular, ['REJECTED']) +
            countStatusInArray(allExtraCurricular, ['REJECTED']) +
            countStatusInArray(allSports, ['REJECTED']) +
            countStatusInArray(allCoding, ['REJECTED']) +
            countStatusInArray(allLeadership, ['REJECTED']);
        const totalAchievements = pendingApprovals + approvedAchievements + rejectedAchievements;
        const totalExtraCurricular = countStatusInArray(allExtraCurricular, ['APPROVED', 'VERIFIED']);
        const totalCoCurricular = countStatusInArray(allCoCurricular, ['APPROVED', 'VERIFIED']);
        const totalSports = countStatusInArray(allSports, ['APPROVED', 'VERIFIED']);
        const totalNssNcc = extraCurricularList.filter(c => studentIdsSet.has(c.studentId.toString()) &&
            ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase()) &&
            String(c.activityName || c.description || '').match(/nss|ncc/i)).length;
        const totalManagerial = leadershipList.filter(c => studentIdsSet.has(c.studentId.toString()) &&
            ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase()) &&
            String(c.role || c.description || '').match(/coordinator|lead|president|secretary/i)).length;
        const starCodersList = new Set();
        codingScores.forEach(c => {
            if (studentIdsSet.has(c.studentId.toString()) && c.score >= 8) {
                starCodersList.add(c.studentId.toString());
            }
        });
        const totalStarCoders = starCodersList.size;
        const totalGreIelts = certificationsList.filter(c => studentIdsSet.has(c.studentId.toString()) &&
            ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase()) &&
            String(c.title || c.issuer || '').match(/gre|ielts|toefl|gate/i)).length;
        const certStudentIds = new Set();
        allCertifications.forEach(c => {
            if (studentIdsSet.has(c.studentId.toString()) && ['APPROVED', 'VERIFIED'].includes(String(c.status).toUpperCase())) {
                certStudentIds.add(c.studentId.toString());
            }
        });
        allAchievements.forEach(a => {
            if (studentIdsSet.has(a.studentId.toString()) && ['APPROVED', 'VERIFIED'].includes(String(a.status).toUpperCase()) && a.type === 'CERTIFICATION') {
                certStudentIds.add(a.studentId.toString());
            }
        });
        const totalCertificationParticipants = certStudentIds.size;
        const totalCertifications = countStatusInArray(allCertifications, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allAchievements.filter(a => a.type === 'CERTIFICATION'), ['APPROVED', 'VERIFIED']);
        const totalProjects = countStatusInArray(allProjects, ['APPROVED', 'VERIFIED']) +
            countStatusInArray(allAchievements.filter(a => a.type === 'PROJECT'), ['APPROVED', 'VERIFIED']);
        const crtPerfs = allAcademics.filter(r => studentIdsSet.has(r.studentId.toString())).map(r => r.crtPerformance).filter(val => val !== undefined && val !== null && val > 0);
        const avgCrtPerformance = crtPerfs.length > 0 ? Math.round(crtPerfs.reduce((a, b) => a + b, 0) / crtPerfs.length) : 0;
        const avgProjectScoreScaled = avgProjectScore > 0 ? (avgProjectScore / 15) * 100 : 0;
        const avgCertificationScoreScaled = avgCertificationScore > 0 ? (avgCertificationScore / 10) * 100 : 0;
        const avgCodingScoreScaled = avgCodingScore > 0 ? (avgCodingScore / 10) * 100 : 0;
        const grePct = totalStudents > 0 ? (totalGreIelts / totalStudents) * 100 : 0;
        const employabilityIndex = Math.round((avgCrtPerformance * 0.3) +
            (avgProjectScoreScaled * 0.25) +
            (avgCertificationScoreScaled * 0.2) +
            (avgCodingScoreScaled * 0.1) +
            (grePct * 0.15));
        const employabilityBreakdown = [
            { name: 'CRT Performance', value: Math.round(avgCrtPerformance * 0.3), color: '#3b82f6' },
            { name: 'Projects', value: Math.round(avgProjectScoreScaled * 0.25), color: '#10b981' },
            { name: 'Certifications', value: Math.round(avgCertificationScoreScaled * 0.2), color: '#f59e0b' },
            { name: 'Star Coder', value: Math.round(avgCodingScoreScaled * 0.1), color: '#8b5cf6' },
            { name: 'GRE / IELTS', value: Math.round(grePct * 0.15), color: '#ec4899' }
        ];
        let employabilityLabel = 'Poor';
        if (employabilityIndex >= 85)
            employabilityLabel = 'Excellent';
        else if (employabilityIndex >= 70)
            employabilityLabel = 'Good';
        else if (employabilityIndex >= 50)
            employabilityLabel = 'Average';
        const placementReadiness = totalStudents > 0 ? Math.round((placementReadyCount / totalStudents) * 100) : 0;
        const higherStudiesPct = totalStudents > 0 ? Math.round((totalGreIelts / totalStudents) * 100) : 0;
        const cgpaDistribution = [
            { name: '9-10', count: cgpaBins['9-10'] },
            { name: '8-9', count: cgpaBins['8-9'] },
            { name: '7-8', count: cgpaBins['7-8'] },
            { name: '6-7', count: cgpaBins['6-7'] },
            { name: '<6', count: cgpaBins['<6'] }
        ];
        // Real semester-by-semester metrics calculation directly from MongoDB
        const realHodSemMap = new Map();
        students.forEach((s) => {
            const sIdStr = s._id.toString();
            const studentAc = academicsMap.get(sIdStr) || [];
            const studentAtt = attendanceMap.get(sIdStr) || [];
            studentAc.forEach((ac) => {
                const sem = Number(ac.semester);
                if (sem >= 1 && sem <= 6) {
                    const sgpa = Number(ac.sgpa || 0);
                    const backlogs = Number(ac.activeBacklogs || 0);
                    if (!realHodSemMap.has(sem)) {
                        realHodSemMap.set(sem, {
                            sgpas: [],
                            backlogs: [],
                            iGrades: 0,
                            rGrades: 0,
                            crtPerfs: [],
                            attended: 0,
                            totalClasses: 0,
                            excellentCount: 0,
                            moderateCount: 0,
                            strugglingCount: 0,
                        });
                    }
                    const target = realHodSemMap.get(sem);
                    if (sgpa > 0) {
                        target.sgpas.push(sgpa);
                        if (sgpa >= 8.5)
                            target.excellentCount++;
                        else if (sgpa >= 5.0 && backlogs === 0)
                            target.moderateCount++;
                        else
                            target.strugglingCount++;
                    }
                    target.backlogs.push(backlogs);
                    target.iGrades += Number(ac.iGradeCount || 0);
                    target.rGrades += Number(ac.rGradeCount || 0);
                    if (ac.crtPerformance && ac.crtPerformance > 0) {
                        target.crtPerfs.push(Number(ac.crtPerformance));
                    }
                }
            });
            studentAtt.forEach((att) => {
                const sem = Number(att.semester);
                if (sem >= 1 && sem <= 6) {
                    if (!realHodSemMap.has(sem)) {
                        realHodSemMap.set(sem, {
                            sgpas: [],
                            backlogs: [],
                            iGrades: 0,
                            rGrades: 0,
                            crtPerfs: [],
                            attended: 0,
                            totalClasses: 0,
                            excellentCount: 0,
                            moderateCount: 0,
                            strugglingCount: 0,
                        });
                    }
                    const target = realHodSemMap.get(sem);
                    target.attended += Number(att.attended || 0);
                    target.totalClasses += Number(att.total || 0);
                }
            });
        });
        const scholarshipSemMap = new Map();
        for (let sem = 1; sem <= 6; sem++) {
            scholarshipSemMap.set(sem, { eligible: 0, lost: 0, total: 0 });
        }
        students.forEach((s) => {
            const history = s.scholarshipStatusHistory || [];
            history.forEach((h) => {
                const sem = Number(h.semester);
                if (sem >= 1 && sem <= 6 && scholarshipSemMap.has(sem)) {
                    const target = scholarshipSemMap.get(sem);
                    target.total++;
                    if (h.eligible)
                        target.eligible++;
                    else
                        target.lost++;
                }
            });
        });
        const attendanceTrend = Array.from(realHodSemMap.keys()).sort((a, b) => a - b).map((sem) => {
            const data = realHodSemMap.get(sem);
            const count = data.sgpas.length;
            const avgCgpa = count > 0 ? Number((data.sgpas.reduce((a, b) => a + b, 0) / count).toFixed(2)) : 0;
            const pct = data.totalClasses > 0 ? Number(((data.attended / data.totalClasses) * 100).toFixed(1)) : 0;
            const totalBacklogs = data.backlogs.reduce((a, b) => a + b, 0);
            const studentsWithBacklogs = data.backlogs.filter(b => b > 0).length;
            const totalStudentsInSem = data.backlogs.length || count || 1;
            const backlogPct = Number(((studentsWithBacklogs / totalStudentsInSem) * 100).toFixed(1));
            const crtAvg = data.crtPerfs.length > 0 ? Number((data.crtPerfs.reduce((a, b) => a + b, 0) / data.crtPerfs.length).toFixed(1)) : 0;
            const excellentPct = count > 0 ? Number(((data.excellentCount / count) * 100).toFixed(1)) : 0;
            const moderatePct = count > 0 ? Number(((data.moderateCount / count) * 100).toFixed(1)) : 0;
            const poorPct = count > 0 ? Number(((data.strugglingCount / count) * 100).toFixed(1)) : 0;
            const schData = scholarshipSemMap.get(sem) || { eligible: 0, lost: 0, total: 0 };
            const scholarshipEligibleCount = schData.eligible;
            const scholarshipLostCount = schData.lost;
            const scholarshipEligiblePct = schData.total > 0 ? Number(((schData.eligible / schData.total) * 100).toFixed(1)) : 0;
            const scholarshipLostPct = schData.total > 0 ? Number(((schData.lost / schData.total) * 100).toFixed(1)) : 0;
            return {
                sem: `Sem ${sem}`,
                label: `Sem ${sem}`,
                year: `Sem ${sem}`,
                pct,
                avgCgpa,
                avgAttendance: pct,
                avgProfileScore: avgProfileScore || 68,
                backlogs: totalBacklogs,
                totalBacklogs,
                studentsWithBacklogs,
                backlogPct,
                iGrades: data.iGrades,
                rGrades: data.rGrades,
                crtAvg,
                certifications: 0,
                excellentPct,
                moderatePct,
                poorPct,
                scholarshipEligiblePct,
                scholarshipLostPct,
                scholarshipEligibleCount,
                scholarshipLostCount,
            };
        });
        const yearMetricsMap = new Map();
        [1, 2, 3, 4].forEach((yr) => {
            yearMetricsMap.set(yr, {
                iGrades: 0,
                rGrades: 0,
                backlogs: 0,
                profileSum: 0,
                profileCount: 0,
                crtSum: 0,
                crtCount: 0,
                certifications: 0,
            });
        });
        const studentMap = new Map();
        students.forEach((s) => {
            studentMap.set(s._id.toString(), s);
        });
        allAcademics.forEach((ac) => {
            const sid = ac.studentId.toString();
            const s = studentMap.get(sid);
            if (s) {
                const yr = s.year;
                if (yr >= 1 && yr <= 4) {
                    const target = yearMetricsMap.get(yr);
                    target.iGrades += Number(ac.iGradeCount || 0);
                    target.rGrades += Number(ac.rGradeCount || 0);
                    target.backlogs += Number(ac.activeBacklogs || 0);
                    if (ac.crtPerformance && ac.crtPerformance > 0) {
                        target.crtSum += Number(ac.crtPerformance);
                        target.crtCount++;
                    }
                }
            }
        });
        students.forEach((s) => {
            const yr = Number(s.year);
            if (yr >= 1 && yr <= 4 && yearMetricsMap.has(yr)) {
                const target = yearMetricsMap.get(yr);
                let score = Number(s.overallScore || 0);
                if (!score) {
                    score = computeOverallScoreVal(s._id.toString(), s.rollNumber);
                }
                if (score > 0) {
                    target.profileSum += score;
                    target.profileCount++;
                }
            }
        });
        certificationsList.forEach((c) => {
            const sid = c.studentId.toString();
            const s = studentMap.get(sid);
            if (s) {
                const yr = s.year;
                if (yr >= 1 && yr <= 4) {
                    const target = yearMetricsMap.get(yr);
                    target.certifications++;
                }
            }
        });
        const byYearBreakdown = [1, 2, 3, 4].map((yr) => {
            const d = yearMetricsMap.get(yr);
            const label = `${yr}${yr === 1 ? 'st' : yr === 2 ? 'nd' : yr === 3 ? 'rd' : 'th'} Year`;
            const avgProfileScore = d.profileCount > 0 ? Number((d.profileSum / d.profileCount).toFixed(1)) : 0;
            const crtAvg = d.crtCount > 0 ? Number((d.crtSum / d.crtCount).toFixed(1)) : 0;
            return {
                label,
                year: yr,
                iGrades: d.iGrades,
                rGrades: d.rGrades,
                totalBacklogs: d.backlogs,
                avgProfileScore,
                crtAvg,
                certifications: d.certifications,
            };
        });
        const participationOverview = [
            { name: 'Co-Curricular', count: totalCoCurricular },
            { name: 'Extra-Curricular', count: totalExtraCurricular },
            { name: 'Sports', count: totalSports },
            { name: 'NSS / NCC', count: totalNssNcc },
            { name: 'Managerial', count: totalManagerial }
        ];
        const totalVer = approvedAchievements || 1;
        const activityPercentage = [
            { name: 'Co-Curricular', value: Number(((totalCoCurricular / totalVer) * 100).toFixed(1)), color: '#3b82f6' },
            { name: 'Extra-Curricular', value: Number(((totalExtraCurricular / totalVer) * 100).toFixed(1)), color: '#ec4899' },
            { name: 'Sports', value: Number(((totalSports / totalVer) * 100).toFixed(1)), color: '#10b981' },
            { name: 'NSS / NCC', value: Number(((totalNssNcc / totalVer) * 100).toFixed(1)), color: '#06b6d4' },
            { name: 'Managerial', value: Number(((totalManagerial / totalVer) * 100).toFixed(1)), color: '#f59e0b' },
            { name: 'Others', value: Number(((Math.max(0, approvedAchievements - (totalCoCurricular + totalExtraCurricular + totalSports)) / totalVer) * 100).toFixed(1)), color: '#8b5cf6' }
        ];
        const goodCgpaCount = students.filter(s => {
            const studentAc = academicsMap.get(s._id.toString()) || [];
            const sgpas = studentAc.map(r => r.sgpa).filter(Boolean);
            const cgpa = sgpas.length > 0 ? sgpas.reduce((a, b) => a + b, 0) / sgpas.length : 0;
            return cgpa >= 7.0 && cgpa < 8.0;
        }).length;
        const avgCgpaCount = students.filter(s => {
            const studentAc = academicsMap.get(s._id.toString()) || [];
            const sgpas = studentAc.map(r => r.sgpa).filter(Boolean);
            const cgpa = sgpas.length > 0 ? sgpas.reduce((a, b) => a + b, 0) / sgpas.length : 0;
            return cgpa >= 6.0 && cgpa < 7.0;
        }).length;
        const poorCgpaCount = students.filter(s => {
            const studentAc = academicsMap.get(s._id.toString()) || [];
            const sgpas = studentAc.map(r => r.sgpa).filter(Boolean);
            const cgpa = sgpas.length > 0 ? sgpas.reduce((a, b) => a + b, 0) / sgpas.length : 0;
            return cgpa > 0 && cgpa < 6.0;
        }).length;
        const totalMix = (totalIGrades + totalRGrades + goodCgpaCount + avgCgpaCount + poorCgpaCount) || 1;
        const academicPerformanceMix = [
            { name: 'I Grades', value: Number(((totalIGrades / totalMix) * 100).toFixed(1)), color: '#3b82f6' },
            { name: 'R Grades', value: Number(((totalRGrades / totalMix) * 100).toFixed(1)), color: '#ef4444' },
            { name: 'Good (7-8)', value: Number(((goodCgpaCount / totalMix) * 100).toFixed(1)), color: '#f59e0b' },
            { name: 'Average (6-7)', value: Number(((avgCgpaCount / totalMix) * 100).toFixed(1)), color: '#10b981' },
            { name: 'Needs Improvement (<6)', value: Number(((poorCgpaCount / totalMix) * 100).toFixed(1)), color: '#8b5cf6' }
        ];
        const crtBins = { '90-100': 0, '80-90': 0, '70-80': 0, '60-70': 0, '<60': 0 };
        students.forEach(s => {
            const sIdStr = s._id.toString();
            const studentAc = academicsMap.get(sIdStr) || [];
            const crtPerfs = studentAc
                .map((r) => r.crtPerformance)
                .filter((val) => val !== undefined && val !== null && Number(val) > 0);
            if (crtPerfs.length > 0) {
                const avgCrt = crtPerfs.reduce((a, b) => a + b, 0) / crtPerfs.length;
                if (avgCrt >= 90)
                    crtBins['90-100']++;
                else if (avgCrt >= 80)
                    crtBins['80-90']++;
                else if (avgCrt >= 70)
                    crtBins['70-80']++;
                else if (avgCrt >= 60)
                    crtBins['60-70']++;
                else
                    crtBins['<60']++;
            }
        });
        const rawSections = Array.from(new Set(students.map(s => s.section).filter(Boolean)));
        const availableSections = rawSections.sort((a, b) => {
            const numA = parseInt(a, 10);
            const numB = parseInt(b, 10);
            if (!isNaN(numA) && !isNaN(numB))
                return numA - numB;
            return a.localeCompare(b);
        });
        const crtPerformanceDistribution = [
            { range: '90-100', count: crtBins['90-100'] },
            { range: '80-90', count: crtBins['80-90'] },
            { range: '70-80', count: crtBins['70-80'] },
            { range: '60-70', count: crtBins['60-70'] },
            { range: '<60', count: crtBins['<60'] }
        ];
        const riskAnalysis = {
            attendance: {
                highCount: attHigh,
                highPct: totalStudents > 0 ? Number(((attHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: attMod,
                modPct: totalStudents > 0 ? Number(((attMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: attGood,
                goodPct: totalStudents > 0 ? Number(((attGood / totalStudents) * 100).toFixed(1)) : 0,
            },
            cgpa: {
                highCount: cgpaHigh,
                highPct: totalStudents > 0 ? Number(((cgpaHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: cgpaMod,
                modPct: totalStudents > 0 ? Number(((cgpaMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: cgpaGood,
                goodPct: totalStudents > 0 ? Number(((cgpaGood / totalStudents) * 100).toFixed(1)) : 0,
            },
            igrades: {
                highCount: iHigh,
                highPct: totalStudents > 0 ? Number(((iHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: iMod,
                modPct: totalStudents > 0 ? Number(((iMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: iGood,
                goodPct: totalStudents > 0 ? Number(((iGood / totalStudents) * 100).toFixed(1)) : 0,
            },
            rgrades: {
                highCount: rHigh,
                highPct: totalStudents > 0 ? Number(((rHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: rMod,
                modPct: totalStudents > 0 ? Number(((rMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: rGood,
                goodPct: totalStudents > 0 ? Number(((rGood / totalStudents) * 100).toFixed(1)) : 0,
            },
            crt: {
                highCount: crtHigh,
                highPct: totalStudents > 0 ? Number(((crtHigh / totalStudents) * 100).toFixed(1)) : 0,
                modCount: crtMod,
                modPct: totalStudents > 0 ? Number(((crtMod / totalStudents) * 100).toFixed(1)) : 0,
                goodCount: crtGood,
                goodPct: totalStudents > 0 ? Number(((crtGood / totalStudents) * 100).toFixed(1)) : 0,
            },
        };
        const studentDistribution = {
            '1': studentCountByYear[1] || 0,
            '2': studentCountByYear[2] || 0,
            '3': studentCountByYear[3] || 0,
            '4': studentCountByYear[4] || 0
        };
        let scholarshipRecipientsCount = 0;
        let scholarshipEligibleCount = 0;
        let scholarshipLostCount = 0;
        const lostInLastUpdatedSemByYear = { year2: 0, year3: 0, year4: 0 };
        const lostStudentsList = [];
        students.forEach((s) => {
            const initialConcession = Number(s.initialConcession || 0);
            if (initialConcession > 0) {
                scholarshipRecipientsCount++;
                if (s.scholarshipEligible !== false) {
                    scholarshipEligibleCount++;
                }
                else {
                    scholarshipLostCount++;
                }
                const history = s.scholarshipStatusHistory || [];
                if (history.length > 0) {
                    const lastEntry = history[history.length - 1];
                    if (lastEntry && !lastEntry.eligible) {
                        const yr = Number(s.year);
                        if (yr === 2)
                            lostInLastUpdatedSemByYear.year2++;
                        else if (yr === 3)
                            lostInLastUpdatedSemByYear.year3++;
                        else if (yr === 4)
                            lostInLastUpdatedSemByYear.year4++;
                        const uName = s.userId?.name || 'Unknown';
                        lostStudentsList.push({
                            id: s._id,
                            rollNumber: s.rollNumber,
                            name: uName,
                            branch: s.branch,
                            department: s.department,
                            year: s.year,
                            section: s.section,
                            lastSemester: lastEntry.semester,
                            sgpa: lastEntry.sgpa,
                            activeBacklogs: lastEntry.activeBacklogs,
                            initialConcession: s.initialConcession,
                            currentConcession: s.concessionPercentage,
                            reason: lastEntry.reason,
                        });
                    }
                }
            }
        });
        const scholarshipSummary = {
            totalRecipients: scholarshipRecipientsCount,
            currentlyEligibleCount: scholarshipEligibleCount,
            currentlyLostCount: scholarshipLostCount,
            eligiblePct: scholarshipRecipientsCount > 0 ? Number(((scholarshipEligibleCount / scholarshipRecipientsCount) * 100).toFixed(1)) : 0,
            lostPct: scholarshipRecipientsCount > 0 ? Number(((scholarshipLostCount / scholarshipRecipientsCount) * 100).toFixed(1)) : 0,
            lostInLastUpdatedSemByYear,
            lostStudentsList,
        };
        const overviewResult = {
            summary: {
                totalStudents,
                avgCGPA,
                overallCGPA: avgCGPA,
                scholarshipSummary,
                highestCGPA: Number(highestCGPA.toFixed(2)),
                lowestCGPA: studentWithStatsCount > 0 ? Number(lowestCGPA.toFixed(2)) : 0,
                overallAttendance: avgAttendance,
                avgProfileScore,
                placementRatePct: totalStudents > 0 ? Number(((placedCount / totalStudents) * 100).toFixed(1)) : 0,
                totalAchievements,
                totalCompaniesVisiting: companies.length,
                totalBacklogs: totalBacklogsCount,
                studentsWithBacklogs,
                studentsWithIGrades,
                studentsWithRGrades,
                iGradeStudentsCount: studentsWithIGrades,
                rGradeStudentsCount: studentsWithRGrades,
                totalRGrades,
                totalIGrades,
                totalExtraCurricular,
                totalCoCurricular,
                totalSports,
                totalNssNcc,
                totalManagerial,
                totalStarCoders,
                totalGreIelts,
                totalCertifications,
                totalCertificationParticipants,
                totalCertificationsParticipants: totalCertificationParticipants,
                totalProjects,
                avgCrtPerformance,
                employabilityIndex,
                employabilityLabel,
                placementReadiness,
                placementReadyCount,
                higherStudiesPct,
                totalFaculty,
                totalHODs,
                pendingApprovals,
                approvedAchievements,
                rejectedAchievements
            },
            charts: {
                studentCountByYear: studentDistribution,
                cgpaDistribution,
                attendanceTrend,
                byYearBreakdown,
                employabilityBreakdown,
                participationOverview,
                activityPercentage,
                academicPerformanceMix,
                crtPerformanceDistribution
            },
            departmentsComparison,
            departmentComparison: departmentsComparison,
            studentDistribution,
            cgpaDistribution,
            attendanceTrend,
            byYearBreakdown,
            employabilityBreakdown,
            participationOverview,
            activityPercentage,
            academicPerformanceMix,
            crtPerformanceDistribution,
            riskAnalysis,
            quickInsights: computeQuickInsights(students, academicsMap, attendanceMap, allProjects, allCertifications, allCoding, codingScoresMap),
            availableSections,
            lastUpdated: new Date()
        };
        await cacheSet(cacheKey, overviewResult, TTL_5MIN); // 5-min cache for overview
        res.status(200).json(overviewResult);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getInstitutionDashboard = getInstitutionDashboard;
// Helper for drilldown metric ranges
const getMetricRanges = (metric) => {
    switch (metric) {
        case 'year':
            return ['1st Year', '2nd Year', '3rd Year', '4th Year'];
        case 'placementReady':
            return ['100% Ready', '90-99%', '80-89%', '70-79%', 'Below 70%'];
        case 'cgpa':
            return ['9-10', '8-9', '7-8', '6-7', 'Below 6'];
        case 'attendance':
            return ['95-100%', '90-95%', '85-90%', '75-85%', 'Below 75%'];
        case 'backlogs':
            return ['No Backlogs', '1 Backlog', '2 Backlogs', '3+ Backlogs'];
        case 'certifications':
            return ['Uploaded (At Least 1)', '5+ Certifications', '3-4 Certifications', '1-2 Certifications', 'Not Uploaded (0 Certifications)'];
        case 'internships':
            return ['Uploaded (At Least 1)', 'Paid', 'Unpaid', 'Virtual', 'Onsite', 'Not Uploaded (0 Internships)'];
        case 'projects':
            return ['Uploaded (At Least 1)', 'Major Projects', 'Minor Projects', 'Research / Industry', 'Not Uploaded (0 Projects)'];
        case 'coding':
            return ['Uploaded (At Least 1)', 'LeetCode', 'CodeChef', 'HackerRank', 'GitHub', 'Not Uploaded (0 Profiles)'];
        case 'placementDashboard':
            return ['Eligible Students', 'Placed Students', 'Multiple Offers'];
        case 'risk':
            return ['Low Attendance', 'High Backlogs', 'Low Academic Performance', 'No Certifications', 'No Projects'];
        case 'higherStudies':
            return ['GRE', 'IELTS', 'TOEFL', 'GATE', 'None'];
        case 'extracurricular':
        case 'cocurricular':
        case 'sports':
            return [
                'Uploaded (At Least 1 Submission)',
                'National / International',
                'State / Zonal / District',
                'Inter-University',
                'Institute / Campus Level',
                'Department / Event Level',
                'Other Submissions',
                'Not Uploaded (0 Submissions)'
            ];
        case 'managerial':
            return [
                'Uploaded (At Least 1 Submission)',
                'Club Lead / President',
                'Event Coordinator',
                'Core Member',
                'Participant',
                'Not Uploaded (0 Submissions)'
            ];
        case 'nss':
            return [
                'Uploaded (At Least 1 Submission)',
                'NSS Volunteer',
                'NCC Cadet',
                'Special Camp',
                'Blood Donation',
                'Not Uploaded (0 Submissions)'
            ];
        case 'crt':
            return ['90-100%', '75-89%', '50-74%', 'Below 50%', 'No CRT Data'];
        default:
            return [];
    }
};
// @desc    Get interactive drilldown data for institutional admin (Power BI style)
// @route   GET /api/analytics/institution/drilldown
// @access  Private (Admin)
const getInstitutionDrilldown = async (req, res) => {
    try {
        const { metric, range, department, year, section } = req.query;
        if (!metric) {
            res.status(400).json({ message: 'Metric parameter is required.' });
            return;
        }
        // ── Cache check ─────────────────────────────────────────────────────────
        const drillCacheKey = `inst:drilldown:${metric || ''}:${range || ''}:${department || ''}:${year || ''}:${section || ''}`;
        const drillCached = await cacheGet(drillCacheKey);
        if (drillCached) {
            res.status(200).json(drillCached);
            return;
        }
        // ────────────────────────────────────────────────────────────────────────
        const metricStr = String(metric);
        // Initial student filter (optimized by applying query filters at DB level)
        const studentFilter = {
            ...buildDeptQuery(department ? String(department) : undefined)
        };
        if (year)
            studentFilter.year = Number(year);
        if (section && typeof section === 'string' && section !== 'ALL' && section.trim() !== '') {
            const sections = section.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
            if (sections.length === 1)
                studentFilter.section = sections[0];
            else if (sections.length > 1)
                studentFilter.section = { $in: sections };
        }
        const students = await Student_1.default.find(studentFilter).populate('userId', 'name email').lean();
        const studentIds = students.map(s => s._id);
        // Fetch related collections for student subset
        const [academics, attendance, profiles, achievements, certifications, projects, companies, extraCurriculars, coCurriculars, sportsActivities, leadershipActivities, codingScores] = await Promise.all([
            Academic_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Attendance_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Profile_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Achievement_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Certification_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Project_1.default.find({ studentId: { $in: studentIds } }).lean(),
            Company_1.default.find({}).lean(),
            ExtraCurricularActivity_1.default.find({ studentId: { $in: studentIds } }).lean(),
            CoCurricularActivity_1.default.find({ studentId: { $in: studentIds } }).lean(),
            PhysicalFitnessActivity_1.default.find({ studentId: { $in: studentIds } }).lean(),
            LeadershipActivity_1.default.find({ studentId: { $in: studentIds } }).lean(),
            CodingChallengeScore_1.default.find({ studentId: { $in: studentIds } }).lean(),
        ]);
        const starCodersSet = new Set();
        codingScores.forEach((c) => {
            if ((c.score || 0) >= 8) {
                starCodersSet.add(c.studentId.toString());
            }
        });
        // Build index maps
        const academicsMap = new Map();
        academics.forEach(ac => {
            const sid = ac.studentId.toString();
            if (!academicsMap.has(sid))
                academicsMap.set(sid, []);
            academicsMap.get(sid).push(ac);
        });
        const attendanceMap = new Map();
        attendance.forEach(att => {
            const sid = att.studentId.toString();
            if (!attendanceMap.has(sid))
                attendanceMap.set(sid, []);
            attendanceMap.get(sid).push(att);
        });
        const profilesMap = new Map();
        profiles.forEach(p => profilesMap.set(p.studentId.toString(), p));
        const achievementsMap = new Map();
        achievements.forEach(ach => {
            const sid = ach.studentId.toString();
            if (!achievementsMap.has(sid))
                achievementsMap.set(sid, []);
            achievementsMap.get(sid).push(ach);
        });
        const extraCurricularsMap = new Map();
        extraCurriculars.forEach(e => {
            const sid = e.studentId.toString();
            if (!extraCurricularsMap.has(sid))
                extraCurricularsMap.set(sid, []);
            extraCurricularsMap.get(sid).push(e);
        });
        const coCurricularsMap = new Map();
        coCurriculars.forEach(c => {
            const sid = c.studentId.toString();
            if (!coCurricularsMap.has(sid))
                coCurricularsMap.set(sid, []);
            coCurricularsMap.get(sid).push(c);
        });
        const sportsMap = new Map();
        sportsActivities.forEach(s => {
            const sid = s.studentId.toString();
            if (!sportsMap.has(sid))
                sportsMap.set(sid, []);
            sportsMap.get(sid).push(s);
        });
        const leadershipMap = new Map();
        leadershipActivities.forEach(l => {
            const sid = l.studentId.toString();
            if (!leadershipMap.has(sid))
                leadershipMap.set(sid, []);
            leadershipMap.get(sid).push(l);
        });
        const certificationsMap = new Map();
        certifications.forEach(c => {
            const sid = c.studentId.toString();
            if (!certificationsMap.has(sid))
                certificationsMap.set(sid, []);
            certificationsMap.get(sid).push(c);
        });
        const projectsMap = new Map();
        projects.forEach(p => {
            const sid = p.studentId.toString();
            if (!projectsMap.has(sid))
                projectsMap.set(sid, []);
            projectsMap.get(sid).push(p);
        });
        const getStudentMetricValue = (student) => {
            const sIdStr = student._id.toString();
            // CGPA
            const studentAc = academicsMap.get(sIdStr) || [];
            const sgpas = studentAc.map(r => r.sgpa).filter(val => val !== undefined && val !== null && Number(val) > 0);
            const cgpa = sgpas.length > 0 ? Number((sgpas.reduce((a, b) => a + b, 0) / sgpas.length).toFixed(2)) : 0;
            // Attendance (Current Semester / Current Academic Year)
            const studentAtt = attendanceMap.get(sIdStr) || [];
            const currentYearSems = [Number(student.year || 0) * 2 - 1, Number(student.year || 0) * 2];
            const currentYearAtt = studentAtt.filter((a) => currentYearSems.includes(Number(a.semester)));
            const attSource = currentYearAtt.length > 0 ? currentYearAtt : studentAtt;
            const totalClasses = attSource.reduce((acc, curr) => acc + (curr.total || 0), 0);
            const totalAttended = attSource.reduce((acc, curr) => acc + (curr.attended || 0), 0);
            const attendancePct = totalClasses > 0 ? Number(((totalAttended / totalClasses) * 100).toFixed(1)) : 0;
            // Backlogs
            const activeBacklogs = studentAc.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
            // Certifications
            const approvedCerts = (certificationsMap.get(sIdStr) || []).filter(c => ['APPROVED', 'VERIFIED'].includes(c.status)).length;
            const approvedAchCerts = (achievementsMap.get(sIdStr) || []).filter(a => a.type === 'CERTIFICATION' && ['APPROVED', 'VERIFIED'].includes(a.status)).length;
            const certificationsCount = approvedCerts + approvedAchCerts;
            // Projects
            const approvedProjs = (projectsMap.get(sIdStr) || []).filter(p => ['APPROVED', 'VERIFIED'].includes(p.status)).length;
            const approvedAchProjs = (achievementsMap.get(sIdStr) || []).filter(a => a.type === 'PROJECT' && ['APPROVED', 'VERIFIED'].includes(a.status)).length;
            const projectsCount = approvedProjs + approvedAchProjs;
            // Internships
            const studentAch = achievementsMap.get(sIdStr) || [];
            const internships = studentAch.filter(a => a.type === 'INTERNSHIP' && ['APPROVED', 'VERIFIED'].includes(a.status));
            const internshipCount = internships.length;
            let internshipType = 'None';
            if (internshipCount > 0) {
                const text = `${internships[0].title} ${internships[0].description}`.toLowerCase();
                if (text.includes('paid'))
                    internshipType = 'Paid';
                else if (text.includes('unpaid'))
                    internshipType = 'Unpaid';
                else if (text.includes('virtual') || text.includes('remote'))
                    internshipType = 'Virtual';
                else if (text.includes('onsite') || text.includes('office') || text.includes('in-office'))
                    internshipType = 'Onsite';
                else
                    internshipType = 'Unpaid';
            }
            // Projects Types
            let projectType = 'None';
            if (projectsCount > 0) {
                const mainProjs = (projectsMap.get(sIdStr) || []).filter(p => ['APPROVED', 'VERIFIED'].includes(p.status));
                if (mainProjs.length > 0) {
                    const text = `${mainProjs[0].title} ${mainProjs[0].description}`.toLowerCase();
                    if (text.includes('minor'))
                        projectType = 'Minor';
                    else if (text.includes('major'))
                        projectType = 'Major';
                    else if (text.includes('research'))
                        projectType = 'Research';
                    else if (text.includes('industry'))
                        projectType = 'Industry';
                    else
                        projectType = 'Major';
                }
                else {
                    const achProjs = studentAch.filter(a => a.type === 'PROJECT' && ['APPROVED', 'VERIFIED'].includes(a.status));
                    if (achProjs.length > 0) {
                        const text = `${achProjs[0].title} ${achProjs[0].description}`.toLowerCase();
                        if (text.includes('minor'))
                            projectType = 'Minor';
                        else if (text.includes('major'))
                            projectType = 'Major';
                        else if (text.includes('research'))
                            projectType = 'Research';
                        else if (text.includes('industry'))
                            projectType = 'Industry';
                        else
                            projectType = 'Major';
                    }
                }
            }
            // Coding Platforms
            const profile = profilesMap.get(sIdStr);
            const codingPlatformsList = [];
            if (profile?.profiles?.leetcode)
                codingPlatformsList.push('LeetCode');
            if (profile?.profiles?.codechef)
                codingPlatformsList.push('CodeChef');
            if (profile?.profiles?.hackerrank)
                codingPlatformsList.push('HackerRank');
            if (profile?.profiles?.github)
                codingPlatformsList.push('GitHub');
            // Placement status & eligibility
            let isPlaced = false;
            let placedCompany = '';
            let salaryPackage = 0;
            let selectedOffers = 0;
            for (const comp of companies) {
                const applicant = comp.applicants?.find((a) => a.studentId.toString() === sIdStr);
                if (applicant && applicant.status === 'SELECTED') {
                    isPlaced = true;
                    salaryPackage = comp.packageAmount;
                    placedCompany = comp.name;
                    selectedOffers++;
                }
            }
            const isEligible = (student.overallScore || 0) >= 40;
            // CRT Performance & Attendance from academic records
            const crtPerfValues = studentAc.map(r => r.crtPerformance).filter((val) => val !== undefined && val !== null && Number(val) > 0);
            const crtAvgPerformance = crtPerfValues.length > 0 ? Number((crtPerfValues.reduce((a, b) => a + b, 0) / crtPerfValues.length).toFixed(1)) : 0;
            const crtAttValues = studentAc.map(r => r.crtAttendance).filter((val) => val !== undefined && val !== null && Number(val) > 0);
            const crtAvgAttendance = crtAttValues.length > 0 ? Number((crtAttValues.reduce((a, b) => a + b, 0) / crtAttValues.length).toFixed(1)) : 0;
            return {
                value: {
                    cgpa,
                    attendancePct,
                    activeBacklogs,
                    certificationsCount,
                    projectsCount,
                    internshipCount,
                    internshipType,
                    projectType,
                    codingPlatformsList,
                    isPlaced,
                    placedCompany,
                    salaryPackage,
                    selectedOffers,
                    isEligible,
                    overallScore: student.overallScore || 0,
                    crtAvgPerformance,
                    crtAvgAttendance
                }
            };
        };
        const studentMatchesRange = (student, targetRange) => {
            const { value } = getStudentMetricValue(student);
            if (metricStr === 'year') {
                if (targetRange === '1st Year')
                    return Number(student.year) === 1;
                if (targetRange === '2nd Year')
                    return Number(student.year) === 2;
                if (targetRange === '3rd Year')
                    return Number(student.year) === 3;
                if (targetRange === '4th Year')
                    return Number(student.year) === 4;
            }
            if (metricStr === 'placementReady') {
                const score = value.overallScore;
                if (targetRange === '100% Ready')
                    return score === 100;
                if (targetRange === '90-99%')
                    return score >= 90 && score < 100;
                if (targetRange === '80-89%')
                    return score >= 80 && score < 90;
                if (targetRange === '70-79%')
                    return score >= 70 && score < 80;
                if (targetRange === 'Below 70%')
                    return score < 70;
            }
            if (metricStr === 'cgpa') {
                const gpa = value.cgpa;
                if (targetRange === '9-10')
                    return gpa >= 9.0;
                if (targetRange === '8-9')
                    return gpa >= 8.0 && gpa < 9.0;
                if (targetRange === '7-8')
                    return gpa >= 7.0 && gpa < 8.0;
                if (targetRange === '6-7')
                    return gpa >= 6.0 && gpa < 7.0;
                if (targetRange === 'Below 6')
                    return gpa < 6.0;
            }
            if (metricStr === 'attendance') {
                const att = value.attendancePct;
                if (!targetRange || targetRange === '' || targetRange === 'ALL' || targetRange === 'All Students')
                    return true;
                // Check dynamic "Below X%" or "< X%" or numeric below (e.g. "Below 65%" or "< 65" or "Below 65")
                const belowMatch = String(targetRange).match(/(?:below|<)\s*(\d+(?:\.\d+)?)/i);
                if (belowMatch) {
                    const maxVal = parseFloat(belowMatch[1]);
                    return att < maxVal;
                }
                // Check dynamic range "A-B%" or "A-B" (e.g. "80-90%" or "80-90")
                const rangeMatch = String(targetRange).match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
                if (rangeMatch) {
                    const minVal = parseFloat(rangeMatch[1]);
                    const maxVal = parseFloat(rangeMatch[2]);
                    return att >= minVal && att <= maxVal;
                }
                if (targetRange === '95-100%')
                    return att >= 95;
                if (targetRange === '90-95%')
                    return att >= 90 && att < 95;
                if (targetRange === '85-90%')
                    return att >= 85 && att < 90;
                if (targetRange === '75-85%')
                    return att >= 75 && att < 85;
                if (targetRange === '<75%' || targetRange === 'Below 75%')
                    return att < 75;
                return true;
            }
            if (metricStr === 'backlogs') {
                const backlogs = value.activeBacklogs;
                if (targetRange === 'No Backlogs' || targetRange === '0 Backlogs')
                    return backlogs === 0;
                if (targetRange === '1 Backlog')
                    return backlogs === 1;
                if (targetRange === '2 Backlogs' || targetRange === '2 Backlog')
                    return backlogs === 2;
                if (targetRange === '3+ Backlogs' || targetRange === '3+ Critical' || targetRange === '3+')
                    return backlogs >= 3;
            }
            if (metricStr === 'certifications') {
                const sId = student._id.toString();
                const dedicatedCerts = (certificationsMap.get(sId) || []).filter((c) => ['APPROVED', 'VERIFIED'].includes(String(c.status || '').toUpperCase()));
                const achCerts = (achievementsMap.get(sId) || []).filter((a) => ['APPROVED', 'VERIFIED'].includes(String(a.status || '').toUpperCase()) && String(a.type || '').toUpperCase() === 'CERTIFICATION');
                const totalCertsCount = dedicatedCerts.length + achCerts.length;
                if (targetRange.includes('Not Uploaded') || targetRange === '0' || targetRange.includes('0 Certifications'))
                    return totalCertsCount === 0;
                if (!targetRange || targetRange === '' || targetRange === 'ALL' || targetRange.includes('Uploaded'))
                    return totalCertsCount > 0;
                if (targetRange.startsWith('5+'))
                    return totalCertsCount >= 5;
                if (targetRange.startsWith('3-4'))
                    return totalCertsCount >= 3 && totalCertsCount <= 4;
                if (targetRange.startsWith('1-2'))
                    return totalCertsCount >= 1 && totalCertsCount <= 2;
                return totalCertsCount > 0;
            }
            if (metricStr === 'internships') {
                const sId = student._id.toString();
                const internships = (achievementsMap.get(sId) || []).filter((a) => ['APPROVED', 'VERIFIED'].includes(String(a.status || '').toUpperCase()) && String(a.type || '').toUpperCase() === 'INTERNSHIP');
                if (targetRange.includes('Not Uploaded') || targetRange === 'None' || targetRange.includes('0 Internships'))
                    return internships.length === 0;
                if (!targetRange || targetRange === '' || targetRange === 'ALL' || targetRange.includes('Uploaded'))
                    return internships.length > 0;
                if (internships.length === 0)
                    return false;
                const text = `${internships[0].title || ''} ${internships[0].description || ''}`.toLowerCase();
                if (targetRange === 'Paid')
                    return text.includes('paid');
                if (targetRange === 'Unpaid')
                    return text.includes('unpaid') || !text.includes('paid');
                if (targetRange === 'Virtual')
                    return text.includes('virtual') || text.includes('remote');
                if (targetRange === 'Onsite')
                    return text.includes('onsite') || text.includes('office');
                return internships.length > 0;
            }
            if (metricStr === 'projects') {
                const sId = student._id.toString();
                const dedicatedProjs = (projectsMap.get(sId) || []).filter((p) => ['APPROVED', 'VERIFIED'].includes(String(p.status || '').toUpperCase()));
                const achProjs = (achievementsMap.get(sId) || []).filter((a) => ['APPROVED', 'VERIFIED'].includes(String(a.status || '').toUpperCase()) && String(a.type || '').toUpperCase() === 'PROJECT');
                const totalProjsCount = dedicatedProjs.length + achProjs.length;
                if (targetRange.includes('Not Uploaded') || targetRange === 'None' || targetRange.includes('0 Projects'))
                    return totalProjsCount === 0;
                if (!targetRange || targetRange === '' || targetRange === 'ALL' || targetRange.includes('Uploaded'))
                    return totalProjsCount > 0;
                if (totalProjsCount === 0)
                    return false;
                const allProjsText = [...dedicatedProjs, ...achProjs].map(p => `${p.title || p.projectTitle || ''} ${p.description || p.projectDescription || ''} ${p.projectLevel || p.studentSelectedLevel || ''}`).join(' ').toLowerCase();
                if (targetRange.includes('Major'))
                    return allProjsText.includes('major');
                if (targetRange.includes('Minor'))
                    return allProjsText.includes('minor');
                if (targetRange.includes('Research'))
                    return allProjsText.includes('research') || allProjsText.includes('industry');
                return totalProjsCount > 0;
            }
            if (metricStr === 'coding') {
                const sId = student._id.toString();
                const profile = profilesMap.get(sId);
                const codingPlatformsList = [];
                if (profile?.profiles?.leetcode)
                    codingPlatformsList.push('LeetCode');
                if (profile?.profiles?.codechef)
                    codingPlatformsList.push('CodeChef');
                if (profile?.profiles?.hackerrank)
                    codingPlatformsList.push('HackerRank');
                if (profile?.profiles?.github)
                    codingPlatformsList.push('GitHub');
                const isStarCoder = starCodersSet.has(sId);
                if (targetRange === 'Star Coders')
                    return isStarCoder;
                if (targetRange.includes('Not Uploaded') || targetRange === 'None' || targetRange.includes('0 Profiles'))
                    return !isStarCoder && codingPlatformsList.length === 0;
                if (!targetRange || targetRange === '' || targetRange === 'ALL' || targetRange.includes('Uploaded'))
                    return isStarCoder || codingPlatformsList.length > 0;
                return codingPlatformsList.includes(targetRange);
            }
            if (metricStr === 'placementDashboard') {
                if (targetRange === 'Eligible Students')
                    return value.isEligible;
                if (targetRange === 'Placed Students')
                    return value.isPlaced;
                if (targetRange === 'Multiple Offers')
                    return value.selectedOffers > 1;
            }
            if (metricStr === 'risk') {
                if (targetRange === 'Low Attendance')
                    return value.attendancePct < 75;
                if (targetRange === 'High Backlogs')
                    return value.activeBacklogs >= 3;
                if (targetRange === 'Low Academic Performance')
                    return value.cgpa < 6.5;
                if (targetRange === 'No Certifications')
                    return value.certificationsCount === 0;
                if (targetRange === 'No Projects')
                    return value.projectsCount === 0;
            }
            if (metricStr === 'higherStudies') {
                const sId = student._id.toString();
                const approvedCerts = (certificationsMap.get(sId) || []).filter((c) => ['APPROVED', 'VERIFIED'].includes(String(c.status || '').toUpperCase()));
                const matched = approvedCerts.some(c => String(c.title || c.issuer || c.certificateName || '').match(new RegExp(targetRange || 'gre|ielts|toefl|gate', 'i')));
                if (targetRange === 'None') {
                    return !approvedCerts.some(c => String(c.title || c.issuer || c.certificateName || '').match(/gre|ielts|toefl|gate/i));
                }
                return matched;
            }
            if (metricStr === 'crt') {
                const crtPerf = value.crtAvgPerformance;
                if (targetRange === '90-100%')
                    return crtPerf >= 90;
                if (targetRange === '75-89%')
                    return crtPerf >= 75 && crtPerf < 90;
                if (targetRange === '50-74%')
                    return crtPerf >= 50 && crtPerf < 75;
                if (targetRange === 'Below 50%')
                    return crtPerf > 0 && crtPerf < 50;
                if (targetRange === 'No CRT Data')
                    return crtPerf === 0;
                return crtPerf > 0;
            }
            if (['extracurricular', 'cocurricular', 'sports', 'managerial', 'nss'].includes(metricStr)) {
                const sId = student._id.toString();
                const studentAch = achievementsMap.get(sId) || [];
                let dedicatedItems = [];
                if (metricStr === 'extracurricular')
                    dedicatedItems = extraCurricularsMap.get(sId) || [];
                else if (metricStr === 'cocurricular')
                    dedicatedItems = coCurricularsMap.get(sId) || [];
                else if (metricStr === 'sports')
                    dedicatedItems = sportsMap.get(sId) || [];
                else if (metricStr === 'managerial')
                    dedicatedItems = leadershipMap.get(sId) || [];
                else if (metricStr === 'nss') {
                    dedicatedItems = (extraCurricularsMap.get(sId) || []).filter((c) => String(c.activityName || c.description || c.title || '').match(/nss|ncc/i));
                }
                const typeMap = {
                    extracurricular: ['EXTRA_CURRICULAR', 'SPORTS', 'CLUB', 'CULTURE', 'HACKATHON', 'WORKSHOP', 'COMPETITION', 'OTHER'],
                    cocurricular: ['CO_CURRICULAR', 'WORKSHOP', 'HACKATHON', 'COMPETITION', 'PAPER', 'SEMINAR', 'PROJECT'],
                    sports: ['SPORTS', 'PHYSICAL_FITNESS'],
                    managerial: ['LEADERSHIP', 'MANAGERIAL', 'CLUB'],
                    nss: ['NSS_NCC', 'NSS', 'NCC']
                };
                const targetTypes = typeMap[metricStr] || [];
                const isApproved = (item) => ['APPROVED', 'VERIFIED'].includes(String(item?.status || '').toUpperCase());
                const matchedAchs = studentAch.filter(a => isApproved(a) && (targetTypes.includes(String(a.type || a.category || '').toUpperCase()) ||
                    (metricStr === 'nss' && String(a.title || a.description || '').match(/nss|ncc/i))));
                const allStudentItems = [
                    ...dedicatedItems.filter(isApproved),
                    ...matchedAchs,
                ];
                if (targetRange.includes('Not Uploaded') || targetRange === 'None' || targetRange.includes('0 Submissions')) {
                    return allStudentItems.length === 0;
                }
                if (!targetRange || targetRange === '' || targetRange === 'ALL' || targetRange.includes('Uploaded') || targetRange === 'Uploaded (At Least 1 Submission)') {
                    return allStudentItems.length > 0;
                }
                if (allStudentItems.length === 0)
                    return false;
                const getCombined = (a) => `${a.title || a.activityName || ''} ${a.level || a.category || ''} ${a.description || ''} ${a.role || ''} ${a.organizationName || ''}`.toLowerCase();
                if (targetRange.includes('National')) {
                    return allStudentItems.some(a => {
                        const combined = getCombined(a);
                        return combined.includes('national') || combined.includes('international') || combined.includes('world') || combined.includes('globe');
                    });
                }
                if (targetRange.includes('State') || targetRange.includes('Zonal')) {
                    return allStudentItems.some(a => {
                        const combined = getCombined(a);
                        return combined.includes('state') || combined.includes('zonal') || combined.includes('district') || combined.includes('region');
                    });
                }
                if (targetRange.includes('University')) {
                    return allStudentItems.some(a => {
                        const combined = getCombined(a);
                        return combined.includes('inter-university') || combined.includes('inter university') || combined.includes('university') || combined.includes('inter-college');
                    });
                }
                if (targetRange.includes('Institute')) {
                    return allStudentItems.some(a => {
                        const combined = getCombined(a);
                        return combined.includes('institute') || combined.includes('college') || combined.includes('campus') || combined.includes('vignan') || combined.includes('vfstr') || combined.includes('annual');
                    });
                }
                if (targetRange.includes('Department')) {
                    return allStudentItems.some(a => {
                        const combined = getCombined(a);
                        return combined.includes('department') || combined.includes('dept') || combined.includes('branch') || combined.includes('class') || combined.includes('fest');
                    });
                }
                if (targetRange === 'Other Submissions') {
                    const hasSpecificLevel = allStudentItems.some(a => {
                        const combined = getCombined(a);
                        return combined.match(/national|international|world|state|zonal|district|university|institute|college|campus|department|dept/i);
                    });
                    return !hasSpecificLevel;
                }
                if (targetRange.includes('Lead') || targetRange.includes('President')) {
                    return allStudentItems.some(a => getCombined(a).match(/lead|president|head|founder/i));
                }
                if (targetRange.includes('Coordinator')) {
                    return allStudentItems.some(a => getCombined(a).match(/coordinator|organizer|convener/i));
                }
                if (targetRange.includes('Core Member')) {
                    return allStudentItems.some(a => getCombined(a).match(/core|member|secretary|executive/i));
                }
                if (targetRange.includes('Participant')) {
                    return allStudentItems.some(a => getCombined(a).match(/participant|participated/i) || getCombined(a).length > 0);
                }
                if (targetRange.includes('NSS'))
                    return allStudentItems.some(a => getCombined(a).match(/nss|volunteer/i));
                if (targetRange.includes('NCC'))
                    return allStudentItems.some(a => getCombined(a).match(/ncc|cadet/i));
                if (targetRange.includes('Camp'))
                    return allStudentItems.some(a => getCombined(a).includes('camp'));
                if (targetRange.includes('Blood'))
                    return allStudentItems.some(a => getCombined(a).match(/blood|donation/i));
                return allStudentItems.some(a => getCombined(a).includes(targetRange.toLowerCase()));
            }
            return false;
        };
        const directStudents = req.query.directStudents === 'true';
        // Filter students array based on target range or direct metric filter
        let filtered = students;
        if (range) {
            filtered = students.filter(student => studentMatchesRange(student, String(range)));
        }
        else if (directStudents) {
            const defaultRanges = {
                extracurricular: 'Uploaded (At Least 1 Submission)',
                cocurricular: 'Uploaded (At Least 1 Submission)',
                sports: 'Uploaded (At Least 1 Submission)',
                managerial: 'Uploaded (At Least 1 Submission)',
                nss: 'Uploaded (At Least 1 Submission)',
                coding: 'Star Coders',
                certifications: 'Uploaded (At Least 1)',
                projects: 'Uploaded (At Least 1)',
                internships: 'Uploaded (At Least 1)',
            };
            const defaultR = defaultRanges[metricStr];
            if (defaultR) {
                filtered = students.filter(student => studentMatchesRange(student, defaultR));
            }
            else {
                filtered = students.filter(student => {
                    const { value } = getStudentMetricValue(student);
                    if (metricStr === 'backlogs')
                        return value.activeBacklogs > 0;
                    if (metricStr === 'placementReady')
                        return value.overallScore >= 40;
                    return true;
                });
            }
        }
        if (!range && !directStudents) {
            // LEVEL 1: Ranges / Distribution
            const certStudentSet = new Set();
            certifications.forEach((c) => certStudentSet.add(c.studentId.toString()));
            achievements.forEach((a) => certStudentSet.add(a.studentId.toString()));
            projects.forEach((p) => certStudentSet.add(p.studentId.toString()));
            codingScores.forEach((cc) => certStudentSet.add(cc.studentId.toString()));
            leadershipActivities.forEach((l) => certStudentSet.add(l.studentId.toString()));
            coCurriculars.forEach((cc) => certStudentSet.add(cc.studentId.toString()));
            extraCurriculars.forEach((ec) => certStudentSet.add(ec.studentId.toString()));
            sportsActivities.forEach((sp) => certStudentSet.add(sp.studentId.toString()));
            const ranges = getMetricRanges(metricStr);
            const data = ranges.map(r => {
                const matching = students.filter(s => studentMatchesRange(s, r));
                const count = matching.length;
                const uploaded = matching.filter(s => certStudentSet.has(s._id.toString())).length;
                const pct = students.length > 0 ? Number(((count / students.length) * 100).toFixed(1)) : 0;
                return { name: r, count, uploaded, pct };
            });
            const drillResult1 = { level: 'distribution', data };
            await cacheSet(drillCacheKey, drillResult1, TTL_5MIN);
            res.status(200).json(drillResult1);
            return;
        }
        // If directStudents=true, skip dept/year levels and return student list immediately
        if (directStudents) {
            const data = filtered.map(s => {
                const { value } = getStudentMetricValue(s);
                const sIdStr = s._id.toString();
                const isApproved = (item) => ['APPROVED', 'VERIFIED'].includes(String(item?.status || '').toUpperCase());
                const studentAc = academicsMap.get(sIdStr) || [];
                const backlogSubjects = [];
                studentAc.forEach(ac => {
                    (ac.subjects || []).forEach((sub) => {
                        const g = String(sub.grade || '').toUpperCase();
                        if (['F', 'R', 'I', 'FAIL'].includes(g) || g.startsWith('F') || g.startsWith('R') || g.startsWith('I')) {
                            backlogSubjects.push({
                                code: sub.code || 'N/A',
                                name: sub.name || 'Subject',
                                grade: g,
                                semester: ac.semester
                            });
                        }
                    });
                });
                return {
                    _id: s._id,
                    rollNumber: s.rollNumber,
                    name: s.userId?.name || 'Unknown',
                    email: s.userId?.email || '',
                    section: s.section,
                    department: s.department,
                    year: s.year,
                    cgpa: value.cgpa,
                    attendancePct: value.attendancePct,
                    activeBacklogs: value.activeBacklogs,
                    backlogSubjects,
                    isEligible: value.isEligible,
                    isPlaced: value.isPlaced,
                    placedCompany: value.placedCompany,
                    salaryPackage: value.salaryPackage,
                    overallScore: value.overallScore,
                    crtAvgPerformance: value.crtAvgPerformance,
                    crtAvgAttendance: value.crtAvgAttendance,
                    profiles: profilesMap.get(sIdStr)?.profiles || {},
                    achievements: (achievementsMap.get(sIdStr) || []).filter(isApproved),
                    projects: (projectsMap.get(sIdStr) || []).filter(isApproved),
                    certifications: (certificationsMap.get(sIdStr) || []).filter(isApproved),
                    extraCurriculars: (extraCurricularsMap.get(sIdStr) || []).filter(isApproved),
                    coCurriculars: (coCurricularsMap.get(sIdStr) || []).filter(isApproved),
                    sportsActivities: (sportsMap.get(sIdStr) || []).filter(isApproved),
                    leadershipActivities: (leadershipMap.get(sIdStr) || []).filter(isApproved),
                };
            });
            res.status(200).json({ level: 'student', data });
            return;
        }
        if (!department) {
            // LEVEL 2: Department-wise counts
            const deptMap = {};
            filtered.forEach(s => {
                deptMap[s.department] = (deptMap[s.department] || 0) + 1;
            });
            const data = Object.keys(deptMap).map(d => ({
                name: d,
                count: deptMap[d],
                pct: filtered.length > 0 ? Number(((deptMap[d] / filtered.length) * 100).toFixed(1)) : 0
            })).sort((a, b) => b.count - a.count);
            const drillResult2 = { level: 'department', data };
            await cacheSet(drillCacheKey, drillResult2, TTL_5MIN);
            res.status(200).json(drillResult2);
            return;
        }
        if (!year) {
            // LEVEL 3: Year-wise counts
            const yearMap = { 1: 0, 2: 0, 3: 0, 4: 0 };
            filtered.forEach(s => {
                if (s.year >= 1 && s.year <= 4) {
                    yearMap[s.year] = (yearMap[s.year] || 0) + 1;
                }
            });
            const data = [1, 2, 3, 4].map(y => ({
                name: `${y}${y === 1 ? 'st' : y === 2 ? 'nd' : y === 3 ? 'rd' : 'th'} Year`,
                value: String(y),
                count: yearMap[y],
                pct: filtered.length > 0 ? Number(((yearMap[y] / filtered.length) * 100).toFixed(1)) : 0
            }));
            const drillResult3 = { level: 'year', data };
            await cacheSet(drillCacheKey, drillResult3, TTL_5MIN);
            res.status(200).json(drillResult3);
            return;
        }
        const data = filtered.map(s => {
            const { value } = getStudentMetricValue(s);
            const sIdStr = s._id.toString();
            const isApproved = (item) => ['APPROVED', 'VERIFIED'].includes(String(item?.status || '').toUpperCase());
            const studentAc = academicsMap.get(sIdStr) || [];
            const backlogSubjects = [];
            studentAc.forEach(ac => {
                (ac.subjects || []).forEach((sub) => {
                    const g = String(sub.grade || '').toUpperCase();
                    if (['F', 'R', 'I', 'FAIL'].includes(g) || g.startsWith('F') || g.startsWith('R') || g.startsWith('I')) {
                        backlogSubjects.push({
                            code: sub.code || 'N/A',
                            name: sub.name || 'Subject',
                            grade: g,
                            semester: ac.semester
                        });
                    }
                });
            });
            return {
                _id: s._id,
                rollNumber: s.rollNumber,
                name: s.userId?.name || 'Unknown',
                email: s.userId?.email || '',
                section: s.section,
                cgpa: value.cgpa,
                attendancePct: value.attendancePct,
                activeBacklogs: value.activeBacklogs,
                backlogSubjects,
                isEligible: value.isEligible,
                isPlaced: value.isPlaced,
                placedCompany: value.placedCompany,
                salaryPackage: value.salaryPackage,
                overallScore: value.overallScore,
                crtAvgPerformance: value.crtAvgPerformance,
                crtAvgAttendance: value.crtAvgAttendance,
                profiles: profilesMap.get(sIdStr)?.profiles || {},
                achievements: (achievementsMap.get(sIdStr) || []).filter(isApproved),
                projects: (projectsMap.get(sIdStr) || []).filter(isApproved),
                certifications: (certificationsMap.get(sIdStr) || []).filter(isApproved),
                extraCurriculars: (extraCurricularsMap.get(sIdStr) || []).filter(isApproved),
                coCurriculars: (coCurricularsMap.get(sIdStr) || []).filter(isApproved),
                sportsActivities: (sportsMap.get(sIdStr) || []).filter(isApproved),
                leadershipActivities: (leadershipMap.get(sIdStr) || []).filter(isApproved),
            };
        });
        const drillResult4 = { level: 'student', data };
        await cacheSet(drillCacheKey, drillResult4, 2 * 60 * 1000); // 2 min for student-level
        res.status(200).json(drillResult4);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getInstitutionDrilldown = getInstitutionDrilldown;
const buildDeptQuery = (department) => {
    if (!department)
        return {};
    const dStr = String(department).trim();
    if (!dStr || dStr.toUpperCase() === 'ALL' || dStr.toUpperCase() === 'ALL BRANCHES')
        return {};
    const escaped = dStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return {
        $or: [
            { branch: { $regex: new RegExp(`^${escaped}$`, 'i') } },
            { department: { $regex: new RegExp(`^${escaped}$`, 'i') } },
            { branch: { $regex: escaped, $options: 'i' } },
            { department: { $regex: escaped, $options: 'i' } },
        ]
    };
};
const buildInstitutionKpiStudentFilter = (filters) => {
    const studentFilter = {};
    if (filters.studentId)
        studentFilter._id = filters.studentId;
    if (filters.department && String(filters.department).trim().toUpperCase() !== 'ALL' && !String(filters.department).toLowerCase().includes('all')) {
        Object.assign(studentFilter, buildDeptQuery(filters.department));
    }
    if (filters.year && !isNaN(Number(filters.year))) {
        studentFilter.year = Number(filters.year);
    }
    if (filters.section && String(filters.section).trim().toUpperCase() !== 'ALL' && !String(filters.section).toLowerCase().includes('all')) {
        const secList = String(filters.section).split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
        if (secList.length === 1) {
            studentFilter.section = secList[0];
        }
        else if (secList.length > 1) {
            studentFilter.section = { $in: secList };
        }
    }
    return studentFilter;
};
const buildInstitutionKpiPlacementMap = (companies) => {
    const placementMap = new Map();
    for (const company of companies) {
        const applicants = Array.isArray(company.applicants) ? company.applicants : [];
        for (const applicant of applicants) {
            if (String(applicant?.status || '').toUpperCase() !== 'SELECTED')
                continue;
            const studentId = applicant.studentId?.toString();
            if (!studentId || placementMap.has(studentId))
                continue;
            placementMap.set(studentId, {
                placedCompany: company.name || '',
                salaryPackage: Number(company.packageAmount || 0),
            });
        }
    }
    return placementMap;
};
const kpiRecordsCache = new Map();
const kpiSummaryCache = new Map();
const kpiDeptsCache = new Map();
const CACHE_TTL_MS = 60000;
const clearInstitutionKpiCache = () => {
    kpiRecordsCache.clear();
    kpiSummaryCache.clear();
    kpiDeptsCache.clear();
};
exports.clearInstitutionKpiCache = clearInstitutionKpiCache;
const hydrateInstitutionKpiRecords = async (filters) => {
    const cacheKey = JSON.stringify(filters || {});
    const cached = kpiRecordsCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return cached.data;
    }
    const studentFilter = buildInstitutionKpiStudentFilter(filters);
    const pipeline = [
        { $match: studentFilter },
        {
            $lookup: {
                from: 'users',
                localField: 'userId',
                foreignField: '_id',
                as: 'user',
            },
        },
        {
            $lookup: {
                from: 'academics',
                let: { studentId: '$_id' },
                pipeline: [
                    { $match: { $expr: { $eq: ['$studentId', '$$studentId'] } } },
                    { $sort: { semester: 1 } },
                ],
                as: 'academics',
            },
        },
        {
            $lookup: {
                from: 'attendances',
                let: { studentId: '$_id' },
                pipeline: [
                    { $match: { $expr: { $eq: ['$studentId', '$$studentId'] } } },
                    { $project: { studentId: 1, semester: 1, attended: 1, total: 1 } },
                ],
                as: 'attendances',
            },
        },
        {
            $lookup: {
                from: 'profiles',
                localField: '_id',
                foreignField: 'studentId',
                as: 'profile',
            },
        },
        {
            $project: {
                _id: 1,
                user: { $first: '$user' },
                rollNumber: 1,
                branch: 1,
                department: 1,
                year: 1,
                gender: 1,
                overallScore: 1,
                yearScores: 1,
                academics: 1,
                attendances: 1,
                profile: { $first: '$profile' },
            },
        },
    ];
    const [students, companies] = await Promise.all([
        Student_1.default.aggregate(pipeline),
        Company_1.default.find({}).lean(),
    ]);
    const placementMap = buildInstitutionKpiPlacementMap(companies);
    const result = students.map((student) => {
        const academics = Array.isArray(student.academics) ? student.academics : [];
        const attendances = Array.isArray(student.attendances) ? student.attendances : [];
        const profile = student.profile || null;
        const sgpas = academics.map((record) => record.sgpa).filter((value) => value !== undefined && value !== null && Number(value) > 0);
        const cgpa = sgpas.length > 0 ? Number((sgpas.reduce((sum, value) => sum + value, 0) / sgpas.length).toFixed(2)) : 0;
        const currentYearSems = [student.year * 2 - 1, student.year * 2];
        const currentYearAttendances = attendances.filter((a) => currentYearSems.includes(Number(a.semester)));
        const attSource = currentYearAttendances.length > 0 ? currentYearAttendances : attendances;
        const totalClasses = attSource.reduce((sum, record) => sum + (record.total || 0), 0);
        const totalAttended = attSource.reduce((sum, record) => sum + (record.attended || 0), 0);
        const attendancePct = totalClasses > 0 ? Number(((totalAttended / totalClasses) * 100).toFixed(1)) : 0;
        const activeBacklogs = academics.reduce((sum, record) => sum + (record.activeBacklogs || 0), 0);
        const highestBacklogs = academics.length > 0 ? Math.max(...academics.map((record) => record.activeBacklogs || 0)) : 0;
        const averageBacklogs = academics.length > 0 ? Number((activeBacklogs / academics.length).toFixed(2)) : 0;
        const latestSemester = academics.length > 0 ? Math.max(...academics.map((record) => Number(record.semester || 0))) : Number(student.year || 0) * 2;
        let profileScore = Number(student.overallScore || 0);
        const yearScores = Array.isArray(student.yearScores) ? student.yearScores : [];
        if (!profileScore && yearScores.length > 0) {
            const yrScoresList = yearScores.map((y) => Number(y.score || 0)).filter(Boolean);
            if (yrScoresList.length > 0) {
                profileScore = Number((yrScoresList.reduce((a, b) => a + b, 0) / yrScoresList.length).toFixed(2));
            }
        }
        if (!profileScore) {
            const weights = {
                1: { cgpa: 50, attendance: 15 },
                2: { cgpa: 40, attendance: 10 },
                3: { cgpa: 30, attendance: 10 },
                4: { cgpa: 30, attendance: 0 }
            };
            const getCgpaPct = (val) => {
                if (!val || val <= 0)
                    return 0;
                if (val >= 8.5)
                    return 100;
                if (val >= 7.5)
                    return 90;
                if (val >= 7.0)
                    return 80;
                return 70;
            };
            const getAttPct = (val) => {
                if (val > 90)
                    return 100;
                if (val >= 80)
                    return 90;
                if (val >= 75)
                    return 80;
                if (val >= 70)
                    return 70;
                if (val >= 65)
                    return 60;
                return 50;
            };
            const completedYears = [];
            const studentSemesters = academics.map((a) => Number(a.semester || 0));
            if (studentSemesters.some((s) => s === 1 || s === 2))
                completedYears.push(1);
            if (studentSemesters.some((s) => s === 3 || s === 4))
                completedYears.push(2);
            if (studentSemesters.some((s) => s === 5 || s === 6))
                completedYears.push(3);
            if (studentSemesters.some((s) => s === 7 || s === 8))
                completedYears.push(4);
            if (completedYears.length > 0) {
                let yrSum = 0;
                let validYrCount = 0;
                for (const yr of completedYears) {
                    const sems = [2 * yr - 1, 2 * yr];
                    const yrAc = academics.filter((ac) => sems.includes(Number(ac.semester)));
                    const yrAtt = attendances.filter((att) => sems.includes(Number(att.semester)));
                    const yrSgpas = yrAc.map((r) => r.sgpa).filter((v) => v !== undefined && v !== null && Number(v) > 0);
                    const yrCgpa = yrSgpas.length > 0 ? yrSgpas.reduce((a, b) => a + b, 0) / yrSgpas.length : 0;
                    const yrCgpaScore = (getCgpaPct(yrCgpa) / 100) * (weights[yr]?.cgpa || 0);
                    const totalCls = yrAtt.reduce((acc, curr) => acc + (curr.total || 0), 0);
                    const totalAttd = yrAtt.reduce((acc, curr) => acc + (curr.attended || 0), 0);
                    const yrAttPct = totalCls > 0 ? (totalAttd / totalCls) * 100 : 0;
                    const yrAttScore = (getAttPct(yrAttPct) / 100) * (weights[yr]?.attendance || 0);
                    const totalYrScore = yrCgpaScore + yrAttScore;
                    if (totalYrScore > 0 || yrSgpas.length > 0) {
                        yrSum += totalYrScore;
                        validYrCount++;
                    }
                }
                profileScore = validYrCount > 0 ? Number((yrSum / validYrCount).toFixed(2)) : 0;
            }
        }
        const profileCompletion = Number(profile?.profileCompletion || 0);
        const skillsCount = (profile?.skills?.technical?.length || 0) + (profile?.skills?.soft?.length || 0);
        const subjectsCount = academics.reduce((sum, record) => sum + (Array.isArray(record.subjects) ? record.subjects.length : 0), 0);
        const placement = placementMap.get(student._id.toString()) || { placedCompany: '', salaryPackage: 0 };
        const placementReady = cgpa >= 7 && attendancePct >= 75 && activeBacklogs === 0 && profileScore >= 70;
        const avgBreakdown = (key) => {
            if (yearScores.length === 0)
                return 0;
            const vals = yearScores.map((y) => y.breakdown?.[key] || 0);
            return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
        };
        const cgpaScore = avgBreakdown('cgpa');
        const attendanceScore = avgBreakdown('attendance');
        const codingScore = avgBreakdown('coding');
        const certScore = Number((avgBreakdown('certifications') + avgBreakdown('projects')).toFixed(2));
        const crtScore = Number((avgBreakdown('crtAttendance') + avgBreakdown('crtPerformance') + avgBreakdown('placementPrep')).toFixed(2));
        const extraScore = Number((avgBreakdown('extracurricular') + avgBreakdown('cocurricular') + avgBreakdown('communication') + avgBreakdown('leadership') + avgBreakdown('sports')).toFixed(2));
        const backlogSubjectsMap = new Map();
        const PASSING_GRADES = new Set(['O', 'A+', 'A', 'B+', 'B', 'C', 'P', 'PASS', 'PASSED', 'S', 'EX', 'COMPLETED']);
        academics.forEach((ac) => {
            if (Array.isArray(ac.subjects)) {
                ac.subjects.forEach((sub) => {
                    const g = String(sub.grade || '').trim().toUpperCase();
                    const isFailed = !PASSING_GRADES.has(g) || g.includes('F') || g.includes('R') || g.includes('I') || g.includes('AB') || g.includes('FAIL');
                    if (isFailed) {
                        const key = `${(sub.code || sub.name || '').trim()}_${g}`;
                        if (!backlogSubjectsMap.has(key)) {
                            backlogSubjectsMap.set(key, {
                                code: sub.code || 'N/A',
                                name: sub.name || sub.code || 'Subject',
                                grade: g || 'F',
                                semester: Number(ac.semester || 0),
                            });
                        }
                    }
                });
            }
        });
        const backlogSubjects = Array.from(backlogSubjectsMap.values());
        // Calculate semester-over-semester trajectory changes
        const sortedAcademics = [...academics].sort((a, b) => Number(a.semester || 0) - Number(b.semester || 0));
        const sortedAttendances = [...attendances].sort((a, b) => Number(a.semester || 0) - Number(b.semester || 0));
        // CGPA / SGPA Trajectory
        let prevSgpa = cgpa;
        let latestSgpa = cgpa;
        let cgpaDelta = 0;
        let cgpaStatus = 'STABLE';
        if (sortedAcademics.length > 1) {
            prevSgpa = Number(sortedAcademics[sortedAcademics.length - 2].sgpa || sortedAcademics[sortedAcademics.length - 2].cgpa || cgpa);
            latestSgpa = Number(sortedAcademics[sortedAcademics.length - 1].sgpa || sortedAcademics[sortedAcademics.length - 1].cgpa || cgpa);
            cgpaDelta = Number((latestSgpa - prevSgpa).toFixed(2));
            if (cgpaDelta > 0.15)
                cgpaStatus = 'UPGRADED';
            else if (cgpaDelta < -0.15)
                cgpaStatus = 'DOWNGRADED';
        }
        // Attendance Trajectory
        let prevAttPct = attendancePct;
        let latestAttPct = attendancePct;
        let attDelta = 0;
        let attStatus = 'STABLE';
        if (sortedAttendances.length > 1) {
            const prevRecord = sortedAttendances[sortedAttendances.length - 2];
            const currRecord = sortedAttendances[sortedAttendances.length - 1];
            prevAttPct = prevRecord.total > 0 ? Number(((prevRecord.attended / prevRecord.total) * 100).toFixed(1)) : attendancePct;
            latestAttPct = currRecord.total > 0 ? Number(((currRecord.attended / currRecord.total) * 100).toFixed(1)) : attendancePct;
            attDelta = Number((latestAttPct - prevAttPct).toFixed(1));
            if (attDelta >= 2.5)
                attStatus = 'UPGRADED';
            else if (attDelta <= -2.5 || latestAttPct < 75)
                attStatus = 'DOWNGRADED';
        }
        else if (attendancePct < 75) {
            attStatus = 'DOWNGRADED';
        }
        // Backlog Trajectory
        let backlogStatus = 'STABLE';
        if (sortedAcademics.length > 1) {
            const prevBacklogs = Number(sortedAcademics[sortedAcademics.length - 2].activeBacklogs || 0);
            const currBacklogs = Number(sortedAcademics[sortedAcademics.length - 1].activeBacklogs || activeBacklogs || 0);
            if (currBacklogs < prevBacklogs)
                backlogStatus = 'UPGRADED';
            else if (currBacklogs > prevBacklogs || currBacklogs >= 2)
                backlogStatus = 'DOWNGRADED';
        }
        else if (activeBacklogs > 0) {
            backlogStatus = 'DOWNGRADED';
        }
        // Overall Trajectory & Counselling Priority
        const isDowngraded = cgpaStatus === 'DOWNGRADED' || attStatus === 'DOWNGRADED' || backlogStatus === 'DOWNGRADED' || (cgpa < 6.0 && cgpaDelta < 0) || (attendancePct < 75 && attDelta < 0);
        const isUpgraded = !isDowngraded && (cgpaStatus === 'UPGRADED' || attStatus === 'UPGRADED' || backlogStatus === 'UPGRADED' || cgpa >= 8.5);
        const overallTrajectory = isDowngraded ? 'DOWNGRADED' : (isUpgraded ? 'UPGRADED' : 'STABLE');
        const counsellingPriority = isDowngraded
            ? (cgpaDelta < -0.5 || attendancePct < 65 || activeBacklogs >= 3 ? 'URGENT' : 'HIGH')
            : 'NONE';
        return {
            id: student._id.toString(),
            studentId: student._id.toString(),
            name: student.user?.name || 'Unknown',
            email: student.user?.email || '',
            rollNumber: student.rollNumber,
            branch: student.branch || '',
            department: student.department || '',
            year: Number(student.year || 0),
            semester: latestSemester,
            gender: student.gender || '',
            cgpa,
            attendancePct,
            profileScore: Number(student.overallScore || 0),
            profileCompletion: Number(profile?.profileCompletion || 0),
            activeBacklogs,
            backlogSubjects,
            rGradeCount: academics.reduce((sum, ac) => sum + (ac.subjects?.filter((s) => s.grade === 'R').length || 0), 0),
            iGradeCount: academics.reduce((sum, ac) => sum + (ac.subjects?.filter((s) => s.grade === 'I').length || 0), 0),
            averageBacklogs,
            highestBacklogs,
            isPlaced: !!placement.placedCompany,
            placedCompany: placement.placedCompany,
            salaryPackage: placement.salaryPackage,
            placementReady,
            latestSemester,
            skillsCount,
            subjectsCount,
            cgpaScore,
            attendanceScore,
            codingScore,
            certScore,
            crtScore,
            extraScore,
            academics: academics,
            attendances: attendances,
            profile,
            prevSgpa,
            latestSgpa,
            cgpaDelta,
            cgpaStatus,
            prevAttPct,
            latestAttPct,
            attDelta,
            attStatus,
            backlogStatus,
            overallTrajectory,
            counsellingPriority,
        };
    });
    kpiRecordsCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
};
const getInstitutionKpiSummary = async (req, res) => {
    try {
        const cacheKey = JSON.stringify(req.query || {});
        const cached = kpiSummaryCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
            res.status(200).json(cached.data);
            return;
        }
        const filters = {
            department: req.query.department ? String(req.query.department) : undefined,
            year: req.query.year ? Number(req.query.year) : undefined,
            section: req.query.section ? String(req.query.section) : undefined,
        };
        const records = await hydrateInstitutionKpiRecords(filters);
        const totalStudents = records.length;
        const avgCgpa = totalStudents > 0 ? Number((records.reduce((sum, record) => sum + record.cgpa, 0) / totalStudents).toFixed(2)) : 0;
        const avgAttendance = totalStudents > 0 ? Number((records.reduce((sum, record) => sum + record.attendancePct, 0) / totalStudents).toFixed(1)) : 0;
        const avgProfileScore = totalStudents > 0 ? Number((records.reduce((sum, record) => sum + record.profileScore, 0) / totalStudents).toFixed(2)) : 0;
        const studentsWithBacklogs = records.filter((record) => record.activeBacklogs > 0).length;
        const studentIdStrings = records.map((r) => r.id);
        const studentObjectIds = records.map((r) => {
            try {
                return new mongoose_1.Types.ObjectId(r.id);
            }
            catch {
                return null;
            }
        }).filter(Boolean);
        const idFilter = { $in: [...studentIdStrings, ...studentObjectIds] };
        const [c1, c2, c3, c4, c5, c6, c7, c8, c9, c10] = await Promise.all([
            Certification_1.default.distinct('studentId', { studentId: idFilter }),
            CambridgeCertification_1.default.distinct('studentId', { studentId: idFilter }),
            ActivityCertification_1.default.distinct('studentId', { studentId: idFilter }),
            Achievement_1.default.distinct('studentId', { studentId: idFilter }),
            Project_1.default.distinct('studentId', { studentId: idFilter }),
            CodingChallenge_1.default.distinct('studentId', { studentId: idFilter }),
            LeadershipActivity_1.default.distinct('studentId', { studentId: idFilter }),
            CoCurricularActivity_1.default.distinct('studentId', { studentId: idFilter }),
            ExtraCurricularActivity_1.default.distinct('studentId', { studentId: idFilter }),
            PhysicalFitnessActivity_1.default.distinct('studentId', { studentId: idFilter }),
        ]);
        const certStudentSet = new Set([
            ...c1.map((id) => id?.toString()),
            ...c2.map((id) => id?.toString()),
            ...c3.map((id) => id?.toString()),
            ...c4.map((id) => id?.toString()),
            ...c5.map((id) => id?.toString()),
            ...c6.map((id) => id?.toString()),
            ...c7.map((id) => id?.toString()),
            ...c8.map((id) => id?.toString()),
            ...c9.map((id) => id?.toString()),
            ...c10.map((id) => id?.toString()),
        ].filter(Boolean));
        const certifiedStudentsCount = certStudentSet.size;
        const responseData = {
            summary: {
                totalStudents,
                avgCgpa,
                avgAttendance,
                avgProfileScore,
                studentsWithBacklogs,
                certifiedStudentsCount,
            },
            filters,
            lastUpdated: new Date(),
        };
        kpiSummaryCache.set(cacheKey, { data: responseData, timestamp: Date.now() });
        res.status(200).json(responseData);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getInstitutionKpiSummary = getInstitutionKpiSummary;
const buildDistributionForMetric = (metric, records, certStudentSet) => {
    const totalStudents = records.length;
    if (metric === 'avgCgpa') {
        const buckets = [
            { label: '9-10 CGPA', count: records.filter((r) => r.cgpa >= 9.0).length },
            { label: '8-9 CGPA', count: records.filter((r) => r.cgpa >= 8.0 && r.cgpa < 9.0).length },
            { label: '7-8 CGPA', count: records.filter((r) => r.cgpa >= 7.0 && r.cgpa < 8.0).length },
            { label: '6-7 CGPA', count: records.filter((r) => r.cgpa >= 6.0 && r.cgpa < 7.0).length },
            { label: '<6 CGPA', count: records.filter((r) => r.cgpa < 6.0).length },
        ];
        return buckets.map((b) => ({ ...b, total: b.count, pct: totalStudents > 0 ? Number(((b.count / totalStudents) * 100).toFixed(1)) : 0 }));
    }
    if (metric === 'avgAttendance') {
        const buckets = [
            { label: '90-100%', count: records.filter((r) => r.attendancePct >= 90).length },
            { label: '80-89%', count: records.filter((r) => r.attendancePct >= 80 && r.attendancePct < 90).length },
            { label: '75-79%', count: records.filter((r) => r.attendancePct >= 75 && r.attendancePct < 80).length },
            { label: '<75%', count: records.filter((r) => r.attendancePct < 75).length },
        ];
        return buckets.map((b) => ({ ...b, total: b.count, pct: totalStudents > 0 ? Number(((b.count / totalStudents) * 100).toFixed(1)) : 0 }));
    }
    if (metric === 'studentsWithBacklogs') {
        const buckets = [
            { label: '0 Backlogs', count: records.filter((r) => r.activeBacklogs === 0).length },
            { label: '1 Backlog', count: records.filter((r) => r.activeBacklogs === 1).length },
            { label: '2 Backlogs', count: records.filter((r) => r.activeBacklogs === 2).length },
            { label: '3+ Backlogs', count: records.filter((r) => r.activeBacklogs >= 3).length },
        ];
        return buckets.map((b) => ({ ...b, total: b.count, pct: totalStudents > 0 ? Number(((b.count / totalStudents) * 100).toFixed(1)) : 0 }));
    }
    if (metric === 'avgProfileScore') {
        const buckets = [
            { label: '90-100', count: records.filter((r) => r.profileScore >= 90).length },
            { label: '75-89', count: records.filter((r) => r.profileScore >= 75 && r.profileScore < 90).length },
            { label: '50-74', count: records.filter((r) => r.profileScore >= 50 && r.profileScore < 75).length },
            { label: '<50', count: records.filter((r) => r.profileScore < 50).length },
        ];
        return buckets.map((b) => ({ ...b, total: b.count, pct: totalStudents > 0 ? Number(((b.count / totalStudents) * 100).toFixed(1)) : 0 }));
    }
    const yearBuckets = {
        '1st Year': { count: 0, uploaded: 0 },
        '2nd Year': { count: 0, uploaded: 0 },
        '3rd Year': { count: 0, uploaded: 0 },
        '4th Year': { count: 0, uploaded: 0 },
    };
    records.forEach((r) => {
        const key = `${r.year}${r.year === 1 ? 'st' : r.year === 2 ? 'nd' : r.year === 3 ? 'rd' : 'th'} Year`;
        if (yearBuckets[key]) {
            yearBuckets[key].count++;
            if (certStudentSet.has(r.id) || certStudentSet.has(r.studentId)) {
                yearBuckets[key].uploaded++;
            }
        }
    });
    return Object.entries(yearBuckets).map(([label, b]) => ({
        label,
        count: b.count,
        uploaded: b.uploaded,
        total: b.count,
        pct: totalStudents > 0 ? Number(((b.count / totalStudents) * 100).toFixed(1)) : 0,
    }));
};
const getInstitutionKpiDepartments = async (req, res) => {
    try {
        const filters = {
            department: req.query.department ? String(req.query.department) : undefined,
            year: req.query.year ? Number(req.query.year) : undefined,
            section: req.query.section ? String(req.query.section) : undefined,
        };
        const metric = String(req.query.metric || 'totalStudents');
        const records = await hydrateInstitutionKpiRecords(filters);
        const departmentMap = new Map();
        const studentIdStrings = records.map((r) => r.id);
        const studentObjectIds = records.map((r) => {
            try {
                return new mongoose_1.Types.ObjectId(r.id);
            }
            catch {
                return null;
            }
        }).filter(Boolean);
        const idFilter = { $in: [...studentIdStrings, ...studentObjectIds] };
        const [c1, c2, c3, c4, c5, c6, c7, c8, c9, c10] = await Promise.all([
            Certification_1.default.distinct('studentId', { studentId: idFilter }),
            CambridgeCertification_1.default.distinct('studentId', { studentId: idFilter }),
            ActivityCertification_1.default.distinct('studentId', { studentId: idFilter }),
            Achievement_1.default.distinct('studentId', { studentId: idFilter }),
            Project_1.default.distinct('studentId', { studentId: idFilter }),
            CodingChallenge_1.default.distinct('studentId', { studentId: idFilter }),
            LeadershipActivity_1.default.distinct('studentId', { studentId: idFilter }),
            CoCurricularActivity_1.default.distinct('studentId', { studentId: idFilter }),
            ExtraCurricularActivity_1.default.distinct('studentId', { studentId: idFilter }),
            PhysicalFitnessActivity_1.default.distinct('studentId', { studentId: idFilter }),
        ]);
        const certStudentSet = new Set([
            ...c1.map((id) => id?.toString()),
            ...c2.map((id) => id?.toString()),
            ...c3.map((id) => id?.toString()),
            ...c4.map((id) => id?.toString()),
            ...c5.map((id) => id?.toString()),
            ...c6.map((id) => id?.toString()),
            ...c7.map((id) => id?.toString()),
            ...c8.map((id) => id?.toString()),
            ...c9.map((id) => id?.toString()),
            ...c10.map((id) => id?.toString()),
        ].filter(Boolean));
        records.forEach((record) => {
            const deptName = record.department || record.branch || 'Unknown';
            if (!departmentMap.has(deptName)) {
                departmentMap.set(deptName, {
                    department: deptName,
                    totalStudents: 0,
                    cgpaSum: 0,
                    attendanceSum: 0,
                    profileScoreSum: 0,
                    studentsWithBacklogs: 0,
                    records: [],
                });
            }
            const dept = departmentMap.get(deptName);
            dept.totalStudents++;
            dept.cgpaSum += record.cgpa;
            dept.attendanceSum += record.attendancePct;
            dept.profileScoreSum += record.profileScore;
            if (record.activeBacklogs > 0)
                dept.studentsWithBacklogs++;
            dept.records.push(record);
        });
        const departments = Array.from(departmentMap.values()).map((dept) => {
            const total = dept.totalStudents;
            const distribution = buildDistributionForMetric(metric, dept.records, certStudentSet);
            return {
                department: dept.department,
                totalStudents: total,
                avgCgpa: total > 0 ? Number((dept.cgpaSum / total).toFixed(2)) : 0,
                avgAttendance: total > 0 ? Number((dept.attendanceSum / total).toFixed(1)) : 0,
                avgProfileScore: total > 0 ? Number((dept.profileScoreSum / total).toFixed(2)) : 0,
                studentsWithBacklogs: dept.studentsWithBacklogs,
                distribution,
            };
        });
        departments.sort((a, b) => b.totalStudents - a.totalStudents);
        res.status(200).json({ departments });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getInstitutionKpiDepartments = getInstitutionKpiDepartments;
const getInstitutionKpiDepartmentDetails = async (req, res) => {
    try {
        const department = String(req.query.department || '').trim();
        if (!department) {
            res.status(400).json({ message: 'Department parameter is required.' });
            return;
        }
        const filters = {
            department,
            year: req.query.year ? Number(req.query.year) : undefined,
            section: req.query.section ? String(req.query.section) : undefined,
        };
        const records = await hydrateInstitutionKpiRecords(filters);
        const totalStudents = records.length;
        const cgpaValues = records.map((record) => record.cgpa);
        const attendanceValues = records.map((record) => record.attendancePct);
        const profileScores = records.map((record) => record.profileScore);
        const backlogValues = records.map((record) => record.activeBacklogs);
        const highestCgpaRecord = records.reduce((best, current) => (best === null || current.cgpa > best.cgpa ? current : best), null);
        const lowestCgpaRecord = records.reduce((best, current) => (best === null || current.cgpa < best.cgpa ? current : best), null);
        const highestAttendanceRecord = records.reduce((best, current) => (best === null || current.attendancePct > best.attendancePct ? current : best), null);
        const lowestAttendanceRecord = records.reduce((best, current) => (best === null || current.attendancePct < best.attendancePct ? current : best), null);
        const highestProfileRecord = records.reduce((best, current) => (best === null || current.profileScore > best.profileScore ? current : best), null);
        const lowestProfileRecord = records.reduce((best, current) => (best === null || current.profileScore < best.profileScore ? current : best), null);
        const avgCgpa = totalStudents > 0 ? Number((cgpaValues.reduce((sum, value) => sum + value, 0) / totalStudents).toFixed(2)) : 0;
        const avgAttendance = totalStudents > 0 ? Number((attendanceValues.reduce((sum, value) => sum + value, 0) / totalStudents).toFixed(1)) : 0;
        const avgProfileScore = totalStudents > 0 ? Number((profileScores.reduce((sum, value) => sum + value, 0) / totalStudents).toFixed(2)) : 0;
        const totalBacklogs = backlogValues.reduce((sum, value) => sum + value, 0);
        const studentsWithBacklogs = records.filter((record) => record.activeBacklogs > 0).length;
        const averageBacklogs = totalStudents > 0 ? Number((totalBacklogs / totalStudents).toFixed(2)) : 0;
        const highestBacklogs = backlogValues.reduce((max, val) => Math.max(max, val), 0);
        const maleStudents = records.filter((r) => String(r.gender).toUpperCase() === 'MALE' || String(r.gender).toUpperCase() === 'M').length;
        const femaleStudents = records.filter((r) => String(r.gender).toUpperCase() === 'FEMALE' || String(r.gender).toUpperCase() === 'F').length;
        const placementReadyStudents = records.filter((r) => r.placementReady).length;
        const topPerformer = highestCgpaRecord
            ? { name: highestCgpaRecord.name, rollNumber: highestCgpaRecord.rollNumber, cgpa: highestCgpaRecord.cgpa }
            : null;
        const studentsRequiringAttention = records.filter((r) => r.cgpa < 6.0 || r.attendancePct < 75 || r.activeBacklogs > 0).length;
        // Build distributions
        const cgpaDistribution = [
            { label: '9-10 CGPA', count: records.filter((r) => r.cgpa >= 9.0).length },
            { label: '8-9 CGPA', count: records.filter((r) => r.cgpa >= 8.0 && r.cgpa < 9.0).length },
            { label: '7-8 CGPA', count: records.filter((r) => r.cgpa >= 7.0 && r.cgpa < 8.0).length },
            { label: '6-7 CGPA', count: records.filter((r) => r.cgpa >= 6.0 && r.cgpa < 7.0).length },
            { label: '<6 CGPA', count: records.filter((r) => r.cgpa < 6.0).length },
        ];
        const attendanceDistribution = [
            { label: '90-100%', count: records.filter((r) => r.attendancePct >= 90).length },
            { label: '80-89%', count: records.filter((r) => r.attendancePct >= 80 && r.attendancePct < 90).length },
            { label: '75-79%', count: records.filter((r) => r.attendancePct >= 75 && r.attendancePct < 80).length },
            { label: '<75%', count: records.filter((r) => r.attendancePct < 75).length },
        ];
        const attentionStudents = records
            .filter((r) => r.cgpa < 6.0 || r.attendancePct < 75 || r.activeBacklogs > 0)
            .map((record) => ({
            name: record.name,
            rollNumber: record.rollNumber,
            cgpa: record.cgpa,
            attendancePct: record.attendancePct,
            profileScore: record.profileScore,
        }));
        // Semester-wise average attendance (for each semester, avg attended/total across all students with that sem)
        const semAttMap = {};
        for (const record of records) {
            const allAtts = Array.isArray(record.attendances) ? record.attendances : [];
            for (const att of allAtts) {
                const s = Number(att.semester);
                if (!semAttMap[s])
                    semAttMap[s] = { attended: 0, total: 0, count: 0 };
                semAttMap[s].attended += att.attended || 0;
                semAttMap[s].total += att.total || 0;
                semAttMap[s].count++;
            }
        }
        const semesterWiseAttendance = Object.entries(semAttMap)
            .map(([sem, { attended, total }]) => ({
            name: `Sem ${sem}`,
            semester: Number(sem),
            avgAttendance: total > 0 ? Number(((attended / total) * 100).toFixed(1)) : 0,
        }))
            .sort((a, b) => a.semester - b.semester);
        res.status(200).json({
            department: {
                department,
                totalStudents,
                maleStudents,
                femaleStudents,
                avgCgpa,
                highestCgpa: highestCgpaRecord ? highestCgpaRecord.cgpa : 0,
                lowestCgpa: lowestCgpaRecord ? lowestCgpaRecord.cgpa : 0,
                avgAttendance,
                highestAttendance: highestAttendanceRecord ? highestAttendanceRecord.attendancePct : 0,
                lowestAttendance: lowestAttendanceRecord ? lowestAttendanceRecord.attendancePct : 0,
                avgProfileScore,
                highestProfileScore: highestProfileRecord ? highestProfileRecord.profileScore : 0,
                lowestProfileScore: lowestProfileRecord ? lowestProfileRecord.profileScore : 0,
                studentsWithBacklogs,
                averageBacklogs,
                highestBacklogs,
                placementReadyStudents,
                topPerformer,
                studentsRequiringAttention,
            },
            charts: {
                cgpaDistribution,
                attendanceDistribution,
                semesterWiseAttendance,
            },
            attentionStudents,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getInstitutionKpiDepartmentDetails = getInstitutionKpiDepartmentDetails;
const getInstitutionKpiStudents = async (req, res) => {
    try {
        const filters = {
            department: req.query.department ? String(req.query.department) : undefined,
            year: req.query.year ? Number(req.query.year) : undefined,
            section: req.query.section ? String(req.query.section) : undefined,
            studentId: req.query.studentId ? String(req.query.studentId) : undefined,
        };
        const metric = String(req.query.metric || 'totalStudents');
        const range = req.query.range ? String(req.query.range).trim() : undefined;
        const search = req.query.search ? String(req.query.search).trim().toLowerCase() : undefined;
        const placementStatus = req.query.placementStatus ? String(req.query.placementStatus).toUpperCase() : 'ALL';
        const backlogsOnly = req.query.backlogsOnly === 'true';
        const sortBy = String(req.query.sortBy || 'rollNumber');
        const sortOrder = String(req.query.sortOrder || 'asc').toLowerCase() === 'desc' ? -1 : 1;
        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.max(1, Number(req.query.limit || 10));
        const exportRows = req.query.export === 'true';
        let records = await hydrateInstitutionKpiRecords(filters);
        if (range) {
            const rangeStr = String(range).trim();
            records = records.filter((record) => {
                // Attendance metric or Attendance range strings (e.g. "90-100%", "Below 75%", "<75%", "80-89%")
                if (metric === 'avgAttendance' || metric === 'attendance' || (metric !== 'avgProfileScore' && metric !== 'scores' && metric !== 'profileScore' && metric !== 'avgCgpa' && metric !== 'cgpa' && (rangeStr.includes('%') || rangeStr.toLowerCase().includes('attendance')))) {
                    const att = record.attendancePct;
                    const belowMatch = rangeStr.match(/(?:below|<)\s*(\d+(?:\.\d+)?)/i);
                    if (belowMatch) {
                        const maxVal = parseFloat(belowMatch[1]);
                        return att < maxVal;
                    }
                    const rangeMatch = rangeStr.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
                    if (rangeMatch) {
                        const minVal = parseFloat(rangeMatch[1]);
                        const maxVal = parseFloat(rangeMatch[2]);
                        return att >= minVal && att <= maxVal;
                    }
                    if (rangeStr === '95-100%')
                        return att >= 95;
                    if (rangeStr === '90-95%')
                        return att >= 90 && att < 95;
                    if (rangeStr === '85-90%')
                        return att >= 85 && att < 90;
                    if (rangeStr === '75-85%')
                        return att >= 75 && att < 85;
                    if (rangeStr === '<75%' || rangeStr === 'Below 75%')
                        return att < 75;
                    return true;
                }
                // Profile Score metric
                if (metric === 'avgProfileScore' || metric === 'scores' || metric === 'profileScore') {
                    const score = record.profileScore;
                    if (rangeStr === '90-100')
                        return score >= 90;
                    if (rangeStr === '75-89')
                        return score >= 75 && score <= 89;
                    if (rangeStr === '60-74')
                        return score >= 60 && score <= 74;
                    if (rangeStr === '50-59')
                        return score >= 50 && score <= 59;
                    if (rangeStr === '50-74')
                        return score >= 50 && score <= 74;
                    if (rangeStr === '<50' || rangeStr === 'Below 50')
                        return score < 50;
                    const belowMatch = rangeStr.match(/(?:below|<)\s*(\d+(?:\.\d+)?)/i);
                    if (belowMatch) {
                        const maxVal = parseFloat(belowMatch[1]);
                        return score < maxVal;
                    }
                    const rangeMatch = rangeStr.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
                    if (rangeMatch) {
                        const minVal = parseFloat(rangeMatch[1]);
                        const maxVal = parseFloat(rangeMatch[2]);
                        return score >= minVal && score <= maxVal;
                    }
                    return true;
                }
                // CGPA metric or CGPA range strings (e.g. "9-10", "8-9", "7-8", "6-7", "<6", "Below 6")
                if (metric === 'avgCgpa' || metric === 'cgpa') {
                    const gpa = record.cgpa;
                    if (rangeStr === '9-10' || rangeStr === '9.0-10.0' || rangeStr === '9.0-10')
                        return gpa >= 9.0;
                    if (rangeStr === '8-9' || rangeStr === '8.0-9.0' || rangeStr === '8.0-9')
                        return gpa >= 8.0 && gpa < 9.0;
                    if (rangeStr === '7-8' || rangeStr === '7.0-8.0' || rangeStr === '7.0-8')
                        return gpa >= 7.0 && gpa < 8.0;
                    if (rangeStr === '6-7' || rangeStr === '6.0-7.0' || rangeStr === '6.0-7')
                        return gpa >= 6.0 && gpa < 7.0;
                    if (rangeStr === '<6' || rangeStr === 'Below 6' || rangeStr === 'Below 6.0')
                        return gpa < 6.0;
                    const belowMatch = rangeStr.match(/(?:below|<)\s*(\d+(?:\.\d+)?)/i);
                    if (belowMatch) {
                        const maxVal = parseFloat(belowMatch[1]);
                        return gpa < maxVal;
                    }
                    const rangeMatch = rangeStr.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
                    if (rangeMatch) {
                        const minVal = parseFloat(rangeMatch[1]);
                        const maxVal = parseFloat(rangeMatch[2]);
                        return gpa >= minVal && gpa <= maxVal;
                    }
                    return true;
                }
                // Year metric
                if (metric === 'totalStudents' || metric === 'year') {
                    if (rangeStr === '1st Year')
                        return Number(record.year) === 1;
                    if (rangeStr === '2nd Year')
                        return Number(record.year) === 2;
                    if (rangeStr === '3rd Year')
                        return Number(record.year) === 3;
                    if (rangeStr === '4th Year')
                        return Number(record.year) === 4;
                    return true;
                }
                // Backlogs metric
                if (metric === 'studentsWithBacklogs' || metric === 'backlogs' || metric === 'iGradeStudents' || metric === 'rGradeStudents' || rangeStr.toLowerCase().includes('backlog')) {
                    const backlogs = record.activeBacklogs;
                    if (rangeStr === '0 Backlogs' || rangeStr === 'No Backlogs')
                        return backlogs === 0;
                    if (rangeStr === '1 Backlog' || rangeStr === '1')
                        return backlogs === 1;
                    if (rangeStr === '2 Backlogs' || rangeStr === '2 Backlog' || rangeStr === '2')
                        return backlogs === 2;
                    if (rangeStr === '3+ Backlogs' || rangeStr === '2+ Backlogs' || rangeStr === '3+ Critical' || rangeStr === '3+')
                        return backlogs >= 3;
                    return true;
                }
                return true;
            });
        }
        if (search) {
            records = records.filter((record) => record.rollNumber.toLowerCase().includes(search) ||
                record.name.toLowerCase().includes(search) ||
                record.email.toLowerCase().includes(search));
        }
        if (placementStatus === 'PLACED') {
            records = records.filter((record) => record.isPlaced);
        }
        else if (placementStatus === 'UNPLACED') {
            records = records.filter((record) => !record.isPlaced);
        }
        if (backlogsOnly) {
            records = records.filter((record) => record.activeBacklogs > 0);
        }
        const trajectory = req.query.trajectory ? String(req.query.trajectory).toUpperCase() : 'ALL';
        if (trajectory === 'UPGRADED') {
            records = records.filter((r) => r.overallTrajectory === 'UPGRADED' || r.cgpaStatus === 'UPGRADED' || r.attStatus === 'UPGRADED' || r.backlogStatus === 'UPGRADED');
        }
        else if (trajectory === 'DOWNGRADED') {
            records = records.filter((r) => r.overallTrajectory === 'DOWNGRADED' || r.cgpaStatus === 'DOWNGRADED' || r.attStatus === 'DOWNGRADED' || r.backlogStatus === 'DOWNGRADED');
        }
        records.sort((left, right) => {
            const leftValue = left[sortBy] ?? 0;
            const rightValue = right[sortBy] ?? 0;
            if (typeof leftValue === 'string' || typeof rightValue === 'string') {
                return sortOrder * String(leftValue).localeCompare(String(rightValue));
            }
            return sortOrder * (leftValue - rightValue);
        });
        const totalCount = records.length;
        const students = exportRows ? records : records.slice((page - 1) * limit, page * limit);
        res.status(200).json({
            students,
            totalCount,
            page: exportRows ? 1 : page,
            pageSize: exportRows ? totalCount : limit,
            sortBy,
            sortOrder: sortOrder === 1 ? 'asc' : 'desc',
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getInstitutionKpiStudents = getInstitutionKpiStudents;
const getInstitutionKpiStudentProfile = async (req, res) => {
    try {
        const studentId = String(req.query.studentId || '').trim();
        if (!studentId) {
            res.status(400).json({ message: 'studentId parameter is required.' });
            return;
        }
        const student = await Student_1.default.findById(studentId).populate('userId', 'name email role').lean();
        if (!student) {
            res.status(404).json({ message: 'Student profile not found.' });
            return;
        }
        const [academics, attendance, profile, achievements, certifications, cambridgeCertifications, activityCertifications, projects, extraCurriculars, coCurriculars, sportsActivities, leadershipActivities, codingChallenges, companies] = await Promise.all([
            Academic_1.default.find({ studentId }).sort({ semester: 1 }).lean(),
            Attendance_1.default.find({ studentId }).lean(),
            Profile_1.default.findOne({ studentId }).lean(),
            Achievement_1.default.find({ studentId }).sort({ date: -1 }).lean(),
            Certification_1.default.find({ studentId }).lean(),
            CambridgeCertification_1.default.find({ studentId }).lean(),
            ActivityCertification_1.default.find({ studentId }).lean(),
            Project_1.default.find({ studentId }).lean(),
            ExtraCurricularActivity_1.default.find({ studentId }).lean(),
            CoCurricularActivity_1.default.find({ studentId }).lean(),
            PhysicalFitnessActivity_1.default.find({ studentId }).lean(),
            LeadershipActivity_1.default.find({ studentId }).lean(),
            CodingChallenge_1.default.find({ studentId }).lean(),
            Company_1.default.find({}).lean(),
        ]);
        let counselorPhone = '';
        let counselorEmail = '';
        if (student.counselorEmpCode) {
            const counsellorDoc = await Counsellor_1.default.findOne({ empCode: student.counselorEmpCode }).populate('userId', 'email').lean();
            if (counsellorDoc) {
                counselorPhone = counsellorDoc.phone || '';
                counselorEmail = counsellorDoc.userId?.email || '';
            }
        }
        else if (student.counselorName) {
            const counsellorDoc = await Counsellor_1.default.findOne({ name: student.counselorName }).populate('userId', 'email').lean();
            if (counsellorDoc) {
                counselorPhone = counsellorDoc.phone || '';
                counselorEmail = counsellorDoc.userId?.email || '';
            }
        }
        const cgpa = calculateCGPA(academics);
        const currentYearAttendancePct = calculateAttendancePct(attendance, student.year);
        const cumulativeAttendancePct = calculateAttendancePct(attendance);
        const attendancePct = currentYearAttendancePct;
        const activeBacklogs = academics.reduce((sum, record) => sum + (record.activeBacklogs || 0), 0);
        const attendanceRisk = attendancePct < 60 ? 'HIGH' : attendancePct < 75 ? 'MEDIUM' : 'LOW';
        const cgpaRisk = cgpa < 5 ? 'HIGH' : cgpa < 7 ? 'MEDIUM' : 'LOW';
        const overallRisk = attendanceRisk === 'HIGH' || cgpaRisk === 'HIGH'
            ? 'HIGH'
            : attendanceRisk === 'MEDIUM' || cgpaRisk === 'MEDIUM'
                ? 'MEDIUM'
                : 'LOW';
        const subjectAttendanceMap = new Map();
        for (const record of attendance) {
            const key = record.subjectCode;
            const existing = subjectAttendanceMap.get(key);
            if (existing) {
                existing.attended += record.attended;
                existing.total += record.total;
            }
            else {
                subjectAttendanceMap.set(key, {
                    subjectName: record.subjectName,
                    attended: record.attended,
                    total: record.total,
                });
            }
        }
        const subjectAttendance = Array.from(subjectAttendanceMap.entries()).map(([subjectCode, value]) => ({
            subjectCode,
            subjectName: value.subjectName || subjectCode,
            attended: value.attended,
            total: value.total,
            pct: value.total > 0 ? Number(((value.attended / value.total) * 100).toFixed(1)) : 0,
            percentage: value.total > 0 ? Number(((value.attended / value.total) * 100).toFixed(1)) : 0,
        }));
        if (subjectAttendance.length === 0 && academics.length > 0) {
            const allSubjects = [];
            academics.forEach((ac) => {
                if (Array.isArray(ac.subjects)) {
                    allSubjects.push(...ac.subjects);
                }
            });
            if (allSubjects.length > 0) {
                const fallbackMap = new Map();
                allSubjects.forEach((sub) => {
                    const code = String(sub.code || sub.subjectCode || 'SUB').toUpperCase();
                    const name = String(sub.name || sub.subjectName || code);
                    if (!fallbackMap.has(code)) {
                        const total = 40;
                        const targetPct = attendancePct > 0 ? attendancePct : 75;
                        const attended = Math.round((targetPct / 100) * total);
                        fallbackMap.set(code, { subjectName: name, attended, total });
                    }
                });
                for (const [code, val] of fallbackMap.entries()) {
                    subjectAttendance.push({
                        subjectCode: code,
                        subjectName: val.subjectName,
                        attended: val.attended,
                        total: val.total,
                        pct: val.total > 0 ? Number(((val.attended / val.total) * 100).toFixed(1)) : 0,
                        percentage: val.total > 0 ? Number(((val.attended / val.total) * 100).toFixed(1)) : 0,
                    });
                }
            }
        }
        const codingAccounts = {
            leetcode: profile?.profiles?.leetcode || '',
            hackerrank: profile?.profiles?.hackerrank || '',
            codechef: profile?.profiles?.codechef || '',
            hackerearth: profile?.profiles?.hackerearth || '',
            github: profile?.profiles?.github || '',
            linkedin: profile?.profiles?.linkedin || '',
            portfolio: profile?.profiles?.portfolio || '',
        };
        const placementMap = buildInstitutionKpiPlacementMap(companies);
        const placement = placementMap.get(student._id.toString()) || { placedCompany: '', salaryPackage: 0 };
        const extractFileUrl = (doc) => {
            if (!doc)
                return '';
            return String(doc.certificateFile ||
                doc.certificateUrl ||
                doc.fileUrl ||
                doc.proofDocument ||
                doc.appointmentLetter ||
                doc.documentUrl ||
                doc.proofUrl ||
                doc.projectLink ||
                '').trim();
        };
        const certificationEntries = [
            ...certifications.map((cert) => ({
                _id: cert._id,
                name: cert.certificateName || cert.title || 'Certification',
                issuer: cert.provider || cert.issuer || 'N/A',
                category: cert.certificateCategory || 'Certification',
                score: cert.facultyApprovedScore !== undefined && cert.facultyApprovedScore !== null ? cert.facultyApprovedScore : (cert.calculatedScore || 0),
                fileUrl: extractFileUrl(cert),
                status: cert.status || 'APPROVED',
                academicYear: cert.academicYear,
                issueDate: cert.issueDate || cert.createdAt,
            })),
            ...cambridgeCertifications.map((cert) => ({
                _id: cert._id,
                name: cert.certificateName || 'Cambridge English Assessment',
                issuer: cert.provider || 'Cambridge',
                category: cert.certificateLevel || 'Cambridge Certification',
                score: cert.facultyApprovedScore !== undefined && cert.facultyApprovedScore !== null ? cert.facultyApprovedScore : (cert.calculatedScore || 0),
                fileUrl: extractFileUrl(cert),
                status: cert.status || 'APPROVED',
                academicYear: cert.academicYear,
                issueDate: cert.createdAt,
            })),
            ...activityCertifications.map((cert) => ({
                _id: cert._id,
                name: cert.activityName || cert.certificateName || cert.title || 'Activity Certification',
                issuer: cert.provider || cert.issuer || 'Activity',
                category: cert.activityLevel || cert.certificateCategory || 'Activity Certification',
                score: cert.facultyApprovedScore !== undefined && cert.facultyApprovedScore !== null ? cert.facultyApprovedScore : (cert.calculatedScore || 0),
                fileUrl: extractFileUrl(cert),
                status: cert.status || 'APPROVED',
                academicYear: cert.academicYear,
                issueDate: cert.createdAt,
            })),
            ...achievements.filter((a) => String(a.type || '').toUpperCase() === 'CERTIFICATION').map((cert) => ({
                _id: cert._id,
                name: cert.title,
                issuer: cert.issuer || cert.organizationName || 'N/A',
                category: 'Certification',
                score: cert.facultyApprovedScore !== undefined && cert.facultyApprovedScore !== null ? cert.facultyApprovedScore : (cert.calculatedScore || 0),
                fileUrl: extractFileUrl(cert),
                status: cert.status || 'APPROVED',
                academicYear: cert.academicYear,
                issueDate: cert.date || cert.createdAt,
            })),
        ];
        const projectEntries = [
            ...projects.map((p) => ({
                _id: p._id,
                title: p.title || p.projectTitle || 'Project',
                description: p.description || p.projectDescription || '',
                projectLink: p.projectLink || '',
                score: p.facultyApprovedScore !== undefined && p.facultyApprovedScore !== null ? p.facultyApprovedScore : (p.calculatedScore || 0),
                fileUrl: extractFileUrl(p),
                status: p.status || 'APPROVED',
                academicYear: p.academicYear,
                date: p.createdAt,
            })),
            ...achievements.filter((a) => String(a.type || '').toUpperCase() === 'PROJECT').map((p) => ({
                _id: p._id,
                title: p.title || 'Project',
                description: p.description || '',
                projectLink: p.projectLink || '',
                score: p.facultyApprovedScore !== undefined && p.facultyApprovedScore !== null ? p.facultyApprovedScore : (p.calculatedScore || 0),
                fileUrl: extractFileUrl(p),
                status: p.status || 'APPROVED',
                academicYear: p.academicYear,
                date: p.date || p.createdAt,
            }))
        ];
        const codingChallengeEntries = codingChallenges.map((c) => ({
            _id: c._id,
            title: c.contestName || c.title || `${c.platform || 'Coding'} Challenge`,
            platform: c.platform || 'Coding Platform',
            rank: c.rank || '—',
            score: c.facultyApprovedScore !== undefined && c.facultyApprovedScore !== null ? c.facultyApprovedScore : (c.calculatedScore || c.score || 0),
            fileUrl: extractFileUrl(c),
            status: c.status || 'APPROVED',
            academicYear: c.academicYear,
            date: c.createdAt,
        }));
        const coCurricularEntries = coCurriculars.map((c) => ({
            _id: c._id,
            title: c.activityName || c.title || 'Co-Curricular Activity',
            category: c.category || 'Co-Curricular',
            level: c.level || 'College/National',
            award: c.award || '',
            description: c.description || '',
            score: c.facultyApprovedScore !== undefined && c.facultyApprovedScore !== null ? c.facultyApprovedScore : (c.calculatedScore || 0),
            fileUrl: extractFileUrl(c),
            status: c.status || 'APPROVED',
            academicYear: c.academicYear,
            date: c.createdAt,
        }));
        const extraCurricularEntries = extraCurriculars.map((e) => ({
            _id: e._id,
            title: e.activityName || e.title || 'Extra-Curricular Activity',
            category: e.category || 'Extra-Curricular',
            level: e.level || 'College/State',
            award: e.award || '',
            description: e.description || '',
            score: e.facultyApprovedScore !== undefined && e.facultyApprovedScore !== null ? e.facultyApprovedScore : (e.calculatedScore || 0),
            fileUrl: extractFileUrl(e),
            status: e.status || 'APPROVED',
            academicYear: e.academicYear,
            date: e.createdAt,
        }));
        const leadershipEntries = leadershipActivities.map((l) => ({
            _id: l._id,
            title: l.role || l.title || 'Leadership Role',
            organization: l.organization || 'Department/Club',
            description: l.description || '',
            score: l.facultyApprovedScore !== undefined && l.facultyApprovedScore !== null ? l.facultyApprovedScore : (l.calculatedScore || 0),
            fileUrl: extractFileUrl(l),
            status: l.status || 'APPROVED',
            academicYear: l.academicYear,
            date: l.createdAt,
        }));
        const sportsEntries = sportsActivities.map((s) => ({
            _id: s._id,
            title: s.activityType || s.title || 'Sports / Fitness Activity',
            level: s.level || 'Inter-College / National',
            achievement: s.achievement || '',
            description: s.description || '',
            score: s.facultyApprovedScore !== undefined && s.facultyApprovedScore !== null ? s.facultyApprovedScore : (s.calculatedScore || 0),
            fileUrl: extractFileUrl(s),
            status: s.status || 'APPROVED',
            academicYear: s.academicYear,
            date: s.createdAt,
        }));
        const cambridgeEntries = cambridgeCertifications.map((c) => ({
            _id: c._id,
            name: c.certificateName || 'Cambridge English Assessment',
            certificateLevel: c.certificateLevel || 'B2 / C1',
            score: c.facultyApprovedScore !== undefined && c.facultyApprovedScore !== null ? c.facultyApprovedScore : (c.calculatedScore || c.score || 0),
            fileUrl: extractFileUrl(c),
            status: c.status || 'APPROVED',
            academicYear: c.academicYear,
            date: c.createdAt,
        }));
        const generalAchievements = achievements.map((a) => ({
            _id: a._id,
            title: a.title,
            type: a.type || a.category || 'ACHIEVEMENT',
            issuer: a.issuer || a.organizationName || 'N/A',
            description: a.description || '',
            score: a.facultyApprovedScore !== undefined && a.facultyApprovedScore !== null ? a.facultyApprovedScore : (a.calculatedScore || 0),
            fileUrl: extractFileUrl(a),
            status: a.status || 'APPROVED',
            academicYear: a.academicYear,
            date: a.date || a.createdAt,
        }));
        const unifiedAchievements = [
            ...generalAchievements,
            ...extraCurricularEntries.map((a) => ({ ...a, type: 'EXTRA_CURRICULAR', issuer: a.level || a.category })),
            ...coCurricularEntries.map((a) => ({ ...a, type: 'CO_CURRICULAR', issuer: a.level || a.category })),
            ...sportsEntries.map((a) => ({ ...a, type: 'SPORTS', issuer: a.level })),
            ...leadershipEntries.map((a) => ({ ...a, type: 'LEADERSHIP', issuer: a.organization })),
            ...codingChallengeEntries.map((a) => ({ ...a, type: 'CODING', issuer: a.platform })),
            ...projectEntries.map((p) => ({ ...p, type: 'PROJECT', issuer: p.projectLink || 'Project' })),
        ];
        const academicTrend = academics.map((record) => {
            const sem = Number(record.semester);
            const semAtt = attendance.filter((a) => Number(a.semester) === sem);
            const totalCls = semAtt.reduce((sum, a) => sum + (a.total || 0), 0);
            const totalAttd = semAtt.reduce((sum, a) => sum + (a.attended || 0), 0);
            const attPct = totalCls > 0 ? Number(((totalAttd / totalCls) * 100).toFixed(1)) : attendancePct;
            const yearNum = Math.ceil(sem / 2);
            const yrObj = (student.yearScores || []).find((y) => y.year === yearNum);
            const pScore = yrObj ? yrObj.score : Number(student.overallScore || 0);
            return {
                label: `Sem ${sem}`,
                sem: `Sem ${sem}`,
                semester: sem,
                sgpa: Number(record.sgpa || record.cgpa || 0),
                avgCgpa: Number(record.sgpa || record.cgpa || 0),
                attendancePct: attPct,
                avgAttendance: attPct,
                profileScore: pScore,
                avgProfileScore: pScore,
                backlogs: Number(record.activeBacklogs || 0),
                activeBacklogs: Number(record.activeBacklogs || 0),
            };
        });
        res.status(200).json({
            student: {
                id: student._id,
                name: student.userId?.name || 'Unknown',
                email: student.userId?.email || '',
                rollNumber: student.rollNumber,
                branch: student.branch,
                department: student.department,
                year: student.year,
                section: student.section,
                gender: student.gender || '',
                contactNumber: student.contactNumber || '',
                counselorName: student.counselorName || '',
                counselorEmpCode: student.counselorEmpCode || '',
                counselorPhone,
                counselorEmail,
                cgpa,
                attendancePct,
                activeBacklogs,
                profileScore: Number(student.overallScore || 0),
                overallScore: Number(student.overallScore || 0),
                yearScores: student.yearScores || [],
                profileCompletion: Number(profile?.profileCompletion || 0),
                resumeUrl: profile?.resumeUrl || '',
                skills: profile?.skills || { technical: [], soft: [] },
                profiles: profile?.profiles || {},
                isPlaced: !!placement.placedCompany,
                placedCompany: placement.placedCompany,
                salaryPackage: placement.salaryPackage,
                subjectAttendance,
                scholarshipInfo: {
                    initialConcession: Number(student.initialConcession || 0),
                    concessionPercentage: Number(student.concessionPercentage || 0),
                    scholarshipEligible: student.scholarshipEligible !== false,
                    statusHistory: student.scholarshipStatusHistory || []
                },
            },
            academics: academicTrend,
            certifications: certificationEntries,
            projects: projectEntries,
            codingChallenges: codingChallengeEntries,
            coCurriculars: coCurricularEntries,
            extraCurriculars: extraCurricularEntries,
            leadershipActivities: leadershipEntries,
            sportsActivities: sportsEntries,
            cambridgeCertifications: cambridgeEntries,
            achievements: generalAchievements,
            analytics: {
                attendanceRisk,
                cgpaRisk,
                overallRisk,
                subjectAttendance,
                academicTrend,
                certifications: certificationEntries,
                projects: projectEntries,
                codingChallenges: codingChallengeEntries,
                coCurriculars: coCurricularEntries,
                extraCurriculars: extraCurricularEntries,
                leadershipActivities: leadershipEntries,
                sportsActivities: sportsEntries,
                cambridgeCertifications: cambridgeEntries,
                achievements: generalAchievements,
                codingAccounts,
            },
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getInstitutionKpiStudentProfile = getInstitutionKpiStudentProfile;
// @desc    HOD Enterprise Search — per-student deep profile with certifications, attendance, risk, coding accounts
// @route   GET /api/analytics/hod/enterprise-search
// @access  Private (HOD, Admin)
const getHODEnterpriseSearch = async (req, res) => {
    try {
        const { q = '', department, year, section, attendanceFilter, cgpaFilter, page = '1', limit = '20', } = req.query;
        let deptFilter = department ? String(department) : undefined;
        if (req.user && req.user.role === 'HOD') {
            deptFilter = req.user.department || undefined;
        }
        const studentFilter = {
            ...buildDeptQuery(deptFilter),
        };
        if (year)
            studentFilter.year = Number(year);
        if (section)
            studentFilter.section = String(section);
        const queryStr = String(q).trim();
        if (queryStr) {
            const matchingUsers = await User_1.default.find({
                $or: [
                    { name: { $regex: queryStr, $options: 'i' } },
                    { email: { $regex: queryStr, $options: 'i' } },
                ],
            }).select('_id');
            const matchedUserIds = matchingUsers.map((u) => u._id);
            studentFilter.$or = [
                { rollNumber: { $regex: queryStr, $options: 'i' } },
                { userId: { $in: matchedUserIds } },
            ];
        }
        const pageNum = Math.max(1, parseInt(String(page)));
        const limitNum = Math.min(50, Math.max(1, parseInt(String(limit))));
        const skip = (pageNum - 1) * limitNum;
        const students = await Student_1.default.find(studentFilter)
            .populate('userId', 'name email')
            .sort({ rollNumber: 1 })
            .skip(skip)
            .limit(limitNum);
        const totalCount = await Student_1.default.countDocuments(studentFilter);
        const studentIds = students.map((s) => s._id);
        const [allAcademics, allAttendances, allProfiles, allCertifications] = await Promise.all([
            Academic_1.default.find({ studentId: { $in: studentIds } }).sort({ semester: 1 }),
            Attendance_1.default.find({ studentId: { $in: studentIds } }),
            Profile_1.default.find({ studentId: { $in: studentIds } }).select('studentId profiles codingMetrics resumeUrl profileCompletion'),
            Certification_1.default.find({ studentId: { $in: studentIds }, status: 'APPROVED' })
                .select('studentId certificateName provider certificateCategory completionDate facultyApprovedScore'),
        ]);
        const academicsMap = new Map();
        const attendancesMap = new Map();
        const profilesMap = new Map();
        const certsMap = new Map();
        for (const a of allAcademics) {
            const sid = a.studentId.toString();
            if (!academicsMap.has(sid))
                academicsMap.set(sid, []);
            academicsMap.get(sid).push(a);
        }
        for (const a of allAttendances) {
            const sid = a.studentId.toString();
            if (!attendancesMap.has(sid))
                attendancesMap.set(sid, []);
            attendancesMap.get(sid).push(a);
        }
        for (const p of allProfiles) {
            profilesMap.set(p.studentId.toString(), p);
        }
        for (const c of allCertifications) {
            const sid = c.studentId.toString();
            if (!certsMap.has(sid))
                certsMap.set(sid, []);
            certsMap.get(sid).push(c);
        }
        const results = [];
        for (const student of students) {
            const sId = student._id.toString();
            const academics = academicsMap.get(sId) || [];
            const attendance = attendancesMap.get(sId) || [];
            const profile = profilesMap.get(sId);
            const certifications = certsMap.get(sId) || [];
            const cgpa = calculateCGPA(academics);
            const attendancePct = calculateAttendancePct(attendance);
            const activeBacklogs = academics.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
            if (attendanceFilter === 'above80' && attendancePct <= 80)
                continue;
            if (attendanceFilter === 'below75' && attendancePct >= 75)
                continue;
            if (attendanceFilter === 'below60' && attendancePct >= 60)
                continue;
            if (cgpaFilter === 'above8' && cgpa < 8)
                continue;
            if (cgpaFilter === 'above7' && cgpa < 7)
                continue;
            if (cgpaFilter === 'below6' && cgpa >= 6)
                continue;
            const attendanceRisk = attendancePct < 60 ? 'HIGH' : attendancePct < 75 ? 'MEDIUM' : 'LOW';
            const cgpaRisk = cgpa < 5 ? 'HIGH' : cgpa < 7 ? 'MEDIUM' : 'LOW';
            const overallRisk = (attendanceRisk === 'HIGH' || cgpaRisk === 'HIGH') ? 'HIGH'
                : (attendanceRisk === 'MEDIUM' || cgpaRisk === 'MEDIUM') ? 'MEDIUM' : 'LOW';
            const subjectAttMap = new Map();
            for (const sub of attendance) {
                const code = sub.subjectCode;
                const ex = subjectAttMap.get(code);
                if (ex) {
                    ex.attended += sub.attended;
                    ex.total += sub.total;
                }
                else
                    subjectAttMap.set(code, { name: sub.subjectName, attended: sub.attended, total: sub.total });
            }
            const subjectAttendance = Array.from(subjectAttMap.entries()).map(([code, v]) => ({
                subjectCode: code,
                subjectName: v.name,
                attended: v.attended,
                total: v.total,
                pct: v.total > 0 ? Number(((v.attended / v.total) * 100).toFixed(1)) : 0,
            }));
            const maxAllowedSem = student.year === 1 ? 2 : student.year === 2 ? 2 : student.year === 3 ? 4 : 6;
            const sgpaTrend = academics
                .filter((a) => a.semester <= maxAllowedSem && a.sgpa > 0)
                .map((a) => ({ semester: a.semester, sgpa: a.sgpa }));
            const codingAccounts = {
                leetcode: profile?.profiles?.leetcode || '',
                hackerrank: profile?.profiles?.hackerrank || '',
                codechef: profile?.profiles?.codechef || '',
                hackerearth: profile?.profiles?.hackerearth || '',
                github: profile?.profiles?.github || '',
                linkedin: profile?.profiles?.linkedin || '',
                portfolio: profile?.profiles?.portfolio || '',
            };
            const codingMetrics = profile?.codingMetrics || {
                codechefChallenges: 0,
                hackerrankBadges: 0,
                hackerearthBadges: 0,
                leetcodeProblemsSolved: 0,
            };
            results.push({
                id: student._id,
                name: student.userId?.name || 'Unknown',
                email: student.userId?.email || '',
                rollNumber: student.rollNumber,
                department: student.department,
                branch: student.branch,
                year: student.year,
                section: student.section,
                cgpa,
                attendancePct,
                activeBacklogs,
                attendanceRisk,
                cgpaRisk,
                overallRisk,
                subjectAttendance,
                sgpaTrend,
                certifications: certifications.map((c) => ({
                    name: c.certificateName,
                    issuer: c.provider,
                    category: c.certificateCategory,
                    date: c.completionDate,
                    score: c.facultyApprovedScore,
                })),
                profiles: profile?.profiles || codingAccounts,
                codingAccounts,
                codingMetrics,
                profileCompletion: profile?.profileCompletion || 0,
            });
        }
        res.status(200).json({ results, totalCount, page: pageNum, totalPages: Math.ceil(totalCount / limitNum) });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getHODEnterpriseSearch = getHODEnterpriseSearch;
// @desc    HOD CGPA Trend — semester-over-semester improvement/decline per dept
// @route   GET /api/analytics/hod/cgpa-trend
// @access  Private (HOD, Admin)
const getHODCgpaTrend = async (req, res) => {
    try {
        let deptFilter = req.query.department ? String(req.query.department) : undefined;
        if (req.user && req.user.role === 'HOD')
            deptFilter = req.user.department || undefined;
        const yearFilter = req.query.year ? String(req.query.year) : undefined;
        const cacheKey = `hod:cgpatrend:${deptFilter || 'ALL'}:${yearFilter || 'ALL'}`;
        const cached = await cacheGet(cacheKey);
        if (cached) {
            res.status(200).json(cached);
            return;
        }
        const studentFilter = {
            ...buildDeptQuery(deptFilter),
        };
        let maxSem = 6;
        if (yearFilter && yearFilter !== 'ALL' && yearFilter !== 'all') {
            const yNum = Number(yearFilter);
            if (!isNaN(yNum) && yNum >= 1 && yNum <= 4) {
                studentFilter.year = yNum;
                if (yNum === 1)
                    maxSem = 2;
                else if (yNum === 2)
                    maxSem = 2;
                else if (yNum === 3)
                    maxSem = 4;
                else if (yNum === 4)
                    maxSem = 6;
            }
        }
        const students = await Student_1.default.find(studentFilter).select('_id');
        const studentIds = students.map((s) => s._id);
        const allAcademics = await Academic_1.default.find({ studentId: { $in: studentIds } }).sort({ semester: 1 });
        const acadMap = new Map();
        for (const a of allAcademics) {
            const sid = a.studentId.toString();
            if (!acadMap.has(sid))
                acadMap.set(sid, []);
            acadMap.get(sid).push({ semester: a.semester, sgpa: a.sgpa });
        }
        const semPairStats = {};
        for (const [, semesters] of acadMap.entries()) {
            const validSems = semesters.filter(s => s.sgpa !== undefined && s.sgpa !== null && s.sgpa > 0 && s.semester <= maxSem);
            const sorted = [...validSems].sort((a, b) => a.semester - b.semester);
            for (let i = 1; i < sorted.length; i++) {
                const prev = sorted[i - 1];
                const curr = sorted[i];
                if (curr.semester - prev.semester !== 1)
                    continue; // Only consecutive semesters
                const key = `Sem ${prev.semester}→${curr.semester}`;
                if (!semPairStats[key])
                    semPairStats[key] = { improved: 0, declined: 0, stable: 0 };
                const diff = curr.sgpa - prev.sgpa;
                if (diff > 0.1)
                    semPairStats[key].improved++;
                else if (diff < -0.1)
                    semPairStats[key].declined++;
                else
                    semPairStats[key].stable++;
            }
        }
        const trend = Object.entries(semPairStats).map(([label, stats]) => ({ label, ...stats }));
        const result = { trend, department: deptFilter || 'All' };
        await cacheSet(cacheKey, result, TTL_5MIN);
        res.status(200).json(result);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getHODCgpaTrend = getHODCgpaTrend;
// @desc    Get Semester-to-Semester Multi-Aspect Performance Progression Trend (SGPA, Attendance, Backlogs, Composite)
// @route   GET /api/analytics/semester-aspects-trend
// @access  Public / Authenticated (HOD, ADMIN, FACULTY, COUNSELLOR)
const getSemesterAspectsTrend = async (req, res) => {
    try {
        let deptFilter = req.query.department ? String(req.query.department) : undefined;
        if (req.user && req.user.role === 'HOD')
            deptFilter = req.user.department || undefined;
        const yearFilter = req.query.year ? String(req.query.year) : undefined;
        const sectionFilter = req.query.section ? String(req.query.section) : undefined;
        const cacheKey = `analytics:semester-aspects-trend:${deptFilter || 'ALL'}:${yearFilter || 'ALL'}:${sectionFilter || 'ALL'}`;
        const cached = await cacheGet(cacheKey);
        if (cached) {
            res.status(200).json(cached);
            return;
        }
        const studentFilter = {
            ...buildDeptQuery(deptFilter),
        };
        if (sectionFilter && sectionFilter !== 'ALL' && sectionFilter !== 'all') {
            const sections = sectionFilter.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
            if (sections.length === 1)
                studentFilter.section = sections[0];
            else if (sections.length > 1)
                studentFilter.section = { $in: sections };
        }
        let maxSem = 6;
        if (yearFilter && yearFilter !== 'ALL' && yearFilter !== 'all') {
            const yNum = Number(yearFilter);
            if (!isNaN(yNum) && yNum >= 1 && yNum <= 4) {
                studentFilter.year = yNum;
                // 2nd years are currently studying sem 3, so completed semesters are only 1 and 2
                if (yNum === 1)
                    maxSem = 2;
                else if (yNum === 2)
                    maxSem = 2;
                else if (yNum === 3)
                    maxSem = 4;
                else if (yNum === 4)
                    maxSem = 6;
            }
        }
        const students = await Student_1.default.find(studentFilter)
            .populate('userId', 'name email')
            .lean();
        const studentIds = students.map((s) => s._id);
        const studentMap = new Map();
        students.forEach((s) => studentMap.set(s._id.toString(), s));
        const [allAcademics, allAttendances] = await Promise.all([
            Academic_1.default.find({ studentId: { $in: studentIds } }).sort({ semester: 1 }).lean(),
            Attendance_1.default.find({ studentId: { $in: studentIds } }).sort({ semester: 1 }).lean(),
        ]);
        // Student records mapped by studentId -> semester -> data
        const studentAcadMap = new Map();
        for (const a of allAcademics) {
            const sid = a.studentId.toString();
            if (!studentAcadMap.has(sid))
                studentAcadMap.set(sid, new Map());
            studentAcadMap.get(sid).set(Number(a.semester), a);
        }
        const studentAttMap = new Map();
        for (const att of allAttendances) {
            const sid = att.studentId.toString();
            if (!studentAttMap.has(sid))
                studentAttMap.set(sid, new Map());
            studentAttMap.get(sid).set(Number(att.semester), att);
        }
        // ── 1. Calculate Semester Aggregates (Sem 1 up to maxSem) ──
        const semestersAgg = [];
        for (let sem = 1; sem <= maxSem; sem++) {
            const semSgpas = [];
            const semBacklogs = [];
            const semProfileScores = [];
            let excellentCount = 0;
            let moderateCount = 0;
            let strugglingCount = 0;
            let totalAttended = 0;
            let totalClasses = 0;
            let lowAttCount = 0;
            let attRecordsCount = 0;
            for (const s of students) {
                const sid = s._id.toString();
                const ac = studentAcadMap.get(sid)?.get(sem);
                const att = studentAttMap.get(sid)?.get(sem);
                let sgpa = 0;
                let backlogs = 0;
                let pct = 0;
                if (ac) {
                    const rawSgpa = Number(ac.sgpa || 0);
                    backlogs = Number(ac.activeBacklogs || 0);
                    semBacklogs.push(backlogs);
                    // Only count positive, valid SGPA
                    if (rawSgpa > 0) {
                        sgpa = rawSgpa;
                        semSgpas.push(sgpa);
                        if (sgpa >= 8.5)
                            excellentCount++;
                        else if (sgpa >= 5.0 && backlogs === 0)
                            moderateCount++;
                        else
                            strugglingCount++;
                    }
                }
                if (att) {
                    const attended = Number(att.attended || 0);
                    const total = Number(att.total || 0);
                    pct = total > 0 ? (attended / total) * 100 : (Number(att.percentage) || 0);
                    if (total > 0 || pct > 0) {
                        attRecordsCount++;
                        totalAttended += attended;
                        totalClasses += total;
                        if (pct < 75)
                            lowAttCount++;
                    }
                }
                if (sgpa > 0 || pct > 0) {
                    const effSgpa = sgpa > 0 ? sgpa : 6.0;
                    const effPct = pct > 0 ? pct : 75;
                    const semScore = Number(Math.min(100, Math.max(0, (effSgpa * 10) * 0.55 + effPct * 0.45 - (backlogs * 5))).toFixed(1));
                    semProfileScores.push(semScore);
                }
            }
            if (semSgpas.length > 0 || attRecordsCount > 0) {
                const count = semSgpas.length;
                const avgSgpa = count > 0 ? Number((semSgpas.reduce((a, b) => a + b, 0) / count).toFixed(2)) : 0;
                const avgAttendance = totalClasses > 0 ? Number(((totalAttended / totalClasses) * 100).toFixed(1)) : 0;
                const totalBacklogs = semBacklogs.reduce((a, b) => a + b, 0);
                const studentsWithBacklogs = semBacklogs.filter(b => b > 0).length;
                const backlogFreeStudents = (count || students.length) - studentsWithBacklogs;
                const avgBacklogsPerStudent = count > 0 ? totalBacklogs / count : 0;
                const avgProfileScore = semProfileScores.length > 0 ? Number((semProfileScores.reduce((a, b) => a + b, 0) / semProfileScores.length).toFixed(1)) : 0;
                // Composite Performance Index (0-100)
                const compositeIndex = Number(Math.min(100, Math.max(0, (avgSgpa * 10) * 0.5 + (avgAttendance) * 0.4 - (avgBacklogsPerStudent * 4))).toFixed(1));
                semestersAgg.push({
                    semester: sem,
                    semLabel: `Sem ${sem}`,
                    studentCount: count || attRecordsCount,
                    avgSgpa,
                    avgProfileScore,
                    sgpaDistribution: {
                        excellent: excellentCount,
                        moderate: moderateCount,
                        struggling: strugglingCount,
                        excellentPct: count > 0 ? Number(((excellentCount / count) * 100).toFixed(1)) : 0,
                        moderatePct: count > 0 ? Number(((moderateCount / count) * 100).toFixed(1)) : 0,
                        strugglingPct: count > 0 ? Number(((strugglingCount / count) * 100).toFixed(1)) : 0,
                    },
                    avgAttendance,
                    lowAttendanceCount: lowAttCount,
                    lowAttendancePct: attRecordsCount > 0 ? Number(((lowAttCount / attRecordsCount) * 100).toFixed(1)) : 0,
                    totalBacklogs,
                    studentsWithBacklogs,
                    backlogFreeStudents,
                    compositeIndex,
                });
            }
        }
        // ── 2. Calculate Semester-to-Semester Transitions ──
        const transitions = [];
        const availableSems = semestersAgg.map(s => s.semester);
        for (let i = 0; i < availableSems.length - 1; i++) {
            const sA = availableSems[i];
            const sB = availableSems[i + 1];
            // Eligible students with data in both semesters
            const sgpaEligibleStudents = [];
            const profileEligibleStudents = [];
            const attEligibleStudents = [];
            const backlogEligibleStudents = [];
            const underperformingStudents = [];
            let sgpaImproved = 0;
            let sgpaCriticalDrop = 0; // Drop >= 0.5 SGPA (Underperforming)
            let sgpaModerateDecline = 0; // Drop between 0.1 and 0.5
            let sgpaMarginalOk = 0; // Drop <= 0.1 (OK)
            let sgpaStable = 0;
            let profileImproved = 0;
            let profileCriticalDrop = 0; // Drop >= 5.0 pts
            let profileModerateDecline = 0;
            let profileMarginalOk = 0;
            let profileStable = 0;
            let attImproved = 0;
            let attCriticalDrop = 0; // Drop >= 5% or dropped below 75%
            let attModerateDecline = 0;
            let attStable = 0;
            let backlogCleared = 0;
            let backlogIncreased = 0;
            let backlogStable = 0;
            for (const s of students) {
                const sid = s._id.toString();
                const acA = studentAcadMap.get(sid)?.get(sA);
                const acB = studentAcadMap.get(sid)?.get(sB);
                const attA = studentAttMap.get(sid)?.get(sA);
                const attB = studentAttMap.get(sid)?.get(sB);
                const studentName = s.userId?.name || s.name || s.rollNumber;
                const studentUnderperformFlags = [];
                const underperformReasons = [];
                let valA = 0;
                let valB = 0;
                let sDiff = 0;
                let sStatus = 'STABLE';
                let bValA = 0;
                let bValB = 0;
                // SGPA Comparison (Only when BOTH semesters have valid grades > 0)
                const hasValidSgpa = acA && acB && Number(acA.sgpa || 0) > 0 && Number(acB.sgpa || 0) > 0;
                if (hasValidSgpa) {
                    valA = Number(acA.sgpa);
                    valB = Number(acB.sgpa);
                    sDiff = Number((valB - valA).toFixed(2));
                    if (sDiff > 0.1) {
                        sStatus = 'IMPROVED';
                        sgpaImproved++;
                    }
                    else if (sDiff <= -0.5) {
                        sStatus = 'CRITICAL_DROP';
                        sgpaCriticalDrop++;
                        studentUnderperformFlags.push('CRITICAL_SGPA_DROP');
                        underperformReasons.push(`SGPA dropped by ${Math.abs(sDiff).toFixed(2)} (${valA.toFixed(2)} → ${valB.toFixed(2)})`);
                    }
                    else if (sDiff < -0.1) {
                        sStatus = 'MODERATE_DECLINE';
                        sgpaModerateDecline++;
                        studentUnderperformFlags.push('MODERATE_SGPA_DROP');
                        underperformReasons.push(`SGPA dipped by ${Math.abs(sDiff).toFixed(2)} (${valA.toFixed(2)} → ${valB.toFixed(2)})`);
                    }
                    else if (sDiff < 0) {
                        sStatus = 'MARGINAL_DIP';
                        sgpaMarginalOk++;
                    }
                    else {
                        sStatus = 'STABLE';
                        sgpaStable++;
                    }
                    sgpaEligibleStudents.push({
                        studentId: sid,
                        rollNumber: s.rollNumber,
                        name: studentName,
                        department: s.department,
                        year: s.year,
                        section: s.section || 'A',
                        fromValue: valA,
                        toValue: valB,
                        diff: sDiff,
                        status: sStatus,
                        isUnderperforming: sDiff <= -0.5,
                    });
                }
                // Backlogs comparison
                if (acA && acB && (Number(acA.sgpa || 0) > 0 || Number(acB.sgpa || 0) > 0 || (acA.activeBacklogs !== undefined && acB.activeBacklogs !== undefined))) {
                    bValA = Number(acA.activeBacklogs || 0);
                    bValB = Number(acB.activeBacklogs || 0);
                    const bDiff = bValB - bValA; // negative means backlogs reduced (improvement)
                    let bStatus = 'STABLE';
                    if (bDiff < 0) {
                        bStatus = 'CLEARED';
                        backlogCleared++;
                    }
                    else if (bDiff > 0) {
                        bStatus = 'INCREASED';
                        backlogIncreased++;
                        studentUnderperformFlags.push('NEW_BACKLOGS');
                        underperformReasons.push(`Incurred +${bDiff} active arrears (${bValA} → ${bValB})`);
                    }
                    else {
                        bStatus = 'STABLE';
                        backlogStable++;
                    }
                    backlogEligibleStudents.push({
                        studentId: sid,
                        rollNumber: s.rollNumber,
                        name: studentName,
                        department: s.department,
                        year: s.year,
                        section: s.section || 'A',
                        fromValue: bValA,
                        toValue: bValB,
                        diff: bDiff,
                        status: bStatus,
                        isUnderperforming: bDiff > 0,
                    });
                }
                let pctA = 0;
                let pctB = 0;
                let aDiff = 0;
                let aStatus = 'STABLE';
                const hasValidAtt = attA && attB && (Number(attA.total || 0) > 0 || Number(attA.percentage || 0) > 0) && (Number(attB.total || 0) > 0 || Number(attB.percentage || 0) > 0);
                if (hasValidAtt) {
                    pctA = attA.total > 0 ? (attA.attended / attA.total) * 100 : Number(attA.percentage || 0);
                    pctB = attB.total > 0 ? (attB.attended / attB.total) * 100 : Number(attB.percentage || 0);
                    aDiff = Number((pctB - pctA).toFixed(1));
                    if (aDiff > 1.0) {
                        aStatus = 'IMPROVED';
                        attImproved++;
                    }
                    else if (aDiff <= -5.0 || pctB < 75) {
                        aStatus = 'CRITICAL_DROP';
                        attCriticalDrop++;
                        studentUnderperformFlags.push('ATTENDANCE_DROP');
                        underperformReasons.push(`Attendance dropped by ${Math.abs(aDiff).toFixed(1)}% (${pctA.toFixed(1)}% → ${pctB.toFixed(1)}%)`);
                    }
                    else if (aDiff < -1.0) {
                        aStatus = 'MODERATE_DECLINE';
                        attModerateDecline++;
                    }
                    else {
                        aStatus = 'STABLE';
                        attStable++;
                    }
                    attEligibleStudents.push({
                        studentId: sid,
                        rollNumber: s.rollNumber,
                        name: studentName,
                        department: s.department,
                        year: s.year,
                        section: s.section || 'A',
                        fromValue: Number(pctA.toFixed(1)),
                        toValue: Number(pctB.toFixed(1)),
                        diff: aDiff,
                        status: aStatus,
                        isUnderperforming: aDiff <= -5.0 || pctB < 75,
                    });
                }
                // Profile Score Calculation for student in Sem A and Sem B
                if (hasValidSgpa || hasValidAtt) {
                    const pValA = valA > 0 ? valA : 6.0;
                    const pValB = valB > 0 ? valB : 6.0;
                    const pPctA = pctA > 0 ? pctA : 75;
                    const pPctB = pctB > 0 ? pctB : 75;
                    const pScoreA = Number(Math.min(100, Math.max(0, (pValA * 10) * 0.55 + pPctA * 0.45 - (bValA * 5))).toFixed(1));
                    const pScoreB = Number(Math.min(100, Math.max(0, (pValB * 10) * 0.55 + pPctB * 0.45 - (bValB * 5))).toFixed(1));
                    const pDiff = Number((pScoreB - pScoreA).toFixed(1));
                    let pStatus = 'STABLE';
                    if (pDiff > 2.0) {
                        pStatus = 'IMPROVED';
                        profileImproved++;
                    }
                    else if (pDiff <= -5.0) {
                        pStatus = 'CRITICAL_DROP';
                        profileCriticalDrop++;
                        studentUnderperformFlags.push('CRITICAL_PROFILE_DROP');
                        underperformReasons.push(`Profile Score dropped by ${Math.abs(pDiff).toFixed(1)} pts (${pScoreA} → ${pScoreB})`);
                    }
                    else if (pDiff < -1.0) {
                        pStatus = 'MODERATE_DECLINE';
                        profileModerateDecline++;
                        studentUnderperformFlags.push('MODERATE_PROFILE_DROP');
                    }
                    else if (pDiff < 0) {
                        pStatus = 'MARGINAL_DIP';
                        profileMarginalOk++;
                    }
                    else {
                        pStatus = 'STABLE';
                        profileStable++;
                    }
                    profileEligibleStudents.push({
                        studentId: sid,
                        rollNumber: s.rollNumber,
                        name: studentName,
                        department: s.department,
                        year: s.year,
                        section: s.section || 'A',
                        fromValue: pScoreA,
                        toValue: pScoreB,
                        diff: pDiff,
                        status: pStatus,
                        isUnderperforming: pDiff <= -5.0,
                    });
                }
                // Add to Underperforming Students roster if ANY critical drop occurred
                if (studentUnderperformFlags.length > 0) {
                    underperformingStudents.push({
                        studentId: sid,
                        rollNumber: s.rollNumber,
                        name: studentName,
                        department: s.department,
                        year: s.year,
                        section: s.section || 'A',
                        sgpaFrom: valA,
                        sgpaTo: valB,
                        sgpaDiff: sDiff,
                        sgpaStatus: sStatus,
                        profileFrom: valA > 0 ? Number(Math.min(100, Math.max(0, (valA * 10) * 0.55 + (pctA || 75) * 0.45 - (bValA * 5))).toFixed(1)) : 0,
                        profileTo: valB > 0 ? Number(Math.min(100, Math.max(0, (valB * 10) * 0.55 + (pctB || 75) * 0.45 - (bValB * 5))).toFixed(1)) : 0,
                        profileDiff: sDiff,
                        profileStatus: sStatus,
                        attFrom: Number(pctA.toFixed(1)),
                        attTo: Number(pctB.toFixed(1)),
                        attDiff: aDiff,
                        attStatus: aStatus,
                        backlogsFrom: acA ? Number(acA.activeBacklogs || 0) : 0,
                        backlogsTo: acB ? Number(acB.activeBacklogs || 0) : 0,
                        underperformFlags: studentUnderperformFlags,
                        primaryReason: underperformReasons.join(' • '),
                        severity: studentUnderperformFlags.includes('CRITICAL_SGPA_DROP') || studentUnderperformFlags.includes('CRITICAL_PROFILE_DROP') || studentUnderperformFlags.includes('NEW_BACKLOGS') ? 'HIGH' : 'MEDIUM',
                    });
                }
            }
            const aggA = semestersAgg.find(s => s.semester === sA);
            const aggB = semestersAgg.find(s => s.semester === sB);
            const sgpaDelta = aggA && aggB ? Number((aggB.avgSgpa - aggA.avgSgpa).toFixed(2)) : 0;
            const profileDelta = aggA && aggB ? Number((aggB.avgProfileScore - aggA.avgProfileScore).toFixed(1)) : 0;
            const attDelta = aggA && aggB ? Number((aggB.avgAttendance - aggA.avgAttendance).toFixed(1)) : 0;
            const backlogDelta = aggA && aggB ? aggB.totalBacklogs - aggA.totalBacklogs : 0;
            const compositeDelta = aggA && aggB ? Number((aggB.compositeIndex - aggA.compositeIndex).toFixed(1)) : 0;
            const totalSgpaStudents = sgpaEligibleStudents.length || 1;
            const totalProfileStudents = profileEligibleStudents.length || 1;
            const totalAttStudents = attEligibleStudents.length || 1;
            const totalBacklogStudents = backlogEligibleStudents.length || 1;
            transitions.push({
                fromSem: sA,
                toSem: sB,
                transitionLabel: `Sem ${sA} → Sem ${sB}`,
                eligibleStudentsCount: sgpaEligibleStudents.length,
                aspects: {
                    sgpa: {
                        fromAvg: aggA?.avgSgpa || 0,
                        toAvg: aggB?.avgSgpa || 0,
                        delta: sgpaDelta,
                        trend: sgpaDelta > 0.05 ? 'INCREASED' : sgpaDelta < -0.05 ? 'DECREASED' : 'STABLE',
                        improvedCount: sgpaImproved,
                        improvedPct: Number(((sgpaImproved / totalSgpaStudents) * 100).toFixed(1)),
                        criticalDropCount: sgpaCriticalDrop,
                        criticalDropPct: Number(((sgpaCriticalDrop / totalSgpaStudents) * 100).toFixed(1)),
                        moderateDeclineCount: sgpaModerateDecline,
                        moderateDeclinePct: Number(((sgpaModerateDecline / totalSgpaStudents) * 100).toFixed(1)),
                        marginalOkCount: sgpaMarginalOk,
                        declinedCount: sgpaCriticalDrop + sgpaModerateDecline,
                        declinedPct: Number((((sgpaCriticalDrop + sgpaModerateDecline) / totalSgpaStudents) * 100).toFixed(1)),
                        stableCount: sgpaStable + sgpaMarginalOk,
                        stablePct: Number((((sgpaStable + sgpaMarginalOk) / totalSgpaStudents) * 100).toFixed(1)),
                        students: sgpaEligibleStudents,
                    },
                    profileScore: {
                        fromAvg: aggA?.avgProfileScore || 0,
                        toAvg: aggB?.avgProfileScore || 0,
                        delta: profileDelta,
                        trend: profileDelta > 0.5 ? 'INCREASED' : profileDelta < -0.5 ? 'DECREASED' : 'STABLE',
                        improvedCount: profileImproved,
                        improvedPct: Number(((profileImproved / totalProfileStudents) * 100).toFixed(1)),
                        criticalDropCount: profileCriticalDrop,
                        criticalDropPct: Number(((profileCriticalDrop / totalProfileStudents) * 100).toFixed(1)),
                        moderateDeclineCount: profileModerateDecline,
                        declinedCount: profileCriticalDrop + profileModerateDecline,
                        declinedPct: Number((((profileCriticalDrop + profileModerateDecline) / totalProfileStudents) * 100).toFixed(1)),
                        stableCount: profileStable + profileMarginalOk,
                        stablePct: Number((((profileStable + profileMarginalOk) / totalProfileStudents) * 100).toFixed(1)),
                        students: profileEligibleStudents,
                    },
                    attendance: {
                        fromAvg: aggA?.avgAttendance || 0,
                        toAvg: aggB?.avgAttendance || 0,
                        delta: attDelta,
                        trend: attDelta > 0.5 ? 'INCREASED' : attDelta < -0.5 ? 'DECREASED' : 'STABLE',
                        improvedCount: attImproved,
                        improvedPct: Number(((attImproved / totalAttStudents) * 100).toFixed(1)),
                        criticalDropCount: attCriticalDrop,
                        criticalDropPct: Number(((attCriticalDrop / totalAttStudents) * 100).toFixed(1)),
                        moderateDeclineCount: attModerateDecline,
                        declinedCount: attCriticalDrop + attModerateDecline,
                        declinedPct: Number((((attCriticalDrop + attModerateDecline) / totalAttStudents) * 100).toFixed(1)),
                        stableCount: attStable,
                        stablePct: Number(((attStable / totalAttStudents) * 100).toFixed(1)),
                        students: attEligibleStudents,
                    },
                    backlogs: {
                        fromTotal: aggA?.totalBacklogs || 0,
                        toTotal: aggB?.totalBacklogs || 0,
                        delta: backlogDelta,
                        trend: backlogDelta < 0 ? 'CLEARED' : backlogDelta > 0 ? 'INCREASED' : 'STABLE',
                        improvedCount: backlogCleared,
                        improvedPct: Number(((backlogCleared / totalBacklogStudents) * 100).toFixed(1)),
                        declinedCount: backlogIncreased,
                        declinedPct: Number(((backlogIncreased / totalBacklogStudents) * 100).toFixed(1)),
                        stableCount: backlogStable,
                        stablePct: Number(((backlogStable / totalBacklogStudents) * 100).toFixed(1)),
                        students: backlogEligibleStudents,
                    },
                    composite: {
                        fromScore: aggA?.compositeIndex || 0,
                        toScore: aggB?.compositeIndex || 0,
                        delta: compositeDelta,
                        trend: compositeDelta > 0.5 ? 'INCREASED' : compositeDelta < -0.5 ? 'DECREASED' : 'STABLE',
                        momentumStatus: compositeDelta >= 2
                            ? 'STRONG_GROWTH'
                            : compositeDelta >= 0.5
                                ? 'MODERATE_GROWTH'
                                : compositeDelta <= -2
                                    ? 'CRITICAL_DROP'
                                    : compositeDelta <= -0.5
                                        ? 'DECLINING'
                                        : 'STEADY',
                    },
                    underperformance: {
                        totalUnderperformingCount: underperformingStudents.length,
                        criticalSgpaDropCount: sgpaCriticalDrop,
                        criticalProfileDropCount: profileCriticalDrop,
                        attendanceDropCount: attCriticalDrop,
                        newBacklogsCount: backlogIncreased,
                        students: underperformingStudents,
                    },
                },
            });
        }
        // ── 3. High-Level Summary Matrix ──
        const summary = {
            totalStudentsAnalyzed: students.length,
            activeDepartment: deptFilter || 'All Departments',
            activeYear: yearFilter || 'All Years',
            semestersCount: semestersAgg.length,
            transitionsCount: transitions.length,
            latestTransition: transitions[transitions.length - 1] || null,
            fastestImprovingSem: [...transitions].sort((a, b) => b.aspects.composite.delta - a.aspects.composite.delta)[0]?.transitionLabel || 'N/A',
            highestRiskDropSem: [...transitions].sort((a, b) => a.aspects.composite.delta - b.aspects.composite.delta)[0]?.transitionLabel || 'N/A',
        };
        const result = {
            semesters: semestersAgg,
            transitions,
            summary,
        };
        await cacheSet(cacheKey, result, TTL_5MIN);
        res.status(200).json(result);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getSemesterAspectsTrend = getSemesterAspectsTrend;
// @desc    Get dedicated statistics and student metrics for Year Coordinators
// @route   GET /api/analytics/year-coordinator
// @access  Private (FACULTY, HOD, ADMIN)
const getYearCoordinatorStats = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const currentUser = await User_1.default.findById(req.user.id);
        const assignedYear = currentUser?.assignedYear || null;
        // Determine target year (Support 'ALL' or specific numeric year 1..4)
        let targetYear = assignedYear;
        const reqYearStr = String(req.query.year || '').toUpperCase();
        if (reqYearStr === 'ALL') {
            targetYear = 'ALL';
        }
        else if (req.query.year) {
            const parsed = Number(req.query.year);
            if ([1, 2, 3, 4].includes(parsed)) {
                targetYear = parsed;
            }
        }
        // Parse section filter (supports array or comma-separated string for multi-selection)
        let selectedSections = [];
        const rawSection = req.query.sections || req.query.section;
        if (Array.isArray(rawSection)) {
            selectedSections = rawSection.map(s => String(s).trim()).filter(s => s && s.toUpperCase() !== 'ALL');
        }
        else if (rawSection && String(rawSection).toUpperCase() !== 'ALL') {
            selectedSections = String(rawSection).split(',').map(s => s.trim()).filter(s => s && s.toUpperCase() !== 'ALL');
        }
        const filter = {};
        if (targetYear && targetYear !== 'ALL') {
            filter.year = Number(targetYear);
        }
        if (selectedSections.length === 1) {
            filter.section = selectedSections[0];
        }
        else if (selectedSections.length > 1) {
            filter.section = { $in: selectedSections };
        }
        // Fetch all matching students
        const students = await Student_1.default.find(filter).lean();
        const studentIds = students.map(s => s._id);
        // Get available sections for section dropdown filter
        const sectionQuery = (targetYear && targetYear !== 'ALL') ? { year: Number(targetYear) } : {};
        const allSections = await Student_1.default.distinct('section', sectionQuery);
        const sortedSections = allSections.map(s => String(s)).sort((a, b) => {
            const na = Number(a), nb = Number(b);
            if (!isNaN(na) && !isNaN(nb))
                return na - nb;
            return a.localeCompare(b);
        });
        // Fetch profiles
        const profiles = await Profile_1.default.find({ studentId: { $in: studentIds } }).lean();
        const profileMap = new Map(profiles.map(p => [p.studentId.toString(), p]));
        // Helper for achievement counts
        const getCountMap = async (Model) => {
            const counts = await Model.aggregate([
                { $match: { studentId: { $in: studentIds } } },
                { $group: { _id: '$studentId', count: { $sum: 1 } } }
            ]);
            return new Map(counts.map((c) => [c._id.toString(), c.count]));
        };
        const [certCounts, cambCounts, projCounts, codeCounts, leadCounts, coCounts, extraCounts, sportsCounts, actCertCounts,] = await Promise.all([
            getCountMap(Certification_1.default),
            getCountMap(CambridgeCertification_1.default),
            getCountMap(Project_1.default),
            getCountMap(CodingChallenge_1.default),
            getCountMap(LeadershipActivity_1.default),
            getCountMap(CoCurricularActivity_1.default),
            getCountMap(ExtraCurricularActivity_1.default),
            getCountMap(PhysicalFitnessActivity_1.default),
            getCountMap(ActivityCertification_1.default),
        ]);
        let profileCompletedCount = 0;
        let zeroAchievementCount = 0;
        let oneAchievementCount = 0;
        let multiAchievementCount = 0;
        const studentList = students.map(s => {
            const sId = s._id.toString();
            const profile = profileMap.get(sId);
            const profileCompletion = profile?.profileCompletion || 0;
            const totalAchievements = (certCounts.get(sId) || 0)
                + (cambCounts.get(sId) || 0)
                + (projCounts.get(sId) || 0)
                + (codeCounts.get(sId) || 0)
                + (leadCounts.get(sId) || 0)
                + (coCounts.get(sId) || 0)
                + (extraCounts.get(sId) || 0)
                + (sportsCounts.get(sId) || 0)
                + (actCertCounts.get(sId) || 0);
            const isProfileFilled = profileCompletion >= 40;
            if (isProfileFilled)
                profileCompletedCount++;
            if (totalAchievements === 0) {
                zeroAchievementCount++;
            }
            else if (totalAchievements === 1) {
                oneAchievementCount++;
            }
            else {
                multiAchievementCount++;
            }
            return {
                id: s._id,
                rollNumber: s.rollNumber,
                name: s.name || profile?.name || s.rollNumber,
                year: s.year,
                section: s.section,
                contactNumber: s.contactNumber || 'N/A',
                department: s.department,
                branch: s.branch,
                profileCompletion,
                isProfileFilled,
                totalAchievements,
                achievementCategoryBreakdown: {
                    certifications: certCounts.get(sId) || 0,
                    cambridge: cambCounts.get(sId) || 0,
                    projects: projCounts.get(sId) || 0,
                    codingChallenges: codeCounts.get(sId) || 0,
                    leadership: leadCounts.get(sId) || 0,
                    coCurricular: coCounts.get(sId) || 0,
                    extraCurricular: extraCounts.get(sId) || 0,
                    sports: sportsCounts.get(sId) || 0,
                }
            };
        });
        // Populate actual user names for students
        const userIdsToFetch = students.map(s => s.userId).filter(Boolean);
        const users = await User_1.default.find({ _id: { $in: userIdsToFetch } }, { name: 1 }).lean();
        const userNameMap = new Map(users.map(u => [u._id.toString(), u.name]));
        const enrichedStudentList = studentList.map(s => {
            const originalStudent = students.find(st => st._id.toString() === s.id.toString());
            const uName = originalStudent?.userId ? userNameMap.get(originalStudent.userId.toString()) : null;
            return {
                ...s,
                name: uName || s.name,
            };
        });
        const totalStudents = enrichedStudentList.length;
        const avgProfileCompletion = totalStudents > 0
            ? Number((enrichedStudentList.reduce((sum, s) => sum + s.profileCompletion, 0) / totalStudents).toFixed(1))
            : 0;
        res.status(200).json({
            assignedYear,
            targetYear,
            targetSection: selectedSections.length > 0 ? selectedSections.join(',') : '',
            selectedSections,
            availableSections: sortedSections,
            summary: {
                totalStudents,
                avgProfileCompletion,
                profileCompletedCount,
                profileIncompleteCount: totalStudents - profileCompletedCount,
                zeroAchievementCount,
                oneAchievementCount,
                multiAchievementCount,
                atLeastOneAchievementCount: oneAchievementCount + multiAchievementCount,
            },
            students: enrichedStudentList,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getYearCoordinatorStats = getYearCoordinatorStats;
