// Bridge the dashboard's normalized API response and its older populated-document shape.
const text = (value: unknown): string => typeof value === 'string' ? value.trim() : '';
function proof(item: any): string {
  if (!item || typeof item !== 'object') return '';
  const supporting = Array.isArray(item.supportingDocuments)
    ? item.supportingDocuments.find((value: unknown) => text(value)) : item.supportingDocuments;
  return [item.proofUrl, item.certificateFile, supporting, item.proofDocument,
    item.fileUrl, item.appointmentLetter, item.projectDocument, item.certificateUrl,
    item.reportUrl, item.documentUrl].map(text).find(Boolean) || '';
}
export function getItemFileUrl(item: any): string {
  return proof(item) || proof(item?.rawItem) ||
    [item?.demoUrl, item?.rawItem?.demoUrl, item?.repositoryUrl, item?.rawItem?.repositoryUrl].map(text).find(Boolean) || '';
}
export function normalizeVerificationItem(item: any): any {
  const raw = item?.rawItem && typeof item.rawItem === 'object' ? item.rawItem : {};
  const populated = item?.studentId && typeof item.studentId === 'object' ? item.studentId :
    raw.studentId && typeof raw.studentId === 'object' ? raw.studentId : {};
  const studentUser = populated.userId && typeof populated.userId === 'object' ? populated.userId : {};
  return {
    ...raw, ...item,
    _id: item?._id || item?.id || raw._id || raw.id,
    _moduleType: item?.moduleType || item?._moduleType || raw._moduleType || raw.moduleType || '',
    studentId: {
      ...populated,
      _id: populated._id || (typeof item?.studentId === 'string' ? item.studentId : raw.studentId),
      rollNumber: item?.rollNumber || populated.rollNumber || '',
      year: item?.year ?? populated.year,
      userId: { ...studentUser, name: item?.studentName || studentUser.name || 'Student' },
    },
    proofUrl: getItemFileUrl(item),
  };
}
export function normalizeCounsellorDashboard(data: any): any {
  return {
    ...data,
    pendingQueue: (data?.pendingQueue || []).map(normalizeVerificationItem),
    historyQueue: (data?.historyQueue || []).map(normalizeVerificationItem),
  };
}
