"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadProfileDocument = exports.uploadResume = exports.updateProfile = exports.getProfile = void 0;
const Student_1 = __importDefault(require("../models/Student"));
const Profile_1 = __importDefault(require("../models/Profile"));
const uploadUrl_1 = require("../utils/uploadUrl");
const deleteOldProofFile_1 = require("../utils/deleteOldProofFile");
const profileDocumentService_1 = require("../services/profileDocumentService");
const DOC_FIELD_MAP = {
    tenthMarks: 'tenthMarksImageUrl',
    interMarks: 'interMarksImageUrl',
    vsatRank: 'vsatRankImageUrl',
    eamcetRank: 'eamcetRankImageUrl',
    jeeMains: 'jeeMainsImageUrl',
};
const calculateCompletion = (student, profile) => {
    let score = 30; // base score for registration info (roll, branch, section etc)
    if (profile.skills) {
        const hasTechnical = profile.skills.technical && profile.skills.technical.length > 0;
        const hasSoft = profile.skills.soft && profile.skills.soft.length > 0;
        if (hasTechnical)
            score += 10;
        if (hasSoft)
            score += 5;
    }
    if (profile.profiles) {
        if (profile.profiles.linkedin)
            score += 10;
        if (profile.profiles.github)
            score += 10;
        const hasCodingProfile = profile.profiles.leetcode || profile.profiles.hackerrank || profile.profiles.codechef || profile.profiles.hackerearth;
        if (hasCodingProfile)
            score += 10;
    }
    if (profile.codingMetrics) {
        const hasMetrics = Number(profile.codingMetrics.codechefChallenges) > 0 ||
            Number(profile.codingMetrics.codechefRank) > 0 ||
            Number(profile.codingMetrics.hackerrankBadges) > 0 ||
            Number(profile.codingMetrics.hackerearthBadges) > 0 ||
            Number(profile.codingMetrics.leetcodeProblemsSolved) > 0 ||
            Number(profile.codingMetrics.leetcodeRank) > 0;
        if (hasMetrics)
            score += 15;
    }
    if (profile.resumeUrl)
        score += 10;
    return Math.min(score, 100);
};
// @desc    Get logged in student profile
// @route   GET /api/students/profile
// @access  Private (Student)
const getProfile = async (req, res) => {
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
        let profile = await Profile_1.default.findOne({ studentId: student._id });
        if (!profile) {
            profile = await Profile_1.default.create({ studentId: student._id });
        }
        res.status(200).json({
            student,
            profile,
            profileDocuments: (0, profileDocumentService_1.getProfileDocuments)(profile),
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getProfile = getProfile;
// @desc    Update student profile details
// @route   PUT /api/students/profile
// @access  Private (Student)
const updateProfile = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const student = await Student_1.default.findOne({ userId: req.user.id });
        if (!student) {
            res.status(404).json({ message: 'Student details not found.' });
            return;
        }
        const { contactNumber, skills, profiles, codingMetrics, dateOfBirth, tenthMarks, interMarks, vsatRank, eamcetRank, } = req.body;
        // Update student details
        if (contactNumber !== undefined) {
            student.contactNumber = contactNumber;
            await student.save();
        }
        let profile = await Profile_1.default.findOne({ studentId: student._id });
        if (!profile) {
            profile = new Profile_1.default({ studentId: student._id });
        }
        if (skills) {
            profile.skills = {
                technical: skills.technical || profile.skills?.technical || [],
                soft: skills.soft || profile.skills?.soft || [],
            };
        }
        if (profiles) {
            profile.profiles = {
                github: profiles.github !== undefined ? profiles.github : profile.profiles?.github || '',
                linkedin: profiles.linkedin !== undefined ? profiles.linkedin : profile.profiles?.linkedin || '',
                leetcode: profiles.leetcode !== undefined ? profiles.leetcode : profile.profiles?.leetcode || '',
                hackerrank: profiles.hackerrank !== undefined ? profiles.hackerrank : profile.profiles?.hackerrank || '',
                codechef: profiles.codechef !== undefined ? profiles.codechef : profile.profiles?.codechef || '',
                hackerearth: profiles.hackerearth !== undefined ? profiles.hackerearth : profile.profiles?.hackerearth || '',
                portfolio: profiles.portfolio !== undefined ? profiles.portfolio : profile.profiles?.portfolio || '',
            };
        }
        if (codingMetrics) {
            profile.codingMetrics = {
                codechefChallenges: Math.max(0, parseInt(codingMetrics.codechefChallenges || 0, 10) || 0),
                codechefRank: Math.max(0, parseInt(codingMetrics.codechefRank || 0, 10) || 0),
                hackerrankBadges: Math.max(0, parseInt(codingMetrics.hackerrankBadges || 0, 10) || 0),
                hackerearthBadges: Math.max(0, parseInt(codingMetrics.hackerearthBadges || 0, 10) || 0),
                leetcodeProblemsSolved: Math.max(0, parseInt(codingMetrics.leetcodeProblemsSolved || 0, 10) || 0),
                leetcodeRank: Math.max(0, parseInt(codingMetrics.leetcodeRank || 0, 10) || 0),
            };
        }
        if (dateOfBirth !== undefined) {
            profile.dateOfBirth = typeof dateOfBirth === 'string' ? dateOfBirth.trim() : '';
        }
        if (tenthMarks !== undefined) {
            profile.tenthMarks = tenthMarks !== null ? String(tenthMarks).trim() : '';
        }
        if (interMarks !== undefined) {
            profile.interMarks = interMarks !== null ? String(interMarks).trim() : '';
        }
        if (vsatRank !== undefined) {
            profile.vsatRank = vsatRank !== null ? String(vsatRank).trim() : '';
        }
        if (eamcetRank !== undefined) {
            profile.eamcetRank = eamcetRank !== null ? String(eamcetRank).trim() : '';
        }
        (0, profileDocumentService_1.syncProfileDocumentReviews)(profile);
        profile.profileCompletion = calculateCompletion(student, profile);
        await profile.save();
        res.status(200).json({
            message: 'Profile updated successfully',
            student,
            profile,
            profileDocuments: (0, profileDocumentService_1.getProfileDocuments)(profile),
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.updateProfile = updateProfile;
// @desc    Upload student resume
// @route   POST /api/students/upload-resume
// @access  Private (Student)
const uploadResume = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        if (!req.file) {
            res.status(400).json({ message: 'Please upload a PDF file.' });
            return;
        }
        const student = await Student_1.default.findOne({ userId: req.user.id });
        if (!student) {
            res.status(404).json({ message: 'Student profile not found.' });
            return;
        }
        let profile = await Profile_1.default.findOne({ studentId: student._id });
        if (!profile) {
            profile = new Profile_1.default({ studentId: student._id });
        }
        // Save local URL path
        const fileUrl = (0, uploadUrl_1.getUploadUrl)(req.file.filename);
        profile.resumeUrl = fileUrl;
        profile.profileCompletion = calculateCompletion(student, profile);
        await profile.save();
        res.status(200).json({
            message: 'Resume uploaded successfully',
            resumeUrl: fileUrl,
            profile,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.uploadResume = uploadResume;
// @desc    Upload student academic/entrance proof image
// @route   POST /api/students/upload-document
// @access  Private (Student)
const uploadProfileDocument = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized' });
            return;
        }
        const docType = req.body?.docType;
        if (!docType || !Object.hasOwn(DOC_FIELD_MAP, docType)) {
            res.status(400).json({ message: 'Invalid or missing document type.' });
            return;
        }
        if (!req.file) {
            res.status(400).json({ message: 'Please upload a valid image or PDF file.' });
            return;
        }
        const student = await Student_1.default.findOne({ userId: req.user.id });
        if (!student) {
            res.status(404).json({ message: 'Student profile not found.' });
            return;
        }
        let profile = await Profile_1.default.findOne({ studentId: student._id });
        if (!profile) {
            profile = new Profile_1.default({ studentId: student._id });
        }
        const targetField = DOC_FIELD_MAP[docType];
        const oldUrl = profile[targetField];
        const fileUrl = (0, uploadUrl_1.getUploadUrl)(req.file.filename);
        profile[targetField] = fileUrl;
        if (docType !== 'jeeMains' && req.body.marksOrRank !== undefined) {
            profile[docType] = String(req.body.marksOrRank).trim();
        }
        (0, profileDocumentService_1.syncProfileDocumentReviews)(profile, docType);
        profile.profileCompletion = calculateCompletion(student, profile);
        await profile.save();
        if (oldUrl && oldUrl !== fileUrl) {
            require('../../database/pool').afterCommit(() => (0, deleteOldProofFile_1.deleteOldProofFile)(oldUrl));
        }
        res.status(200).json({
            message: 'Document uploaded successfully',
            docType,
            fileUrl,
            profile,
            profileDocuments: (0, profileDocumentService_1.getProfileDocuments)(profile),
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.uploadProfileDocument = uploadProfileDocument;
