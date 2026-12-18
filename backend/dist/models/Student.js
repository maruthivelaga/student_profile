"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Student = void 0;
const model_1 = require("../persistence/model");
const mongoose_1 = require("mongoose");
const studentSchema = new mongoose_1.Schema({
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true,
    },
    rollNumber: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        uppercase: true,
    },
    branch: {
        type: String,
        required: true,
        trim: true,
    },
    department: {
        type: String,
        required: true,
        trim: true,
    },
    year: {
        type: Number,
        required: true,
        min: 1,
        max: 4,
    },
    section: {
        type: String,
        required: true,
        trim: true,
        uppercase: true,
    },
    contactNumber: {
        type: String,
        trim: true,
        default: '',
    },
    counselorName: {
        type: String,
        default: '',
    },
    counselorEmpCode: {
        type: String,
        default: '',
        trim: true,
    },
    intermediatePercentage: {
        type: Number,
        default: 0,
    },
    hostelerStatus: {
        type: String,
        enum: ['H', 'D', ''],
        default: '',
    },
    gender: {
        type: String,
        enum: ['M', 'F', ''],
        default: '',
    },
    cgpa: {
        type: Number,
        default: 0,
    },
    attendancePct: {
        type: Number,
        default: 0,
    },
    overallScore: {
        type: Number,
        default: 0,
    },
    yearScores: {
        type: mongoose_1.Schema.Types.Mixed,
        default: [],
    },
    initialConcession: {
        type: Number,
        default: 0,
    },
    concessionPercentage: {
        type: Number,
        default: 0,
    },
    scholarshipEligible: {
        type: Boolean,
        default: true,
    },
    scholarshipStatusHistory: {
        type: mongoose_1.Schema.Types.Mixed,
        default: [],
    },
}, {
    timestamps: true,
});
exports.Student = (0, model_1.model)('Student', studentSchema);
exports.default = exports.Student;
