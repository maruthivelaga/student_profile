"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Achievement = void 0;
const model_1 = require("../persistence/model");
const mongoose_1 = require("mongoose");
const achievementSchema = new mongoose_1.Schema({
    studentId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Student',
        required: true,
    },
    type: {
        type: String,
        enum: [
            'CERTIFICATION',
            'PROJECT',
            'INTERNSHIP',
            'RESEARCH_PAPER',
            'SPORTS',
            'CLUB',
            'HACKATHON',
            'WORKSHOP',
            'COMPETITION',
        ],
        required: true,
    },
    title: {
        type: String,
        required: true,
        trim: true,
    },
    issuer: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
        trim: true,
        default: '',
    },
    date: {
        type: Date,
        required: true,
    },
    fileUrl: {
        type: String,
        default: '',
    },
    status: {
        type: String,
        enum: ['PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED'],
        default: 'PENDING',
    },
    remarks: {
        type: String,
        default: '',
    },
    verifiedBy: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
    },
}, {
    timestamps: true,
});
achievementSchema.index({ studentId: 1 });
exports.Achievement = (0, model_1.model)('Achievement', achievementSchema);
exports.default = exports.Achievement;
