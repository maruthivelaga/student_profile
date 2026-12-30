import React, { useEffect, useState } from 'react';
import { getItemFileUrl, normalizeCounsellorDashboard } from '../utils/counsellorSubmissions';
export { getItemFileUrl };
import { useNavigate } from 'react-router-dom';
import {
  UserCheck,
  Users,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  ExternalLink,
  X,
  Clock,
  Download,
  TrendingUp,
  BarChart3,
  CheckSquare,
  Award,
  HelpCircle
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import MyStudentsView from '../components/MyStudentsView';
import { fetchCounsellorDashboard, lastCounsellorDashboard } from '../utils/counsellorDashboard';

interface StudentSummary {
  _id: string;
  rollNumber: string;
  name: string;
  email: string;
  contactNumber: string;
  branch: string;
  department: string;
  year: number;
  section: string;
  cgpa: number;
  attendancePct: number;
  totalUploads: number;
  verifiedUploads: number;
  pendingUploads: number;
  rejectedUploads: number;
  uploadStatus: 'UPLOADED' | 'NO_UPLOADS';
}

interface VerificationItem {
  _id: string;
  _moduleType: string;
  studentId: any;
  title?: string;
  certificateName?: string;
  projectTitle?: string;
  eventName?: string;
  activityName?: string;
  issuer?: string;
  provider?: string;
  organization?: string;
  category?: string;
  certificateType?: string;
  status: string;
  remarks?: string;
  facultyApprovedScore?: number;
  calculatedScore?: number;
  certificateFile?: string;
  projectDocument?: string;
  proofDocument?: string;
  supportingDocuments?: string[];
  fileUrl?: string;
  appointmentLetter?: string;
  repositoryUrl?: string;
  demoUrl?: string;
  projectLevel?: string;
  studentSelectedLevel?: string;
  technologiesUsed?: string[];
  projectDuration?: string;
  teamMembers?: string;
  projectDescription?: string;
  issueDate?: string;
  completionDate?: string;
  eventDate?: string;
  createdAt?: string;
  marksOrRank?: string;
  revision?: string;
}

export const CounsellorDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(() => {
    const last = lastCounsellorDashboard();
    return last && normalizeCounsellorDashboard(last);
  });
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'tracker' | 'pending' | 'history' | 'analytics' | 'myStudents'>('tracker');

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UPLOADED' | 'NO_UPLOADS' | 'AT_RISK'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Review & Inspect Modal State
  const [reviewItem, setReviewItem] = useState<VerificationItem | null>(null);
  const [reviewScore, setReviewScore] = useState<number>(2);
  const [reviewCategory, setReviewCategory] = useState<string>('Normal Certificate');
  const [reviewRemarks, setReviewRemarks] = useState<string>('');

  const [actionLoading, setActionLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  // Student Profile Modal State
  const [selectedStudent, setSelectedStudent] = useState<StudentSummary | null>(null);

  const loadDashboardData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchCounsellorDashboard();
      setData(normalizeCounsellorDashboard(res));
    } catch (err: any) {
      setError(err.message || 'Failed to load counsellor dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('counsellorInfo');
    navigate('/counsellor/login');
  };

  // Helper function to export array of objects to CSV file
  const exportToCSV = (filename: string, rows: Record<string, any>[]) => {
    if (!rows || !rows.length) return;
    const keys = Object.keys(rows[0]);
    const separator = ',';
    const csvContent =
      keys.join(separator) +
      '\n' +
      rows
        .map((row) => {
          return keys
            .map((k) => {
              let cell = row[k] === null || row[k] === undefined ? '' : row[k];
              cell = cell.toString().replace(/"/g, '""');
              if (cell.search(/("|,|\n)/g) >= 0) {
                cell = `"${cell}"`;
              }
              return cell;
            })
            .join(separator);
        })
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // CSV Export Handlers
  const handleDownloadStudentsCSV = (filterType: 'ALL' | 'UPLOADED' | 'NO_UPLOADS') => {
    if (!data || !data.students) return;

    let targetList: StudentSummary[] = data.students;
    if (filterType === 'UPLOADED') targetList = targetList.filter((s) => s.uploadStatus === 'UPLOADED');
    if (filterType === 'NO_UPLOADS') targetList = targetList.filter((s) => s.uploadStatus === 'NO_UPLOADS');

    const exportRows = targetList.map((s) => ({
      'Roll Number': s.rollNumber,
      'Student Name': s.name,
      Department: s.department,
      Branch: s.branch,
      Section: s.section,
      Year: s.year,
      'Contact Number': s.contactNumber,
      'CGPA': s.cgpa,
      'Attendance %': `${s.attendancePct}%`,
      'Upload Status': s.uploadStatus === 'UPLOADED' ? 'Uploaded Achievements' : 'No Uploads Yet',
      'Total Uploaded Certificates': s.totalUploads,
      'Verified Certificates': s.verifiedUploads,
      'Pending Certificates': s.pendingUploads,
      'Rejected Certificates': s.rejectedUploads,
    }));

    const nameMap = {
      ALL: 'All_Allotted_Students',
      UPLOADED: 'Students_With_Uploaded_Achievements',
      NO_UPLOADS: 'Students_With_No_Uploads_Yet',
    };

    exportToCSV(`${counsellor?.empCode || 'Counsellor'}_${nameMap[filterType]}`, exportRows);
  };

  const handleDownloadHistoryCSV = () => {
    if (!data || !data.historyQueue) return;

    const exportRows = data.historyQueue.map((item: any) => ({
      'Student Roll No': item.studentId?.rollNumber || '',
      'Student Name': item.studentId?.userId?.name || '',
      'Submission Title': item.title || item.certificateName || item.projectTitle || item.eventName || item.activityName || 'Submission',
      Module: item._moduleType,
      Status: item.status,
      'Faculty Remarks': item.remarks || '',
      'Proof Document Link': getItemFileUrl(item) || item.repositoryUrl || item.demoUrl || '',
    }));

    exportToCSV(`${counsellor?.empCode || 'Counsellor'}_Verification_History`, exportRows);
  };

  // Open Review & Inspect Modal
  const openReviewModal = (item: VerificationItem) => {
    setReviewItem(item);
    const initialCategory =
      item._moduleType === 'profile_doc'
        ? 'Academic & Entrance Proof'
        : item.category || item.certificateType || (item._moduleType === 'projects' ? (item.projectLevel || item.studentSelectedLevel || 'Department') : 'Normal Certificate');
    setReviewCategory(initialCategory);
    const defaultScore =
      item._moduleType === 'profile_doc'
        ? 0
        : item.facultyApprovedScore !== undefined && item.facultyApprovedScore !== null
        ? item.facultyApprovedScore
        : (item.calculatedScore || 2);
    setReviewScore(defaultScore);
    setReviewRemarks(item.remarks || '');
  };

  // Handle Category Change & Auto Suggest Score
  const handleCategorySelect = (category: string) => {
    setReviewCategory(category);
    if (category.includes('Normal')) setReviewScore(2);
    else if (category.includes('Elite')) setReviewScore(3);
    else if (category.includes('Silver')) setReviewScore(5);
    else if (category.includes('Gold')) setReviewScore(5);
    else if (category.includes('Topper')) setReviewScore(5);
    else if (category.includes('Global')) setReviewScore(10);
    else if (category.includes('High Impact')) setReviewScore(5);
    else if (category.includes('Excellence')) setReviewScore(10);
    else setReviewScore(2);
  };

  // Confirm Approval Handler
  const handleApproveConfirm = async () => {
    if (!reviewItem) return;
    setActionLoading(true);
    setActionMsg('');
    try {
      await apiFetch('/counsellor/approve', {
        method: 'PUT',
        bodyData: {
          moduleType: reviewItem._moduleType,
          itemId: reviewItem._id,
          ...(reviewItem._moduleType === 'profile_doc'
            ? { revision: reviewItem.revision }
            : { facultyApprovedScore: Number(reviewScore), category: reviewCategory }),
          remarks: reviewRemarks.trim() || 'Approved by Counsellor',
        },
      });
      setActionMsg('✅ Submission approved successfully.');
      setReviewItem(null);
      loadDashboardData();
    } catch (err: any) {
      setActionMsg(`❌ Approval failed: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  // Confirm Rejection Handler
  const handleRejectConfirm = async () => {
    if (!reviewItem) return;
    if (!reviewRemarks.trim()) {
      alert('Please provide rejection remarks/note for the student.');
      return;
    }
    setActionLoading(true);
    setActionMsg('');
    try {
      await apiFetch('/counsellor/reject', {
        method: 'PUT',
        bodyData: {
          moduleType: reviewItem._moduleType,
          itemId: reviewItem._id,
          ...(reviewItem._moduleType === 'profile_doc' ? { revision: reviewItem.revision } : {}),
          remarks: reviewRemarks.trim(),
        },
      });
      setActionMsg('✅ Submission rejected with note. Notification sent to student.');
      setReviewItem(null);
      loadDashboardData();
    } catch (err: any) {
      setActionMsg(`❌ Rejection failed: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <RefreshCw className="h-8 w-8 text-indigo-700 animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-600">Loading Counsellor Portal Data...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 max-w-md w-full text-center space-y-4 shadow-sm">
          <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">Dashboard Access Error</h2>
          <p className="text-xs text-slate-600">{error || 'Unable to fetch counsellor records.'}</p>
          <div className="flex gap-3 justify-center">
            <button onClick={loadDashboardData} className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl">Retry</button>
            <button onClick={handleLogout} className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl">Logout</button>
          </div>
        </div>
      </div>
    );
  }

  const { counsellor, stats, students, pendingQueue, historyQueue } = data;

  // Filter students
  const filteredStudents = students.filter((s: StudentSummary) => {
    const matchesSearch =
      s.rollNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.name.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (statusFilter === 'UPLOADED') return s.uploadStatus === 'UPLOADED';
    if (statusFilter === 'NO_UPLOADS') return s.uploadStatus === 'NO_UPLOADS';
    if (statusFilter === 'AT_RISK') return s.cgpa < 6.0 || s.attendancePct < 75;

    return true;
  });

  // Analytics Computation
  const highCgpaCount = students.filter((s: StudentSummary) => s.cgpa >= 8.0).length;
  const goodCgpaCount = students.filter((s: StudentSummary) => s.cgpa >= 7.0 && s.cgpa < 8.0).length;
  const avgCgpaCount = students.filter((s: StudentSummary) => s.cgpa >= 6.0 && s.cgpa < 7.0).length;
  const lowCgpaCount = students.filter((s: StudentSummary) => s.cgpa < 6.0).length;

  const lowAttCount = students.filter((s: StudentSummary) => s.attendancePct < 75).length;
  const uploadPct = stats.totalAssigned > 0 
    ? (stats.uploadedCount >= stats.totalAssigned ? 100 : Math.min(99, Math.round((stats.uploadedCount / stats.totalAssigned) * 100))) 
    : 0;

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Top Welcome & Counsellor Profile Banner */}
      <div className="bg-linear-to-r from-slate-900 via-indigo-900 to-indigo-800 p-5 rounded-2xl shadow-md flex items-center justify-between flex-wrap gap-4 backdrop-blur-md">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 bg-white/10 border border-white/20 rounded-2xl flex items-center justify-center text-white font-bold shadow-inner">
            <UserCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black text-white tracking-tight">{counsellor.name}</h1>
              <span className="px-2.5 py-0.5 bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-[11px] font-extrabold rounded-md uppercase tracking-wider">
                Counsellor Batch
              </span>
            </div>
            <p className="text-xs text-indigo-100 mt-0.5">
              Empcode: <span className="font-mono text-white font-bold">{counsellor.empCode}</span> | Allotted Batch: <span className="font-bold text-emerald-300">{counsellor.totalAssigned} Students</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadDashboardData}
            className="px-3 py-2 bg-white hover:bg-indigo-50 border border-white text-indigo-900 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
            title="Refresh Data"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Metric Cards Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Allotted Students', value: stats.totalAssigned, tone: 'bg-indigo-50 border-indigo-200 border-t-indigo-600 text-indigo-800' },
          { label: 'Uploaded Achievements', value: stats.uploadedCount, tone: 'bg-emerald-50 border-emerald-200 border-t-emerald-600 text-emerald-800' },
          { label: 'No Uploads Yet', value: stats.noUploadsCount, tone: 'bg-amber-50 border-amber-200 border-t-amber-600 text-amber-800' },
          { label: 'Pending Review', value: stats.pendingVerificationsCount, tone: 'bg-violet-50 border-violet-200 border-t-violet-600 text-violet-800' },
          { label: 'Batch Avg CGPA', value: stats.avgBatchCgpa, tone: 'bg-sky-50 border-sky-200 border-t-sky-600 text-sky-800' },
          { label: 'Batch Attendance', value: `${stats.avgBatchAtt}%`, tone: 'bg-teal-50 border-teal-200 border-t-teal-600 text-teal-800' },
        ].map((card) => (
          <div key={card.label} className={`p-4 rounded-xl border border-t-4 shadow-sm ${card.tone}`}>
            <span className="text-[11px] font-extrabold uppercase tracking-wider">{card.label}</span>
            <p className="text-2xl font-black mt-1">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 flex-wrap rounded-xl border border-slate-200 bg-white px-3 pt-3 shadow-sm">
        <button
          onClick={() => setActiveTab('tracker')}
          className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'tracker' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="h-4 w-4" /> Allotted Students Tracker ({students.length})
        </button>
        <button
          onClick={() => setActiveTab('pending')}
          className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'pending' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Clock className="h-4 w-4 text-indigo-700" /> Pending Review Queues ({pendingQueue.length})
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'history' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-700" /> Verification History ({historyQueue.length})
        </button>
        <button
          onClick={() => setActiveTab('analytics')}
          className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'analytics' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="h-4 w-4 text-indigo-700" /> Batch Analytics & Insights
        </button>
        <button
          onClick={() => setActiveTab('myStudents')}
          className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'myStudents' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserCheck className="h-4 w-4 text-indigo-700" /> My Students View
        </button>
      </div>

      {/* Action Message Bar */}
      {actionMsg && (
        <div className="p-3.5 bg-white border border-indigo-200 text-xs font-semibold text-indigo-700 rounded-xl flex justify-between items-center shadow-md">
          <span>{actionMsg}</span>
          <button onClick={() => setActionMsg('')} className="text-slate-600 hover:text-slate-900"><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* TAB 1: ALLOTTED STUDENTS TRACKER */}
      {activeTab === 'tracker' && (
        <div className="space-y-4 animate-fadeIn">
          {/* Toolbar: Filter Buttons & CSV Export Buttons */}
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-md">
            <div className="flex gap-2 flex-wrap text-xs">
              <button
                onClick={() => setStatusFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                  statusFilter === 'ALL' ? 'bg-indigo-600 text-white shadow' : 'bg-slate-50 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Allotted ({students.length})
              </button>
              <button
                onClick={() => setStatusFilter('UPLOADED')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                  statusFilter === 'UPLOADED' ? 'bg-emerald-600 text-white shadow' : 'bg-slate-50 text-emerald-700 hover:bg-slate-200'
                }`}
              >
                Uploaded Achievements ({stats.uploadedCount})
              </button>
              <button
                onClick={() => setStatusFilter('NO_UPLOADS')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                  statusFilter === 'NO_UPLOADS' ? 'bg-amber-600 text-white shadow' : 'bg-slate-50 text-amber-700 hover:bg-slate-200'
                }`}
              >
                No Uploads Yet ({stats.noUploadsCount})
              </button>
              <button
                onClick={() => setStatusFilter('AT_RISK')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                  statusFilter === 'AT_RISK' ? 'bg-rose-600 text-white shadow' : 'bg-slate-50 text-rose-700 hover:bg-slate-200'
                }`}
              >
                At Risk Compliance
              </button>
            </div>

            {/* Search & CSV Downloads Bar */}
            <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto justify-end">
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-600" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search roll no or name..."
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-500 focus:outline-none focus:border-indigo-600 font-mono"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleDownloadStudentsCSV('ALL')}
                  title="Export All Students to CSV"
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[11px] font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-indigo-700" /> All CSV
                </button>
                <button
                  onClick={() => handleDownloadStudentsCSV('UPLOADED')}
                  title="Export Uploaded Students to CSV"
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-emerald-700 border border-emerald-200 text-[11px] font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> Uploaded CSV
                </button>
                <button
                  onClick={() => handleDownloadStudentsCSV('NO_UPLOADS')}
                  title="Export No-Uploads Students to CSV"
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-amber-700 border border-amber-200 text-[11px] font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> No-Uploads CSV
                </button>
              </div>
            </div>
          </div>

          {/* Students Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-100 text-slate-700 font-extrabold uppercase tracking-wider">
                    <th className="py-3 px-4">Student Details</th>
                    <th className="py-3 px-4">Academic Status</th>
                    <th className="py-3 px-4">Upload Status</th>
                    <th className="py-3 px-4">Submissions Breakdown</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 italic">
                        No allotted students found matching current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s: StudentSummary) => (
                      <tr key={s._id} className="hover:bg-indigo-50/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-900">{s.name}</p>
                          <span className="font-mono text-[11px] text-slate-600">
                            {s.rollNumber} | {s.branch} - Sec {s.section} (Yr {s.year})
                          </span>
                        </td>
                        <td className="py-3.5 px-4 space-y-0.5">
                          <p className="text-[11px]">
                            CGPA: <span className={`font-bold ${s.cgpa < 6.0 ? 'text-rose-700' : 'text-emerald-700'}`}>{s.cgpa}</span>
                          </p>
                          <p className="text-[11px]">
                            Attendance: <span className={`font-bold ${s.attendancePct < 75 ? 'text-rose-700' : 'text-slate-700'}`}>{s.attendancePct}%</span>
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          {s.uploadStatus === 'UPLOADED' ? (
                            <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-700 font-extrabold text-[11px] rounded-full inline-flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Uploaded ({s.totalUploads})
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-700 font-extrabold text-[11px] rounded-full inline-flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" /> No Uploads Yet
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[11px] text-slate-600 space-x-2">
                          <span className="text-emerald-700 font-semibold">✓ Verified: {s.verifiedUploads}</span>
                          <span className="text-indigo-700 font-semibold">⌛ Pending: {s.pendingUploads}</span>
                          {s.rejectedUploads > 0 && <span className="text-rose-700 font-semibold">✗ Rejected: {s.rejectedUploads}</span>}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => setSelectedStudent(s)}
                            className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white font-bold text-xs rounded-xl transition-all inline-flex items-center gap-1 cursor-pointer shadow-sm"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> View Student Info
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PENDING REVIEW QUEUE */}
      {activeTab === 'pending' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <Clock className="h-4.5 w-4.5 text-indigo-700" /> Pending Submissions for Allotted Batch ({pendingQueue.length})
            </h3>

            <div className="overflow-x-auto">
              {pendingQueue.length === 0 ? (
                <p className="text-xs text-slate-600 italic py-6 text-center">
                  All clear! No pending submissions from your allotted students.
                </p>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100 text-slate-700 font-bold uppercase tracking-wider">
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3">Module & Submission Details</th>
                      <th className="py-2.5 px-3">Proof Document</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-700">
                    {pendingQueue.map((item: any) => {
                      const title = item.title || item.certificateName || item.projectTitle || item.eventName || item.activityName || 'Submission';
                      const docUrl = getItemFileUrl(item);
                      const sName = item.studentId?.userId?.name || 'Student';
                      const sRoll = item.studentId?.rollNumber || '';

                      return (
                        <tr key={item._id} className="hover:bg-indigo-50/60">
                          <td className="py-3 px-3">
                            <p className="font-bold text-slate-900">{sName}</p>
                            <span className="font-mono text-[11px] text-slate-600">{sRoll}</span>
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-bold text-indigo-700">{title}</p>
                            <span className="text-[11px] text-slate-600 uppercase tracking-wider">
                              Module: {item._moduleType}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              {docUrl && (
                                <a
                                  href={docUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-indigo-700 hover:underline font-bold bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200"
                                >
                                  <ExternalLink className="h-3 w-3" /> Preview Document
                                </a>
                              )}
                              {item.repositoryUrl && (
                                <a
                                  href={item.repositoryUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-slate-700 hover:underline font-bold bg-slate-100 px-2 py-0.5 rounded border border-slate-200"
                                >
                                  <ExternalLink className="h-3 w-3" /> GitHub
                                </a>
                              )}
                              {item.demoUrl && (
                                <a
                                  href={item.demoUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
                                >
                                  <ExternalLink className="h-3 w-3" /> Demo
                                </a>
                              )}
                              {!docUrl && !item.repositoryUrl && !item.demoUrl && (
                                <span className="text-[11px] text-slate-500 italic">No File</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              onClick={() => openReviewModal(item)}
                              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-sm inline-flex items-center gap-1.5"
                            >
                              <CheckSquare className="h-3.5 w-3.5" /> Review Submission
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: VERIFICATION HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex justify-between items-center flex-wrap gap-2">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <CheckCircle2 className="h-4.5 w-4.5 text-emerald-700" /> Verification History for Allotted Batch ({historyQueue.length})
              </h3>

              <button
                onClick={handleDownloadHistoryCSV}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-emerald-700 border border-emerald-200 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Download className="h-3.5 w-3.5" /> Download History CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              {historyQueue.length === 0 ? (
                <p className="text-xs text-slate-600 italic py-6 text-center">
                  No verification history records found yet.
                </p>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100 text-slate-700 font-bold uppercase tracking-wider">
                      <th className="py-2.5">Student</th>
                      <th className="py-2.5">Submission Details</th>
                      <th className="py-2.5">Proof Document</th>
                      <th className="py-2.5">Status & Remarks</th>
                      <th className="py-2.5 text-right">Revoke / Re-evaluate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-700">
                    {historyQueue.map((item: any) => {
                      const title = item.title || item.certificateName || item.projectTitle || item.eventName || item.activityName || 'Submission';
                      const docUrl = getItemFileUrl(item);
                      const sName = item.studentId?.userId?.name || 'Student';
                      const sRoll = item.studentId?.rollNumber || '';
                      const isApproved = item.status === 'APPROVED' || item.status === 'VERIFIED';

                      return (
                        <tr key={item._id} className="hover:bg-indigo-50/60">
                          <td className="py-3">
                            <p className="font-bold text-slate-900">{sName}</p>
                            <span className="font-mono text-[11px] text-slate-600">{sRoll}</span>
                          </td>
                          <td className="py-3">
                            <p className="font-bold text-slate-700">{title}</p>
                            <span className="text-[11px] text-slate-600 uppercase tracking-wider">Module: {item._moduleType}</span>
                          </td>
                          <td className="py-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              {docUrl && (
                                <a
                                  href={docUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-indigo-700 hover:underline font-bold bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200"
                                >
                                  <ExternalLink className="h-3 w-3" /> Preview Document
                                </a>
                              )}
                              {item.repositoryUrl && (
                                <a
                                  href={item.repositoryUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-slate-700 hover:underline font-bold bg-slate-100 px-2 py-0.5 rounded border border-slate-200"
                                >
                                  <ExternalLink className="h-3 w-3" /> GitHub
                                </a>
                              )}
                              {item.demoUrl && (
                                <a
                                  href={item.demoUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"
                                >
                                  <ExternalLink className="h-3 w-3" /> Demo
                                </a>
                              )}
                              {!docUrl && !item.repositoryUrl && !item.demoUrl && (
                                <span className="text-[11px] text-slate-500 italic">No Document File</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 space-y-1">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${isApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                              {item.status} ({item.facultyApprovedScore !== undefined ? `${item.facultyApprovedScore} pts` : '2 pts'})
                            </span>
                            {item.remarks && <p className="text-[11px] text-slate-600 italic">"{item.remarks}"</p>}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              onClick={() => openReviewModal(item)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-lg transition-all"
                            >
                              Inspect / Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BATCH ANALYTICS & INSIGHTS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Upload Completion Progress */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <TrendingUp className="h-4.5 w-4.5 text-emerald-700" /> Batch Achievement Upload Rate
              </h3>
              <span className="text-xs font-extrabold text-emerald-700">{uploadPct}% Completed</span>
            </div>
            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-emerald-500 to-indigo-500 transition-all duration-500" style={{ width: `${uploadPct}%` }} />
            </div>
            <p className="text-[11px] text-slate-600">
              <span className="font-bold text-slate-900">{stats.uploadedCount}</span> out of <span className="font-bold text-slate-900">{stats.totalAssigned}</span> allotted students have submitted at least 1 achievement certificate.
            </p>
          </div>

          {/* CGPA Distribution & Compliance Risk */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-indigo-700" /> CGPA Distribution Breakdown
              </h3>
              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="flex justify-between text-slate-700 font-bold mb-1">
                    <span>High Performers (CGPA ≥ 8.0)</span>
                    <span className="text-emerald-700">{highCgpaCount} Students</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${stats.totalAssigned > 0 ? (highCgpaCount / stats.totalAssigned) * 100 : 0}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-slate-700 font-bold mb-1">
                    <span>Good Performers (CGPA 7.0 - 7.99)</span>
                    <span className="text-indigo-700">{goodCgpaCount} Students</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500" style={{ width: `${stats.totalAssigned > 0 ? (goodCgpaCount / stats.totalAssigned) * 100 : 0}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-slate-700 font-bold mb-1">
                    <span>Average (CGPA 6.0 - 6.99)</span>
                    <span className="text-amber-700">{avgCgpaCount} Students</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-500" style={{ width: `${stats.totalAssigned > 0 ? (avgCgpaCount / stats.totalAssigned) * 100 : 0}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-slate-700 font-bold mb-1">
                    <span>At Risk / Below 6.0 CGPA</span>
                    <span className="text-rose-700">{lowCgpaCount} Students</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-rose-500" style={{ width: `${stats.totalAssigned > 0 ? (lowCgpaCount / stats.totalAssigned) * 100 : 0}%` }} />
                  </div>
                </div>
              </div>
            </div>

            {/* Attendance Risk Alert Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-700" /> Attendance Compliance Risk Alert
              </h3>
              <div className="bg-rose-50 border border-rose-200 p-4 rounded-xl space-y-2">
                <p className="text-xs font-bold text-rose-700 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" /> {lowAttCount} Student(s) Below 75% Attendance Threshold
                </p>
                <p className="text-[11px] text-slate-600">
                  Counsellors are advised to conduct 1-on-1 counseling sessions with students falling below the mandatory 75% attendance criteria.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: MY STUDENTS */}
      {activeTab === 'myStudents' && (
        <div className="space-y-6 animate-fadeIn">
          <MyStudentsView />
        </div>
      )}

      {/* INSPECT & VERIFY SUBMISSION MODAL */}
      {reviewItem && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fadeIn overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-4xl w-full p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            {/* Modal Top Header */}
            <div className="flex justify-between items-center border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-xl">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Inspect & Verify Submission</h3>
                  <p className="text-xs text-slate-600">{reviewItem._moduleType === 'profile_doc' ? 'Verify the entered details against the proof, or reject with a note for the student.' : 'Review proof document, set score points, or reject with feedback note.'}</p>
                </div>
              </div>
              <button onClick={() => setReviewItem(null)} className="text-slate-600 hover:text-slate-900 p-1 rounded-lg hover:bg-slate-200 transition-all">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Split Layout: Left Form + Right Reference Table */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column: Inspection Form (2 Cols) */}
              <div className="lg:col-span-2 space-y-4">
                {/* Details Summary Banner */}
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider block">Student Name & Roll No</span>
                    <p className="font-bold text-slate-900 mt-0.5">{reviewItem.studentId?.userId?.name || 'Student'}</p>
                    <p className="font-mono text-[11px] text-indigo-700 font-bold">{reviewItem.studentId?.rollNumber || ''}</p>
                  </div>
                  <div>
                    <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider block">
                      {reviewItem._moduleType === 'profile_doc' ? 'Personal / Academic Details & Proof' : 'Certificate Name & Provider'}
                    </span>
                    <p className="font-bold text-slate-900 mt-0.5">
                      {reviewItem.title || reviewItem.certificateName || reviewItem.projectTitle || reviewItem.eventName || reviewItem.activityName || 'Submission'}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {reviewItem._moduleType === 'profile_doc'
                        ? (reviewItem.marksOrRank ? `Entered Value: ${reviewItem.marksOrRank}` : 'Academic / Entrance Proof')
                        : (reviewItem.issuer || reviewItem.provider || reviewItem.organization || 'Issuer / Provider')}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider block">Academic Year</span>
                    <p className="font-bold text-slate-700 mt-0.5">Year {reviewItem.studentId?.year || 1}</p>
                  </div>
                  <div>
                    <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider block">Completion / Event Date</span>
                    <p className="font-bold text-slate-700 mt-0.5">
                      {reviewItem.completionDate || reviewItem.issueDate || reviewItem.eventDate ? new Date(reviewItem.completionDate || reviewItem.issueDate || reviewItem.eventDate || '').toLocaleDateString() : 'N/A'}
                    </p>
                  </div>
                </div>

                {/* Proof File Preview Button & Project Attachments */}
                {(getItemFileUrl(reviewItem) || reviewItem.repositoryUrl || reviewItem.demoUrl) ? (
                  <div className="bg-indigo-50 border border-indigo-200 p-3.5 rounded-2xl space-y-2">
                    <div className="flex justify-between items-center flex-wrap gap-2">
                      <span className="text-xs font-bold text-indigo-800 flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" /> Proof Document / Attachments Available
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        {getItemFileUrl(reviewItem) && (
                          <a
                            href={getItemFileUrl(reviewItem)}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-all shadow-sm"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Preview Document
                          </a>
                        )}
                        {Array.isArray(reviewItem.supportingDocuments) && reviewItem.supportingDocuments.length > 1 &&
                          reviewItem.supportingDocuments.slice(1).map((doc, idx) => (
                            <a
                              key={idx}
                              href={doc}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-all shadow-sm"
                            >
                              <ExternalLink className="h-3.5 w-3.5" /> Doc {idx + 2}
                            </a>
                          ))}
                        {reviewItem.repositoryUrl && (
                          <a
                            href={reviewItem.repositoryUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-all border border-slate-200 shadow-sm"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> GitHub Repo
                          </a>
                        )}
                        {reviewItem.demoUrl && (
                          <a
                            href={reviewItem.demoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-all shadow-sm"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Live Demo
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-2xl text-xs text-amber-700 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                    <span>No proof document file attached to this submission.</span>
                  </div>
                )}

                {/* Editable Approved Category */}
                {reviewItem._moduleType !== 'profile_doc' && <>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold uppercase text-slate-600 tracking-wider">
                    Editable Approved Category
                  </label>
                  <select
                    value={reviewCategory}
                    onChange={(e) => handleCategorySelect(e.target.value)}
                    className="w-full p-3 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-600 font-medium"
                  >
                    <option value="Normal Certificate">Normal Certificate (2 pts)</option>
                    <option value="NPTEL Elite">NPTEL Elite (3 pts)</option>
                    <option value="NPTEL Silver">NPTEL Silver (5 pts)</option>
                    <option value="NPTEL Gold">NPTEL Gold (5 pts)</option>
                    <option value="NPTEL Topper">NPTEL Topper (5 pts)</option>
                    <option value="Global Certification">Global Certification (10 pts)</option>
                    <option value="Project / Co-Curricular">Project / Co-Curricular Activity (2 pts)</option>
                    <option value="High Impact Project / Activity">High Impact Project / Activity (5 pts)</option>
                    <option value="National / Global Excellence">National / Global Excellence (10 pts)</option>
                  </select>
                </div>

                {/* Editable Score Points */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold uppercase text-slate-600 tracking-wider">
                    Editable Score Points
                  </label>
                  <input
                    type="number"
                    value={reviewScore}
                    onChange={(e) => setReviewScore(Number(e.target.value))}
                    className="w-full p-3 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-600 font-bold"
                    min={0}
                    max={20}
                  />
                </div>

                {/* Faculty Feedback / Remarks */}
                </>}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold uppercase text-slate-600 tracking-wider">
                    Faculty Feedback / Remarks (Optional on Approval, Required on Rejection)
                  </label>
                  <textarea
                    value={reviewRemarks}
                    onChange={(e) => setReviewRemarks(e.target.value)}
                    placeholder="Add comments about this certification / submission..."
                    rows={3}
                    className="w-full p-3 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-500 focus:outline-none focus:border-indigo-600"
                  />
                </div>

                {/* Modal Actions Footer */}
                {actionMsg && <p role="status" className="text-xs text-amber-700">{actionMsg}</p>}
                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={handleApproveConfirm}
                    disabled={actionLoading}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition-all shadow-md cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Approve Submission
                  </button>
                  <button
                    onClick={handleRejectConfirm}
                    disabled={actionLoading}
                    className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl transition-all shadow-md cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    <X className="h-4 w-4" /> Reject Submission
                  </button>
                  <button
                    onClick={() => setReviewItem(null)}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {/* Right Column: Reference Table (1 Col) */}
              {reviewItem._moduleType === 'profile_doc' ? (
                <div className="bg-slate-50 border border-slate-200 p-4.5 rounded-2xl space-y-3 text-xs text-slate-700">
                  <h4 className="font-bold">Verification guidance</h4>
                  <p>Check the entered date, marks or rank against the uploaded proof. The 10th marks memo also supports date of birth verification.</p>
                  <p>If the proof is missing, unclear or does not match, reject the submission with a note explaining what to correct.</p>
                  <p>Profile verification does not add score points. Changes to the details or proof require a fresh review.</p>
                </div>
              ) : (
              <div className="bg-slate-50 border border-slate-200 p-4.5 rounded-2xl space-y-4">
                <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <HelpCircle className="h-4 w-4 text-indigo-700" /> Reference Table
                </h4>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-200 text-slate-700">
                    <span>Normal Certificate</span>
                    <span className="font-bold text-slate-900">2</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 text-slate-700">
                    <span>NPTEL Elite</span>
                    <span className="font-bold text-slate-900">3</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 text-slate-700">
                    <span>NPTEL Silver</span>
                    <span className="font-bold text-slate-900">5</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 text-slate-700">
                    <span>NPTEL Gold</span>
                    <span className="font-bold text-slate-900">5</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 text-slate-700">
                    <span>NPTEL Topper</span>
                    <span className="font-bold text-slate-900">5</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 text-slate-700">
                    <span>Global Certification</span>
                    <span className="font-bold text-slate-900">10</span>
                  </div>
                </div>

                <div className="bg-white p-3 rounded-xl border border-slate-200 text-[11px] text-slate-600 leading-relaxed italic">
                  Note: Approved scores are capped year-wise: Max 5 for Year 1/2, Max 10 for Year 3/4. Recalculation is automatic upon approval or category change.
                </div>
              </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Student Details View Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white border border-slate-200 p-6 rounded-2xl max-w-lg w-full space-y-5 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{selectedStudent.name}</h3>
                <p className="font-mono text-xs text-indigo-700">{selectedStudent.rollNumber}</p>
              </div>
              <button onClick={() => setSelectedStudent(null)} className="text-slate-600 hover:text-slate-900"><X className="h-5 w-5" /></button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-600 font-bold uppercase">Department & Sec</span>
                <p className="font-bold text-slate-700 mt-0.5">{selectedStudent.department} - Sec {selectedStudent.section} (Yr {selectedStudent.year})</p>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-600 font-bold uppercase">Contact Number</span>
                <p className="font-bold text-slate-700 mt-0.5">{selectedStudent.contactNumber || 'Not provided'}</p>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-600 font-bold uppercase">Academic CGPA</span>
                <p className="font-bold text-emerald-700 mt-0.5">{selectedStudent.cgpa}</p>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-600 font-bold uppercase">Attendance %</span>
                <p className="font-bold text-slate-700 mt-0.5">{selectedStudent.attendancePct}%</p>
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">Submissions Summary</span>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-700">Total Uploaded Certificates:</span>
                <span className="font-bold text-slate-900">{selectedStudent.totalUploads}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-emerald-700">Verified Submissions:</span>
                <span className="font-bold text-emerald-700">{selectedStudent.verifiedUploads}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-indigo-700">Pending Review:</span>
                <span className="font-bold text-indigo-700">{selectedStudent.pendingUploads}</span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button onClick={() => setSelectedStudent(null)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-xs rounded-xl">
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CounsellorDashboard;
