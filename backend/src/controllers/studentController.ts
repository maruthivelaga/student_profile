import { Response } from 'express';
import Student from '../models/Student';
import Profile from '../models/Profile';
import { AuthenticatedRequest } from '../middleware/auth';
import { getUploadUrl } from '../utils/uploadUrl';
import { deleteOldProofFile } from '../utils/deleteOldProofFile';
import { getProfileDocuments, syncProfileDocumentReviews } from '../services/profileDocumentService';

const DOC_FIELD_MAP = {
  tenthMarks: 'tenthMarksImageUrl',
  interMarks: 'interMarksImageUrl',
  vsatRank: 'vsatRankImageUrl',
  eamcetRank: 'eamcetRankImageUrl',
  jeeMains: 'jeeMainsImageUrl',
} as const;

type ProfileDocType = keyof typeof DOC_FIELD_MAP;

const calculateCompletion = (student: any, profile: any): number => {
  let score = 30; // base score for registration info (roll, branch, section etc)

  if (profile.skills) {
    const hasTechnical = profile.skills.technical && profile.skills.technical.length > 0;
    const hasSoft = profile.skills.soft && profile.skills.soft.length > 0;
    if (hasTechnical) score += 10;
    if (hasSoft) score += 5;
  }

  if (profile.profiles) {
    if (profile.profiles.linkedin) score += 10;
    if (profile.profiles.github) score += 10;
    const hasCodingProfile = profile.profiles.leetcode || profile.profiles.hackerrank || profile.profiles.codechef || profile.profiles.hackerearth;
    if (hasCodingProfile) score += 10;
  }

  if (profile.codingMetrics) {
    const hasMetrics = Number(profile.codingMetrics.codechefChallenges) > 0 ||
                       Number(profile.codingMetrics.codechefRank) > 0 ||
                       Number(profile.codingMetrics.hackerrankBadges) > 0 ||
                       Number(profile.codingMetrics.hackerearthBadges) > 0 ||
                       Number(profile.codingMetrics.leetcodeProblemsSolved) > 0 ||
                       Number(profile.codingMetrics.leetcodeRank) > 0;
    if (hasMetrics) score += 15;
  }

  if (profile.resumeUrl) score += 10;

  return Math.min(score, 100);
};

// @desc    Get logged in student profile
// @route   GET /api/students/profile
// @access  Private (Student)
export const getProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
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

    let profile = await Profile.findOne({ studentId: student._id });
    if (!profile) {
      profile = await Profile.create({ studentId: student._id });
    }

    res.status(200).json({
      student,
      profile,
      profileDocuments: getProfileDocuments(profile),
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update student profile details
// @route   PUT /api/students/profile
// @access  Private (Student)
export const updateProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const student = await Student.findOne({ userId: req.user.id });
    if (!student) {
      res.status(404).json({ message: 'Student details not found.' });
      return;
    }

    const {
      contactNumber,
      skills,
      profiles,
      codingMetrics,
      dateOfBirth,
      tenthMarks,
      interMarks,
      vsatRank,
      eamcetRank,
    } = req.body;

    // Update student details
    if (contactNumber !== undefined) {
      student.contactNumber = contactNumber;
      await student.save();
    }

    let profile = await Profile.findOne({ studentId: student._id });
    if (!profile) {
      profile = new Profile({ studentId: student._id });
    }

    if (skills) {
      profile.skills = {
        technical: skills.technical || profile.skills?.technical || [],
        soft: skills.soft || profile.skills?.soft || [],
      };
    }

    if (profiles) {
      profile.profiles = {
        github: profiles.github !== undefined ? profiles.github : profile.profiles?.github || '',
        linkedin: profiles.linkedin !== undefined ? profiles.linkedin : profile.profiles?.linkedin || '',
        leetcode: profiles.leetcode !== undefined ? profiles.leetcode : profile.profiles?.leetcode || '',
        hackerrank: profiles.hackerrank !== undefined ? profiles.hackerrank : profile.profiles?.hackerrank || '',
        codechef: profiles.codechef !== undefined ? profiles.codechef : profile.profiles?.codechef || '',
        hackerearth: profiles.hackerearth !== undefined ? profiles.hackerearth : profile.profiles?.hackerearth || '',
        portfolio: profiles.portfolio !== undefined ? profiles.portfolio : profile.profiles?.portfolio || '',
      };
    }

    if (codingMetrics) {
      profile.codingMetrics = {
        codechefChallenges: Math.max(0, parseInt(codingMetrics.codechefChallenges || 0, 10) || 0),
        codechefRank: Math.max(0, parseInt(codingMetrics.codechefRank || 0, 10) || 0),
        hackerrankBadges: Math.max(0, parseInt(codingMetrics.hackerrankBadges || 0, 10) || 0),
        hackerearthBadges: Math.max(0, parseInt(codingMetrics.hackerearthBadges || 0, 10) || 0),
        leetcodeProblemsSolved: Math.max(0, parseInt(codingMetrics.leetcodeProblemsSolved || 0, 10) || 0),
        leetcodeRank: Math.max(0, parseInt(codingMetrics.leetcodeRank || 0, 10) || 0),
      };
    }

    if (dateOfBirth !== undefined) {
      profile.dateOfBirth = typeof dateOfBirth === 'string' ? dateOfBirth.trim() : '';
    }
    if (tenthMarks !== undefined) {
      profile.tenthMarks = tenthMarks !== null ? String(tenthMarks).trim() : '';
    }
    if (interMarks !== undefined) {
      profile.interMarks = interMarks !== null ? String(interMarks).trim() : '';
    }
    if (vsatRank !== undefined) {
      profile.vsatRank = vsatRank !== null ? String(vsatRank).trim() : '';
    }
    if (eamcetRank !== undefined) {
      profile.eamcetRank = eamcetRank !== null ? String(eamcetRank).trim() : '';
    }

    syncProfileDocumentReviews(profile);
    profile.profileCompletion = calculateCompletion(student, profile);
    await profile.save();

    res.status(200).json({
      message: 'Profile updated successfully',
      student,
      profile,
      profileDocuments: getProfileDocuments(profile),
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Upload student resume
// @route   POST /api/students/upload-resume
// @access  Private (Student)
export const uploadResume = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ message: 'Please upload a PDF file.' });
      return;
    }

    const student = await Student.findOne({ userId: req.user.id });
    if (!student) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    let profile = await Profile.findOne({ studentId: student._id });
    if (!profile) {
      profile = new Profile({ studentId: student._id });
    }

    // Save local URL path
    const fileUrl = getUploadUrl(req.file.filename);
    profile.resumeUrl = fileUrl;
    profile.profileCompletion = calculateCompletion(student, profile);
    await profile.save();

    res.status(200).json({
      message: 'Resume uploaded successfully',
      resumeUrl: fileUrl,
      profile,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Upload student academic/entrance proof image
// @route   POST /api/students/upload-document
// @access  Private (Student)
export const uploadProfileDocument = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const docType = req.body?.docType as ProfileDocType | undefined;
    if (!docType || !Object.hasOwn(DOC_FIELD_MAP, docType)) {
      res.status(400).json({ message: 'Invalid or missing document type.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ message: 'Please upload a valid image or PDF file.' });
      return;
    }

    const student = await Student.findOne({ userId: req.user.id });
    if (!student) {
      res.status(404).json({ message: 'Student profile not found.' });
      return;
    }

    let profile = await Profile.findOne({ studentId: student._id });
    if (!profile) {
      profile = new Profile({ studentId: student._id });
    }

    const targetField = DOC_FIELD_MAP[docType];
    const oldUrl = profile[targetField];
    const fileUrl = getUploadUrl(req.file.filename);
    profile[targetField] = fileUrl;
    if (docType !== 'jeeMains' && req.body.marksOrRank !== undefined) {
      profile[docType] = String(req.body.marksOrRank).trim();
    }
    syncProfileDocumentReviews(profile, docType);
    profile.profileCompletion = calculateCompletion(student, profile);
    await profile.save();
    if (oldUrl && oldUrl !== fileUrl) {
      require('../../database/pool').afterCommit(() => deleteOldProofFile(oldUrl));
    }

    res.status(200).json({
      message: 'Document uploaded successfully',
      docType,
      fileUrl,
      profile,
      profileDocuments: getProfileDocuments(profile),
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
