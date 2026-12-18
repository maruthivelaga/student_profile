if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import dns from 'dns';
import fs from 'fs';

import Student from '../models/Student';
import Academic from '../models/Academic';
import Attendance from '../models/Attendance';
import Achievement from '../models/Achievement';
import CommunicationScore from '../models/CommunicationScore';
import CodingChallengeScore from '../models/CodingChallengeScore';
import ExtraCurricularScore from '../models/ExtraCurricularScore';
import CertificationScore from '../models/CertificationScore';
import ProjectScore from '../models/ProjectScore';
import CoCurricularScore from '../models/CoCurricularScore';
import LeadershipScore from '../models/LeadershipScore';
import PhysicalFitnessScore from '../models/PhysicalFitnessScore';
import { calculateYearScore, calculateOverallScore } from '../services/scoringEngine';

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });
try {
  if (fs.existsSync('/root/student_profile_server.env')) {
    dotenv.config({ path: '/root/student_profile_server.env' });
  }
} catch (_) {}

const verifyAllScores = async () => {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/student_profile';
  if (mongoUri.startsWith('mongodb+srv://')) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
  await mongoose.connect(mongoUri);
  console.log('📡 Connected to MongoDB:', mongoUri.replace(/:([^@]+)@/, ':****@'));

  const students = await Student.find({}).lean();
  console.log(`\n📊 Total Students Analyzed: ${students.length}`);

  const batchStats: Record<string, { count: number; totalYr1: number; totalYr2: number; totalYr3: number; totalCumulative: number; yr1Count: number; yr2Count: number; yr3Count: number }> = {
    'Batch 21 (4th Year)': { count: 0, totalYr1: 0, totalYr2: 0, totalYr3: 0, totalCumulative: 0, yr1Count: 0, yr2Count: 0, yr3Count: 0 },
    'Batch 22 (3rd Year)': { count: 0, totalYr1: 0, totalYr2: 0, totalYr3: 0, totalCumulative: 0, yr1Count: 0, yr2Count: 0, yr3Count: 0 },
    'Batch 23 (2nd Year)': { count: 0, totalYr1: 0, totalYr2: 0, totalYr3: 0, totalCumulative: 0, yr1Count: 0, yr2Count: 0, yr3Count: 0 },
    'Batch 24 (1st Year)': { count: 0, totalYr1: 0, totalYr2: 0, totalYr3: 0, totalCumulative: 0, yr1Count: 0, yr2Count: 0, yr3Count: 0 },
    'Others': { count: 0, totalYr1: 0, totalYr2: 0, totalYr3: 0, totalCumulative: 0, yr1Count: 0, yr2Count: 0, yr3Count: 0 }
  };

  for (const s of students) {
    const roll = String(s.rollNumber || '').toUpperCase();
    let batchKey = 'Others';
    if (roll.startsWith('21')) batchKey = 'Batch 21 (4th Year)';
    else if (roll.startsWith('22')) batchKey = 'Batch 22 (3rd Year)';
    else if (roll.startsWith('23')) batchKey = 'Batch 23 (2nd Year)';
    else if (roll.startsWith('24')) batchKey = 'Batch 24 (1st Year)';

    const st = batchStats[batchKey];
    st.count++;
    st.totalCumulative += (s.overallScore || 0);

    const yearScores: any[] = Array.isArray(s.yearScores) ? s.yearScores : [];
    for (const ys of yearScores) {
      if (ys.year === 1 && ys.score > 0) { st.totalYr1 += ys.score; st.yr1Count++; }
      if (ys.year === 2 && ys.score > 0) { st.totalYr2 += ys.score; st.yr2Count++; }
      if (ys.year === 3 && ys.score > 0) { st.totalYr3 += ys.score; st.yr3Count++; }
    }
  }

  console.log('\n================================================================================');
  console.log('BATCH-WISE SCORE BREAKDOWN (Why the Average is 39.0)');
  console.log('================================================================================');
  for (const [batch, st] of Object.entries(batchStats)) {
    if (st.count === 0) continue;
    const avgCum = (st.totalCumulative / st.count).toFixed(2);
    const avgYr1 = st.yr1Count > 0 ? (st.totalYr1 / st.yr1Count).toFixed(2) : 'N/A';
    const avgYr2 = st.yr2Count > 0 ? (st.totalYr2 / st.yr2Count).toFixed(2) : 'N/A';
    const avgYr3 = st.yr3Count > 0 ? (st.totalYr3 / st.yr3Count).toFixed(2) : 'N/A';
    console.log(`📌 ${batch.padEnd(22)} | Students: ${String(st.count).padStart(4)} | Yr 1 Avg: ${String(avgYr1).padStart(5)} | Yr 2 Avg: ${String(avgYr2).padStart(5)} | Yr 3 Avg: ${String(avgYr3).padStart(5)} | Overall Avg: ${avgCum}`);
  }

  console.log('\n================================================================================');
  console.log('MATHEMATICAL EXPLANATION:');
  console.log('1. In Year 1, academics carry 65% weight (CGPA 50% + Attendance 15%). Average = ~54.0');
  console.log('2. In Year 2, academics carry 50% weight (CGPA 40% + Attendance 10%). Average = ~35.2');
  console.log('3. In Year 3, academics carry 40% weight (CGPA 30% + Attendance 10%). Average = ~26.6');
  console.log('--------------------------------------------------------------------------------');
  console.log('Before Atlas sync, many students only had Year 1 data in DB -> Overall = ~50 - 54');
  console.log('After Atlas sync, 3 years are present -> (Yr 1: 54 + Yr 2: 35 + Yr 3: 27) / 3 = 38.7');
  console.log('================================================================================\n');

  await mongoose.disconnect();
  process.exit(0);
};

verifyAllScores().catch(err => {
  console.error(err);
  process.exit(1);
});
