"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.User = void 0;
const model_1 = require("../persistence/model");
const mongoose_1 = require("mongoose");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const userSchema = new mongoose_1.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
    },
    password: {
        type: String,
        required: true,
    },
    role: {
        type: String,
        enum: ['STUDENT', 'FACULTY', 'HOD', 'PLACEMENT_OFFICER', 'ADMIN', 'COUNSELLOR'],
        required: true,
    },
    department: {
        type: String,
        trim: true,
        default: '',
    },
    isProfileSetup: {
        type: Boolean,
        default: false,
    },
    empCode: {
        type: String,
        trim: true,
        default: '',
    },
    assignedYear: {
        type: Number,
        default: null,
    },
}, {
    timestamps: true,
});
userSchema.pre('save', async function () {
    if (!this.isModified('password'))
        return;
    try {
        const salt = await bcryptjs_1.default.genSalt(10);
        this.password = await bcryptjs_1.default.hash(this.password, salt);
    }
    catch (error) {
        throw error;
    }
});
// Compare password method
userSchema.set('toJSON', {
    transform: (_document, value) => { delete value.password; return value; },
});
userSchema.methods.comparePassword = async function (password) {
    return bcryptjs_1.default.compare(password, this.password);
};
exports.User = (0, model_1.model)('User', userSchema);
exports.default = exports.User;
