"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMe = exports.adminCreateUser = exports.refreshToken = exports.login = exports.register = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const User_1 = __importDefault(require("../models/User"));
const Student_1 = __importDefault(require("../models/Student"));
const Profile_1 = __importDefault(require("../models/Profile"));
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const generateTokens = (userId, role) => {
    const accessToken = jsonwebtoken_1.default.sign({ id: userId, role }, process.env.JWT_SECRET || 'supersecretkey_vfstr_aeps_2026_go_deepmind_ag_key', { expiresIn: '1d' });
    const refreshToken = jsonwebtoken_1.default.sign({ id: userId }, process.env.JWT_REFRESH_SECRET || 'supersecretkey_refresh_vfstr_aeps_2026_go_deepmind', { expiresIn: '7d' });
    return { accessToken, refreshToken };
};
// @desc    Register a new student
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res) => {
    try {
        const { name, rollNumber, branch, department, year, section, contactNumber } = req.body;
        if (!rollNumber) {
            res.status(400).json({ message: 'Roll number is required.' });
            return;
        }
        const studentRoll = rollNumber.trim().toLowerCase();
        const email = `${studentRoll}@gmail.com`;
        const password = studentRoll;
        // Check if user already exists
        const userExists = await User_1.default.findOne({ email });
        if (userExists) {
            res.status(400).json({ message: 'User with this email already exists.' });
            return;
        }
        // Check roll number uniqueness
        const studentExists = await Student_1.default.findOne({ rollNumber: rollNumber.toUpperCase() });
        if (studentExists) {
            res.status(400).json({ message: 'Student with this roll number already exists.' });
            return;
        }
        // Create User
        const user = await User_1.default.create({
            name,
            email,
            password,
            role: 'STUDENT',
            isProfileSetup: true, // We take details in registration itself
        });
        // Create Student
        const student = await Student_1.default.create({
            userId: user._id,
            rollNumber,
            branch,
            department,
            year,
            section,
            contactNumber,
        });
        // Create Profile
        await Profile_1.default.create({
            studentId: student._id,
            profileCompletion: 40, // Base profile completion from registration details
        });
        const { accessToken, refreshToken } = generateTokens(user._id.toString(), 'STUDENT');
        res.status(201).json({
            message: 'Student registered successfully',
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                department: user.department,
                isProfileSetup: user.isProfileSetup,
            },
            studentInfo: {
                id: student._id,
                rollNumber: student.rollNumber,
                branch: student.branch,
                department: student.department,
                year: student.year,
                section: student.section,
            },
            accessToken,
            refreshToken,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.register = register;
// @desc    Login user (any role)
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const authDebug = process.env.AUTH_DEBUG === 'true';
        const debug = (message) => {
            if (authDebug)
                console.debug(`[auth-debug] ${message}`);
        };
        if (!email || !password) {
            res.status(400).json({ message: 'Please provide email and password.' });
            return;
        }
        // Student login identifiers are stored in lowercase. Normalizing here also
        // keeps the existing staff login flow case-insensitive without changing it.
        const normalizedEmail = String(email).trim().toLowerCase();
        const rawInput = String(email).trim();
        debug(`Email received: ${normalizedEmail}`);
        let user = await User_1.default.findOne({ email: normalizedEmail })
            || await User_1.default.findOne({ empCode: rawInput })
            || await User_1.default.findOne({ email: { $regex: `^${escapeRegex(normalizedEmail)}$`, $options: 'i' } });
        const CounsellorModel = require('../models/Counsellor').default;
        let counsellorDoc = null;
        if (!user) {
            counsellorDoc = await CounsellorModel.findOne({
                $or: [{ empCode: rawInput }, { empCode: normalizedEmail }, { phone: rawInput }]
            });
            if (counsellorDoc && counsellorDoc.userId) {
                user = await User_1.default.findById(counsellorDoc.userId);
            }
        }
        debug(`User found: ${user ? 'YES' : 'NO'}`);
        if (!user) {
            res.status(401).json({ message: 'Invalid email or password.' });
            return;
        }
        debug(`Stored email: ${user.email}; role: ${user.role}`);
        let isPasswordCorrect = await user.comparePassword(password);
        if (!isPasswordCorrect && user.role === 'STUDENT') {
            isPasswordCorrect = await user.comparePassword(password.toLowerCase());
        }
        if (!isPasswordCorrect && counsellorDoc && counsellorDoc.phone) {
            isPasswordCorrect = (counsellorDoc.phone.trim() === password.trim());
        }
        debug(`Password comparison: ${isPasswordCorrect ? 'PASS' : 'FAIL'}`);
        if (!isPasswordCorrect) {
            res.status(401).json({ message: 'Invalid email or password.' });
            return;
        }
        let studentInfo = null;
        if (user.role === 'STUDENT') {
            studentInfo = await Student_1.default.findOne({ userId: user._id });
            debug(`Linked Student found: ${studentInfo ? 'YES' : 'NO'}; status: ${studentInfo?.status || 'NOT_SET'}`);
            if (studentInfo?.status === 'INACTIVE') {
                debug('Authentication blocked: student account is inactive');
                res.status(403).json({ message: 'Student account is inactive.' });
                return;
            }
        }
        if (!counsellorDoc) {
            counsellorDoc = await CounsellorModel.findOne({
                $or: [{ userId: user._id }, { empCode: user.empCode || '' }]
            });
        }
        const { accessToken, refreshToken } = generateTokens(user._id.toString(), user.role);
        debug('JWT generated: YES');
        res.status(200).json({
            message: 'Login successful',
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                department: user.department,
                empCode: user.empCode || (counsellorDoc ? counsellorDoc.empCode : ''),
                assignedYear: user.assignedYear || null,
                isProfileSetup: user.isProfileSetup,
            },
            studentInfo: studentInfo ? {
                id: studentInfo._id,
                rollNumber: studentInfo.rollNumber,
                branch: studentInfo.branch,
                department: studentInfo.department,
                year: studentInfo.year,
                section: studentInfo.section,
            } : null,
            counsellorInfo: counsellorDoc ? {
                id: counsellorDoc._id,
                empCode: counsellorDoc.empCode,
                name: counsellorDoc.name,
                phone: counsellorDoc.phone,
                totalAssigned: counsellorDoc.assignedRollNumbers ? counsellorDoc.assignedRollNumbers.length : 0,
            } : null,
            accessToken,
            refreshToken,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.login = login;
// @desc    Refresh access token
// @route   POST /api/auth/refresh-token
// @access  Public
const refreshToken = async (req, res) => {
    try {
        const { token } = req.body;
        if (!token) {
            res.status(400).json({ message: 'Refresh token is required.' });
            return;
        }
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_REFRESH_SECRET || 'supersecretkey_refresh_vfstr_aeps_2026_go_deepmind');
        const user = await User_1.default.findById(decoded.id);
        if (!user) {
            res.status(401).json({ message: 'User does not exist.' });
            return;
        }
        const tokens = generateTokens(user._id.toString(), user.role);
        res.status(200).json({
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
        });
    }
    catch (error) {
        res.status(401).json({ message: 'Invalid or expired refresh token.' });
    }
};
exports.refreshToken = refreshToken;
// @desc    Admin creates institutional staff (Faculty, HOD, Placement Officer)
// @route   POST /api/auth/admin/create-user
// @access  Private (Admin only)
const adminCreateUser = async (req, res) => {
    try {
        const { name, email, password, role } = req.body;
        if (!['FACULTY', 'HOD', 'PLACEMENT_OFFICER', 'ADMIN'].includes(role)) {
            res.status(400).json({ message: 'Invalid role for admin creation.' });
            return;
        }
        const userExists = await User_1.default.findOne({ email });
        if (userExists) {
            res.status(400).json({ message: 'User with this email already exists.' });
            return;
        }
        const user = await User_1.default.create({
            name,
            email,
            password,
            role,
            isProfileSetup: true,
        });
        res.status(201).json({
            message: 'Account created successfully by admin',
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
            },
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.adminCreateUser = adminCreateUser;
// @desc    Get current user details
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Not authenticated.' });
            return;
        }
        const user = await User_1.default.findById(req.user.id).select('-password');
        let studentInfo = null;
        let profileInfo = null;
        if (user?.role === 'STUDENT') {
            studentInfo = await Student_1.default.findOne({ userId: user._id });
            if (studentInfo) {
                profileInfo = await Profile_1.default.findOne({ studentId: studentInfo._id });
            }
        }
        res.status(200).json({
            user,
            studentInfo,
            profileInfo,
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getMe = getMe;
