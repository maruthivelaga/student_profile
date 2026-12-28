import { Response } from 'express';
import Student from '../models/Student';
import Profile from '../models/Profile';
import User from '../models/User';
import { AuthenticatedRequest } from '../middleware/auth';
import { getProfileDocuments } from '../services/profileDocumentService';

const TRACKED_CERTIFICATES = [
  { key: 'tenthMarks', field: 'tenthMarksImageUrl', valueField: 'tenthMarks', label: '10th' },
  { key: 'interMarks', field: 'interMarksImageUrl', valueField: 'interMarks', label: 'Inter' },
  { key: 'eamcetRank', field: 'eamcetRankImageUrl', valueField: 'eamcetRank', label: 'EAMCET' },
] as const;

type TrackedCertificateKey = typeof TRACKED_CERTIFICATES[number]['key'];

const normalizeSection = (value: unknown): string => {
  const cleaned = String(value ?? '').trim().toUpperCase();
  return cleaned || 'UNASSIGNED';
};

const compareSections = (a: string, b: string): number => {
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return a.localeCompare(b);
};

const parseListParam = (raw: unknown): string[] => {
  const items = Array.isArray(raw) ? raw : raw !== undefined && raw !== null ? [raw] : [];
  const normalized = items
    .flatMap(entry => String(entry).split(','))
    .map(part => part.trim().toUpperCase())
    .filter(part => part && part !== 'ALL');
  return [...new Set(normalized)];
};

const buildCertDetail = (
  profile: any,
  reviewMap: Map<string, any>,
  spec: typeof TRACKED_CERTIFICATES[number]
) => {
  const proofUrl = String(profile?.[spec.field] || '').trim();
  const value = String(profile?.[spec.valueField] || '').trim();
  const uploaded = Boolean(proofUrl);
  const review = reviewMap.get(spec.key);
  const reviewStatus: 'APPROVED' | 'REJECTED' | 'PENDING' | null = uploaded
    ? (review?.status === 'APPROVED' || review?.status === 'REJECTED' ? review.status : 'PENDING')
    : null;

  return {
    uploaded,
    proofUrl,
    value,
    hasValueWithoutProof: !uploaded && Boolean(value),
    reviewStatus,
    remarks: uploaded ? String(review?.remarks || '') : '',
    submittedAt: uploaded ? (review?.submittedAt || profile?.updatedAt || null) : null,
  };
};

// @desc    Get 10th, Inter, and EAMCET certificate upload status across years and sections
// @route   GET /mad/analytics/certificate-uploads
// @access  Private (ADMIN only)
export const getCertificateUploadStatus = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const reqYearStr = String(req.query.year || 'ALL').trim().toUpperCase();
    const targetYear = ['1', '2', '3', '4'].includes(reqYearStr) ? Number(reqYearStr) : null;

    const reqDepartment = String(req.query.department || 'ALL').trim();
    const targetDepartment = reqDepartment && reqDepartment.toUpperCase() !== 'ALL' ? reqDepartment : null;

    const selectedSections = parseListParam(req.query.sections ?? req.query.section);

    // Build cohort query for available sections/departments (before narrowing by selected sections)
    const allStudentsFilter: any = {};
    if (targetYear !== null) allStudentsFilter.year = targetYear;
    if (targetDepartment !== null) allStudentsFilter.department = targetDepartment;

    const [cohortStudents, allDepartmentsRaw] = await Promise.all([
      Student.find(allStudentsFilter).lean(),
      Student.distinct('department', targetYear !== null ? { year: targetYear } : {}),
    ]);

    const availableDepartments = allDepartmentsRaw
      .map((d: any) => String(d || '').trim())
      .filter(Boolean)
      .sort((a: string, b: string) => a.localeCompare(b));

    const availableSections = [...new Set(cohortStudents.map((s: any) => normalizeSection(s.section)))]
      .sort(compareSections);

    // Filter down to selected sections (case-insensitive normalized match)
    const selectedSectionSet = new Set(selectedSections);
    const filteredStudents = selectedSectionSet.size > 0
      ? cohortStudents.filter((s: any) => selectedSectionSet.has(normalizeSection(s.section)))
      : cohortStudents;

    if (filteredStudents.length === 0) {
      res.status(200).json({
        filters: {
          year: targetYear !== null ? String(targetYear) : 'ALL',
          department: targetDepartment || 'ALL',
          sections: selectedSections,
        },
        availableDepartments,
        availableSections,
        summary: {
          totalStudents: 0,
          allUploadedCount: 0,
          partialUploadedCount: 0,
          noneUploadedCount: 0,
          uploadedAnyCount: 0,
          tenthUploadedCount: 0,
          tenthMissingCount: 0,
          interUploadedCount: 0,
          interMissingCount: 0,
          eamcetUploadedCount: 0,
          eamcetMissingCount: 0,
          totalCertificatesUploaded: 0,
          totalCertificatesExpected: 0,
          overallCompletionPct: 0,
        },
        sectionBreakdown: [],
        students: [],
      });
      return;
    }

    const studentIds = filteredStudents.map((s: any) => s._id);
    const userIds = filteredStudents.map((s: any) => s.userId).filter(Boolean);

    const [profiles, users] = await Promise.all([
      Profile.find({ studentId: { $in: studentIds } }).lean(),
      userIds.length > 0 ? User.find({ _id: { $in: userIds } }, { name: 1, email: 1 }).lean() : [],
    ]);

    const profileMap = new Map<string, any>(
      profiles.map((p: any) => [String(p.studentId), p])
    );
    const userMap = new Map<string, any>(
      users.map((u: any) => [String(u._id), u])
    );

    let allUploadedCount = 0;
    let partialUploadedCount = 0;
    let noneUploadedCount = 0;
    let tenthUploadedCount = 0;
    let interUploadedCount = 0;
    let eamcetUploadedCount = 0;

    type SectionAgg = {
      key: string;
      year: number;
      section: string;
      totalStudents: number;
      tenthUploaded: number;
      tenthMissing: number;
      interUploaded: number;
      interMissing: number;
      eamcetUploaded: number;
      eamcetMissing: number;
      allUploaded: number;
      partialUploaded: number;
      noneUploaded: number;
      uploadedAny: number;
      totalDocsUploaded: number;
    };

    const sectionMap = new Map<string, SectionAgg>();

    const studentRows = filteredStudents.map((student: any) => {
      const sId = String(student._id);
      const section = normalizeSection(student.section);
      const year = Number(student.year) || 0;
      const secKey = `${year}-${section}`;

      const profile = profileMap.get(sId);
      const user = student.userId ? userMap.get(String(student.userId)) : null;

      const docReviews = profile ? getProfileDocuments(profile) : [];
      const reviewMap = new Map<string, any>(docReviews.map(d => [d.docType, d]));

      const certificates: Record<TrackedCertificateKey, ReturnType<typeof buildCertDetail>> = {
        tenthMarks: buildCertDetail(profile, reviewMap, TRACKED_CERTIFICATES[0]),
        interMarks: buildCertDetail(profile, reviewMap, TRACKED_CERTIFICATES[1]),
        eamcetRank: buildCertDetail(profile, reviewMap, TRACKED_CERTIFICATES[2]),
      };

      const uploadedCount =
        Number(certificates.tenthMarks.uploaded) +
        Number(certificates.interMarks.uploaded) +
        Number(certificates.eamcetRank.uploaded);

      const missingCertificates = TRACKED_CERTIFICATES
        .filter(spec => !certificates[spec.key].uploaded)
        .map(spec => spec.label);

      const overallStatus: 'ALL_UPLOADED' | 'PARTIAL' | 'NONE_UPLOADED' =
        uploadedCount === 3 ? 'ALL_UPLOADED' : uploadedCount > 0 ? 'PARTIAL' : 'NONE_UPLOADED';

      if (certificates.tenthMarks.uploaded) tenthUploadedCount++;
      if (certificates.interMarks.uploaded) interUploadedCount++;
      if (certificates.eamcetRank.uploaded) eamcetUploadedCount++;

      if (overallStatus === 'ALL_UPLOADED') allUploadedCount++;
      else if (overallStatus === 'PARTIAL') partialUploadedCount++;
      else noneUploadedCount++;

      let agg = sectionMap.get(secKey);
      if (!agg) {
        agg = {
          key: secKey,
          year,
          section,
          totalStudents: 0,
          tenthUploaded: 0,
          tenthMissing: 0,
          interUploaded: 0,
          interMissing: 0,
          eamcetUploaded: 0,
          eamcetMissing: 0,
          allUploaded: 0,
          partialUploaded: 0,
          noneUploaded: 0,
          uploadedAny: 0,
          totalDocsUploaded: 0,
        };
        sectionMap.set(secKey, agg);
      }

      agg.totalStudents++;
      if (certificates.tenthMarks.uploaded) agg.tenthUploaded++; else agg.tenthMissing++;
      if (certificates.interMarks.uploaded) agg.interUploaded++; else agg.interMissing++;
      if (certificates.eamcetRank.uploaded) agg.eamcetUploaded++; else agg.eamcetMissing++;
      if (overallStatus === 'ALL_UPLOADED') agg.allUploaded++;
      else if (overallStatus === 'PARTIAL') agg.partialUploaded++;
      else agg.noneUploaded++;
      if (uploadedCount > 0) agg.uploadedAny++;
      agg.totalDocsUploaded += uploadedCount;

      return {
        id: sId,
        rollNumber: String(student.rollNumber || ''),
        name: String(user?.name || student.rollNumber || 'Student'),
        email: String(user?.email || ''),
        year,
        section,
        department: String(student.department || ''),
        branch: String(student.branch || ''),
        contactNumber: String(student.contactNumber || 'N/A'),
        counselorName: String(student.counselorName || ''),
        certificates,
        uploadedCount,
        missingCertificates,
        overallStatus,
      };
    });

    studentRows.sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      const secCmp = compareSections(a.section, b.section);
      if (secCmp !== 0) return secCmp;
      return a.rollNumber.localeCompare(b.rollNumber);
    });

    const sectionBreakdown = [...sectionMap.values()]
      .sort((a, b) => {
        if (a.year !== b.year) return a.year - b.year;
        return compareSections(a.section, b.section);
      })
      .map(agg => ({
        ...agg,
        completionPct: agg.totalStudents > 0
          ? Math.round((agg.totalDocsUploaded / (agg.totalStudents * 3)) * 100)
          : 0,
      }));

    const totalStudents = studentRows.length;
    const totalCertificatesUploaded = tenthUploadedCount + interUploadedCount + eamcetUploadedCount;
    const totalCertificatesExpected = totalStudents * 3;

    res.status(200).json({
      filters: {
        year: targetYear !== null ? String(targetYear) : 'ALL',
        department: targetDepartment || 'ALL',
        sections: selectedSections,
      },
      availableDepartments,
      availableSections,
      summary: {
        totalStudents,
        allUploadedCount,
        partialUploadedCount,
        noneUploadedCount,
        uploadedAnyCount: allUploadedCount + partialUploadedCount,
        tenthUploadedCount,
        tenthMissingCount: totalStudents - tenthUploadedCount,
        interUploadedCount,
        interMissingCount: totalStudents - interUploadedCount,
        eamcetUploadedCount,
        eamcetMissingCount: totalStudents - eamcetUploadedCount,
        totalCertificatesUploaded,
        totalCertificatesExpected,
        overallCompletionPct: totalCertificatesExpected > 0
          ? Math.round((totalCertificatesUploaded / totalCertificatesExpected) * 100)
          : 0,
      },
      sectionBreakdown,
      students: studentRows,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
