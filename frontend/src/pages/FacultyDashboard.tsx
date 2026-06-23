import React, { useState, useEffect } from 'react';
import PageSkeleton from '../components/PageSkeleton';
import { motion } from 'framer-motion';
import { CheckSquare, AlertTriangle, FileSpreadsheet, Check, X, FileText, RefreshCw, Users } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

export const FacultyDashboard: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [pendingQueue, setPendingQueue] = useState<any[]>([]);

  // Verification form states
  const [activeVerification, setActiveVerification] = useState<any | null>(null);
  const [remarks, setRemarks] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [showRejectRemarks, setShowRejectRemarks] = useState(false);

  // Bulk uploads states
  const [attendanceJson, setAttendanceJson] = useState('');
  const [marksJson, setMarksJson] = useState('');
  const [bulkMsg, setBulkMsg] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const stats = await apiFetch('/analytics/faculty/dashboard');
      setDashboardData(stats);

      const pending = await apiFetch('/achievements/pending');
      setPendingQueue(pending.achievements || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleVerify = async (status: 'VERIFIED' | 'REJECTED') => {
    if (!activeVerification) return;
    setVerifying(true);
    setActionMsg('');
    try {
      await apiFetch(`/achievements/${activeVerification._id}/verify`, {
        method: 'PUT',
        bodyData: { status, remarks },
      });
      setActionMsg(`✅ Submission successfully marked as ${status.toLowerCase()}!`);
      setRemarks('');
      setShowRejectRemarks(false);
      setActiveVerification(null);
      // Refresh
      loadData();
    } catch (err: any) {
      setActionMsg(`❌ Verification failed: ${err.message}`);
    } finally {
      setVerifying(false);
    }
  };

  const handleBulkAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkMsg('');
    try {
      const records = JSON.parse(attendanceJson);
      const res = await apiFetch('/academics/upload-attendance', {
        method: 'POST',
        bodyData: { attendanceRecords: records },
      });
      setBulkMsg(`✅ Success: ${res.message}`);
      setAttendanceJson('');
      loadData();
    } catch (err: any) {
      setBulkMsg(`❌ Failed: ${err.message}. Ensure valid JSON format.`);
    }
  };

  const handleBulkMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkMsg('');
    try {
      const records = JSON.parse(marksJson);
      const res = await apiFetch('/academics/upload-marks', {
        method: 'POST',
        bodyData: { marksRecords: records },
      });
      setBulkMsg(`✅ Success: ${res.message}`);
      setMarksJson('');
      loadData();
    } catch (err: any) {
      setBulkMsg(`❌ Failed: ${err.message}. Ensure valid JSON format.`);
    }
  };

  const handleQuickSeedAttendance = () => {
    const mock = [
      { rollNumber: '21CSE01', semester: 5, subjectCode: 'CS301', subjectName: 'Database Management Systems', attended: 38, total: 40 },
      { rollNumber: '21ECE04', semester: 5, subjectCode: 'EC301', subjectName: 'Signals and Systems', attended: 26, total: 40 }
    ];
    setAttendanceJson(JSON.stringify(mock, null, 2));
  };

  const handleQuickSeedMarks = () => {
    const mock = [
      {
        rollNumber: '21CSE01',
        semester: 5,
        sgpa: 9.6,
        subjects: [
          { code: 'CS301', name: 'Database Management Systems', internalMarks: 29, externalMarks: 67, totalMarks: 96, grade: 'O' }
        ],
        activeBacklogs: 0
      }
    ];
    setMarksJson(JSON.stringify(mock, null, 2));
  };

  if (loading) {
    return <PageSkeleton />;
  }

  const summary = dashboardData?.summary || {};
  const atRiskStudents = dashboardData?.atRiskStudents || [];
  const charts = dashboardData?.charts || {};

  // Grade distribution bar chart data
  const gradeDistributionData = [
    { name: 'Excellent (>=8.5)', count: charts.gradeDistribution?.excellent || 0 },
    { name: 'Good (7.0-8.5)', count: charts.gradeDistribution?.good || 0 },
    { name: 'Average (5.0-7.0)', count: charts.gradeDistribution?.average || 0 },
    { name: 'Poor (<5.0)', count: charts.gradeDistribution?.poor || 0 },
  ];

  // Attendance risk status donut chart data
  const attendanceRiskData = [
    { name: 'Safe (>=75%)', value: charts.attendanceRisk?.safe || 0, color: '#10b981' },
    { name: 'At Risk (<75%)', value: charts.attendanceRisk?.risk || 0, color: '#f43f5e' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center bg-[#0b1a50] text-white p-4 rounded-xl shadow-md">
        <div>
          <h1 className="text-base md:text-lg font-bold uppercase tracking-wider text-white">Faculty Intelligence</h1>
          <p className="text-xs text-white/80">Review student achievement uploads, verify transcripts, and monitor at-risk compliance.</p>
        </div>
        <button onClick={loadData} className="p-2 hover:bg-[#122b7d] border border-white/20 rounded-lg text-white transition-all">
          <RefreshCw className="h-4.5 w-4.5" />
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-xl border border-blue-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-blue-750 uppercase tracking-wider block">Total Active Students</span>
            <p className="text-2xl font-black text-slate-800">{summary.totalStudents || 0}</p>
          </div>
          <div className="bg-blue-600 text-white p-2.5 rounded-full h-10 w-10 flex items-center justify-center shrink-0">
            <Users className="h-5 w-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-amber-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-amber-750 uppercase tracking-wider block">Pending Verifications</span>
            <p className="text-2xl font-black text-slate-800">{summary.pendingVerificationsCount || 0}</p>
          </div>
          <div className="bg-amber-600 text-white p-2.5 rounded-full h-10 w-10 flex items-center justify-center shrink-0">
            <CheckSquare className="h-5 w-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-rose-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-rose-750 uppercase tracking-wider block">At-Risk Students Alerts</span>
            <p className="text-2xl font-black text-slate-800">{summary.atRiskStudentsCount || 0}</p>
          </div>
          <div className="bg-rose-600 text-white p-2.5 rounded-full h-10 w-10 flex items-center justify-center shrink-0">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* GPA distribution */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <h3 className="text-xs font-bold text-slate-850 mb-6 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
            <FileText className="h-4.5 w-4.5 text-primary" /> Student Grade Distribution
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gradeDistributionData} margin={{ top: 5, right: 10, left: -25, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                <Bar
                  dataKey="count"
                  name="Students"
                  fill="#3b82f6"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={true}
                  animationDuration={2000}
                  animationEasing="ease-in-out"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Attendance Risk Donut */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <h3 className="text-xs font-bold text-slate-850 mb-6 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
            <AlertTriangle className="h-4.5 w-4.5 text-rose-500" /> Attendance Compliance Risk
          </h3>
          <div className="flex items-center justify-between gap-4 h-56">
            <div className="w-[50%] h-full relative flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={attendanceRiskData}
                    innerRadius={45}
                    outerRadius={65}
                    paddingAngle={4}
                    dataKey="value"
                    isAnimationActive={true}
                    animationDuration={2000}
                  >
                    {attendanceRiskData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute text-center">
                <span className="text-xl font-black text-slate-800">
                  {charts.attendanceRisk?.risk || 0}
                </span>
                <p className="text-[8px] text-slate-400 font-bold uppercase">At Risk</p>
              </div>
            </div>
            <div className="w-[50%] space-y-2.5 text-[10px]">
              {attendanceRiskData.map((item, idx) => {
                const total = (charts.attendanceRisk?.safe || 0) + (charts.attendanceRisk?.risk || 0);
                const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : 0;
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                    <span className="text-slate-600 font-semibold">{item.name}</span>
                    <span className="font-extrabold text-slate-800 ml-auto">{item.value} ({pct}%)</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Action Dialog / Remarks Section for Verification */}
      {activeVerification && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-5 rounded-xl border border-primary/20 shadow-md">
          <h3 className="text-sm font-bold text-slate-800 mb-2">Review Submission</h3>
          <p className="text-xs text-slate-500 mb-4">
            Verify: <span className="font-semibold text-slate-800">{activeVerification.title}</span> submitted by{' '}
            <span className="font-semibold text-primary">{activeVerification.studentId?.userId?.name}</span> ({activeVerification.studentId?.rollNumber})
          </p>

          {actionMsg && <div className="mb-4 text-xs text-primary font-semibold">{actionMsg}</div>}

          <div className="space-y-4">
            {!showRejectRemarks ? (
              <div className="flex gap-3">
                <button
                  onClick={() => handleVerify('VERIFIED')}
                  disabled={verifying}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all"
                >
                  <Check className="h-4 w-4" /> Approve & Verify
                </button>
                <button
                  onClick={() => setShowRejectRemarks(true)}
                  disabled={verifying}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all"
                >
                  <X className="h-4 w-4" /> Reject Submission
                </button>
                <button
                  onClick={() => {
                    setActiveVerification(null);
                    setShowRejectRemarks(false);
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-all"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider block">Rejection Remarks</label>
                <textarea
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Please specify why this achievement is being rejected (required)..."
                  className="w-full p-3 bg-slate-50 border border-rose-200 rounded-xl text-xs focus:outline-none focus:border-rose-500 text-slate-800 focus:ring-1 focus:ring-rose-500"
                  rows={3}
                />
                <div className="flex gap-3">
                  <button
                    onClick={() => handleVerify('REJECTED')}
                    disabled={verifying || !remarks.trim()}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all"
                  >
                    <X className="h-4 w-4" /> Confirm Rejection
                  </button>
                  <button
                    onClick={() => {
                      setShowRejectRemarks(false);
                      setRemarks('');
                    }}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-all"
                  >
                    Go Back
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* Main Grid: Pending queue and At Risk list */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Verification Queue */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-4">
          <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3 uppercase tracking-wider">
            <CheckSquare className="h-4.5 w-4.5 text-primary" /> Achievements Verification Queue
          </h3>

          <div className="overflow-x-auto">
            {pendingQueue.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4">No pending verifications. All clear!</p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-bold">
                    <th className="py-2.5">Student</th>
                    <th className="py-2.5">Submission Details</th>
                    <th className="py-2.5">Document</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {pendingQueue.map((item) => (
                    <tr key={item._id} className="hover:bg-slate-50">
                      <td className="py-3">
                        <p className="font-bold text-slate-800">{item.studentId?.userId?.name}</p>
                        <span className="text-[10px] text-slate-400">{item.studentId?.rollNumber}</span>
                      </td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 bg-primary/10 border border-primary/20 text-primary text-[9px] font-bold rounded-full">
                          {item.type}
                        </span>
                        <p className="font-semibold text-slate-700 mt-1">{item.title}</p>
                        <span className="text-[9px] text-slate-400">{new Date(item.date).toLocaleDateString()}</span>
                      </td>
                      <td className="py-3">
                        {item.fileUrl ? (
                          <a
                            href={item.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline font-semibold"
                          >
                            <FileText className="h-3 w-3" /> View Doc
                          </a>
                        ) : (
                          <span className="text-[10px] text-slate-400">No doc</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => {
                            setActiveVerification(item);
                            setActionMsg('');
                            setRemarks('');
                            setShowRejectRemarks(false);
                          }}
                          className="px-2.5 py-1 bg-primary text-white hover:bg-primary/90 rounded-lg font-semibold text-[10px] transition-all"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* At-Risk Students Panel */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-4">
          <h3 className="text-xs font-bold text-[#e11d48] flex items-center gap-2 border-b border-slate-100 pb-3 uppercase tracking-wider">
            <AlertTriangle className="h-4.5 w-4.5 text-rose-500" /> Academic & Attendance Compliance
          </h3>

          <div className="overflow-x-auto">
            {atRiskStudents.length === 0 ? (
              <p className="text-xs text-slate-500 italic py-4">All students meet requirements. Compliance stands at 100%.</p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-bold">
                    <th className="py-2.5">Roll No & Name</th>
                    <th className="py-2.5">Metrics</th>
                    <th className="py-2.5">Alert Flags</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {atRiskStudents.map((stud: any) => (
                    <tr key={stud.id} className="hover:bg-slate-50">
                      <td className="py-3">
                        <p className="font-bold text-slate-800">{stud.name}</p>
                        <span className="text-[10px] text-slate-400">{stud.rollNumber} | {stud.branch}</span>
                      </td>
                      <td className="py-3 space-y-1">
                        <p className="text-[10px] text-slate-500">
                          GPA: <span className={`font-bold ${stud.cgpa < 6.0 ? 'text-rose-600' : 'text-slate-700'}`}>{stud.cgpa}</span>
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Attendance: <span className={`font-bold ${stud.attendancePct < 75 ? 'text-rose-600' : 'text-slate-700'}`}>{stud.attendancePct}%</span>
                        </p>
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-1">
                          {stud.riskFactors.map((f: string) => (
                            <span key={f} className="px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 text-[8px] font-bold rounded-full">
                              {f}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Bulk Upload Section */}
      <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-5">
        <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3 uppercase tracking-wider">
          <FileSpreadsheet className="h-4.5 w-4.5 text-primary" /> Institutional Registry (Bulk Uploads)
        </h3>

        {bulkMsg && (
          <div className="p-3 bg-slate-50 border border-border text-xs text-primary rounded-xl font-semibold">
            {bulkMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Bulk Attendance */}
          <form onSubmit={handleBulkAttendance} className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-600">Bulk Attendance Logs (JSON)</span>
              <button
                type="button"
                onClick={handleQuickSeedAttendance}
                className="text-[10px] text-primary hover:underline font-semibold"
              >
                Insert Demo Template
              </button>
            </div>
            <textarea
              value={attendanceJson}
              onChange={(e) => setAttendanceJson(e.target.value)}
              placeholder="Paste attendance JSON arrays..."
              className="w-full p-3 bg-slate-50 border border-border rounded-xl text-[10px] font-mono focus:outline-none text-slate-700"
              rows={6}
            />
            <button
              type="submit"
              className="w-full py-2 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-xl"
            >
              Process Attendance Logs
            </button>
          </form>

          {/* Bulk Marks */}
          <form onSubmit={handleBulkMarks} className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-600">Bulk Academic Grades (JSON)</span>
              <button
                type="button"
                onClick={handleQuickSeedMarks}
                className="text-[10px] text-primary hover:underline font-semibold"
              >
                Insert Demo Template
              </button>
            </div>
            <textarea
              value={marksJson}
              onChange={(e) => setMarksJson(e.target.value)}
              placeholder="Paste marks JSON arrays..."
              className="w-full p-3 bg-slate-50 border border-border rounded-xl text-[10px] font-mono focus:outline-none text-slate-700"
              rows={6}
            />
            <button
              type="submit"
              className="w-full py-2 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-xl"
            >
              Process Academic Grades
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default FacultyDashboard;
