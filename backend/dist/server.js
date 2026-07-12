"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const db_1 = __importDefault(require("./config/db"));
// Import routes
const authRoutes_1 = __importDefault(require("./routes/authRoutes"));
const studentRoutes_1 = __importDefault(require("./routes/studentRoutes"));
const achievementRoutes_1 = __importDefault(require("./routes/achievementRoutes"));
const academicRoutes_1 = __importDefault(require("./routes/academicRoutes"));
const analyticsRoutes_1 = __importDefault(require("./routes/analyticsRoutes"));
const notificationRoutes_1 = __importDefault(require("./routes/notificationRoutes"));
const searchRoutes_1 = __importDefault(require("./routes/searchRoutes"));
const scoringRoutes_1 = __importDefault(require("./routes/scoringRoutes"));
const certificationRoutes_1 = __importDefault(require("./routes/certificationRoutes"));
const cambridgeRoutes_1 = __importDefault(require("./routes/cambridgeRoutes"));
const activityRoutes_1 = __importDefault(require("./routes/activityRoutes"));
const projectRoutes_1 = __importDefault(require("./routes/projectRoutes"));
const codingChallengeRoutes_1 = __importDefault(require("./routes/codingChallengeRoutes"));
const leadershipActivityRoutes_1 = __importDefault(require("./routes/leadershipActivityRoutes"));
const coCurricularRoutes_1 = __importDefault(require("./routes/coCurricularRoutes"));
const extraCurricularRoutes_1 = __importDefault(require("./routes/extraCurricularRoutes"));
const physicalFitnessRoutes_1 = __importDefault(require("./routes/physicalFitnessRoutes"));
// Load environment variables
dotenv_1.default.config();
// Initialize express app
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5000;
// Enable trust proxy to parse X-Forwarded-For headers when behind college gateway/NAT
app.set('trust proxy', 1);
// Connect to Database
(0, db_1.default)();
// Middleware
app.use((0, cors_1.default)({
    origin: '*', // For development, allow all origins
    credentials: true,
}));
app.use(express_1.default.json());
app.use(express_1.default.urlencoded({ extended: true }));
// Serve Uploads statically
app.use('/uploads', express_1.default.static(path_1.default.join(__dirname, '../uploads')));
// Routes mapping
app.use('/api/auth', authRoutes_1.default);
app.use('/api/students', studentRoutes_1.default);
app.use('/api/achievements', achievementRoutes_1.default);
app.use('/api/academics', academicRoutes_1.default);
app.use('/api/analytics', analyticsRoutes_1.default);
app.use('/api/notifications', notificationRoutes_1.default);
app.use('/api/search', searchRoutes_1.default);
app.use('/api/scoring', scoringRoutes_1.default);
app.use('/api/certifications', certificationRoutes_1.default);
app.use('/api/cambridge', cambridgeRoutes_1.default);
app.use('/api/activities', activityRoutes_1.default);
app.use('/api/projects', projectRoutes_1.default);
app.use('/api/coding-challenges', codingChallengeRoutes_1.default);
app.use('/api/leadership-activities', leadershipActivityRoutes_1.default);
app.use('/api/co-curricular', coCurricularRoutes_1.default);
app.use('/api/extra-curricular', extraCurricularRoutes_1.default);
app.use('/api/physical-fitness', physicalFitnessRoutes_1.default);
// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'OK', message: 'VFSTR AEPS SYSTEM API is operational.' });
});
// Global Error Handler
app.use((err, req, res, next) => {
    console.error(`❌ Server Error: ${err.message}`);
    res.status(err.status || 500).json({
        message: err.message || 'Internal Server Error',
        error: process.env.NODE_ENV === 'development' ? err.stack : {},
    });
});
// Start Server
app.listen(PORT, () => {
    console.log(`🚀 VFSTR AEPS SYSTEM Backend Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
});
exports.default = app;
