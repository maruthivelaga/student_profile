import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserCheck,
  Users,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  LogOut,
  Search,
  ExternalLink,
  X,
  Clock,
  MessageSquare,
  Download,
  TrendingUp,
  BarChart3
} from 'lucide-react';
import { apiFetch } from '../utils/api';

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
  status: string;
  remarks?: string;
  facultyApprovedScore?: number;
  calculatedScore?: number;
  certificateFile?: string;
  projectDocument?: string;
  proofDocument?: string;
  issueDate?: string;
  completionDate?: string;
  eventDate?: string;
  createdAt?: string;
}

export const CounsellorDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'tracker' | 'pending' | 'history' | 'analytics'>('tracker');

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UPLOADED' | 'NO_UPLOADS' | 'AT_RISK'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Rejection Dialog State
  const [actionItem, setActionItem] = useState<VerificationItem | null>(null);
  const [rejectionRemarks, setRejectionRemarks] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  // Student Profile Modal State
  const [selectedStudent, setSelectedStudent] = useState<StudentSummary | null>(null);

  const loadDashboardData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/counsellor/dashboard');
      setData(res);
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
      'Proof Document Link': item.certificateFile || item.projectDocument || item.proofDocument || '',
    }));

    exportToCSV(`${counsellor?.empCode || 'Counsellor'}_Verification_History`, exportRows);
  };

  // Approval Handler
  const handleApprove = async (item: VerificationItem) => {
    setActionLoading(true);
    setActionMsg('');
    try {
      await apiFetch('/counsellor/approve', {
        method: 'PUT',
        bodyData: {
          moduleType: item._moduleType,
          itemId: item._id,
          facultyApprovedScore: item.facultyApprovedScore !== undefined ? item.facultyApprovedScore : (item.calculatedScore || 2),
          remarks: 'Approved by Counsellor',
        },
      });
      setActionMsg('✅ Item approved successfully.');
      loadDashboardData();
    } catch (err: any) {
      setActionMsg(`❌ Approval failed: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  // Rejection / Revoke Handler
  const handleRejectConfirm = async () => {
    if (!actionItem || !rejectionRemarks.trim()) {
      alert('Please provide rejection remarks/note.');
      return;
    }
    setActionLoading(true);
    setActionMsg('');
    try {
      await apiFetch('/counsellor/reject', {
        method: 'PUT',
        bodyData: {
          moduleType: actionItem._moduleType,
          itemId: actionItem._id,
          remarks: rejectionRemarks.trim(),
        },
      });
      setActionMsg('✅ Item rejected/revoked successfully.');
      setActionItem(null);
      setRejectionRemarks('');
      loadDashboardData();
    } catch (err: any) {
      setActionMsg(`❌ Rejection failed: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <RefreshCw className="h-8 w-8 text-primary animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-400">Loading Counsellor Dashboard & Allotted Students...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700 max-w-md w-full text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto" />
          <h2 className="text-base font-bold text-white">Dashboard Access Error</h2>
          <p className="text-xs text-slate-400">{error || 'Unable to fetch counsellor records.'}</p>
          <div className="flex gap-3 justify-center">
            <button onClick={loadDashboardData} className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl">Retry</button>
            <button onClick={handleLogout} className="px-4 py-2 bg-slate-700 text-slate-300 text-xs font-bold rounded-xl">Logout</button>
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
  const uploadPct = stats.totalAssigned > 0 ? Math.round((stats.uploadedCount / stats.totalAssigned) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans pb-16">
      {/* Top Header */}
      <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-30 backdrop-blur-md bg-slate-900/90">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/20 border border-primary/30 rounded-xl flex items-center justify-center text-primary font-bold">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-white">{counsellor.name}</h1>
                <span className="px-2 py-0.5 bg-primary/20 text-primary text-[10px] font-extrabold rounded-md uppercase tracking-wider">
                  Counsellor Portal
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Empcode: <span className="font-mono text-slate-300 font-bold">{counsellor.empCode}</span> | Allotted Batch: <span className="font-bold text-emerald-400">{counsellor.totalAssigned} Students</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadDashboardData}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-all"
              title="Refresh Dashboard"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 text-xs font-bold rounded-xl transition-all"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 pt-6 space-y-6">
        {/* Metric Cards Banner */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
            <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Allotted Students</span>
            <p className="text-2xl font-black text-white mt-1">{stats.totalAssigned}</p>
          </div>
          <div className="bg-slate-900/80 p-4 rounded-xl border border-emerald-500/20">
            <span className="text-[10px] font-extrabold uppercase text-emerald-400 tracking-wider">Uploaded Achievements</span>
            <p className="text-2xl font-black text-emerald-400 mt-1">{stats.uploadedCount}</p>
          </div>
          <div className="bg-slate-900/80 p-4 rounded-xl border border-amber-500/20">
            <span className="text-[10px] font-extrabold uppercase text-amber-400 tracking-wider">No Uploads Yet</span>
            <p className="text-2xl font-black text-amber-400 mt-1">{stats.noUploadsCount}</p>
          </div>
          <div className="bg-slate-900/80 p-4 rounded-xl border border-indigo-500/20">
            <span className="text-[10px] font-extrabold uppercase text-indigo-400 tracking-wider">Pending Review</span>
            <p className="text-2xl font-black text-indigo-400 mt-1">{stats.pendingVerificationsCount}</p>
          </div>
          <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
            <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Batch Avg CGPA</span>
            <p className="text-2xl font-black text-white mt-1">{stats.avgBatchCgpa}</p>
          </div>
          <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800">
            <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Batch Attendance</span>
            <p className="text-2xl font-black text-white mt-1">{stats.avgBatchAtt}%</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-800 gap-2 flex-wrap">
          <button
            onClick={() => setActiveTab('tracker')}
            className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'tracker' ? 'border-primary text-primary' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="h-4 w-4" /> Allotted Students Tracker ({students.length})
          </button>
          <button
            onClick={() => setActiveTab('pending')}
            className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'pending' ? 'border-primary text-primary' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Clock className="h-4 w-4" /> Pending Review Queues ({pendingQueue.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'history' ? 'border-primary text-primary' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" /> Verification History ({historyQueue.length})
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'analytics' ? 'border-primary text-primary' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="h-4 w-4 text-emerald-400" /> Batch Analytics & Insights
          </button>
        </div>

        {/* Action Message Bar */}
        {actionMsg && (
          <div className="p-3 bg-slate-900 border border-primary/30 text-xs font-semibold text-primary rounded-xl flex justify-between items-center">
            <span>{actionMsg}</span>
            <button onClick={() => setActionMsg('')} className="text-slate-400 hover:text-white"><X className="h-4 w-4" /></button>
          </div>
        )}

        {/* TAB 1: ALLOTTED STUDENTS TRACKER */}
        {activeTab === 'tracker' && (
          <div className="space-y-4 animate-fadeIn">
            {/* Toolbar: Filter Buttons & CSV Export Buttons */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-slate-900 p-3.5 rounded-xl border border-slate-800">
              <div className="flex gap-2 flex-wrap text-xs">
                <button
                  onClick={() => setStatusFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    statusFilter === 'ALL' ? 'bg-primary text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  All Allotted ({students.length})
                </button>
                <button
                  onClick={() => setStatusFilter('UPLOADED')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    statusFilter === 'UPLOADED' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-emerald-400 hover:bg-slate-700'
                  }`}
                >
                  Uploaded Achievements ({stats.uploadedCount})
                </button>
                <button
                  onClick={() => setStatusFilter('NO_UPLOADS')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    statusFilter === 'NO_UPLOADS' ? 'bg-amber-600 text-white' : 'bg-slate-800 text-amber-400 hover:bg-slate-700'
                  }`}
                >
                  No Uploads Yet ({stats.noUploadsCount})
                </button>
                <button
                  onClick={() => setStatusFilter('AT_RISK')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    statusFilter === 'AT_RISK' ? 'bg-rose-600 text-white' : 'bg-slate-800 text-rose-400 hover:bg-slate-700'
                  }`}
                >
                  At Risk Compliance
                </button>
              </div>

              {/* CSV Downloads Bar */}
              <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto justify-end">
                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search roll no or name..."
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleDownloadStudentsCSV('ALL')}
                    title="Export All Students to CSV"
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-primary" /> All CSV
                  </button>
                  <button
                    onClick={() => handleDownloadStudentsCSV('UPLOADED')}
                    title="Export Uploaded Students to CSV"
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Uploaded CSV
                  </button>
                  <button
                    onClick={() => handleDownloadStudentsCSV('NO_UPLOADS')}
                    title="Export No-Uploads Students to CSV"
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 text-[11px] font-bold rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> No-Uploads CSV
                  </button>
                </div>
              </div>
            </div>

            {/* Students Table */}
            <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 font-extrabold uppercase tracking-wider bg-slate-900/60">
                      <th className="py-3 px-4">Student Details</th>
                      <th className="py-3 px-4">Academic Status</th>
                      <th className="py-3 px-4">Upload Status</th>
                      <th className="py-3 px-4">Submissions Breakdown</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-300">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 italic">
                          No allotted students found matching current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((s: StudentSummary) => (
                        <tr key={s._id} className="hover:bg-slate-800/50 transition-colors">
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-white">{s.name}</p>
                            <span className="font-mono text-[10px] text-slate-400">
                              {s.rollNumber} | {s.branch} - Sec {s.section} (Yr {s.year})
                            </span>
                          </td>
                          <td className="py-3.5 px-4 space-y-0.5">
                            <p className="text-[11px]">
                              CGPA: <span className={`font-bold ${s.cgpa < 6.0 ? 'text-rose-400' : 'text-emerald-400'}`}>{s.cgpa}</span>
                            </p>
                            <p className="text-[11px]">
                              Attendance: <span className={`font-bold ${s.attendancePct < 75 ? 'text-rose-400' : 'text-slate-300'}`}>{s.attendancePct}%</span>
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            {s.uploadStatus === 'UPLOADED' ? (
                              <span className="px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-extrabold text-[10px] rounded-full inline-flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3" /> Uploaded ({s.totalUploads})
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-400 font-extrabold text-[10px] rounded-full inline-flex items-center gap-1">
                                <AlertTriangle className="h-3 w-3" /> No Uploads Yet
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-[10px] text-slate-400 space-x-2">
                            <span className="text-emerald-400 font-semibold">✓ Verified: {s.verifiedUploads}</span>
                            <span className="text-indigo-400 font-semibold">⌛ Pending: {s.pendingUploads}</span>
                            {s.rejectedUploads > 0 && <span className="text-rose-400 font-semibold">✗ Rejected: {s.rejectedUploads}</span>}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              onClick={() => setSelectedStudent(s)}
                              className="px-3 py-1.5 bg-primary/20 hover:bg-primary text-primary hover:text-white font-bold text-xs rounded-lg transition-all inline-flex items-center gap-1 cursor-pointer"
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
            <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-4">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Clock className="h-4.5 w-4.5 text-indigo-400" /> Pending Submissions for Allotted Batch ({pendingQueue.length})
              </h3>

              <div className="overflow-x-auto">
                {pendingQueue.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-6 text-center">
                    All clear! No pending submissions from your allotted students.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider">
                        <th className="py-2.5">Student</th>
                        <th className="py-2.5">Module & Submission Details</th>
                        <th className="py-2.5">Proof Document</th>
                        <th className="py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300">
                      {pendingQueue.map((item: any) => {
                        const title = item.title || item.certificateName || item.projectTitle || item.eventName || item.activityName || 'Submission';
                        const docUrl = item.certificateFile || item.projectDocument || item.proofDocument;
                        const sName = item.studentId?.userId?.name || 'Student';
                        const sRoll = item.studentId?.rollNumber || '';

                        return (
                          <tr key={item._id} className="hover:bg-slate-800/40">
                            <td className="py-3">
                              <p className="font-bold text-white">{sName}</p>
                              <span className="font-mono text-[10px] text-slate-400">{sRoll}</span>
                            </td>
                            <td className="py-3">
                              <p className="font-bold text-primary">{title}</p>
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                                Module: {item._moduleType}
                              </span>
                            </td>
                            <td className="py-3">
                              {docUrl ? (
                                <a
                                  href={docUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] text-indigo-400 hover:underline font-bold"
                                >
                                  <ExternalLink className="h-3 w-3" /> Preview Document
                                </a>
                              ) : (
                                <span className="text-[10px] text-slate-500 italic">No File</span>
                              )}
                            </td>
                            <td className="py-3 text-right space-x-2">
                              <button
                                onClick={() => handleApprove(item)}
                                disabled={actionLoading}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg transition-all cursor-pointer disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => setActionItem(item)}
                                disabled={actionLoading}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-lg transition-all cursor-pointer disabled:opacity-50"
                              >
                                Reject with Note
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
            <div className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-4">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" /> Verification History for Allotted Batch ({historyQueue.length})
                </h3>

                <button
                  onClick={handleDownloadHistoryCSV}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> Download History CSV
                </button>
              </div>

              <div className="overflow-x-auto">
                {historyQueue.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-6 text-center">
                    No verification history records found yet.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider">
                        <th className="py-2.5">Student</th>
                        <th className="py-2.5">Submission Details</th>
                        <th className="py-2.5">Proof Document</th>
                        <th className="py-2.5">Status & Remarks</th>
                        <th className="py-2.5 text-right">Revoke / Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300">
                      {historyQueue.map((item: any) => {
                        const title = item.title || item.certificateName || item.projectTitle || item.eventName || item.activityName || 'Submission';
                        const docUrl = item.certificateFile || item.projectDocument || item.proofDocument;
                        const sName = item.studentId?.userId?.name || 'Student';
                        const sRoll = item.studentId?.rollNumber || '';
                        const isApproved = item.status === 'APPROVED' || item.status === 'VERIFIED';

                        return (
                          <tr key={item._id} className="hover:bg-slate-800/40">
                            <td className="py-3">
                              <p className="font-bold text-white">{sName}</p>
                              <span className="font-mono text-[10px] text-slate-400">{sRoll}</span>
                            </td>
                            <td className="py-3">
                              <p className="font-bold text-slate-200">{title}</p>
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Module: {item._moduleType}</span>
                            </td>
                            <td className="py-3">
                              {docUrl ? (
                                <a
                                  href={docUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] text-indigo-400 hover:underline font-bold"
                                >
                                  <ExternalLink className="h-3 w-3" /> Preview Document
                                </a>
                              ) : (
                                <span className="text-[10px] text-slate-500 italic">No Document File</span>
                              )}
                            </td>
                            <td className="py-3 space-y-1">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${isApproved ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                                {item.status}
                              </span>
                              {item.remarks && <p className="text-[10px] text-slate-400 italic">"{item.remarks}"</p>}
                            </td>
                            <td className="py-3 text-right">
                              {isApproved && (
                                <button
                                  onClick={() => setActionItem(item)}
                                  className="px-2.5 py-1 bg-rose-500/20 hover:bg-rose-600 text-rose-300 hover:text-white text-[10px] font-bold rounded-lg transition-all"
                                >
                                  Reject / Revoke
                                </button>
                              )}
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
            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <TrendingUp className="h-4.5 w-4.5 text-emerald-400" /> Batch Achievement Upload Rate
                </h3>
                <span className="text-xs font-extrabold text-emerald-400">{uploadPct}% Completed</span>
              </div>
              <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-emerald-500 to-indigo-500 transition-all duration-500" style={{ width: `${uploadPct}%` }} />
              </div>
              <p className="text-[11px] text-slate-400">
                <span className="font-bold text-white">{stats.uploadedCount}</span> out of <span className="font-bold text-white">{stats.totalAssigned}</span> allotted students have submitted at least 1 achievement certificate.
              </p>
            </div>

            {/* CGPA Distribution & Compliance Risk */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-4">
                <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" /> CGPA Distribution Breakdown
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between text-slate-300 font-bold mb-1">
                      <span>High Performers (CGPA ≥ 8.0)</span>
                      <span className="text-emerald-400">{highCgpaCount} Students</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${stats.totalAssigned > 0 ? (highCgpaCount / stats.totalAssigned) * 100 : 0}%` }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-300 font-bold mb-1">
                      <span>Good Performers (CGPA 7.0 - 7.99)</span>
                      <span className="text-indigo-400">{goodCgpaCount} Students</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500" style={{ width: `${stats.totalAssigned > 0 ? (goodCgpaCount / stats.totalAssigned) * 100 : 0}%` }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-300 font-bold mb-1">
                      <span>Average (CGPA 6.0 - 6.99)</span>
                      <span className="text-amber-400">{avgCgpaCount} Students</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-amber-500" style={{ width: `${stats.totalAssigned > 0 ? (avgCgpaCount / stats.totalAssigned) * 100 : 0}%` }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-300 font-bold mb-1">
                      <span>At Risk / Below 6.0 CGPA</span>
                      <span className="text-rose-400">{lowCgpaCount} Students</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-rose-500" style={{ width: `${stats.totalAssigned > 0 ? (lowCgpaCount / stats.totalAssigned) * 100 : 0}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Attendance Risk Alert Card */}
              <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-4">
                <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-400" /> Attendance Compliance Risk Alert
                </h3>
                <div className="bg-rose-500/10 border border-rose-500/20 p-4 rounded-xl space-y-2">
                  <p className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" /> {lowAttCount} Student(s) Below 75% Attendance Threshold
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Counsellors are advised to conduct 1-on-1 counseling sessions with students falling below the mandatory 75% attendance criteria.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Rejection Note Modal */}
      {actionItem && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-md w-full space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-rose-400" /> Rejection Feedback Note
              </h3>
              <button onClick={() => setActionItem(null)} className="text-slate-400 hover:text-white"><X className="h-4 w-4" /></button>
            </div>

            <p className="text-xs text-slate-400">
              Please specify the rejection reason or feedback for submission <span className="font-bold text-white">"{actionItem.title || actionItem.certificateName || actionItem.projectTitle || 'Submission'}"</span>:
            </p>

            <textarea
              value={rejectionRemarks}
              onChange={(e) => setRejectionRemarks(e.target.value)}
              placeholder="e.g. Invalid proof document, certificate date missing..."
              className="w-full p-3 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              rows={3}
            />

            <div className="flex gap-3 justify-end pt-2">
              <button onClick={() => setActionItem(null)} className="px-4 py-2 bg-slate-800 text-slate-300 font-bold text-xs rounded-xl">Cancel</button>
              <button
                onClick={handleRejectConfirm}
                disabled={actionLoading || !rejectionRemarks.trim()}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? 'Saving...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student Details View Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-lg w-full space-y-5">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">{selectedStudent.name}</h3>
                <p className="font-mono text-xs text-primary">{selectedStudent.rollNumber}</p>
              </div>
              <button onClick={() => setSelectedStudent(null)} className="text-slate-400 hover:text-white"><X className="h-5 w-5" /></button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/60">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Department & Sec</span>
                <p className="font-bold text-slate-200 mt-0.5">{selectedStudent.department} - Sec {selectedStudent.section} (Yr {selectedStudent.year})</p>
              </div>
              <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/60">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Contact Number</span>
                <p className="font-bold text-slate-200 mt-0.5">{selectedStudent.contactNumber || 'Not provided'}</p>
              </div>
              <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/60">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Academic CGPA</span>
                <p className="font-bold text-emerald-400 mt-0.5">{selectedStudent.cgpa}</p>
              </div>
              <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/60">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Attendance %</span>
                <p className="font-bold text-slate-200 mt-0.5">{selectedStudent.attendancePct}%</p>
              </div>
            </div>

            <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/60 space-y-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Submissions Summary</span>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-300">Total Uploaded Certificates:</span>
                <span className="font-bold text-white">{selectedStudent.totalUploads}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-emerald-400">Verified Submissions:</span>
                <span className="font-bold text-emerald-400">{selectedStudent.verifiedUploads}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-indigo-400">Pending Review:</span>
                <span className="font-bold text-indigo-400">{selectedStudent.pendingUploads}</span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button onClick={() => setSelectedStudent(null)} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl">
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
