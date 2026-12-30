// Trigger reload
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import connectDB from './config/db';
import { getUploadDirectory } from './config/uploadStorage';

// Import routes
import authRoutes from './routes/authRoutes';
import studentRoutes from './routes/studentRoutes';
import achievementRoutes from './routes/achievementRoutes';
import academicRoutes from './routes/academicRoutes';
import analyticsRoutes from './routes/analyticsRoutes';
import notificationRoutes from './routes/notificationRoutes';
import searchRoutes from './routes/searchRoutes';
import scoringRoutes from './routes/scoringRoutes';
import certificationRoutes from './routes/certificationRoutes';
import cambridgeRoutes from './routes/cambridgeRoutes';
import activityRoutes from './routes/activityRoutes';
import projectRoutes from './routes/projectRoutes';
import codingChallengeRoutes from './routes/codingChallengeRoutes';
import leadershipActivityRoutes from './routes/leadershipActivityRoutes';
import coCurricularRoutes from './routes/coCurricularRoutes';
import extraCurricularRoutes from './routes/extraCurricularRoutes';
import physicalFitnessRoutes from './routes/physicalFitnessRoutes';
import facultyRoutes from './routes/facultyRoutes';
import counsellorRoutes from './routes/counsellorRoutes';
import agentRoutes from './routes/agentRoutes';
import { globalRateLimiter } from './middleware/rateLimiter';
import { databaseTransaction } from './middleware/databaseTransaction';
import { compressJson } from './middleware/compressJson';

// Load environment variables using absolute path
require('../database/environment').loadEnvironment();

// Initialize express app
const app = express();
const PORT = process.env.PORT || 6002;

// Enable trust proxy to parse X-Forwarded-For headers when behind college gateway/NAT
app.set('trust proxy', 1);

// Connect to Database
import Student from './models/Student';
import { calculateOverallScore } from './services/scoringEngine';

const warmupScores = async () => {
  try {
    const allStudents = await Student.find({}).select('_id');
    if (allStudents.length > 0) {
      console.log(`[Warmup] Pre-computing scores for ${allStudents.length} students using updated scoring matrix...`);
      const batchSize = 25;
      for (let i = 0; i < allStudents.length; i += batchSize) {
        const batch = allStudents.slice(i, i + batchSize);
        await Promise.all(
          batch.map(student => 
            calculateOverallScore(student._id.toString()).catch(err => {
              console.error(`[Warmup] Failed to calculate score for student ${student._id}:`, err.message);
            })
          )
        );
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      console.log('[Warmup] Student scores pre-computation warmup completed successfully!');
    }
  } catch (err: any) {
    console.error(`[Warmup] Error during student scores warmup:`, err.message);
  }
};

import Attendance from './models/Attendance';
import { updateAttendance } from './utils/update-attendance-from-excel';
import { importScholarshipData } from './utils/import-scholarship-data';

const autoSeedAttendance = async () => {
  try {
    const attendanceCount = await Attendance.countDocuments();
    if (attendanceCount === 0 || process.env.AUTO_SEED_ATTENDANCE === 'true') {
      console.log('[Auto-Seed] Attendance database is empty or AUTO_SEED_ATTENDANCE=true. Seeding attendance data from Excel reports...');
      await updateAttendance(false);
      console.log('[Auto-Seed] Attendance auto-seeding completed successfully!');
    }
  } catch (err: any) {
    console.error('[Auto-Seed] Attendance auto-seeding encountered an error:', err.message);
  }
};

const autoSeedScholarship = async () => {
  try {
    const unseededCount = await Student.countDocuments({ initialConcession: { $gt: 0 } });
    if (unseededCount === 0 || process.env.AUTO_SEED_SCHOLARSHIP === 'true') {
      console.log('[Auto-Seed] Scholarship data is unseeded or AUTO_SEED_SCHOLARSHIP=true. Importing scholarship data from Excel...');
      await importScholarshipData(false);
      console.log('[Auto-Seed] Scholarship auto-seeding completed successfully!');
    }
  } catch (err: any) {
    console.error('[Auto-Seed] Scholarship auto-seeding encountered an error:', err.message);
  }
};

const initialize = async () => {
  await connectDB();
  console.log('📡 Database connected and API is ready.');
  if (process.env.DATABASE_DRIVER !== 'mongodb-readonly') {
    require('../database/pool').warm().catch(() => {});
  }
  if (process.env.AUTO_SEED === 'true') {
    throw new Error('Legacy automatic MongoDB imports are disabled; use reviewed PostgreSQL imports');
  }
  if (process.env.AUTO_WARMUP_SCORES === 'true') {
    warmupScores();
  }
};

// Middleware
app.use(cors({
  origin: '*', // For development, allow all origins
  credentials: true,
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve Uploads statically (bypasses rate limiting)
app.use('/uploads', express.static(getUploadDirectory()));

// Apply global rate limiter to all API endpoints
app.use(globalRateLimiter);
app.use('/mad', compressJson, databaseTransaction);

// Routes mapping
app.use('/mad/auth', authRoutes);
app.use('/mad/students', studentRoutes);
app.use('/mad/achievements', achievementRoutes);
app.use('/mad/academics', academicRoutes);
app.use('/mad/analytics', analyticsRoutes);
app.use('/mad/notifications', notificationRoutes);
app.use('/mad/search', searchRoutes);
app.use('/mad/scoring', scoringRoutes);
app.use('/mad/certifications', certificationRoutes);
app.use('/mad/cambridge', cambridgeRoutes);
app.use('/mad/activities', activityRoutes);
app.use('/mad/projects', projectRoutes);
app.use('/mad/coding-challenges', codingChallengeRoutes);
app.use('/mad/leadership-activities', leadershipActivityRoutes);
app.use('/mad/co-curricular', coCurricularRoutes);
app.use('/mad/extra-curricular', extraCurricularRoutes);
app.use('/mad/physical-fitness', physicalFitnessRoutes);
app.use('/mad/faculty', facultyRoutes);
app.use('/mad/counsellor', counsellorRoutes);
app.use('/mad/agent', agentRoutes);


// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({ status: 'OK', message: 'VFSTR AEPS SYSTEM API is operational.' });
});

// Global Error Handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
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
export const startServer = async () => {
  await initialize();
  return app.listen(PORT, () => console.log(`Backend listening on port ${PORT}`));
};
if (require.main === module) {
  startServer().catch(() => { console.error('Backend startup failed; database details suppressed'); process.exitCode = 1; });
}

export default app;
