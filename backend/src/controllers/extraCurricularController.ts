import { Response } from 'express';
import ExtraCurricularActivity from '../models/ExtraCurricularActivity';
import Student from '../models/Student';
import Notification from '../models/Notification';
import ExtraCurricularScore from '../models/ExtraCurricularScore';
import { AuthenticatedRequest } from '../middleware/auth';
import { calculateAndStoreExtraCurricularScore } from '../services/extraCurricularScoringService';

const fallbackScoreMap: Record<string, number> = {
  'NSS': 5,
  'NCC': 5,
  'Social Service': 4,
  'Community Service': 4,
  'Student Welfare Activities': 4,
  'Cultural Activities': 3,
  'Dance': 3,
  'Music': 3,
  'Fine Arts': 3,
  'Drama': 3,
  'Clubs': 3,
  'Volunteering': 3,
  'Literary Activities': 3,
};

const lookupScore = (category: string): number => {
  return fallbackScoreMap[category] || 2;
};

export const submitExtraCurricular = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const { activityName, category, provider, certificateNumber, issueDate, academicYear } = req.body;

    if (!activityName || !category || !provider || !issueDate || !academicYear) {
      res.status(400).json({ message: 'Missing required fields.' });
      return;
    }

    const student = await Student.findOne({ userId: req.user.id } as any);
    if (!student) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    let certificateFile = '';
    if (req.file) {
      certificateFile = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    } else {
      res.status(400).json({ message: 'Certificate proof file is required.' });
      return;
    }

    const calculatedScore = lookupScore(category);

    const activity = await ExtraCurricularActivity.create({
      studentId: student._id as any,
      activityName,
      category,
      studentSelectedCategory: category,
      calculatedScore,
      academicYear: Number(academicYear),
      provider,
      certificateNumber,
      issueDate: new Date(issueDate),
      certificateFile,
      status: 'PENDING',
      remarks: '',
    });

    res.status(201).json({
      message: 'Extra-Curricular activity submitted. Status: PENDING.',
      activity,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getStudentExtraCurriculars = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const student = await Student.findOne({ userId: req.user.id } as any);
    if (!student) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    const activities = await ExtraCurricularActivity.find({ studentId: student._id as any });
    const scores = await ExtraCurricularScore.find({ studentId: student._id as any });

    res.status(200).json({
      activities,
      scores,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getPendingExtraCurriculars = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const activities = await ExtraCurricularActivity.find({ status: 'PENDING' })
      .populate({
        path: 'studentId',
        populate: { path: 'userId', select: 'name email' }
      } as any);

    res.status(200).json({
      activities,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const approveExtraCurricular = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const { id } = req.params;
    const { category, facultyApprovedScore, remarks } = req.body;

    const activity = await ExtraCurricularActivity.findById(id);
    if (!activity) {
      res.status(404).json({ message: 'Activity not found.' });
      return;
    }

    activity.facultyApprovedCategory = category || activity.studentSelectedCategory;
    activity.facultyApprovedScore = facultyApprovedScore !== undefined && facultyApprovedScore !== null
      ? Number(facultyApprovedScore)
      : lookupScore(activity.facultyApprovedCategory || activity.studentSelectedCategory);

    activity.status = 'APPROVED';
    activity.remarks = remarks || '';
    activity.approvedBy = req.user.id as any;
    activity.approvedAt = new Date();

    await activity.save();

    const result = await calculateAndStoreExtraCurricularScore(activity.studentId.toString(), activity.academicYear);

    await Notification.create({
      userId: (await Student.findById(activity.studentId))?.userId as any,
      title: 'Extra-Curricular Activity Approved',
      message: `Your extra-curricular activity "${activity.activityName}" was approved. Year ${activity.academicYear} Score: ${result.score}.`,
      type: 'VERIFICATION_UPDATE',
      isRead: false,
    });

    res.status(200).json({
      message: 'Extra-Curricular activity approved.',
      activity,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const rejectExtraCurricular = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const { id } = req.params;
    const { remarks } = req.body;

    if (!remarks || !remarks.trim()) {
      res.status(400).json({ message: 'Feedback remarks are required for rejection.' });
      return;
    }

    const activity = await ExtraCurricularActivity.findById(id);
    if (!activity) {
      res.status(404).json({ message: 'Activity not found.' });
      return;
    }

    activity.status = 'REJECTED';
    activity.remarks = remarks;
    activity.facultyApprovedCategory = undefined;
    activity.facultyApprovedScore = undefined;
    activity.approvedBy = req.user.id as any;
    activity.approvedAt = new Date();

    await activity.save();

    await calculateAndStoreExtraCurricularScore(activity.studentId.toString(), activity.academicYear);

    await Notification.create({
      userId: (await Student.findById(activity.studentId))?.userId as any,
      title: 'Extra-Curricular Activity Rejected',
      message: `Your extra-curricular activity "${activity.activityName}" was rejected. Remarks: "${remarks}".`,
      type: 'VERIFICATION_UPDATE',
      isRead: false,
    });

    res.status(200).json({
      message: 'Extra-Curricular activity rejected.',
      activity,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const updateExtraCurricular = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const { id } = req.params;
    const { activityName, category, provider, certificateNumber, issueDate, academicYear } = req.body;

    const activity = await ExtraCurricularActivity.findById(id);
    if (!activity) {
      res.status(404).json({ message: 'Activity not found.' });
      return;
    }

    const student = await Student.findOne({ userId: req.user.id } as any);
    if (!student || student._id.toString() !== activity.studentId.toString()) {
      res.status(403).json({ message: 'Not authorized.' });
      return;
    }

    const previousAcademicYear = activity.academicYear;

    activity.activityName = activityName || activity.activityName;
    activity.category = category || activity.category;
    activity.provider = provider || activity.provider;
    activity.certificateNumber = certificateNumber !== undefined ? certificateNumber : activity.certificateNumber;
    if (issueDate) {
      activity.issueDate = new Date(issueDate);
    }
    if (category) {
      activity.studentSelectedCategory = category;
      activity.calculatedScore = lookupScore(category);
    }
    activity.academicYear = academicYear ? Number(academicYear) : activity.academicYear;

    if (req.file) {
      activity.certificateFile = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    }

    activity.status = 'PENDING';
    activity.remarks = '';
    activity.facultyApprovedCategory = undefined;
    activity.facultyApprovedScore = undefined;
    activity.approvedBy = undefined;
    activity.approvedAt = undefined;

    await activity.save();

    await calculateAndStoreExtraCurricularScore(student._id.toString(), previousAcademicYear);
    if (activity.academicYear !== previousAcademicYear) {
      await calculateAndStoreExtraCurricularScore(student._id.toString(), activity.academicYear);
    }

    res.status(200).json({
      message: 'Extra-Curricular activity updated. Status reverted to PENDING.',
      activity,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteExtraCurricular = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const { id } = req.params;

    const activity = await ExtraCurricularActivity.findById(id);
    if (!activity) {
      res.status(404).json({ message: 'Activity not found.' });
      return;
    }

    const student = await Student.findOne({ userId: req.user.id } as any);
    if (!student || student._id.toString() !== activity.studentId.toString()) {
      res.status(403).json({ message: 'Not authorized.' });
      return;
    }

    const academicYear = activity.academicYear;

    await ExtraCurricularActivity.findByIdAndDelete(id);

    await calculateAndStoreExtraCurricularScore(student._id.toString(), academicYear);

    res.status(200).json({
      message: 'Extra-Curricular activity deleted.',
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getExtraCurricularScoreSummary = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    let studentId = '';
    if (req.user.role === 'STUDENT') {
      const student = await Student.findOne({ userId: req.user.id } as any);
      if (!student) {
        res.status(404).json({ message: 'Student profile not found.' });
        return;
      }
      studentId = student._id.toString();
    } else {
      studentId = req.query.studentId as string;
      if (!studentId) {
        res.status(400).json({ message: 'studentId query param is required.' });
        return;
      }
    }

    const scores = await ExtraCurricularScore.find({ studentId } as any);
    res.status(200).json({ scores });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
