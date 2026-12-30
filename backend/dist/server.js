"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startServer = void 0;
// Trigger reload
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const db_1 = __importDefault(require("./config/db"));
const uploadStorage_1 = require("./config/uploadStorage");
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
const facultyRoutes_1 = __importDefault(require("./routes/facultyRoutes"));
const counsellorRoutes_1 = __importDefault(require("./routes/counsellorRoutes"));
const agentRoutes_1 = __importDefault(require("./routes/agentRoutes"));
const rateLimiter_1 = require("./middleware/rateLimiter");
const databaseTransaction_1 = require("./middleware/databaseTransaction");
const compressJson_1 = require("./middleware/compressJson");
// Load environment variables using absolute path
require('../database/environment').loadEnvironment();
// Initialize express app
const app = (0, express_1.default)();
const PORT = process.env.PORT || 6002;
// Enable trust proxy to parse X-Forwarded-For headers when behind college gateway/NAT
app.set('trust proxy', 1);
// Connect to Database
const Student_1 = __importDefault(require("./models/Student"));
const scoringEngine_1 = require("./services/scoringEngine");
const warmupScores = async () => {
    try {
        const allStudents = await Student_1.default.find({}).select('_id');
        if (allStudents.length > 0) {
            console.log(`[Warmup] Pre-computing scores for ${allStudents.length} students using updated scoring matrix...`);
            const batchSize = 25;
            for (let i = 0; i < allStudents.length; i += batchSize) {
                const batch = allStudents.slice(i, i + batchSize);
                await Promise.all(batch.map(student => (0, scoringEngine_1.calculateOverallScore)(student._id.toString()).catch(err => {
                    console.error(`[Warmup] Failed to calculate score for student ${student._id}:`, err.message);
                })));
                await new Promise(resolve => setTimeout(resolve, 50));
            }
            console.log('[Warmup] Student scores pre-computation warmup completed successfully!');
        }
    }
    catch (err) {
        console.error(`[Warmup] Error during student scores warmup:`, err.message);
    }
};
const Attendance_1 = __importDefault(require("./models/Attendance"));
const update_attendance_from_excel_1 = require("./utils/update-attendance-from-excel");
const import_scholarship_data_1 = require("./utils/import-scholarship-data");
const autoSeedAttendance = async () => {
    try {
        const attendanceCount = await Attendance_1.default.countDocuments();
        if (attendanceCount === 0 || process.env.AUTO_SEED_ATTENDANCE === 'true') {
            console.log('[Auto-Seed] Attendance database is empty or AUTO_SEED_ATTENDANCE=true. Seeding attendance data from Excel reports...');
            await (0, update_attendance_from_excel_1.updateAttendance)(false);
            console.log('[Auto-Seed] Attendance auto-seeding completed successfully!');
        }
    }
    catch (err) {
        console.error('[Auto-Seed] Attendance auto-seeding encountered an error:', err.message);
    }
};
const autoSeedScholarship = async () => {
    try {
        const unseededCount = await Student_1.default.countDocuments({ initialConcession: { $gt: 0 } });
        if (unseededCount === 0 || process.env.AUTO_SEED_SCHOLARSHIP === 'true') {
            console.log('[Auto-Seed] Scholarship data is unseeded or AUTO_SEED_SCHOLARSHIP=true. Importing scholarship data from Excel...');
            await (0, import_scholarship_data_1.importScholarshipData)(false);
            console.log('[Auto-Seed] Scholarship auto-seeding completed successfully!');
        }
    }
    catch (err) {
        console.error('[Auto-Seed] Scholarship auto-seeding encountered an error:', err.message);
    }
};
const initialize = async () => {
    await (0, db_1.default)();
    console.log('📡 Database connected and API is ready.');
    if (process.env.DATABASE_DRIVER !== 'mongodb-readonly') {
        require('../database/pool').warm().catch(() => { });
    }
    if (process.env.AUTO_SEED === 'true') {
        throw new Error('Legacy automatic MongoDB imports are disabled; use reviewed PostgreSQL imports');
    }
    if (process.env.AUTO_WARMUP_SCORES === 'true') {
        warmupScores();
    }
};
// Middleware
app.use((0, cors_1.default)({
    origin: '*', // For development, allow all origins
    credentials: true,
}));
app.use(express_1.default.json({ limit: '50mb' }));
app.use(express_1.default.urlencoded({ limit: '50mb', extended: true }));
// Serve Uploads statically (bypasses rate limiting)
app.use('/uploads', express_1.default.static((0, uploadStorage_1.getUploadDirectory)()));
// Apply global rate limiter to all API endpoints
app.use(rateLimiter_1.globalRateLimiter);
app.use('/mad', compressJson_1.compressJson, databaseTransaction_1.databaseTransaction);
// Routes mapping
app.use('/mad/auth', authRoutes_1.default);
app.use('/mad/students', studentRoutes_1.default);
app.use('/mad/achievements', achievementRoutes_1.default);
app.use('/mad/academics', academicRoutes_1.default);
app.use('/mad/analytics', analyticsRoutes_1.default);
app.use('/mad/notifications', notificationRoutes_1.default);
app.use('/mad/search', searchRoutes_1.default);
app.use('/mad/scoring', scoringRoutes_1.default);
app.use('/mad/certifications', certificationRoutes_1.default);
app.use('/mad/cambridge', cambridgeRoutes_1.default);
app.use('/mad/activities', activityRoutes_1.default);
app.use('/mad/projects', projectRoutes_1.default);
app.use('/mad/coding-challenges', codingChallengeRoutes_1.default);
app.use('/mad/leadership-activities', leadershipActivityRoutes_1.default);
app.use('/mad/co-curricular', coCurricularRoutes_1.default);
app.use('/mad/extra-curricular', extraCurricularRoutes_1.default);
app.use('/mad/physical-fitness', physicalFitnessRoutes_1.default);
app.use('/mad/faculty', facultyRoutes_1.default);
app.use('/mad/counsellor', counsellorRoutes_1.default);
app.use('/mad/agent', agentRoutes_1.default);
// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'OK', message: 'VFSTR AEPS SYSTEM API is operational.' });
});
// Global Error Handler
app.use((err, req, res, next) => {
    console.error(`❌ Server Error: ${err.message}`);
    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
            message: 'File size exceeds limit. Maximum allowed file size is 10MB only.',
        });
    }
    res.status(err.status || 400).json({
        message: err.message || 'Internal Server Error',
        error: process.env.NODE_ENV === 'development' ? err.stack : {},
    });
});
// Start Server
const startServer = async () => {
    await initialize();
    return app.listen(PORT, () => console.log(`Backend listening on port ${PORT}`));
};
exports.startServer = startServer;
if (require.main === module) {
    (0, exports.startServer)().catch(() => { console.error('Backend startup failed; database details suppressed'); process.exitCode = 1; });
}
exports.default = app;
