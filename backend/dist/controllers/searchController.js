"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSearchSections = exports.globalSearch = void 0;
const Student_1 = __importDefault(require("../models/Student"));
const Academic_1 = __importDefault(require("../models/Academic"));
const Attendance_1 = __importDefault(require("../models/Attendance"));
const Achievement_1 = __importDefault(require("../models/Achievement"));
const Company_1 = __importDefault(require("../models/Company"));
const User_1 = __importDefault(require("../models/User"));
const Certification_1 = __importDefault(require("../models/Certification"));
const CambridgeCertification_1 = __importDefault(require("../models/CambridgeCertification"));
const ActivityCertification_1 = __importDefault(require("../models/ActivityCertification"));
const CoCurricularActivity_1 = __importDefault(require("../models/CoCurricularActivity"));
const ExtraCurricularActivity_1 = __importDefault(require("../models/ExtraCurricularActivity"));
const PhysicalFitnessActivity_1 = __importDefault(require("../models/PhysicalFitnessActivity"));
const CodingChallenge_1 = __importDefault(require("../models/CodingChallenge"));
const LeadershipActivity_1 = __importDefault(require("../models/LeadershipActivity"));
const Project_1 = __importDefault(require("../models/Project"));
// Additional imports for search detail enrichment
const Profile_1 = __importDefault(require("../models/Profile"));
const summaryService_1 = require("../services/summaryService");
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
// @desc    Global Search and Advanced Filters
// @route   GET /api/search
// @access  Private (All Roles)
const globalSearch = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const { q = '', type = 'students', // 'students' or 'achievements'
        department, branch, year, section, semester, status, // Verification status for achievements (PENDING, UNDER_REVIEW, etc.)
        placementStatus, // PLACED or UNPLACED
        achievementType, // CERTIFICATION, PROJECT, etc.
        minScore, maxScore, scoreRange, } = req.query;
        const userRole = req.user.role;
        const userAssignedYear = req.user?.assignedYear;
        const queryStr = String(q).trim();
        let deptFilter = department && department !== 'ALL' ? String(department) : undefined;
        if (userRole === 'HOD') {
            const userDept = req.user.department;
            if (!userDept) {
                res.status(403).json({ message: 'HOD has no department assigned.' });
                return;
            }
            deptFilter = userDept;
        }
        // 1. SEARCH STUDENTS
        if (type === 'students') {
            let studentFilter = {};
            if (userRole === 'STUDENT') {
                studentFilter.userId = req.user.id;
            }
            else {
                if (deptFilter)
                    studentFilter.department = deptFilter;
                if (branch && branch !== 'ALL')
                    studentFilter.branch = branch;
                if (userAssignedYear) {
                    studentFilter.year = Number(userAssignedYear);
                }
                else if (year && year !== 'ALL') {
                    studentFilter.year = Number(year);
                }
                if (section && section !== 'ALL') {
                    const cleanSec = String(section).trim();
                    studentFilter.section = { $regex: `^${cleanSec}$`, $options: 'i' };
                }
                if (queryStr) {
                    studentFilter.$or = [
                        { rollNumber: { $regex: queryStr, $options: 'i' } },
                    ];
                }
            }
            // Resolve users matching queryStr
            if (queryStr && userRole !== 'STUDENT') {
                const users = await User_1.default.find({
                    $or: [
                        { name: { $regex: queryStr, $options: 'i' } },
                        { email: { $regex: queryStr, $options: 'i' } },
                    ],
                }).select('_id').lean();
                const matchedUserIds = users.map((u) => u._id);
                if (studentFilter.$or) {
                    studentFilter.$or.push({ userId: { $in: matchedUserIds } });
                }
                else {
                    studentFilter.userId = { $in: matchedUserIds };
                }
            }
            const students = await Student_1.default.find(studentFilter)
                .populate('userId', 'name email role')
                .limit(100)
                .lean();
            const studentIds = students.map((s) => s._id);
            // Fast parallel batch hydration (reduces 250+ queries to 5 concurrent queries)
            const [allAcademics, allAttendance, allProfiles, achievementCounts, companies] = await Promise.all([
                Academic_1.default.find({ studentId: { $in: studentIds } }).lean(),
                Attendance_1.default.find({ studentId: { $in: studentIds } }).lean(),
                Profile_1.default.find({ studentId: { $in: studentIds } }).select('studentId profileCompletion profiles codingMetrics').lean(),
                (0, summaryService_1.countPendingAndTotalAchievements)(studentIds),
                Company_1.default.find({}).lean(),
            ]);
            const academicMap = new Map();
            for (const a of allAcademics) {
                const sid = a.studentId.toString();
                if (!academicMap.has(sid))
                    academicMap.set(sid, []);
                academicMap.get(sid).push(a);
            }
            const attendanceMap = new Map();
            for (const a of allAttendance) {
                const sid = a.studentId.toString();
                if (!attendanceMap.has(sid))
                    attendanceMap.set(sid, []);
                attendanceMap.get(sid).push(a);
            }
            const profileMap = new Map();
            for (const p of allProfiles) {
                profileMap.set(p.studentId.toString(), p);
            }
            // Parse score range filter options
            const minS = minScore !== undefined && minScore !== '' ? Number(minScore) : undefined;
            const maxS = maxScore !== undefined && maxScore !== '' ? Number(maxScore) : undefined;
            const rangeStr = scoreRange ? String(scoreRange).trim() : undefined;
            const results = students.map((student) => {
                const sid = student._id.toString();
                const academics = academicMap.get(sid) || [];
                const attendance = attendanceMap.get(sid) || [];
                const profile = profileMap.get(sid);
                const cgpa = calculateCGPA(academics);
                const attendancePct = calculateAttendancePct(attendance, student.year);
                const activeBacklogs = academics.reduce((acc, curr) => acc + (curr.activeBacklogs || 0), 0);
                // Check placement
                let isPlaced = false;
                let placedCompany = '';
                let salaryPackage = 0;
                for (const comp of companies) {
                    const applicant = comp.applicants?.find((a) => a.studentId?.toString() === sid);
                    if (applicant && applicant.status === 'SELECTED') {
                        isPlaced = true;
                        placedCompany = comp.name;
                        salaryPackage = comp.packageAmount || 0;
                        break;
                    }
                }
                const isEligible = cgpa >= 7.0 && activeBacklogs === 0 && attendancePct >= 75;
                // Apply advanced filters
                if (semester && semester !== 'ALL') {
                    const hasSemester = academics.some((a) => a.semester === Number(semester));
                    if (!hasSemester)
                        return null;
                }
                if (placementStatus && placementStatus !== 'ALL') {
                    if (placementStatus === 'PLACED' && !isPlaced)
                        return null;
                    if (placementStatus === 'UNPLACED' && isPlaced)
                        return null;
                }
                const overallScore = Number(student.overallScore || 0);
                // Filter by Profile Score range
                if (minS !== undefined && !isNaN(minS) && overallScore < minS)
                    return null;
                if (maxS !== undefined && !isNaN(maxS) && overallScore > maxS)
                    return null;
                if (rangeStr && rangeStr !== 'ALL') {
                    if (rangeStr === '90-100' && overallScore < 90)
                        return null;
                    if (rangeStr === '75-89' && (overallScore < 75 || overallScore >= 90))
                        return null;
                    if (rangeStr === '60-74' && (overallScore < 60 || overallScore >= 75))
                        return null;
                    if (rangeStr === '50-59' && (overallScore < 50 || overallScore >= 60))
                        return null;
                    if ((rangeStr === '<50' || rangeStr === 'Below 50') && overallScore >= 50)
                        return null;
                    const rangeMatch = rangeStr.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
                    if (rangeMatch) {
                        const low = parseFloat(rangeMatch[1]);
                        const high = parseFloat(rangeMatch[2]);
                        if (overallScore < low || overallScore > high)
                            return null;
                    }
                }
                return {
                    id: student._id,
                    name: student.userId?.name || 'Unknown',
                    email: student.userId?.email || '',
                    rollNumber: student.rollNumber,
                    branch: student.branch,
                    department: student.department,
                    year: student.year,
                    section: student.section,
                    counselorName: student.counselorName || 'Not Assigned',
                    cgpa,
                    attendancePct,
                    activeBacklogs,
                    overallScore,
                    profileCompletion: profile?.profileCompletion || 0,
                    profiles: profile?.profiles || {},
                    codingMetrics: profile?.codingMetrics || {},
                    totalAchievements: achievementCounts.total || 0,
                    pendingAchievements: achievementCounts.pending || 0,
                    approvedAchievements: achievementCounts.approved || 0,
                    rejectedAchievements: achievementCounts.rejected || 0,
                    isEligible,
                    isPlaced,
                    placedCompany,
                    salaryPackage,
                };
            }).filter(Boolean);
            res.status(200).json({ results });
            return;
        }
        // 2. SEARCH ACHIEVEMENTS
        if (type === 'achievements') {
            // If user is STUDENT, they can only search their own achievements
            let studentIdFilter = null;
            if (userRole === 'STUDENT') {
                const student = await Student_1.default.findOne({ userId: req.user.id });
                if (!student) {
                    res.status(200).json({ results: [] });
                    return;
                }
                studentIdFilter = student._id;
            }
            // If text query exists, also search students by rollNumber or name
            let textMatchedStudentIds = [];
            if (queryStr && userRole !== 'STUDENT') {
                const matchingUsers = await User_1.default.find({ name: { $regex: queryStr, $options: 'i' } }).select('_id');
                const matchingUserIds = matchingUsers.map((u) => u._id);
                const matchingStudents = await Student_1.default.find({
                    $or: [
                        { rollNumber: { $regex: queryStr, $options: 'i' } },
                        { userId: { $in: matchingUserIds } },
                    ],
                }).select('_id');
                textMatchedStudentIds = matchingStudents.map((s) => s._id);
            }
            const buildFilter = (studentId, queryStr, statusVal, titleField, issuerField, descField) => {
                const filter = {};
                if (studentId) {
                    filter.studentId = studentId;
                }
                if (statusVal) {
                    filter.status = statusVal;
                }
                if (queryStr) {
                    const orArray = [
                        { [titleField]: { $regex: queryStr, $options: 'i' } }
                    ];
                    if (issuerField) {
                        orArray.push({ [issuerField]: { $regex: queryStr, $options: 'i' } });
                    }
                    if (descField) {
                        orArray.push({ [descField]: { $regex: queryStr, $options: 'i' } });
                    }
                    if (textMatchedStudentIds.length > 0) {
                        orArray.push({ studentId: { $in: textMatchedStudentIds } });
                    }
                    filter.$or = orArray;
                }
                return filter;
            };
            const shouldQuery = (typeToCheck) => {
                if (!achievementType || achievementType === 'ALL')
                    return true;
                return achievementType === typeToCheck;
            };
            const queries = [];
            const otherStatus = (status === 'VERIFIED' || status === 'APPROVED') ? 'APPROVED' : status;
            // 1. Achievements
            if (!achievementType || achievementType === 'ALL' || [
                'CERTIFICATION', 'PROJECT', 'INTERNSHIP', 'RESEARCH_PAPER', 'SPORTS', 'CLUB', 'HACKATHON', 'WORKSHOP', 'COMPETITION'
            ].includes(String(achievementType))) {
                const achievementFilter = {};
                if (studentIdFilter)
                    achievementFilter.studentId = studentIdFilter;
                if (achievementType && achievementType !== 'ALL') {
                    achievementFilter.type = achievementType;
                }
                if (status) {
                    achievementFilter.status = (status === 'APPROVED' || status === 'VERIFIED') ? 'VERIFIED' : status;
                }
                if (queryStr) {
                    const achOrArray = [
                        { title: { $regex: queryStr, $options: 'i' } },
                        { issuer: { $regex: queryStr, $options: 'i' } },
                        { description: { $regex: queryStr, $options: 'i' } },
                    ];
                    if (textMatchedStudentIds.length > 0) {
                        achOrArray.push({ studentId: { $in: textMatchedStudentIds } });
                    }
                    achievementFilter.$or = achOrArray;
                }
                queries.push(Achievement_1.default.find(achievementFilter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((a) => ({
                    ...a,
                    type: a.type,
                    title: a.title,
                    issuer: a.issuer,
                    description: a.description || '',
                    date: a.date,
                    fileUrl: a.fileUrl || '',
                }))));
            }
            // 2. Certifications
            if (shouldQuery('CERTIFICATION')) {
                const filter = buildFilter(studentIdFilter, queryStr, otherStatus, 'certificateName', 'provider', 'certificateCategory');
                queries.push(Certification_1.default.find(filter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((c) => ({
                    ...c,
                    type: 'CERTIFICATION',
                    title: c.certificateName,
                    issuer: c.provider,
                    description: c.certificateCategory || '',
                    date: c.completionDate || c.createdAt,
                    fileUrl: c.certificateFile || '',
                }))));
                // Cambridge Certifications
                const cambFilter = buildFilter(studentIdFilter, queryStr, otherStatus, 'certificateName', 'provider', 'certificateLevel');
                queries.push(CambridgeCertification_1.default.find(cambFilter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((c) => ({
                    ...c,
                    type: 'CERTIFICATION',
                    title: c.certificateName,
                    issuer: c.provider,
                    description: c.certificateLevel || '',
                    date: c.issueDate || c.createdAt,
                    fileUrl: c.certificateFile || '',
                }))));
                // Activity Certifications
                const actFilter = buildFilter(studentIdFilter, queryStr, otherStatus, 'activityName', 'provider', 'category');
                queries.push(ActivityCertification_1.default.find(actFilter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((c) => ({
                    ...c,
                    type: 'CERTIFICATION',
                    title: c.activityName,
                    issuer: c.provider,
                    description: `${c.category || ''} - ${c.activityLevel || ''}`,
                    date: c.issueDate || c.createdAt,
                    fileUrl: c.certificateFile || '',
                }))));
            }
            // 3. Projects
            if (shouldQuery('PROJECT')) {
                const filter = buildFilter(studentIdFilter, queryStr, otherStatus, 'projectTitle', 'projectDescription');
                queries.push(Project_1.default.find(filter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((p) => ({
                    ...p,
                    type: 'PROJECT',
                    title: p.projectTitle,
                    issuer: 'VFSTR',
                    description: p.projectDescription || '',
                    date: p.createdAt,
                    fileUrl: p.supportingDocuments && p.supportingDocuments.length > 0 ? p.supportingDocuments[0] : '',
                }))));
            }
            // 4. Co-curricular
            if (shouldQuery('CO_CURRICULAR') || (!achievementType || achievementType === 'ALL')) {
                const filter = buildFilter(studentIdFilter, queryStr, otherStatus, 'activityName', 'provider', 'category');
                queries.push(CoCurricularActivity_1.default.find(filter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((c) => ({
                    ...c,
                    type: 'CO_CURRICULAR',
                    title: c.activityName,
                    issuer: c.provider,
                    description: c.category || '',
                    date: c.issueDate || c.createdAt,
                    fileUrl: c.certificateFile || '',
                }))));
            }
            // 5. Extra-curricular
            if (shouldQuery('EXTRA_CURRICULAR') || (!achievementType || achievementType === 'ALL')) {
                const filter = buildFilter(studentIdFilter, queryStr, otherStatus, 'activityName', 'provider', 'category');
                queries.push(ExtraCurricularActivity_1.default.find(filter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((c) => ({
                    ...c,
                    type: 'EXTRA_CURRICULAR',
                    title: c.activityName,
                    issuer: c.provider,
                    description: c.category || '',
                    date: c.issueDate || c.createdAt,
                    fileUrl: c.certificateFile || '',
                }))));
            }
            // 6. Sports
            if (shouldQuery('SPORTS')) {
                const filter = buildFilter(studentIdFilter, queryStr, otherStatus, 'activityName', 'organizer', 'description');
                queries.push(PhysicalFitnessActivity_1.default.find(filter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((c) => ({
                    ...c,
                    type: 'SPORTS',
                    title: c.activityName || c.eventName || 'Sports Activity',
                    issuer: c.organizer || '',
                    description: c.description || '',
                    date: c.eventDate || c.createdAt,
                    fileUrl: c.certificateFile || '',
                }))));
            }
            // 7. Coding Challenges / Hackathons
            if (shouldQuery('HACKATHON')) {
                const filter = buildFilter(studentIdFilter, queryStr, otherStatus, 'eventName', 'organizer', 'achievementCategory');
                queries.push(CodingChallenge_1.default.find(filter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((c) => ({
                    ...c,
                    type: 'HACKATHON',
                    title: c.eventName,
                    issuer: c.organizer,
                    description: c.achievementCategory || '',
                    date: c.eventDate || c.createdAt,
                    fileUrl: c.certificateFile || '',
                }))));
            }
            // 8. Leadership Activities
            if (shouldQuery('CLUB')) {
                const filter = buildFilter(studentIdFilter, queryStr, otherStatus, 'leadershipRole', 'organizationName', 'description');
                queries.push(LeadershipActivity_1.default.find(filter)
                    .populate({
                    path: 'studentId',
                    populate: { path: 'userId', select: 'name email' },
                })
                    .lean()
                    .then((list) => list.map((c) => ({
                    ...c,
                    type: 'CLUB',
                    title: `${c.leadershipRole || 'Leadership'} - ${c.leadershipPosition || 'Member'}`,
                    issuer: c.organizationName,
                    description: c.description || '',
                    date: c.appointmentDate || c.createdAt,
                    fileUrl: c.appointmentLetter || '',
                }))));
            }
            const lists = await Promise.all(queries);
            let allAchievements = lists.flat();
            // If HOD/ADMIN/PLACEMENT/FACULTY filters achievements by student department/branch/year/section
            if (userRole !== 'STUDENT' && (deptFilter || branch || year || userAssignedYear || section)) {
                allAchievements = allAchievements.filter((ach) => {
                    const student = ach.studentId;
                    if (!student)
                        return false;
                    if (deptFilter && student.department !== deptFilter)
                        return false;
                    if (branch && student.branch !== branch)
                        return false;
                    if (userAssignedYear && student.year !== Number(userAssignedYear))
                        return false;
                    if (year && year !== 'ALL' && student.year !== Number(year))
                        return false;
                    if (section && section !== 'ALL' && String(student.section || '').toUpperCase() !== String(section).toUpperCase())
                        return false;
                    return true;
                });
            }
            const mapStatus = (statusVal) => {
                const upper = String(statusVal || '').toUpperCase();
                if (upper === 'APPROVED')
                    return 'VERIFIED';
                return upper || 'PENDING';
            };
            const results = allAchievements
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .slice(0, 100)
                .map((ach) => ({
                id: ach._id,
                type: ach.type,
                title: ach.title,
                issuer: ach.issuer,
                description: ach.description,
                date: ach.date,
                fileUrl: ach.fileUrl,
                status: mapStatus(ach.status),
                remarks: ach.remarks,
                studentName: ach.studentId?.userId?.name || 'Unknown',
                studentRoll: ach.studentId?.rollNumber || '',
                studentBranch: ach.studentId?.branch || '',
                studentDept: ach.studentId?.department || '',
            }));
            res.status(200).json({ results });
            return;
        }
        res.status(400).json({ message: 'Invalid search type.' });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.globalSearch = globalSearch;
// @desc    Get Distinct Sections for Filtering
// @route   GET /api/search/sections
// @access  Private (All Roles)
const getSearchSections = async (req, res) => {
    try {
        const { department, year } = req.query;
        const query = {};
        if (department && department !== 'ALL')
            query.department = String(department);
        if (year && year !== 'ALL')
            query.year = Number(year);
        if (req.user?.role === 'HOD' && req.user?.department)
            query.department = req.user.department;
        const sections = await Student_1.default.distinct('section', query);
        const sorted = sections
            .map((s) => String(s || '').trim())
            .filter(Boolean)
            .sort((a, b) => {
            const na = Number(a), nb = Number(b);
            if (!isNaN(na) && !isNaN(nb))
                return na - nb;
            return a.localeCompare(b);
        });
        res.status(200).json({ sections: sorted });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getSearchSections = getSearchSections;
