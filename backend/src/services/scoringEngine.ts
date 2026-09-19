import mongoose from 'mongoose';
import Student from '../models/Student';
import Academic from '../models/Academic';
import Attendance from '../models/Attendance';
import Achievement from '../models/Achievement';
import CommunicationScore from '../models/CommunicationScore';
import ActivityScore from '../models/ActivityScore';
import ProjectScore from '../models/ProjectScore';
import CodingChallengeScore from '../models/CodingChallengeScore';
import LeadershipScore from '../models/LeadershipScore';
import CoCurricularScore from '../models/CoCurricularScore';
import ExtraCurricularScore from '../models/ExtraCurricularScore';
import PhysicalFitnessScore from '../models/PhysicalFitnessScore';
import CertificationScore from '../models/CertificationScore';
import Project from '../models/Project';
import Certification from '../models/Certification';
import CambridgeCertification from '../models/CambridgeCertification';
import CoCurricularActivity from '../models/CoCurricularActivity';
import ExtraCurricularActivity from '../models/ExtraCurricularActivity';
import CodingChallenge from '../models/CodingChallenge';
import LeadershipActivity from '../models/LeadershipActivity';
import PhysicalFitnessActivity from '../models/PhysicalFitnessActivity';
import ActivityCertification from '../models/ActivityCertification';

// Exact weights from main table
const weights: Record<number, Record<string, number>> = {
  1: {
    cgpa: 50,
    attendance: 15,
    communication: 10,
    coding: 0,
    extracurricular: 10,
    certifications: 0,
    projects: 0,
    cocurricular: 10,
    leadership: 5,
    sports: 0,
    publications: 0,
    crtAttendance: 0,
    crtPerformance: 0,
    placementPrep: 0
  },
  2: {
    cgpa: 40,
    attendance: 10,
    communication: 10,
    coding: 10,
    extracurricular: 10,
    certifications: 0,
    projects: 0,
    cocurricular: 10,
    leadership: 5,
    sports: 0,
    publications: 0,
    crtAttendance: 5,
    crtPerformance: 0,
    placementPrep: 0
  },
  3: {
    cgpa: 30,
    attendance: 10,
    communication: 0,
    coding: 5,
    extracurricular: 5,
    certifications: 10,
    projects: 10,
    cocurricular: 5,
    leadership: 5,
    sports: 0,
    publications: 10,
    crtAttendance: 5,
    crtPerformance: 5,
    placementPrep: 0
  },
  4: {
    cgpa: 30,
    attendance: 0,
    communication: 0,
    coding: 10,
    extracurricular: 5,
    certifications: 10,
    projects: 15,
    cocurricular: 5,
    leadership: 0,
    sports: 0,
    publications: 10,
    crtAttendance: 0,
    crtPerformance: 0,
    placementPrep: 15
  }
};

// Percentage lookup calculators
const getCgpaLookupPct = (cgpa: number): number => {
  if (!cgpa || cgpa <= 0) return 0;
  if (cgpa >= 8.5) return 100;
  if (cgpa >= 7.5) return 90;
  if (cgpa >= 7.0) return 80;
  return 70; // < 7.0
};

const getAttendanceLookupPct = (pct: number): number => {
  if (!pct || pct <= 0) return 0;
  if (pct > 90) return 100;
  if (pct >= 80) return 90;
  if (pct >= 75) return 80;
  if (pct >= 70) return 70;
  if (pct >= 65) return 60;
  return 50; // < 65
};

const getCrtAttendanceMult = (pct: number): number => {
  if (pct > 90) return 1.0;
  if (pct >= 80) return 0.8;
  if (pct >= 70) return 0.6;
  return 0.5; // < 70
};

const getCrtPerformanceMult = (score: number): number => {
  if (score > 90) return 1.0;
  if (score >= 80) return 0.9;
  if (score >= 70) return 0.8;
  if (score >= 60) return 0.7;
  return 0.0; // < 60
};

// Extracurricular/Co-curricular Level Lookup
const getLevelPoints = (title: string, desc: string): number => {
  const text = `${title} ${desc}`.toLowerCase();
  if (text.includes('national') || text.includes('international')) return 5;
  if (text.includes('zonal')) return 4;
  if (text.includes('inter-university') || text.includes('inter university')) return 3;
  if (text.includes('institute') || text.includes('university') || text.includes('college')) return 2;
  if (text.includes('department') || text.includes('dept')) return 1;
  return 1; // Default
};

// Simple in-memory cache for student overall scores (30-second TTL)
const scoreCache = new Map<string, { data: any; expiry: number }>();

export const clearScoreCache = (studentId: string) => {
  scoreCache.delete(studentId);
};

export const clearAllScoreCache = () => {
  scoreCache.clear();
};

/**
 * Calculates student score breakdown for a specific academic year.
 */
export const calculateYearScore = async (
  studentId: string,
  year: number
): Promise<{ year: number; score: number; breakdown: Record<string, number> }> => {
  if (year < 1 || year > 4) {
    throw new Error('Year must be between 1 and 4');
  }

  const student = await Student.findById(studentId);
  if (!student) {
    throw new Error('Student not found');
  }

  // Define isolated date ranges for the target year
  const rollNumber = student.rollNumber;
  const match = rollNumber.match(/^(\d{2})/);
  const admissionYear = match ? 2000 + parseInt(match[1]) : new Date().getFullYear() - 3;

  const startDate = new Date(`${admissionYear + year - 1}-07-01T00:00:00.000Z`);
  const endDate = new Date(`${admissionYear + year}-06-30T23:59:59.999Z`);
  const semesters = [2 * year - 1, 2 * year];

  const yearWeights = weights[year];

  // Execute all fetches in parallel
  const [
    achievements,
    academicRecords,
    attendanceRecords,
    commScoreRecord,
    codingScoreRecord,
    actScoreRecord,
    certScoreRecord,
    projectScoreRecord,
    coScoreRecord,
    leadershipScoreRecord,
    sportsScoreRecord
  ] = await Promise.all([
    Achievement.find({ studentId, status: 'VERIFIED', date: { $gte: startDate, $lte: endDate } }),
    Academic.find({ studentId, semester: { $in: semesters } }),
    Attendance.find({ studentId, semester: { $in: semesters } }),
    yearWeights.communication > 0 ? CommunicationScore.findOne({ studentId, academicYear: year } as any) : null,
    yearWeights.coding > 0 ? CodingChallengeScore.findOne({ studentId, academicYear: year } as any) : null,
    yearWeights.extracurricular > 0 ? ExtraCurricularScore.findOne({ studentId, academicYear: year } as any) : null,
    yearWeights.certifications > 0 ? CertificationScore.findOne({ studentId, academicYear: year } as any) : null,
    yearWeights.projects > 0 ? ProjectScore.findOne({ studentId, academicYear: year } as any) : null,
    yearWeights.cocurricular > 0 ? CoCurricularScore.findOne({ studentId, academicYear: year } as any) : null,
    yearWeights.leadership > 0 ? LeadershipScore.findOne({ studentId, academicYear: year } as any) : null,
    yearWeights.sports > 0 ? PhysicalFitnessScore.findOne({ studentId, academicYear: year } as any) : null
  ]);

  const breakdown: Record<string, number> = {};

  // ----------------------------------------------------
  // Category 1: CGPA (Percentage-Based)
  // ----------------------------------------------------
  if (yearWeights.cgpa > 0) {
    const cgpas = academicRecords.map(r => r.sgpa).filter(val => val !== undefined && val !== null && val > 0);
    if (cgpas.length > 0) {
      const avgCgpa = cgpas.reduce((a, b) => a + b, 0) / cgpas.length;
      const lookupPct = getCgpaLookupPct(avgCgpa);
      breakdown.cgpa = Number(((lookupPct / 100) * yearWeights.cgpa).toFixed(2));
    } else {
      breakdown.cgpa = 0;
    }
  } else {
    breakdown.cgpa = 0;
  }

  // ----------------------------------------------------
  // Category 2: Attendance (Percentage-Based)
  // ----------------------------------------------------
  if (yearWeights.attendance > 0) {
    const totalClasses = attendanceRecords.reduce((acc, curr) => acc + curr.total, 0);
    const totalAttended = attendanceRecords.reduce((acc, curr) => acc + curr.attended, 0);
    if (totalClasses > 0) {
      const attendancePct = (totalAttended / totalClasses) * 100;
      const lookupPct = getAttendanceLookupPct(attendancePct);
      breakdown.attendance = Number(((lookupPct / 100) * yearWeights.attendance).toFixed(2));
    } else {
      breakdown.attendance = 0;
    }
  } else {
    breakdown.attendance = 0;
  }

  // ----------------------------------------------------
  // Category 3: Communication Skills
  // ----------------------------------------------------
  if (yearWeights.communication > 0) {
    if (commScoreRecord) {
      breakdown.communication = Math.min(commScoreRecord.score, yearWeights.communication);
    } else {
      const approvedCamb = await CambridgeCertification.find({ studentId, academicYear: year, status: 'APPROVED' } as any);
      let totalPts = 0;
      approvedCamb.forEach((c) => {
        totalPts += (c.facultyApprovedScore !== undefined && c.facultyApprovedScore !== null ? c.facultyApprovedScore : (c.calculatedScore || 0));
      });
      breakdown.communication = Math.min(totalPts, yearWeights.communication);
    }
  } else {
    breakdown.communication = 0;
  }

  // ----------------------------------------------------
  // Category 4: Coding / Hackathons
  // ----------------------------------------------------
  if (yearWeights.coding > 0) {
    if (codingScoreRecord) {
      breakdown.coding = Math.min(codingScoreRecord.score, yearWeights.coding);
    } else {
      const approvedCoding = await CodingChallenge.find({ studentId, academicYear: year, status: 'APPROVED' } as any);
      let totalPts = 0;
      approvedCoding.forEach((c: any) => {
        totalPts += (c.facultyApprovedScore !== undefined && c.facultyApprovedScore !== null ? c.facultyApprovedScore : (c.calculatedScore || 0));
      });
      breakdown.coding = Math.min(totalPts, yearWeights.coding);
    }
  } else {
    breakdown.coding = 0;
  }

  // ----------------------------------------------------
  // Category 5: Extra-Curricular
  // ----------------------------------------------------
  if (yearWeights.extracurricular > 0) {
    if (actScoreRecord) {
      breakdown.extracurricular = Math.min(actScoreRecord.score, yearWeights.extracurricular);
    } else {
      const approvedExtra = await ExtraCurricularActivity.find({ studentId, academicYear: year, status: 'APPROVED' } as any);
      let totalPts = 0;
      approvedExtra.forEach((e: any) => {
        totalPts += (e.facultyApprovedScore !== undefined && e.facultyApprovedScore !== null ? e.facultyApprovedScore : (e.calculatedScore || 0));
      });
      breakdown.extracurricular = Math.min(totalPts, yearWeights.extracurricular);
    }
  } else {
    breakdown.extracurricular = 0;
  }

  // ----------------------------------------------------
  // Category 6: Certifications
  // ----------------------------------------------------
  if (yearWeights.certifications > 0) {
    if (certScoreRecord) {
      breakdown.certifications = Math.min(certScoreRecord.score, yearWeights.certifications);
    } else {
      const approvedCerts = await Certification.find({ studentId, academicYear: year, status: 'APPROVED' } as any);
      let totalPts = 0;
      approvedCerts.forEach((c: any) => {
        totalPts += (c.facultyApprovedScore !== undefined && c.facultyApprovedScore !== null ? c.facultyApprovedScore : (c.calculatedScore || 0));
      });
      breakdown.certifications = Math.min(totalPts, yearWeights.certifications);
    }
  } else {
    breakdown.certifications = 0;
  }

  // ----------------------------------------------------
  // Category 7: Projects
  // ----------------------------------------------------
  if (yearWeights.projects > 0) {
    if (projectScoreRecord) {
      breakdown.projects = Math.min(projectScoreRecord.score, yearWeights.projects);
    } else {
      const approvedProjs = await Project.find({ studentId, academicYear: year, status: 'APPROVED' } as any);
      let totalPts = 0;
      approvedProjs.forEach((p: any) => {
        totalPts += (p.facultyApprovedScore !== undefined && p.facultyApprovedScore !== null ? p.facultyApprovedScore : (p.calculatedScore || 0));
      });
      breakdown.projects = Math.min(totalPts, yearWeights.projects);
    }
  } else {
    breakdown.projects = 0;
  }

  // ----------------------------------------------------
  // Category 8: Co-Curricular
  // ----------------------------------------------------
  if (yearWeights.cocurricular > 0) {
    if (coScoreRecord) {
      breakdown.cocurricular = Math.min(coScoreRecord.score, yearWeights.cocurricular);
    } else {
      const approvedCo = await CoCurricularActivity.find({ studentId, academicYear: year, status: 'APPROVED' } as any);
      let totalPts = 0;
      approvedCo.forEach((c: any) => {
        totalPts += (c.facultyApprovedScore !== undefined && c.facultyApprovedScore !== null ? c.facultyApprovedScore : (c.calculatedScore || 0));
      });
      breakdown.cocurricular = Math.min(totalPts, yearWeights.cocurricular);
    }
  } else {
    breakdown.cocurricular = 0;
  }

  // ----------------------------------------------------
  // Category 9: Leadership
  // ----------------------------------------------------
  if (yearWeights.leadership > 0) {
    if (leadershipScoreRecord) {
      breakdown.leadership = Math.min(leadershipScoreRecord.score, yearWeights.leadership);
    } else {
      const approvedLead = await LeadershipActivity.find({ studentId, academicYear: year, status: 'APPROVED' } as any);
      let totalPts = 0;
      approvedLead.forEach((l: any) => {
        totalPts += (l.facultyApprovedScore !== undefined && l.facultyApprovedScore !== null ? l.facultyApprovedScore : (l.calculatedScore || 0));
      });
      breakdown.leadership = Math.min(totalPts, yearWeights.leadership);
    }
  } else {
    breakdown.leadership = 0;
  }

  // ----------------------------------------------------
  // Category 10: Sports
  // ----------------------------------------------------
  if (yearWeights.sports > 0) {
    if (sportsScoreRecord) {
      breakdown.sports = Math.min(sportsScoreRecord.score, yearWeights.sports);
    } else {
      const approvedSports = await PhysicalFitnessActivity.find({ studentId, academicYear: year, status: 'APPROVED' } as any);
      let totalPts = 0;
      approvedSports.forEach((s: any) => {
        totalPts += (s.facultyApprovedScore !== undefined && s.facultyApprovedScore !== null ? s.facultyApprovedScore : (s.calculatedScore || 0));
      });
      breakdown.sports = Math.min(totalPts, yearWeights.sports);
    }
  } else {
    breakdown.sports = 0;
  }

  // ----------------------------------------------------
  // Category 11: Publications / Internship
  // ----------------------------------------------------
  if (yearWeights.publications > 0) {
    let pubPoints = 0;
    achievements.forEach(ach => {
      if (ach.type === 'RESEARCH_PAPER' || ach.type === 'INTERNSHIP') {
        pubPoints += 5;
      }
    });
    breakdown.publications = Math.min(pubPoints, yearWeights.publications);
  } else {
    breakdown.publications = 0;
  }

  // ----------------------------------------------------
  // Category 12: CRT Attendance
  // ----------------------------------------------------
  if (yearWeights.crtAttendance > 0) {
    const crtAttends = academicRecords.map(r => r.crtAttendance).filter(val => val !== undefined && val !== null);
    const avgCrtAtt = crtAttends.length > 0 ? crtAttends.reduce((a, b) => a + b, 0) / crtAttends.length : 0;
    const multiplier = getCrtAttendanceMult(avgCrtAtt);
    breakdown.crtAttendance = Number((multiplier * yearWeights.crtAttendance).toFixed(2));
  } else {
    breakdown.crtAttendance = 0;
  }

  // ----------------------------------------------------
  // Category 13: CRT Performance
  // ----------------------------------------------------
  if (yearWeights.crtPerformance > 0) {
    const crtPerfs = academicRecords.map(r => r.crtPerformance).filter(val => val !== undefined && val !== null);
    const avgCrtPerf = crtPerfs.length > 0 ? crtPerfs.reduce((a, b) => a + b, 0) / crtPerfs.length : 0;
    const multiplier = getCrtPerformanceMult(avgCrtPerf);
    breakdown.crtPerformance = Number((multiplier * yearWeights.crtPerformance).toFixed(2));
  } else {
    breakdown.crtPerformance = 0;
  }

  // ----------------------------------------------------
  // Category 14: Placement Readiness / Prep
  // ----------------------------------------------------
  if (yearWeights.placementPrep > 0) {
    const hasPrep = achievements.some(ach => {
      const text = `${ach.title} ${ach.description}`.toLowerCase();
      return text.match(/gre|gate|toefl|ielts|placement|offer letter|selected|hired/i);
    });
    breakdown.placementPrep = hasPrep ? yearWeights.placementPrep : 0;
  } else {
    breakdown.placementPrep = 0;
  }

  const rawAcademicPoints = (breakdown.cgpa || 0) + (breakdown.attendance || 0) + (breakdown.crtAttendance || 0) + (breakdown.crtPerformance || 0);
  const maxAcademicWeight = (yearWeights.cgpa || 0) + (yearWeights.attendance || 0) + (yearWeights.crtAttendance || 0) + (yearWeights.crtPerformance || 0);

  const normalizedAcademicScore = maxAcademicWeight > 0 ? (rawAcademicPoints / maxAcademicWeight) * 72.5 : 0;
  const activityPoints = (breakdown.communication || 0) + (breakdown.coding || 0) + (breakdown.extracurricular || 0) + (breakdown.certifications || 0) + (breakdown.projects || 0) + (breakdown.cocurricular || 0) + (breakdown.leadership || 0) + (breakdown.sports || 0) + (breakdown.publications || 0) + (breakdown.placementPrep || 0);

  const score = Math.min(100, Number((normalizedAcademicScore + activityPoints).toFixed(2)));

  return {
    year,
    score: Number(score.toFixed(2)),
    breakdown
  };
};

/**
 * Calculates overall score as average of completed year scores.
 */
export const calculateOverallScore = async (
  studentId: string
): Promise<{ overallScore: number; yearScores: any[] }> => {
  const cacheKey = studentId;
  const cached = scoreCache.get(cacheKey);
  if (cached && Date.now() < cached.expiry) {
    return cached.data;
  }

  const student = await Student.findById(studentId);
  if (!student) {
    throw new Error('Student not found');
  }

  // Find all active semesters in academic records
  const academicSemesters = await Academic.find({ studentId }).distinct('semester');
  if (academicSemesters.length === 0) {
    const result = { overallScore: 0, yearScores: [] };
    scoreCache.set(cacheKey, { data: result, expiry: Date.now() + 30000 });
    return result;
  }

  const completedYears: number[] = [];
  if (academicSemesters.some(s => s === 1 || s === 2)) completedYears.push(1);
  if (academicSemesters.some(s => s === 3 || s === 4)) completedYears.push(2);
  if (academicSemesters.some(s => s === 5 || s === 6)) completedYears.push(3);
  if (academicSemesters.some(s => s === 7 || s === 8)) completedYears.push(4);

  // Run year calculations in parallel
  const yearScores = await Promise.all(
    completedYears.map(year => calculateYearScore(studentId, year))
  );

  const activeYearScores = yearScores.filter(ys => ys.score > 0);
  const scoresToAvg = activeYearScores.length > 0 ? activeYearScores : yearScores;
  const sumScores = scoresToAvg.reduce((acc, curr) => acc + curr.score, 0);
  const overallScore = scoresToAvg.length > 0 ? Number((sumScores / scoresToAvg.length).toFixed(2)) : 0;

  const result = {
    overallScore,
    yearScores
  };

  // Save to Student document in database
  await Student.updateOne(
    { _id: studentId },
    { $set: { overallScore, yearScores } }
  );

  // Cache overall score for 30 seconds
  scoreCache.set(cacheKey, { data: result, expiry: Date.now() + 30000 });

  return result;
};

// Register background recalculation event listener
import { scoreEvents } from '../utils/eventEmitter';
scoreEvents.on('recalculateScore', (studentId: string) => {
  scoreCache.delete(studentId);
  calculateOverallScore(studentId).catch((err: any) => {
    console.error(`[ScoreEvent] Failed to recalculate score for student ${studentId}: ${err.message}`);
  });
});
