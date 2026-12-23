"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Profile = void 0;
const model_1 = require("../persistence/model");
const mongoose_1 = require("mongoose");
const profileSchema = new mongoose_1.Schema({
    studentId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Student',
        required: true,
        unique: true,
    },
    skills: {
        technical: {
            type: [String],
            default: [],
        },
        soft: {
            type: [String],
            default: [],
        },
    },
    profiles: {
        github: { type: String, default: '' },
        linkedin: { type: String, default: '' },
        leetcode: { type: String, default: '' },
        hackerrank: { type: String, default: '' },
        codechef: { type: String, default: '' },
        hackerearth: { type: String, default: '' },
        portfolio: { type: String, default: '' },
    },
    codingMetrics: {
        codechefChallenges: { type: Number, default: 0 },
        codechefRank: { type: Number, default: 0 },
        hackerrankBadges: { type: Number, default: 0 },
        hackerearthBadges: { type: Number, default: 0 },
        leetcodeProblemsSolved: { type: Number, default: 0 },
        leetcodeRank: { type: Number, default: 0 },
    },
    resumeUrl: {
        type: String,
        default: '',
    },
    dateOfBirth: {
        type: String,
        default: '',
    },
    tenthMarks: {
        type: String,
        default: '',
    },
    tenthMarksImageUrl: {
        type: String,
        default: '',
    },
    interMarks: {
        type: String,
        default: '',
    },
    interMarksImageUrl: {
        type: String,
        default: '',
    },
    vsatRank: {
        type: String,
        default: '',
    },
    vsatRankImageUrl: {
        type: String,
        default: '',
    },
    eamcetRank: {
        type: String,
        default: '',
    },
    eamcetRankImageUrl: {
        type: String,
        default: '',
    },
    jeeMainsImageUrl: {
        type: String,
        default: '',
    },
    // Only server-side submission/review handlers write this bounded metadata.
    profileDocumentReviews: {
        type: mongoose_1.Schema.Types.Mixed,
        default: () => ({}),
    },
    profileCompletion: {
        type: Number,
        default: 0,
    },
}, {
    timestamps: true,
});
exports.Profile = (0, model_1.model)('Profile', profileSchema);
exports.default = exports.Profile;
