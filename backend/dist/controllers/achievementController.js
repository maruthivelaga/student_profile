"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAchievement = exports.verifyAchievement = exports.getPendingAchievements = exports.getStudentAchievements = exports.submitAchievement = void 0;
const Achievement_1 = __importDefault(require("../models/Achievement"));
const Student_1 = __importDefault(require("../models/Student"));
const Notification_1 = __importDefault(require("../models/Notification"));
const uploadUrl_1 = require("../utils/uploadUrl");
const Certification_1 = __importDefault(require("../models/Certification"));
const Project_1 = __importDefault(require("../models/Project"));
const CambridgeCertification_1 = __importDefault(require("../models/CambridgeCertification"));
const ActivityCertification_1 = __importDefault(require("../models/ActivityCertification"));
const CoCurricularActivity_1 = __importDefault(require("../models/CoCurricularActivity"));
const ExtraCurricularActivity_1 = __importDefault(require("../models/ExtraCurricularActivity"));
const PhysicalFitnessActivity_1 = __importDefault(require("../models/PhysicalFitnessActivity"));
const CodingChallenge_1 = __importDefault(require("../models/CodingChallenge"));
const LeadershipActivity_1 = __importDefault(require("../models/LeadershipActivity"));
const redisCache_1 = require("../services/redisCache");
// @desc    Submit a new achievement / upload document
// @route   POST /api/achievements
// @access  Private (Student)
const submitAchievement = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const { type, title, issuer, description, date } = req.body;
        if (!type || !title || !issuer || !date) {
            res.status(400).json({ message: 'Type, title, issuer, and date are required.' });
            return;
        }
        const student = await Student_1.default.findOne({ userId: req.user.id });
        if (!student) {
            res.status(404).json({ message: 'Student details not found.' });
            return;
        }
        let fileUrl = '';
        if (req.file) {
            fileUrl = (0, uploadUrl_1.getUploadUrl)(req.file.filename);
        }
        const achievement = await Achievement_1.default.create({
            studentId: student._id,
            type,
            title,
            issuer,
            description,
            date: new Date(date),
            fileUrl,
            status: 'PENDING',
        });
        (0, redisCache_1.bustAllAnalyticsCache)().catch(err => console.error('Cache bust error:', err));
        res.status(201).json({
            message: 'Achievement submitted for verification successfully',
            achievement,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.submitAchievement = submitAchievement;
// @desc    Get all achievements for the logged-in student
// @route   GET /api/achievements/student
// @access  Private (Student)
const getStudentAchievements = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        let targetStudentId = req.query.studentId;
        if (targetStudentId) {
            if (req.user.role === 'STUDENT') {
                res.status(403).json({ message: 'Forbidden: Students cannot access other students\' records.' });
                return;
            }
        }
        else {
            const student = await Student_1.default.findOne({ userId: req.user.id });
            if (!student) {
                res.status(404).json({ message: 'Student profile not found.' });
                return;
            }
            targetStudentId = student._id.toString();
        }
        // Query all collections in parallel
        const [achList, certList, cambList, actList, coList, extraList, fitList, codingList, leadList, projList] = await Promise.all([
            Achievement_1.default.find({ studentId: targetStudentId }).lean(),
            Certification_1.default.find({ studentId: targetStudentId }).lean(),
            CambridgeCertification_1.default.find({ studentId: targetStudentId }).lean(),
            ActivityCertification_1.default.find({ studentId: targetStudentId }).lean(),
            CoCurricularActivity_1.default.find({ studentId: targetStudentId }).lean(),
            ExtraCurricularActivity_1.default.find({ studentId: targetStudentId }).lean(),
            PhysicalFitnessActivity_1.default.find({ studentId: targetStudentId }).lean(),
            CodingChallenge_1.default.find({ studentId: targetStudentId }).lean(),
            LeadershipActivity_1.default.find({ studentId: targetStudentId }).lean(),
            Project_1.default.find({ studentId: targetStudentId }).lean()
        ]);
        const achievements = [];
        // Helper to map status
        const mapStatus = (status) => {
            const upper = String(status || '').toUpperCase();
            if (upper === 'APPROVED')
                return 'VERIFIED';
            return upper || 'PENDING';
        };
        // 1. General achievements
        achList.forEach((a) => {
            achievements.push({
                _id: a._id,
                type: a.type || 'ACHIEVEMENT',
                endpoint: '/achievements',
                title: a.title,
                issuer: a.issuer,
                description: a.description || '',
                issueDate: a.date || null,
                submittedAt: a.createdAt,
                date: a.date || a.createdAt,
                fileUrl: a.fileUrl || '',
                status: mapStatus(a.status),
                remarks: a.remarks || ''
            });
        });
        // 2. Certifications
        certList.forEach((c) => {
            achievements.push({
                _id: c._id,
                type: 'CERTIFICATION',
                endpoint: '/certifications',
                title: c.certificateName || 'Certification',
                issuer: c.provider || '',
                description: c.certificateCategory || '',
                issueDate: c.issueDate || null,
                submittedAt: c.createdAt,
                date: c.issueDate || c.createdAt,
                fileUrl: c.certificateFile || '',
                status: mapStatus(c.status),
                remarks: c.remarks || ''
            });
        });
        // 3. Cambridge Certifications
        cambList.forEach((c) => {
            achievements.push({
                _id: c._id,
                type: 'CAMBRIDGE_CERTIFICATION',
                endpoint: '/cambridge',
                title: c.certificateName || 'Cambridge Certification',
                issuer: c.provider || 'Cambridge',
                description: c.certificateLevel || '',
                issueDate: c.issueDate || null,
                submittedAt: c.createdAt,
                date: c.issueDate || c.createdAt,
                fileUrl: c.certificateFile || '',
                status: mapStatus(c.status),
                remarks: c.remarks || ''
            });
        });
        // 4. Activity Certifications
        actList.forEach((c) => {
            achievements.push({
                _id: c._id,
                type: 'ACTIVITY_CERTIFICATION',
                endpoint: '/activities',
                title: c.activityName || 'Activity Certification',
                issuer: c.provider || '',
                description: `${c.category || ''} - ${c.activityLevel || ''}`,
                issueDate: c.issueDate || null,
                submittedAt: c.createdAt,
                date: c.issueDate || c.createdAt,
                fileUrl: c.certificateFile || '',
                status: mapStatus(c.status),
                remarks: c.remarks || ''
            });
        });
        // 5. Co-Curricular Activities
        coList.forEach((c) => {
            achievements.push({
                _id: c._id,
                type: 'CO_CURRICULAR',
                endpoint: '/co-curricular',
                title: c.activityName || 'Co-Curricular Activity',
                issuer: c.provider || '',
                description: c.category || '',
                issueDate: c.issueDate || null,
                submittedAt: c.createdAt,
                date: c.issueDate || c.createdAt,
                fileUrl: c.certificateFile || '',
                status: mapStatus(c.status),
                remarks: c.remarks || ''
            });
        });
        // 6. Extra-Curricular Activities
        extraList.forEach((c) => {
            achievements.push({
                _id: c._id,
                type: 'EXTRA_CURRICULAR',
                endpoint: '/extra-curricular',
                title: c.activityName || 'Extra-Curricular Activity',
                issuer: c.provider || '',
                description: c.category || '',
                issueDate: c.issueDate || null,
                submittedAt: c.createdAt,
                date: c.issueDate || c.createdAt,
                fileUrl: c.certificateFile || '',
                status: mapStatus(c.status),
                remarks: c.remarks || ''
            });
        });
        // 7. Physical Fitness/Sports Activities
        fitList.forEach((c) => {
            achievements.push({
                _id: c._id,
                type: 'SPORTS',
                endpoint: '/physical-fitness',
                title: c.activityName || c.eventName || 'Sports Activity',
                issuer: c.organizer || '',
                description: c.description || '',
                issueDate: c.eventDate || null,
                submittedAt: c.createdAt,
                date: c.eventDate || c.createdAt,
                fileUrl: c.certificateFile || '',
                status: mapStatus(c.status),
                remarks: c.remarks || ''
            });
        });
        // 8. Coding Challenges
        codingList.forEach((c) => {
            achievements.push({
                _id: c._id,
                type: 'HACKATHON',
                endpoint: '/coding-challenges',
                title: c.eventName || 'Coding Challenge',
                issuer: c.organizer || '',
                description: c.achievementCategory || '',
                issueDate: c.eventDate || null,
                submittedAt: c.createdAt,
                date: c.eventDate || c.createdAt,
                fileUrl: c.certificateFile || '',
                status: mapStatus(c.status),
                remarks: c.remarks || ''
            });
        });
        // 9. Leadership Activities
        leadList.forEach((c) => {
            achievements.push({
                _id: c._id,
                type: 'LEADERSHIP',
                endpoint: '/leadership-activities',
                title: `${c.leadershipRole || 'Leadership'} - ${c.leadershipPosition || 'Member'}`,
                issuer: c.organizationName || '',
                description: c.description || '',
                issueDate: c.appointmentDate || null,
                submittedAt: c.createdAt,
                date: c.appointmentDate || c.createdAt,
                fileUrl: c.appointmentLetter || '',
                status: mapStatus(c.status),
                remarks: c.remarks || ''
            });
        });
        // 10. Projects
        projList.forEach((c) => {
            achievements.push({
                _id: c._id,
                type: 'PROJECT',
                endpoint: '/projects',
                title: c.projectTitle || 'Project',
                issuer: 'VFSTR',
                description: c.projectDescription || '',
                issueDate: null,
                submittedAt: c.createdAt,
                date: c.createdAt,
                fileUrl: (c.supportingDocuments && c.supportingDocuments.length > 0) ? c.supportingDocuments[0] : '',
                status: mapStatus(c.status),
                remarks: c.remarks || ''
            });
        });
        // Sort achievements by date descending
        achievements.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        res.status(200).json({
            achievements,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getStudentAchievements = getStudentAchievements;
// @desc    Get all pending achievements (for faculty/HOD review)
// @route   GET /api/achievements/pending
// @access  Private (Faculty, HOD, Admin)
const getPendingAchievements = async (req, res) => {
    try {
        const assignedYear = req.user?.assignedYear;
        let filter = { status: { $in: ['PENDING', 'UNDER_REVIEW'] } };
        if (assignedYear) {
            const yearStudents = await Student_1.default.find({ year: Number(assignedYear) }).select('_id').lean();
            const yearStudentIds = yearStudents.map(s => s._id);
            filter.studentId = { $in: yearStudentIds };
        }
        const achievements = await Achievement_1.default.find(filter)
            .populate({
            path: 'studentId',
            populate: { path: 'userId', select: 'name email' },
        })
            .sort({ createdAt: 1 });
        res.status(200).json({
            achievements,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getPendingAchievements = getPendingAchievements;
// @desc    Verify (Approve / Reject) an achievement submission
// @route   PUT /api/achievements/:id/verify
// @access  Private (Faculty, HOD, Admin)
const verifyAchievement = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const { id } = req.params;
        const { status, remarks } = req.body;
        if (!['VERIFIED', 'REJECTED', 'UNDER_REVIEW'].includes(status)) {
            res.status(400).json({ message: 'Invalid verification status.' });
            return;
        }
        const achievement = await Achievement_1.default.findById(id).populate({
            path: 'studentId',
            populate: { path: 'userId' }
        });
        if (!achievement) {
            res.status(404).json({ message: 'Achievement not found.' });
            return;
        }
        achievement.status = status;
        achievement.remarks = remarks || '';
        achievement.verifiedBy = req.user.id;
        await achievement.save();
        // Create a Notification for the student
        const studentUser = achievement.studentId.userId;
        if (studentUser) {
            await Notification_1.default.create({
                userId: studentUser._id,
                title: `Achievement Verification Update`,
                message: `Your submission "${achievement.title}" has been ${status.toLowerCase()} by Faculty ${req.user.name}.${remarks ? ` Remarks: "${remarks}"` : ''}`,
                type: 'VERIFICATION_UPDATE',
            });
        }
        (0, redisCache_1.bustAllAnalyticsCache)().catch(err => console.error('Cache bust error:', err));
        res.status(200).json({
            message: `Achievement successfully marked as ${status}`,
            achievement,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.verifyAchievement = verifyAchievement;
// @desc    Delete an achievement submission
// @route   DELETE /api/achievements/:id
// @access  Private (Student, Admin)
const deleteAchievement = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const { id } = req.params;
        const achievement = await Achievement_1.default.findById(id);
        if (!achievement) {
            res.status(404).json({ message: 'Achievement not found.' });
            return;
        }
        if (req.user.role === 'STUDENT') {
            const student = await Student_1.default.findOne({ userId: req.user.id });
            if (!student || student._id.toString() !== achievement.studentId.toString()) {
                res.status(403).json({ message: 'Not authorized to delete this achievement.' });
                return;
            }
        }
        const studentIdStr = achievement.studentId.toString();
        await Achievement_1.default.findByIdAndDelete(id);
        // Recalculate score
        const { scoreEvents } = await Promise.resolve().then(() => __importStar(require('../utils/eventEmitter')));
        scoreEvents.emit('recalculateScore', studentIdStr);
        (0, redisCache_1.bustAllAnalyticsCache)().catch(err => console.error('Cache bust error:', err));
        res.status(200).json({
            message: 'Achievement deleted successfully and scores updated.',
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.deleteAchievement = deleteAchievement;
