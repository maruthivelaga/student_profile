import { Response } from 'express';
import Achievement from '../models/Achievement';
import Student from '../models/Student';
import Notification from '../models/Notification';
import { AuthenticatedRequest } from '../middleware/auth';
import { getUploadUrl } from '../utils/uploadUrl';

// @desc    Submit a new achievement / upload document
// @route   POST /api/achievements
// @access  Private (Student)
export const submitAchievement = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const { type, title, issuer, description, date } = req.body;

    if (!type || !title || !issuer || !date) {
      res.status(400).json({ message: 'Type, title, issuer, and date are required.' });
      return;
    }

    const student = await Student.findOne({ userId: req.user.id });
    if (!student) {
      res.status(404).json({ message: 'Student details not found.' });
      return;
    }

    let fileUrl = '';
    if (req.file) {
      fileUrl = getUploadUrl(req.file.filename);
    }

    const achievement = await Achievement.create({
      studentId: student._id,
      type,
      title,
      issuer,
      description,
      date: new Date(date),
      fileUrl,
      status: 'PENDING',
    });

    res.status(201).json({
      message: 'Achievement submitted for verification successfully',
      achievement,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all achievements for the logged-in student
// @route   GET /api/achievements/student
// @access  Private (Student)
export const getStudentAchievements = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const student = await Student.findOne({ userId: req.user.id });
    if (!student) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    const achievements = await Achievement.find({ studentId: student._id }).sort({ createdAt: -1 });

    res.status(200).json({
      achievements,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all pending achievements (for faculty/HOD review)
// @route   GET /api/achievements/pending
// @access  Private (Faculty, HOD, Admin)
export const getPendingAchievements = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    // Populate student and user information
    const achievements = await Achievement.find({ status: { $in: ['PENDING', 'UNDER_REVIEW'] } })
      .populate({
        path: 'studentId',
        populate: { path: 'userId', select: 'name email' },
      })
      .sort({ createdAt: 1 });

    res.status(200).json({
      achievements,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Verify (Approve / Reject) an achievement submission
// @route   PUT /api/achievements/:id/verify
// @access  Private (Faculty, HOD, Admin)
export const verifyAchievement = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const { id } = req.params;
    const { status, remarks } = req.body;

    if (!['VERIFIED', 'REJECTED', 'UNDER_REVIEW'].includes(status)) {
      res.status(400).json({ message: 'Invalid verification status.' });
      return;
    }

    const achievement = await Achievement.findById(id).populate({
      path: 'studentId',
      populate: { path: 'userId' }
    });

    if (!achievement) {
      res.status(404).json({ message: 'Achievement not found.' });
      return;
    }

    achievement.status = status;
    achievement.remarks = remarks || '';
    achievement.verifiedBy = req.user.id as any;
    await achievement.save();

    // Create a Notification for the student
    const studentUser = (achievement.studentId as any).userId;
    if (studentUser) {
      await Notification.create({
        userId: studentUser._id,
        title: `Achievement Verification Update`,
        message: `Your submission "${achievement.title}" has been ${status.toLowerCase()} by Faculty ${req.user.name}.${remarks ? ` Remarks: "${remarks}"` : ''}`,
        type: 'VERIFICATION_UPDATE',
      });
    }

    res.status(200).json({
      message: `Achievement successfully marked as ${status}`,
      achievement,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
