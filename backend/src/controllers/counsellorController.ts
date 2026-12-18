import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import Counsellor from '../models/Counsellor';
import Student from '../models/Student';
import Academic from '../models/Academic';
import Attendance from '../models/Attendance';
import Achievement from '../models/Achievement';
import Certification from '../models/Certification';
import Project from '../models/Project';
import CambridgeCertification from '../models/CambridgeCertification';
import CoCurricularActivity from '../models/CoCurricularActivity';
import ExtraCurricularActivity from '../models/ExtraCurricularActivity';
import CodingChallenge from '../models/CodingChallenge';
import LeadershipActivity from '../models/LeadershipActivity';
import PhysicalFitnessActivity from '../models/PhysicalFitnessActivity';
import ActivityCertification from '../models/ActivityCertification';
import User from '../models/User';
import Notification from '../models/Notification';
import { scoreEvents } from '../utils/eventEmitter';
import { calculateAndStoreCertificationScore } from '../services/certificationScoringService';
import { calculateAndStoreProjectScore } from '../services/projectScoringService';
import { calculateAndStoreCommunicationScore } from '../services/communicationScoringService';
import { calculateAndStoreCoCurricularScore } from '../services/coCurricularScoringService';
import { calculateAndStoreExtraCurricularScore } from '../services/extraCurricularScoringService';
import { calculateAndStorePhysicalFitnessScore } from '../services/physicalFitnessScoringService';
import { calculateAndStoreCodingChallengeScore } from '../services/codingChallengeScoringService';
import { calculateAndStoreLeadershipScore } from '../services/leadershipScoringService';
import { calculateAndStoreActivityScore } from '../services/activityScoringService';

// Helper to look up Counsellor profile for current user
const getCounsellorProfile = async (userId: string) => {
  const user = await User.findById(userId);
  if (!user) return null;

  let counsellor = await Counsellor.findOne({ userId });
  if (!counsellor && user.empCode) {
    counsellor = await Counsellor.findOne({ empCode: user.empCode });
  }
  return counsellor;
};

// Helper for module score recalculation
const recalculateModuleScore = async (moduleType: string, studentId: string, academicYear: number) => {
  const year = Number(academicYear || 1);
  try {
    if (moduleType === 'certifications') await calculateAndStoreCertificationScore(studentId, year);
    else if (moduleType === 'projects') await calculateAndStoreProjectScore(studentId, year);
    else if (moduleType === 'cambridge') await calculateAndStoreCommunicationScore(studentId, year);
    else if (moduleType === 'cocurricular') await calculateAndStoreCoCurricularScore(studentId, year);
    else if (moduleType === 'extracurricular') await calculateAndStoreExtraCurricularScore(studentId, year);
    else if (moduleType === 'sports') await calculateAndStorePhysicalFitnessScore(studentId, year);
    else if (moduleType === 'coding') await calculateAndStoreCodingChallengeScore(studentId, year);
    else if (moduleType === 'leadership') await calculateAndStoreLeadershipScore(studentId, year);
    else if (moduleType === 'activity') await calculateAndStoreActivityScore(studentId, year);
  } catch (err: any) {
    console.error(`[CounsellorScore] Recalculate error for ${moduleType} / year ${year}:`, err.message);
  }
};

// @desc    Get complete dashboard data for the logged-in Counsellor
// @route   GET /api/counsellor/dashboard
// @access  Private (Counsellor)
export const getCounsellorDashboard = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const counsellor = await getCounsellorProfile(req.user.id);
    if (!counsellor) {
      res.status(404).json({ message: 'Counsellor profile not found.' });
      return;
    }

    const rollNumbers = counsellor.assignedRollNumbers || [];

    // Fetch all students allotted to this counsellor
    const students = await Student.find({
      $or: [
        { _id: { $in: counsellor.assignedStudentIds } },
        { rollNumber: { $in: rollNumbers } },
        { counselorEmpCode: counsellor.empCode }
      ]
    }).populate('userId', 'name email contactNumber');

    const studentIds: any[] = students.map((s) => s._id);

    // Fetch Academic CGPAs and Attendance in parallel
    const [academicRecords, attendanceRecords] = await Promise.all([
      Academic.find({ studentId: { $in: studentIds } }),
      Attendance.find({ studentId: { $in: studentIds } })
    ]);

    // Map CGPA and Attendance per student (Option 2: Current Academic Year Attendance)
    const studentStatsMap = new Map<string, { cgpa: number; attendancePct: number }>();
    students.forEach((s) => {
      const sId = s._id.toString();
      const sAcademics = academicRecords.filter((a) => a.studentId.toString() === sId);
      const sAttendance = attendanceRecords.filter((att) => att.studentId.toString() === sId);

      const cgpas = sAcademics.map((a) => a.sgpa).filter((val) => val && val > 0);
      const avgCgpa = cgpas.length > 0 ? Number((cgpas.reduce((a, b) => a + b, 0) / cgpas.length).toFixed(2)) : 0;

      // Current Academic Year attendance filter
      const currentYearSemesters = Number(s.year) === 1 ? [1, 2] : Number(s.year) === 2 ? [3, 4] : Number(s.year) === 3 ? [5, 6] : [7, 8];
      const yearAttRecords = sAttendance.filter((att) => currentYearSemesters.includes(Number(att.semester)));
      const activeAttList = yearAttRecords.length > 0 ? yearAttRecords : sAttendance;

      const totalClasses = activeAttList.reduce((acc, curr) => acc + (Number(curr.total) || 0), 0);
      const totalAttended = activeAttList.reduce((acc, curr) => acc + (Number(curr.attended) || 0), 0);
      const attendancePct = totalClasses > 0 ? Number(((totalAttended / totalClasses) * 100).toFixed(1)) : 100;

      studentStatsMap.set(sId, { cgpa: avgCgpa, attendancePct });
    });

    // Fetch all submissions for allotted students across 9 modules
    const [
      achievements,
      certs,
      projects,
      cambCerts,
      coActivities,
      extraActivities,
      codingChals,
      leadershipActs,
      physicalActs,
      activityCerts
    ] = await Promise.all([
      Achievement.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean(),
      Certification.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean(),
      Project.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean(),
      CambridgeCertification.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean(),
      CoCurricularActivity.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean(),
      ExtraCurricularActivity.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean(),
      CodingChallenge.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean(),
      LeadershipActivity.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean(),
      PhysicalFitnessActivity.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean(),
      ActivityCertification.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }).lean()
    ]);

    // Format all items into unified structure
    const formatItems = (list: any[], moduleType: string) => {
      return list.map((item: any) => {
        const studentObj = item.studentId || {};
        const userObj = studentObj.userId || {};
        const stats = studentStatsMap.get(studentObj._id?.toString()) || { cgpa: 0, attendancePct: 0 };

        return {
          id: item._id,
          moduleType,
          studentId: studentObj._id,
          studentName: userObj.name || studentObj.rollNumber || 'Unknown Student',
          rollNumber: studentObj.rollNumber || 'N/A',
          department: studentObj.department || studentObj.branch || 'CSE',
          section: studentObj.section || 'A',
          year: studentObj.year || 1,
          academicYear: item.academicYear || studentObj.year || 1,
          cgpa: stats.cgpa,
          attendancePct: stats.attendancePct,
          title: item.title || item.certificateName || item.projectTitle || item.eventName || item.activityName || item.platform || 'Submission',
          category: item.category || item.certificateCategory || item.activityType || item.projectLevel || item.level || 'Standard',
          calculatedScore: item.calculatedScore || item.score || 0,
          facultyApprovedScore: item.facultyApprovedScore !== undefined ? item.facultyApprovedScore : (item.calculatedScore || item.score || 0),
          status: item.status === 'VERIFIED' ? 'APPROVED' : item.status || 'PENDING',
          remarks: item.remarks || '',
          submittedAt: item.createdAt,
          proofUrl: item.fileUrl || item.certificateFile || (item.supportingDocuments && item.supportingDocuments[0]) || item.proofUrl || item.documentUrl || '',
          rawItem: item
        };
      });
    };

    const allSubmissions = [
      ...formatItems(achievements, 'achievements'),
      ...formatItems(certs, 'certifications'),
      ...formatItems(projects, 'projects'),
      ...formatItems(cambCerts, 'cambridge'),
      ...formatItems(coActivities, 'cocurricular'),
      ...formatItems(extraActivities, 'extracurricular'),
      ...formatItems(codingChals, 'coding'),
      ...formatItems(leadershipActs, 'leadership'),
      ...formatItems(physicalActs, 'sports'),
      ...formatItems(activityCerts, 'activity')
    ];

    const pendingSubmissions = allSubmissions.filter((s) => s.status === 'PENDING' || s.status === 'UNDER_REVIEW');
    const approvedSubmissions = allSubmissions.filter((s) => s.status === 'APPROVED');
    const rejectedSubmissions = allSubmissions.filter((s) => s.status === 'REJECTED');

    // Build enriched student summary table
    const studentsSummary = students.map((s: any) => {
      const sId = s._id.toString();
      const stats = studentStatsMap.get(sId) || { cgpa: 0, attendancePct: 0 };
      const studentSubmissions = allSubmissions.filter((sub) => sub.studentId?.toString() === sId);
      const userObj = s.userId || {};

      return {
        _id: s._id,
        id: s._id,
        rollNumber: s.rollNumber,
        name: userObj.name || s.rollNumber,
        email: userObj.email || '',
        contactNumber: s.contactNumber || userObj.contactNumber || '',
        phone: s.contactNumber || userObj.contactNumber || '',
        branch: s.branch || s.department || 'CSE',
        department: s.department || s.branch || 'CSE',
        section: s.section || 'A',
        year: s.year || 1,
        cgpa: stats.cgpa,
        attendancePct: stats.attendancePct,
        overallScore: s.overallScore || 0,
        totalUploads: studentSubmissions.length,
        verifiedUploads: studentSubmissions.filter((sub) => sub.status === 'APPROVED').length,
        pendingUploads: studentSubmissions.filter((sub) => sub.status === 'PENDING' || sub.status === 'UNDER_REVIEW').length,
        rejectedUploads: studentSubmissions.filter((sub) => sub.status === 'REJECTED').length,
        uploadStatus: studentSubmissions.length > 0 ? 'UPLOADED' : 'NO_UPLOADS',
        totalSubmissions: studentSubmissions.length,
        pendingCount: studentSubmissions.filter((sub) => sub.status === 'PENDING' || sub.status === 'UNDER_REVIEW').length,
        approvedCount: studentSubmissions.filter((sub) => sub.status === 'APPROVED').length,
        rejectedCount: studentSubmissions.filter((sub) => sub.status === 'REJECTED').length
      };
    });

    const totalAssigned = students.length;
    const uploadedCount = studentsSummary.filter((s) => s.uploadStatus === 'UPLOADED').length;
    const noUploadsCount = studentsSummary.filter((s) => s.uploadStatus === 'NO_UPLOADS').length;
    const avgBatchCgpa = totalAssigned > 0 ? Number((studentsSummary.reduce((a, b) => a + b.cgpa, 0) / totalAssigned).toFixed(2)) : 0;
    const avgBatchAtt = totalAssigned > 0 ? Math.round(studentsSummary.reduce((a, b) => a + b.attendancePct, 0) / totalAssigned) : 0;

    res.status(200).json({
      counsellor: {
        id: counsellor._id,
        name: counsellor.name,
        empCode: counsellor.empCode,
        department: (counsellor as any).department,
        email: (counsellor.userId as any)?.email || '',
        phone: counsellor.phone || '',
        totalAssigned,
        totalAssignedStudents: students.length
      },
      stats: {
        totalAssigned,
        uploadedCount,
        noUploadsCount,
        pendingVerificationsCount: pendingSubmissions.length,
        historyVerificationsCount: approvedSubmissions.length + rejectedSubmissions.length,
        avgBatchCgpa,
        avgBatchAtt,
        totalAllottedStudents: students.length,
        totalSubmissions: allSubmissions.length,
        pendingApprovals: pendingSubmissions.length,
        approvedSubmissions: approvedSubmissions.length,
        rejectedSubmissions: rejectedSubmissions.length
      },
      students: studentsSummary,
      pendingQueue: pendingSubmissions,
      historyQueue: [...approvedSubmissions, ...rejectedSubmissions],
      pendingSubmissions,
      approvedSubmissions,
      rejectedSubmissions,
      allSubmissions
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Verify/Approve a submission for an allotted student
// @route   PUT /api/counsellor/approve
// @access  Private (Counsellor)
export const approveCounsellorItem = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const { moduleType, itemId, facultyApprovedScore, category, remarks } = req.body;
    if (!moduleType || !itemId) {
      res.status(400).json({ message: 'moduleType and itemId are required.' });
      return;
    }

    const counsellor = await getCounsellorProfile(req.user.id);
    if (!counsellor) {
      res.status(404).json({ message: 'Counsellor profile not found.' });
      return;
    }

    const modelMap: Record<string, any> = {
      achievements: Achievement,
      certifications: Certification,
      projects: Project,
      cambridge: CambridgeCertification,
      cocurricular: CoCurricularActivity,
      extracurricular: ExtraCurricularActivity,
      coding: CodingChallenge,
      leadership: LeadershipActivity,
      sports: PhysicalFitnessActivity,
      activity: ActivityCertification
    };

    const Model = modelMap[moduleType];
    if (!Model) {
      res.status(400).json({ message: 'Invalid moduleType.' });
      return;
    }

    const item = await Model.findById(itemId);
    if (!item) {
      res.status(404).json({ message: 'Submission record not found.' });
      return;
    }

    // Update item status, score, category & remarks
    if (moduleType === 'achievements') {
      item.status = 'VERIFIED';
    } else {
      item.status = 'APPROVED';
      if (facultyApprovedScore !== undefined && facultyApprovedScore !== null) {
        item.facultyApprovedScore = Number(facultyApprovedScore);
      }
    }
    if (category) {
      if (item.category !== undefined) item.category = category;
      if (item.certificateType !== undefined) item.certificateType = category;
      if (item.facultyApprovedCategory !== undefined) item.facultyApprovedCategory = category;
      if (item.facultyApprovedLevel !== undefined) item.facultyApprovedLevel = category;
    }
    item.remarks = remarks || 'Approved by Counsellor';
    await item.save();

    const studentIdStr = item.studentId.toString();
    const academicYear = Number(item.academicYear || 1);

    // Recalculate module category score
    await recalculateModuleScore(moduleType, studentIdStr, academicYear);

    // Recalculate score for student & send approval notification
    const student = await Student.findById(item.studentId);
    if (student) {
      scoreEvents.emit('recalculateScore', studentIdStr);

      if (student.userId) {
        const itemTitle = item.title || item.certificateName || item.projectTitle || item.eventName || item.activityName || 'Submission';
        const approvedScore = item.facultyApprovedScore !== undefined ? item.facultyApprovedScore : (item.calculatedScore || 2);
        await Notification.create({
          userId: student.userId,
          title: 'Submission Approved',
          message: `Your submission "${itemTitle}" was approved by your counsellor (Approved Score: ${approvedScore} pts).`,
          type: 'VERIFICATION_UPDATE',
          isRead: false,
        });
      }
    }

    res.status(200).json({ message: 'Item approved successfully by Counsellor.', item });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Reject (or revoke approval) for a submission with required remarks/note
// @route   PUT /api/counsellor/reject
// @access  Private (Counsellor)
export const rejectCounsellorItem = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const { moduleType, itemId, remarks } = req.body;
    if (!moduleType || !itemId || !remarks || !remarks.trim()) {
      res.status(400).json({ message: 'moduleType, itemId, and rejection remarks note are required.' });
      return;
    }

    const counsellor = await getCounsellorProfile(req.user.id);
    if (!counsellor) {
      res.status(404).json({ message: 'Counsellor profile not found.' });
      return;
    }

    const modelMap: Record<string, any> = {
      achievements: Achievement,
      certifications: Certification,
      projects: Project,
      cambridge: CambridgeCertification,
      cocurricular: CoCurricularActivity,
      extracurricular: ExtraCurricularActivity,
      coding: CodingChallenge,
      leadership: LeadershipActivity,
      sports: PhysicalFitnessActivity,
      activity: ActivityCertification
    };

    const Model = modelMap[moduleType];
    if (!Model) {
      res.status(400).json({ message: 'Invalid moduleType.' });
      return;
    }

    const item = await Model.findById(itemId);
    if (!item) {
      res.status(404).json({ message: 'Submission record not found.' });
      return;
    }

    item.status = 'REJECTED';
    item.remarks = remarks.trim();
    await item.save();

    const studentIdStr = item.studentId.toString();
    const academicYear = Number(item.academicYear || 1);

    // Recalculate module category score
    await recalculateModuleScore(moduleType, studentIdStr, academicYear);

    // Recalculate score for student & send notification
    const student = await Student.findById(item.studentId);
    if (student) {
      scoreEvents.emit('recalculateScore', studentIdStr);

      if (student.userId) {
        const itemTitle = item.title || item.certificateName || item.projectTitle || item.eventName || item.activityName || 'Submission';
        await Notification.create({
          userId: student.userId,
          title: 'Submission Rejected by Counsellor',
          message: `Your submission "${itemTitle}" was rejected with note: "${remarks.trim()}". Please review and re-upload proof.`,
          type: 'VERIFICATION_UPDATE',
          isRead: false,
        });
      }
    }

    res.status(200).json({ message: 'Item rejected/revoked successfully with note.', item });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
