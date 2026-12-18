"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Company = void 0;
const model_1 = require("../persistence/model");
const mongoose_1 = require("mongoose");
const applicantSchema = new mongoose_1.Schema({
    studentId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Student',
        required: true,
    },
    status: {
        type: String,
        enum: ['APPLIED', 'SHORTLISTED', 'SELECTED', 'REJECTED'],
        default: 'APPLIED',
    },
});
const companySchema = new mongoose_1.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
    },
    role: {
        type: String,
        required: true,
        trim: true,
    },
    packageAmount: {
        type: Number, // In LPA (Lakhs Per Annum)
        required: true,
    },
    eligibilityCriteria: {
        minCGPA: { type: Number, default: 0.0 },
        minAttendance: { type: Number, default: 0.0 },
        allowedBranches: { type: [String], default: [] },
        activeBacklogsAllowed: { type: Number, default: 0 },
    },
    dateOfVisit: {
        type: Date,
        required: true,
    },
    status: {
        type: String,
        enum: ['UPCOMING', 'ACTIVE', 'COMPLETED'],
        default: 'UPCOMING',
    },
    applicants: [applicantSchema],
}, {
    timestamps: true,
});
exports.Company = (0, model_1.model)('Company', companySchema);
exports.default = exports.Company;
