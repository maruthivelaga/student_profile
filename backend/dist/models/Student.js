"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Student = void 0;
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
    // Institutional import fields. These are deliberately optional because the
    // source spreadsheet does not contain every value for every student.
    admissionYear: {
        type: Number,
    },
    status: {
        type: String,
        enum: ['ACTIVE', 'INACTIVE'],
        default: 'ACTIVE',
    },
}, {
    timestamps: true,
});
exports.Student = (0, mongoose_1.model)('Student', studentSchema);
exports.default = exports.Student;
