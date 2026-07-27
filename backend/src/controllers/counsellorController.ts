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
import User from '../models/User';
import Notification from '../models/Notification';
import { scoreEvents } from '../utils/eventEmitter';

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

// @desc    Get Counsellor Dashboard Data & Allotted Students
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
      res.status(404).json({ message: 'Counsellor profile not found or no students assigned.' });
      return;
    }

    // Fetch allotted student profiles
    const rollNumbers = counsellor.assignedRollNumbers || [];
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

    // Map CGPA and Attendance per student
    const studentStatsMap = new Map<string, { cgpa: number; attendancePct: number }>();
    students.forEach((s) => {
      const sId = s._id.toString();
      const sAcademics = academicRecords.filter((a) => a.studentId.toString() === sId);
      const sAttendance = attendanceRecords.filter((att) => att.studentId.toString() === sId);

      const cgpas = sAcademics.map((a) => a.sgpa).filter((val) => val && val > 0);
      const avgCgpa = cgpas.length > 0 ? Number((cgpas.reduce((a, b) => a + b, 0) / cgpas.length).toFixed(2)) : 0;

      const totalClasses = sAttendance.reduce((acc, curr) => acc + curr.total, 0);
      const totalAttended = sAttendance.reduce((acc, curr) => acc + curr.attended, 0);
      const attendancePct = totalClasses > 0 ? Math.round((totalAttended / totalClasses) * 100) : 100;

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
      codingChallenges,
      leadershipActivities,
      sportsActivities
    ] = await Promise.all([
      Achievement.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }),
      Certification.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }),
      Project.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }),
      CambridgeCertification.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }),
      CoCurricularActivity.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }),
      ExtraCurricularActivity.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }),
      CodingChallenge.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }),
      LeadershipActivity.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } }),
      PhysicalFitnessActivity.find({ studentId: { $in: studentIds } }).populate({ path: 'studentId', populate: { path: 'userId', select: 'name' } })
    ]);

    // Build per-student submission count & status tag
    const uploadCountMap = new Map<string, { total: number; verified: number; pending: number; rejected: number }>();
    studentIds.forEach((id) => {
      uploadCountMap.set(id.toString(), { total: 0, verified: 0, pending: 0, rejected: 0 });
    });

    const addModuleItem = (item: any) => {
      if (!item.studentId) return;
      const sId = (item.studentId._id || item.studentId).toString();
      if (!uploadCountMap.has(sId)) {
        uploadCountMap.set(sId, { total: 0, verified: 0, pending: 0, rejected: 0 });
      }
      const entry = uploadCountMap.get(sId)!;
      entry.total += 1;
      const status = item.status || 'PENDING';
      if (status === 'APPROVED' || status === 'VERIFIED') entry.verified += 1;
      else if (status === 'PENDING') entry.pending += 1;
      else if (status === 'REJECTED') entry.rejected += 1;
    };

    [
      ...achievements,
      ...certs,
      ...projects,
      ...cambCerts,
      ...coActivities,
      ...extraActivities,
      ...codingChallenges,
      ...leadershipActivities,
      ...sportsActivities
    ].forEach(addModuleItem);

    // Format student summary list
    const studentList = students.map((s) => {
      const sId = s._id.toString();
      const stats = studentStatsMap.get(sId) || { cgpa: 0, attendancePct: 100 };
      const uploads = uploadCountMap.get(sId) || { total: 0, verified: 0, pending: 0, rejected: 0 };
      const uploadStatus = uploads.total > 0 ? 'UPLOADED' : 'NO_UPLOADS';

      return {
        _id: s._id,
        rollNumber: s.rollNumber,
        name: (s.userId as any)?.name || 'N/A',
        email: (s.userId as any)?.email || '',
        contactNumber: s.contactNumber || (s.userId as any)?.contactNumber || '',
        branch: s.branch,
        department: s.department,
        year: s.year,
        section: s.section,
        cgpa: stats.cgpa,
        attendancePct: stats.attendancePct,
        totalUploads: uploads.total,
        verifiedUploads: uploads.verified,
        pendingUploads: uploads.pending,
        rejectedUploads: uploads.rejected,
        uploadStatus,
      };
    });

    // Extract pending items queue for counsellor's allotted students
    const pendingQueue = [
      ...achievements.filter((i) => i.status === 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'achievements' })),
      ...certs.filter((i) => i.status === 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'certifications' })),
      ...projects.filter((i) => i.status === 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'projects' })),
      ...cambCerts.filter((i) => i.status === 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'cambridge' })),
      ...coActivities.filter((i) => i.status === 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'cocurricular' })),
      ...extraActivities.filter((i) => i.status === 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'extracurricular' })),
      ...codingChallenges.filter((i) => i.status === 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'coding' })),
      ...leadershipActivities.filter((i) => i.status === 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'leadership' })),
      ...sportsActivities.filter((i) => i.status === 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'sports' }))
    ];

    // Extract verified & rejected history queue for counsellor's allotted students
    const historyQueue = [
      ...achievements.filter((i) => i.status !== 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'achievements' })),
      ...certs.filter((i) => i.status !== 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'certifications' })),
      ...projects.filter((i) => i.status !== 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'projects' })),
      ...cambCerts.filter((i) => i.status !== 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'cambridge' })),
      ...coActivities.filter((i) => i.status !== 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'cocurricular' })),
      ...extraActivities.filter((i) => i.status !== 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'extracurricular' })),
      ...codingChallenges.filter((i) => i.status !== 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'coding' })),
      ...leadershipActivities.filter((i) => i.status !== 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'leadership' })),
      ...sportsActivities.filter((i) => i.status !== 'PENDING').map((i) => ({ ...i.toObject(), _moduleType: 'sports' }))
    ];

    // Compute Summary Stats
    const totalAssigned = studentList.length;
    const uploadedCount = studentList.filter((s) => s.uploadStatus === 'UPLOADED').length;
    const noUploadsCount = studentList.filter((s) => s.uploadStatus === 'NO_UPLOADS').length;
    const avgBatchCgpa = totalAssigned > 0 ? Number((studentList.reduce((a, b) => a + b.cgpa, 0) / totalAssigned).toFixed(2)) : 0;
    const avgBatchAtt = totalAssigned > 0 ? Math.round(studentList.reduce((a, b) => a + b.attendancePct, 0) / totalAssigned) : 0;

    res.status(200).json({
      counsellor: {
        id: counsellor._id,
        name: counsellor.name,
        empCode: counsellor.empCode,
        phone: counsellor.phone,
        totalAssigned,
      },
      stats: {
        totalAssigned,
        uploadedCount,
        noUploadsCount,
        pendingVerificationsCount: pendingQueue.length,
        historyVerificationsCount: historyQueue.length,
        avgBatchCgpa,
        avgBatchAtt,
      },
      students: studentList,
      pendingQueue,
      historyQueue,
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
    }
    item.remarks = remarks || 'Approved by Counsellor';
    await item.save();

    // Recalculate score for student & send approval notification
    const student = await Student.findById(item.studentId);
    if (student) {
      scoreEvents.emit('recalculateScore', student._id.toString());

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

    // Recalculate score for student & send notification
    const student = await Student.findById(item.studentId);
    if (student) {
      scoreEvents.emit('recalculateScore', student._id.toString());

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
