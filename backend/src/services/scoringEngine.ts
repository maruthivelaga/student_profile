import mongoose from 'mongoose';
import Student from '../models/Student';
import Academic from '../models/Academic';
import Attendance from '../models/Attendance';
import Achievement from '../models/Achievement';

// Exact weights from main table
const weights: Record<number, Record<string, number>> = {
  1: {
    cgpa: 35,
    attendance: 10,
    communication: 10,
    coding: 10,
    extracurricular: 10,
    certifications: 5,
    projects: 5,
    cocurricular: 5,
    leadership: 5,
    sports: 5,
    publications: 0,
    crtAttendance: 0,
    crtPerformance: 0,
    placementPrep: 0
  },
  2: {
    cgpa: 30,
    attendance: 10,
    communication: 10,
    coding: 10,
    extracurricular: 5,
    certifications: 5,
    projects: 5,
    cocurricular: 5,
    leadership: 5,
    sports: 5,
    publications: 5,
    crtAttendance: 5,
    crtPerformance: 0,
    placementPrep: 0
  },
  3: {
    cgpa: 25,
    attendance: 5,
    communication: 5,
    coding: 5,
    extracurricular: 5,
    certifications: 10,
    projects: 10,
    cocurricular: 5,
    leadership: 5,
    sports: 0,
    publications: 10,
    crtAttendance: 5,
    crtPerformance: 10,
    placementPrep: 0
  },
  4: {
    cgpa: 20,
    attendance: 0,
    communication: 5,
    coding: 5,
    extracurricular: 5,
    certifications: 10,
    projects: 15,
    cocurricular: 5,
    leadership: 0,
    sports: 0,
    publications: 10,
    crtAttendance: 5,
    crtPerformance: 10,
    placementPrep: 10
  }
};

// Percentage lookup calculators
const getCgpaLookupPct = (cgpa: number): number => {
  if (cgpa > 9.0) return 100;
  if (cgpa >= 8.5) return 90;
  if (cgpa >= 8.0) return 80;
  if (cgpa >= 7.5) return 70;
  if (cgpa >= 7.0) return 60;
  return 50; // < 7.0
};

const getAttendanceLookupPct = (pct: number): number => {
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

  // 1. Fetch Verified Achievements inside target year bounds
  const achievements = await Achievement.find({
    studentId,
    status: 'VERIFIED',
    date: { $gte: startDate, $lte: endDate }
  });

  // 2. Fetch Academics for semesters corresponding to target year
  const semesters = [2 * year - 1, 2 * year];
  const academicRecords = await Academic.find({
    studentId,
    semester: { $in: semesters }
  });

  // 3. Fetch Attendances for target year semesters
  const attendanceRecords = await Attendance.find({
    studentId,
    semester: { $in: semesters }
  });

  const yearWeights = weights[year];
  const breakdown: Record<string, number> = {};

  // ----------------------------------------------------
  // Category 1: CGPA (Percentage-Based)
  // ----------------------------------------------------
  if (yearWeights.cgpa > 0) {
    const cgpas = academicRecords.map(r => r.sgpa).filter(Boolean);
    const avgCgpa = cgpas.length > 0 ? cgpas.reduce((a, b) => a + b, 0) / cgpas.length : 0;
    const lookupPct = getCgpaLookupPct(avgCgpa);
    breakdown.cgpa = Number(((lookupPct / 100) * yearWeights.cgpa).toFixed(2));
  } else {
    breakdown.cgpa = 0;
  }

  // ----------------------------------------------------
  // Category 2: Attendance (Percentage-Based)
  // ----------------------------------------------------
  if (yearWeights.attendance > 0) {
    const totalClasses = attendanceRecords.reduce((acc, curr) => acc + curr.total, 0);
    const totalAttended = attendanceRecords.reduce((acc, curr) => acc + curr.attended, 0);
    const attendancePct = totalClasses > 0 ? (totalAttended / totalClasses) * 100 : 0;
    const lookupPct = getAttendanceLookupPct(attendancePct);
    breakdown.attendance = Number(((lookupPct / 100) * yearWeights.attendance).toFixed(2));
  } else {
    breakdown.attendance = 0;
  }

  // ----------------------------------------------------
  // Category 3: Communication Skills (Existence-Based)
  // ----------------------------------------------------
  if (yearWeights.communication > 0) {
    const hasCommCert = achievements.some(ach => {
      const text = `${ach.title} ${ach.description}`.toLowerCase();
      return text.match(/communication|english|ielts|toefl|soft skill|public speaking|verbal|presentation/i);
    });
    breakdown.communication = hasCommCert ? yearWeights.communication : 0;
  } else {
    breakdown.communication = 0;
  }

  // ----------------------------------------------------
  // Category 4: Coding / Hackathons (Point-Based, Capped)
  // ----------------------------------------------------
  if (yearWeights.coding > 0) {
    let codingPoints = 0;
    achievements.forEach(ach => {
      const text = `${ach.title} ${ach.description}`.toLowerCase();
      
      // Hackathons
      if (ach.type === 'HACKATHON') {
        const isMerit = text.match(/merit|winner|first|second|third|1st|2nd|3rd|rank|position|gold|silver|bronze/i);
        codingPoints += isMerit ? 4 : 2;
      }
      // Coding Competitions/Certifications
      else if (
        text.match(/coding|programming|leetcode|hackerrank|codechef|hacker earth|geeksforgeeks/i) ||
        (ach.type === 'CERTIFICATION' && text.match(/java|python|c\+\+|javascript|typescript|rust|golang/i))
      ) {
        const isMerit = text.match(/merit|winner|badge|rank|position|gold|star|elite/i);
        codingPoints += isMerit ? 3 : 2;
      }
    });
    breakdown.coding = Math.min(codingPoints, yearWeights.coding);
  } else {
    breakdown.coding = 0;
  }

  // ----------------------------------------------------
  // Category 5: Extra-Curricular / NSS / NCC (Point-Based, Capped)
  // ----------------------------------------------------
  if (yearWeights.extracurricular > 0) {
    let extraPoints = 0;
    achievements.forEach(ach => {
      const text = `${ach.title} ${ach.description}`.toLowerCase();
      if (ach.type === 'CLUB' || text.match(/nss|ncc|cultural|dance|music|drama|social service|ngo|volunteer|camp/i)) {
        extraPoints += getLevelPoints(ach.title, ach.description);
      }
    });
    breakdown.extracurricular = Math.min(extraPoints, yearWeights.extracurricular);
  } else {
    breakdown.extracurricular = 0;
  }

  // ----------------------------------------------------
  // Category 6: Certifications (Point-Based, Capped)
  // ----------------------------------------------------
  if (yearWeights.certifications > 0) {
    let certPoints = 0;
    achievements.forEach(ach => {
      const text = `${ach.title} ${ach.description} ${ach.issuer}`.toLowerCase();
      if (ach.type === 'CERTIFICATION') {
        if (text.match(/global|aws|amazon|microsoft|oracle|google cloud|azure|red hat|cisco certified/i)) {
          certPoints += 10;
        } else if (text.includes('nptel') && (text.includes('gold') || text.includes('silver') || text.includes('topper'))) {
          certPoints += 5;
        } else if (text.includes('nptel') && text.includes('elite')) {
          certPoints += 3;
        } else if (text.includes('intel') || text.includes('cisco')) {
          certPoints += 2;
        } else {
          certPoints += 2; // Default certification points
        }
      }
    });
    breakdown.certifications = Math.min(certPoints, yearWeights.certifications);
  } else {
    breakdown.certifications = 0;
  }

  // ----------------------------------------------------
  // Category 7: Projects (Existence-Based)
  // ----------------------------------------------------
  if (yearWeights.projects > 0) {
    const hasProject = achievements.some(ach => ach.type === 'PROJECT');
    breakdown.projects = hasProject ? yearWeights.projects : 0;
  } else {
    breakdown.projects = 0;
  }

  // ----------------------------------------------------
  // Category 8: Co-Curricular (Point-Based, Capped)
  // ----------------------------------------------------
  if (yearWeights.cocurricular > 0) {
    let coPoints = 0;
    achievements.forEach(ach => {
      const text = `${ach.title} ${ach.description}`.toLowerCase();
      if (
        ach.type === 'WORKSHOP' ||
        ach.type === 'COMPETITION' ||
        text.match(/workshop|seminar|conference|symposium|technical paper|presentation/i)
      ) {
        // Exclude coding / sports / extracurricular matches if they are already mapped
        if (!text.match(/coding|programming|nss|ncc|dance|sports|football|cricket/i)) {
          coPoints += getLevelPoints(ach.title, ach.description);
        }
      }
    });
    breakdown.cocurricular = Math.min(coPoints, yearWeights.cocurricular);
  } else {
    breakdown.cocurricular = 0;
  }

  // ----------------------------------------------------
  // Category 9: Leadership (Point-Based, Capped)
  // ----------------------------------------------------
  if (yearWeights.leadership > 0) {
    let leadPoints = 0;
    achievements.forEach(ach => {
      const text = `${ach.title} ${ach.description}`.toLowerCase();
      if (text.match(/coordinator|lead|president|secretary|captain|head|organizer|management committee/i)) {
        leadPoints += 5;
      } else if (text.match(/member|participant|volunteer/i)) {
        leadPoints += 3;
      }
    });
    breakdown.leadership = Math.min(leadPoints, yearWeights.leadership);
  } else {
    breakdown.leadership = 0;
  }

  // ----------------------------------------------------
  // Category 10: Sports (Existence-Based)
  // ----------------------------------------------------
  if (yearWeights.sports > 0) {
    const hasSports = achievements.some(ach => ach.type === 'SPORTS');
    breakdown.sports = hasSports ? yearWeights.sports : 0;
  } else {
    breakdown.sports = 0;
  }

  // ----------------------------------------------------
  // Category 11: Publications / Internship (Point-Based, Capped)
  // ----------------------------------------------------
  if (yearWeights.publications > 0) {
    let pubPoints = 0;
    achievements.forEach(ach => {
      if (ach.type === 'RESEARCH_PAPER') {
        pubPoints += 5;
      } else if (ach.type === 'INTERNSHIP') {
        pubPoints += 5;
      }
    });
    breakdown.publications = Math.min(pubPoints, yearWeights.publications);
  } else {
    breakdown.publications = 0;
  }

  // ----------------------------------------------------
  // Category 12: CRT Attendance (Multiplier-Based)
  // ----------------------------------------------------
  if (yearWeights.crtAttendance > 0) {
    // Check academic records for target year semesters
    const crtAttends = academicRecords.map(r => r.crtAttendance).filter(val => val !== undefined && val !== null);
    const avgCrtAtt = crtAttends.length > 0 ? crtAttends.reduce((a, b) => a + b, 0) / crtAttends.length : 0;
    const multiplier = getCrtAttendanceMult(avgCrtAtt);
    breakdown.crtAttendance = Number((multiplier * yearWeights.crtAttendance).toFixed(2));
  } else {
    breakdown.crtAttendance = 0;
  }

  // ----------------------------------------------------
  // Category 13: CRT Performance (Multiplier-Based)
  // ----------------------------------------------------
  if (yearWeights.crtPerformance > 0) {
    const crtPerfList = academicRecords.map(r => r.crtPerformance).filter(val => val !== undefined && val !== null);
    const avgCrtPerf = crtPerfList.length > 0 ? crtPerfList.reduce((a, b) => a + b, 0) / crtPerfList.length : 0;
    const multiplier = getCrtPerformanceMult(avgCrtPerf);
    breakdown.crtPerformance = Number((multiplier * yearWeights.crtPerformance).toFixed(2));
  } else {
    breakdown.crtPerformance = 0;
  }

  // ----------------------------------------------------
  // Category 14: GRE / TOEFL / GATE / Placement (Existence-Based)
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

  // Calculate year score as the sum of all categories
  const score = Object.values(breakdown).reduce((a, b) => a + b, 0);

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
  const student = await Student.findById(studentId);
  if (!student) {
    throw new Error('Student not found');
  }

  // Find all active semesters in academic records
  const academicSemesters = await Academic.find({ studentId }).distinct('semester');
  if (academicSemesters.length === 0) {
    return { overallScore: 0, yearScores: [] };
  }

  // Determine completed years:
  // - Year 1 completed if Sem 1 or 2 exists
  // - Year 2 completed if Sem 3 or 4 exists
  // - Year 3 completed if Sem 5 or 6 exists
  // - Year 4 completed if Sem 7 or 8 exists
  const completedYears: number[] = [];
  if (academicSemesters.some(s => s === 1 || s === 2)) completedYears.push(1);
  if (academicSemesters.some(s => s === 3 || s === 4)) completedYears.push(2);
  if (academicSemesters.some(s => s === 5 || s === 6)) completedYears.push(3);
  if (academicSemesters.some(s => s === 7 || s === 8)) completedYears.push(4);

  const yearScores: any[] = [];
  for (const year of completedYears) {
    const yearScore = await calculateYearScore(studentId, year);
    yearScores.push(yearScore);
  }

  const sumScores = yearScores.reduce((acc, curr) => acc + curr.score, 0);
  const overallScore = yearScores.length > 0 ? Number((sumScores / yearScores.length).toFixed(2)) : 0;

  return {
    overallScore,
    yearScores
  };
};
