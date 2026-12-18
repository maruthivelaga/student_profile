"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Attendance = void 0;
const model_1 = require("../persistence/model");
const mongoose_1 = require("mongoose");
const attendanceSchema = new mongoose_1.Schema({
    studentId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Student',
        required: true,
    },
    semester: {
        type: Number,
        required: true,
    },
    subjectCode: {
        type: String,
        required: true,
        trim: true,
        uppercase: true,
    },
    subjectName: {
        type: String,
        required: true,
        trim: true,
    },
    attended: {
        type: Number,
        required: true,
        min: 0,
    },
    total: {
        type: Number,
        required: true,
        min: 1,
    },
}, {
    timestamps: true,
});
attendanceSchema.index({ studentId: 1 });
exports.Attendance = (0, model_1.model)('Attendance', attendanceSchema);
exports.default = exports.Attendance;
