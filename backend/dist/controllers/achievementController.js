"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyAchievement = exports.getPendingAchievements = exports.getStudentAchievements = exports.submitAchievement = void 0;
const Achievement_1 = __importDefault(require("../models/Achievement"));
const Student_1 = __importDefault(require("../models/Student"));
const Notification_1 = __importDefault(require("../models/Notification"));
const uploadUrl_1 = require("../utils/uploadUrl");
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
        const student = await Student_1.default.findOne({ userId: req.user.id });
        if (!student) {
            res.status(404).json({ message: 'Student profile not found.' });
            return;
        }
        const achievements = await Achievement_1.default.find({ studentId: student._id }).sort({ createdAt: -1 });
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
        // Populate student and user information
        const achievements = await Achievement_1.default.find({ status: { $in: ['PENDING', 'UNDER_REVIEW'] } })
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
