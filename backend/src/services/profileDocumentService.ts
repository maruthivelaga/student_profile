import { randomUUID } from 'node:crypto';

export const PROFILE_DOCUMENTS = {
  dateOfBirth: { label: 'Date of Birth', valueField: 'dateOfBirth', proofField: 'tenthMarksImageUrl' },
  tenthMarks: { label: '10th Marks', valueField: 'tenthMarks', proofField: 'tenthMarksImageUrl' },
  interMarks: { label: 'Intermediate Marks', valueField: 'interMarks', proofField: 'interMarksImageUrl' },
  vsatRank: { label: 'VSAT Rank', valueField: 'vsatRank', proofField: 'vsatRankImageUrl' },
  eamcetRank: { label: 'EAMCET Rank', valueField: 'eamcetRank', proofField: 'eamcetRankImageUrl' },
  jeeMains: { label: 'JEE Mains Score Card', valueField: null, proofField: 'jeeMainsImageUrl' },
} as const;

export type ProfileDocumentType = keyof typeof PROFILE_DOCUMENTS;
export const isProfileDocumentType = (value: unknown): value is ProfileDocumentType =>
  typeof value === 'string' && Object.hasOwn(PROFILE_DOCUMENTS, value);

// Legacy uploads enter the queue without a database backfill. Bind each review to
// exactly the value and proof shown to the counsellor, including DOB's 10th memo.
export function getProfileDocuments(profile: any) {
  return (Object.entries(PROFILE_DOCUMENTS) as [ProfileDocumentType, typeof PROFILE_DOCUMENTS[ProfileDocumentType]][])
    .flatMap(([docType, definition]) => {
      const marksOrRank = definition.valueField ? String(profile[definition.valueField] || '') : '';
      const proofUrl = String(profile[definition.proofField] || '');
      if (docType === 'dateOfBirth' ? !marksOrRank : !marksOrRank && !proofUrl) return [];
      const saved = profile.profileDocumentReviews?.[docType];
      const current = saved && saved.marksOrRank === marksOrRank && saved.proofUrl === proofUrl;
      return [{
        id: `${profile._id}:${docType}`,
        docType,
        title: definition.label,
        marksOrRank,
        proofUrl,
        revision: current ? saved.revision : `legacy:${Buffer.from(JSON.stringify([marksOrRank, proofUrl])).toString('base64url')}`,
        status: current ? saved.status : 'PENDING',
        remarks: current ? saved.remarks || '' : '',
        reviewedBy: current ? saved.reviewedBy : undefined,
        reviewedAt: current ? saved.reviewedAt : undefined,
        submittedAt: current ? saved.submittedAt : profile.updatedAt || profile.createdAt,
      }];
    });
}

export function syncProfileDocumentReviews(profile: any, forceType?: ProfileDocumentType) {
  const documents = getProfileDocuments(profile);
  for (const docType of Object.keys(PROFILE_DOCUMENTS)) {
    if (!documents.some(doc => doc.docType === docType) && profile.profileDocumentReviews?.[docType]) {
      profile.set(`profileDocumentReviews.${docType}`, undefined);
    }
  }
  for (const doc of documents) {
    const saved = profile.profileDocumentReviews?.[doc.docType];
    if (!saved || saved.marksOrRank !== doc.marksOrRank || saved.proofUrl !== doc.proofUrl || doc.docType === forceType) {
      profile.set(`profileDocumentReviews.${doc.docType}`, {
        revision: randomUUID(), status: 'PENDING', remarks: '',
        marksOrRank: doc.marksOrRank, proofUrl: doc.proofUrl,
        submittedAt: new Date().toISOString(),
      });
    }
  }
}

export function isAssignedStudent(counsellor: any, student: any): boolean {
  return (counsellor.assignedStudentIds || []).some((id: any) => String(id) === String(student._id)) ||
    (counsellor.assignedRollNumbers || []).includes(student.rollNumber) ||
    Boolean(counsellor.empCode && student.counselorEmpCode === counsellor.empCode);
}
