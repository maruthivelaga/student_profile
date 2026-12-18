"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.restrictTo = exports.protect = void 0;
const security_1 = require("../config/security");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const User_1 = __importDefault(require("../models/User"));
const protect = async (req, res, next) => {
    try {
        let token = '';
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
            token = req.headers.authorization.split(' ')[1];
        }
        if (!token) {
            res.status(401).json({ message: 'Authentication required. Please login.' });
            return;
        }
        const decoded = jsonwebtoken_1.default.verify(token, (0, security_1.jwtSecret)());
        const user = await User_1.default.findById(decoded.id).select('-password');
        if (!user) {
            res.status(401).json({ message: 'User belonging to this token no longer exists.' });
            return;
        }
        req.user = {
            id: user._id.toString(),
            email: user.email,
            role: user.role,
            name: user.name,
            department: user.department,
            empCode: user.empCode,
            assignedYear: user.assignedYear,
        };
        next();
    }
    catch (error) {
        if (error.name === 'TokenExpiredError') {
            res.status(401).json({ message: 'Token expired.', code: 'TOKEN_EXPIRED' });
            return;
        }
        res.status(401).json({ message: 'Not authorized. Invalid token.' });
    }
};
exports.protect = protect;
const restrictTo = (...roles) => {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({ message: 'User context is missing.' });
            return;
        }
        const userRole = req.user.role;
        let isAuthorized = roles.includes(userRole);
        // Treat FACULTY and COUNSELLOR as mutually compatible staff roles for authorization
        if (!isAuthorized) {
            if ((userRole === 'COUNSELLOR' || userRole === 'FACULTY') && (roles.includes('FACULTY') || roles.includes('COUNSELLOR'))) {
                isAuthorized = true;
            }
        }
        if (!isAuthorized) {
            res.status(403).json({
                message: `Role '${userRole}' is not authorized to access this resource.`,
            });
            return;
        }
        next();
    };
};
exports.restrictTo = restrictTo;
