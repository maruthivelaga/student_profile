import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import {
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  GraduationCap,
  Calendar,
  Users,
  Award,
  FileText,
  Star,
  Activity,
  FolderClosed,
  TrendingUp,
  Target,
  Code,
  BookOpen,
  Shield,
  Briefcase,
  Sparkles,
  AlertTriangle
} from 'lucide-react';
import { apiFetch } from '../utils/api';

// Sparkline SVG generator with gradient area fills
const Sparkline: React.FC<{ color: string; id: string }> = ({ color, id }) => (
  <svg className="w-full h-6 opacity-90 mt-1" viewBox="0 0 100 20" preserveAspectRatio="none">
    <defs>
      <linearGradient id={`grad-${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={color} stopOpacity="0.3" />
        <stop offset="100%" stopColor={color} stopOpacity="0.0" />
      </linearGradient>
    </defs>
    <path
      d="M0,15 Q15,4 30,12 T60,6 T90,14 T100,8"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M0,15 Q15,4 30,12 T60,6 T90,14 T100,8 L100,20 L0,20 Z"
      fill={`url(#grad-${id})`}
    />
  </svg>
);

export const StudentDashboard: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  // Achievement Submission states
  const [uploadOpen, setUploadOpen] = useState(false);
  const [type, setType] = useState('CERTIFICATION');
  const [title, setTitle] = useState('');
  const [issuer, setIssuer] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');

  const fetchDashboardData = async () => {
    try {
      const res = await apiFetch('/analytics/student/dashboard');
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleAchievementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !issuer || !date) return;

    setSubmitting(true);
    setUploadMsg('');

    const formData = new FormData();
    formData.append('type', type);
    formData.append('title', title);
    formData.append('issuer', issuer);
    formData.append('description', description);
    formData.append('date', date);
    if (selectedFile) {
      formData.append('document', selectedFile);
    }

    try {
      await apiFetch('/achievements', {
        method: 'POST',
        bodyData: formData,
        isMultipart: true,
      });
      setUploadMsg('✅ Submission successful! Under faculty review.');
      setTitle('');
      setIssuer('');
      setDescription('');
      setDate('');
      setSelectedFile(null);

      // Reload dashboard data
      fetchDashboardData();

      setTimeout(() => {
        setUploadOpen(false);
        setUploadMsg('');
      }, 2000);
    } catch (err: any) {
      setUploadMsg(`❌ Failed: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  const summary = data?.summary || {};
  const recentAchievements = data?.recentAchievements || [];
  const isEligible = (summary.cgpa || 8.45) >= 7.0 && (summary.activeBacklogs || 0) === 0 && (summary.attendancePct || 92.3) >= 75;

  // Mocked data matching exactly the visual distributions in the user mockup
  const cgpaDistribution = [
    { name: '9-10', count: 120 },
    { name: '8-9', count: 250 },
    { name: '7-8', count: 180 },
    { name: '6-7', count: 90 },
    { name: '<6', count: 30 }
  ];

  const attendanceTrend = [
    { sem: 'Sem 1', pct: 87 },
    { sem: 'Sem 2', pct: 90 },
    { sem: 'Sem 3', pct: 91 },
    { sem: 'Sem 4', pct: 93 },
    { sem: 'Sem 5', pct: 92 },
    { sem: 'Sem 6', pct: 92 }
  ];

  const employabilityBreakdown = [
    { name: 'CRT Performance', value: 30, color: '#3b82f6' },
    { name: 'Projects', value: 25, color: '#10b981' },
    { name: 'Certifications', value: 20, color: '#f59e0b' },
    { name: 'Star Coder', value: 10, color: '#8b5cf6' },
    { name: 'GRE / IELTS', value: 15, color: '#ec4899' }
  ];

  const participationOverview = [
    { name: 'Co-Curricular', count: 320 },
    { name: 'Extra-Curricular', count: 240 },
    { name: 'Sports', count: 180 },
    { name: 'NSS / NCC', count: 120 },
    { name: 'Managerial', count: 95 }
  ];

  const activityPercentage = [
    { name: 'Co-Curricular', value: 28.6, color: '#3b82f6' },
    { name: 'Extra-Curricular', value: 21.4, color: '#ec4899' },
    { name: 'Sports', value: 16.1, color: '#10b981' },
    { name: 'NSS / NCC', value: 10.7, color: '#06b6d4' },
    { name: 'Managerial', value: 8.5, color: '#f59e0b' },
    { name: 'Others', value: 14.7, color: '#8b5cf6' }
  ];

  const academicPerformanceMix = [
    { name: 'I Grades', value: 21.4, color: '#3b82f6' },
    { name: 'R Grades', value: 8.9, color: '#ef4444' },
    { name: 'Good (7-8)', value: 35.7, color: '#f59e0b' },
    { name: 'Average (6-7)', value: 23.2, color: '#10b981' },
    { name: 'Needs Improvement (<6)', value: 10.7, color: '#8b5cf6' }
  ];

  const crtPerformanceDistribution = [
    { range: '90-100', count: 160 },
    { range: '80-90', count: 200 },
    { range: '70-80', count: 150 },
    { range: '60-70', count: 70 },
    { range: '<60', count: 30 }
  ];



  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'VERIFIED':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
      case 'REJECTED':
        return <XCircle className="h-4 w-4 text-rose-600" />;
      default:
        return <Clock className="h-4 w-4 text-amber-600" />;
    }
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case 'VERIFIED':
        return 'text-emerald-700 bg-emerald-50 border border-emerald-200';
      case 'REJECTED':
        return 'text-rose-700 bg-rose-50 border border-rose-200';
      default:
        return 'text-amber-700 bg-amber-50 border border-amber-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Main Banner - Dark Blue Pattern */}
      <div className="bg-[#0b1a50] text-white p-4 rounded-xl flex flex-col md:flex-row justify-between items-center gap-3 shadow-md">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-7 w-7 text-white" />
          <h1 className="text-base md:text-lg font-bold uppercase tracking-wider text-white">Student Performance Dashboard</h1>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-white/80" />
            <span className="text-xs text-white/80 font-medium">Academic Year</span>
            <select className="bg-[#122b7d] border border-white/20 text-xs rounded px-2.5 py-1 text-white focus:outline-none cursor-pointer">
              <option>2023-24</option>
              <option>2024-25</option>
            </select>
          </div>
          <button
            onClick={() => setUploadOpen(!uploadOpen)}
            className="flex items-center gap-2 px-3 py-1.5 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-lg transition-all active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" /> Submit Achievement
          </button>
        </div>
      </div>

      {/* Upload Achievement Drawer / Form */}
      {uploadOpen && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card p-6 rounded-2xl border border-border shadow-sm"
        >
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-bold text-slate-800">New Extracurricular / Academic Submission</h3>
            <button className="text-xs text-slate-400 hover:text-slate-700" onClick={() => setUploadOpen(false)}>
              Close
            </button>
          </div>
          {uploadMsg && (
            <div className="mb-4 p-3 bg-slate-50 border border-border rounded-xl text-xs font-semibold text-slate-700">
              {uploadMsg}
            </div>
          )}
          <form onSubmit={handleAchievementSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-border rounded-xl text-xs text-slate-800 focus:outline-none"
              >
                <option value="CERTIFICATION">Certification</option>
                <option value="PROJECT">Project</option>
                <option value="INTERNSHIP">Internship</option>
                <option value="RESEARCH_PAPER">Research Paper</option>
                <option value="SPORTS">Sports</option>
                <option value="CLUB">Club Activity</option>
                <option value="HACKATHON">Hackathon</option>
                <option value="WORKSHOP">Workshop</option>
                <option value="COMPETITION">Competition</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="AWS Architect Associate, etc."
                className="w-full px-3 py-2 bg-slate-50 border border-border rounded-xl text-xs text-slate-800 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500">Issuer / Organization</label>
              <input
                type="text"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                required
                placeholder="Amazon, Oracle, IEEE..."
                className="w-full px-3 py-2 bg-slate-50 border border-border rounded-xl text-xs text-slate-800 focus:outline-none"
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label className="text-[10px] font-bold text-slate-500">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Details about what you achieved..."
                className="w-full px-3 py-2 bg-slate-50 border border-border rounded-xl text-xs text-slate-800 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500">Date Achieved</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-border rounded-xl text-xs text-slate-800 focus:outline-none"
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label className="text-[10px] font-bold text-slate-500">Certificate File (PDF or Image)</label>
              <input
                type="file"
                onChange={(e) => setSelectedFile(e.target.files ? e.target.files[0] : null)}
                className="w-full text-xs text-slate-500 bg-slate-100 p-1 border border-border rounded-xl"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-xl"
              >
                {submitting ? 'Uploading...' : 'Submit to Faculty'}
              </button>
            </div>
          </form>
        </motion.div>
      )}

      {/* SECTION 1: Personal Academic & Extracurricular Profile */}
      <div className="border-l-4 border-l-primary pl-3 mb-2 mt-4">
        <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">My Academic & Profile Summary</h2>
        <p className="text-[10px] text-slate-500">Your personal grade averages, attendance compliance, and verification stats.</p>
      </div>

      {/* KPI Cards Grid - Personal Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Personal CGPA */}
        <div className="bg-[#0f172a] text-white p-4 rounded-xl border border-slate-800 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">My CGPA</span>
              <p className="text-2xl font-black text-white">{summary.cgpa || 'N/A'}</p>
            </div>
            <div className="bg-primary text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <GraduationCap className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="text-[9px] text-slate-400 mt-2">
            Status: <span className="text-emerald-400 font-semibold">{isEligible ? 'Placement Eligible' : 'Needs Review'}</span>
          </div>
        </div>

        {/* Personal Attendance */}
        <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-blue-755 uppercase tracking-wider block">My Attendance</span>
              <p className="text-2xl font-black text-slate-800">{summary.attendancePct !== undefined ? `${summary.attendancePct}%` : 'N/A'}</p>
            </div>
            <div className="bg-blue-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Users className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="text-[9px] text-slate-400 mt-2">
            Status: <span className={summary.attendancePct >= 75 ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"}>
              {summary.attendancePct >= 75 ? 'Compliance Safe' : 'Attendance Shortage'}
            </span>
          </div>
        </div>

        {/* Active Backlogs */}
        <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-rose-755 uppercase tracking-wider block">Active Backlogs</span>
              <p className="text-2xl font-black text-slate-800">{summary.activeBacklogs ?? 0}</p>
            </div>
            <div className="bg-rose-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="text-[9px] text-slate-400 mt-2">
            Status: <span className={(summary.activeBacklogs ?? 0) === 0 ? "text-emerald-600 font-semibold" : "text-rose-600 font-semibold"}>
              {(summary.activeBacklogs ?? 0) === 0 ? 'Clear History' : 'Action Required'}
            </span>
          </div>
        </div>

        {/* Total Achievements */}
        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-purple-755 uppercase tracking-wider block">Achievements Logged</span>
              <p className="text-2xl font-black text-slate-800">{summary.achievementsCount || 0}</p>
            </div>
            <div className="bg-purple-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Award className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="text-[9px] text-slate-400 mt-2">
            Verified: <span className="text-slate-600 font-bold">{summary.verifiedAchievementsCount || 0}</span>
          </div>
        </div>

        {/* Profile Completion */}
        <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-amber-755 uppercase tracking-wider block">Profile Completion</span>
              <p className="text-2xl font-black text-slate-800">{summary.profileCompletion || 0}%</p>
            </div>
            <div className="bg-amber-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2">
            <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: `${summary.profileCompletion || 0}%` }}></div>
          </div>
        </div>
      </div>

      {/* Personal Charts Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-6">
        {/* GPA Progression Line Chart */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <h3 className="text-xs font-bold text-slate-850 mb-4 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
            <TrendingUp className="h-4.5 w-4.5 text-primary" /> My SGPA Progression
          </h3>
          <div className="h-64 w-full">
            {data?.charts?.gpaProgression?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.charts.gpaProgression} margin={{ top: 5, right: 10, left: -25, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                  <XAxis dataKey="semester" stroke="#64748b" fontSize={10} tickFormatter={(v) => `Sem ${v}`} />
                  <YAxis domain={[0, 10]} stroke="#64748b" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                  <Line
                    type="monotone"
                    dataKey="sgpa"
                    name="SGPA"
                    stroke="#3b82f6"
                    strokeWidth={3}
                    dot={{ r: 5, fill: '#1d4ed8', strokeWidth: 2, stroke: '#ffffff' }}
                    activeDot={{ r: 7 }}
                    isAnimationActive={true}
                    animationDuration={2000}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-450 italic">No semester records uploaded.</div>
            )}
          </div>
        </div>

        {/* Subject wise attendance bar chart */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <h3 className="text-xs font-bold text-slate-850 mb-4 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
            <Calendar className="h-4.5 w-4.5 text-emerald-600" /> My Subject-Wise Attendance %
          </h3>
          <div className="h-64 w-full">
            {data?.charts?.subjectAttendance?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.subjectAttendance} margin={{ top: 5, right: 10, left: -25, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                  <XAxis dataKey="subjectCode" stroke="#64748b" fontSize={10} />
                  <YAxis domain={[0, 100]} stroke="#64748b" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                  <Bar
                    dataKey="attendancePct"
                    name="Attendance %"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={true}
                    animationDuration={2000}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-450 italic">No attendance data found.</div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 2: Institution-Wide Benchmarks & Distributions */}
      <div className="border-l-4 border-l-purple-500 pl-3 mb-2 mt-6">
        <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">Institution-Wide Analytics & Benchmarks</h2>
        <p className="text-[10px] text-slate-500">Compare your metrics against the institution-wide distributions, activities, and risk parameters.</p>
      </div>

      {/* KPI Cards Grid - Styled like Mockup */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-4">
        {/* 1. CGPA */}
        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-purple-750 uppercase tracking-wider block">CGPA (Average)</span>
              <p className="text-xl font-extrabold text-slate-800">{summary.cgpa || 8.45}</p>
            </div>
            <div className="bg-purple-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <GraduationCap className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Out of 10</span>
            <Sparkline color="#8b5cf6" id="cgpa" />
          </div>
        </div>

        {/* 2. Attendance */}
        <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-blue-750 uppercase tracking-wider block">ATTENDANCE (Avg)</span>
              <p className="text-xl font-extrabold text-slate-800">{summary.attendancePct || 92.3}%</p>
            </div>
            <div className="bg-blue-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Users className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Average Attendance</span>
            <Sparkline color="#3b82f6" id="attendance" />
          </div>
        </div>

        {/* 3. I Grade */}
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-emerald-750 uppercase tracking-wider block">I GRADE</span>
              <p className="text-xl font-extrabold text-slate-800">12</p>
            </div>
            <div className="bg-emerald-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Award className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Total I Grades</span>
            <Sparkline color="#10b981" id="igrade" />
          </div>
        </div>

        {/* 4. R Grade */}
        <div className="bg-white p-4 rounded-xl border border-orange-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-orange-750 uppercase tracking-wider block">R GRADE</span>
              <p className="text-xl font-extrabold text-slate-800">5</p>
            </div>
            <div className="bg-orange-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <FileText className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Total R Grades</span>
            <Sparkline color="#f97316" id="rgrade" />
          </div>
        </div>

        {/* 5. Extra-Curricular */}
        <div className="bg-white p-4 rounded-xl border border-pink-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-pink-750 uppercase tracking-wider block">EXTRA-CURRICULAR</span>
              <p className="text-xl font-extrabold text-slate-800">240</p>
            </div>
            <div className="bg-pink-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Star className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Participants</span>
            <Sparkline color="#ec4899" id="extra" />
          </div>
        </div>

        {/* 6. Co-Curricular */}
        <div className="bg-white p-4 rounded-xl border border-teal-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-teal-750 uppercase tracking-wider block">CO-CURRICULAR</span>
              <p className="text-xl font-extrabold text-slate-800">320</p>
            </div>
            <div className="bg-teal-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Activity className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Participants</span>
            <Sparkline color="#0d9488" id="co" />
          </div>
        </div>

        {/* 7. Sports Participants */}
        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-purple-750 uppercase tracking-wider block">SPORTS PARTICIPANTS</span>
              <p className="text-xl font-extrabold text-slate-800">180</p>
            </div>
            <div className="bg-purple-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Star className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Participants</span>
            <Sparkline color="#8b5cf6" id="sports" />
          </div>
        </div>

        {/* 8. Managerial */}
        <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-blue-750 uppercase tracking-wider block">MANAGERIAL</span>
              <p className="text-xl font-extrabold text-slate-800">95</p>
            </div>
            <div className="bg-blue-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Briefcase className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Participants</span>
            <Sparkline color="#3b82f6" id="managerial" />
          </div>
        </div>

        {/* 9. NSS / NCC */}
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-emerald-750 uppercase tracking-wider block">NSS / NCC</span>
              <p className="text-xl font-extrabold text-slate-800">120</p>
            </div>
            <div className="bg-emerald-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Shield className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Participants</span>
            <Sparkline color="#10b981" id="nss" />
          </div>
        </div>

        {/* 10. Star Coder */}
        <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-rose-750 uppercase tracking-wider block">STAR CODER</span>
              <p className="text-xl font-extrabold text-slate-800">48</p>
            </div>
            <div className="bg-rose-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Code className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Star Coders</span>
            <Sparkline color="#f43f5e" id="starcoder" />
          </div>
        </div>

        {/* 11. GRE / IELTS */}
        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-purple-750 uppercase tracking-wider block">GRE / IELTS</span>
              <p className="text-xl font-extrabold text-slate-800">35</p>
            </div>
            <div className="bg-purple-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Qualified Students</span>
            <Sparkline color="#8b5cf6" id="gre" />
          </div>
        </div>

        {/* 12. Certifications */}
        <div className="bg-white p-4 rounded-xl border border-orange-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-orange-750 uppercase tracking-wider block">CERTIFICATIONS</span>
              <p className="text-xl font-extrabold text-slate-800">320</p>
            </div>
            <div className="bg-orange-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <Award className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Total Certifications</span>
            <Sparkline color="#f97316" id="certs" />
          </div>
        </div>

        {/* 13. CRT Performance */}
        <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-blue-750 uppercase tracking-wider block">CRT PERFORMANCE (Avg)</span>
              <p className="text-xl font-extrabold text-slate-800">85%</p>
            </div>
            <div className="bg-blue-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <TrendingUp className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Average Score</span>
            <Sparkline color="#3b82f6" id="crt" />
          </div>
        </div>

        {/* 14. Projects */}
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-emerald-750 uppercase tracking-wider block">PROJECTS</span>
              <p className="text-xl font-extrabold text-slate-800">145</p>
            </div>
            <div className="bg-emerald-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
              <FolderClosed className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="space-y-1 mt-2">
            <span className="text-[9px] text-slate-400 block">Total Projects</span>
            <Sparkline color="#10b981" id="projects" />
          </div>
        </div>
      </div>

      {/* Main Charts Area */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* CGPA Distribution */}
        <div className="bg-white p-5 rounded-xl border border-purple-100 shadow-sm hover:shadow-md transition-shadow">
          <h3 className="text-xs font-bold text-[#8b5cf6] uppercase tracking-wider mb-4 text-center">CGPA Distribution</h3>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cgpaDistribution} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                <YAxis stroke="#64748b" fontSize={9} />
                <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                <Bar
                  dataKey="count"
                  fill="#8b5cf6"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={true}
                  animationDuration={2000}
                  animationEasing="ease-in-out"
                >
                  {cgpaDistribution.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#8b5cf6' : '#a78bfa'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Attendance Trend */}
        <div className="bg-white p-5 rounded-xl border border-blue-100 shadow-sm hover:shadow-md transition-shadow">
          <h3 className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-4 text-center">Attendance Trend</h3>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={attendanceTrend} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                <XAxis dataKey="sem" stroke="#64748b" fontSize={9} />
                <YAxis domain={[50, 100]} stroke="#64748b" fontSize={9} />
                <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                <Line
                  type="monotone"
                  dataKey="pct"
                  stroke="#3b82f6"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#1d4ed8', strokeWidth: 2, stroke: '#ffffff' }}
                  activeDot={{ r: 6 }}
                  isAnimationActive={true}
                  animationDuration={2000}
                  animationEasing="ease-in-out"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Employability Index Breakdown */}
        <div className="bg-white p-5 rounded-xl border border-emerald-100 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <h3 className="text-xs font-bold text-emerald-600 uppercase tracking-wider mb-2 text-center">Employability Index Breakdown</h3>
          <div className="flex items-center justify-between gap-2 h-40">
            <div className="w-[55%] h-full relative flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={employabilityBreakdown}
                    innerRadius={38}
                    outerRadius={52}
                    paddingAngle={4}
                    dataKey="value"
                    isAnimationActive={true}
                    animationDuration={2000}
                    animationEasing="ease-in-out"
                  >
                    {employabilityBreakdown.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute text-center">
                <span className="text-[15px] font-black text-slate-800">82%</span>
                <p className="text-[8px] text-slate-400 font-bold uppercase">Index</p>
              </div>
            </div>
            <div className="w-[45%] space-y-1.5 text-[9px]">
              {employabilityBreakdown.map((item, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                  <span className="text-slate-600 truncate font-semibold" title={item.name}>{item.name}</span>
                  <span className="font-extrabold text-slate-800 ml-auto">{item.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Placement Readiness Gauge */}
        <div className="bg-white p-5 rounded-xl border border-amber-100 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <h3 className="text-xs font-bold text-[#f59e0b] uppercase tracking-wider mb-2 text-center">Placement Readiness</h3>
          <div className="w-full h-40 relative flex flex-col items-center justify-center">
            <div className="w-full h-28 relative flex items-center justify-center overflow-hidden">
              <ResponsiveContainer width="100%" height="180%" className="absolute top-0">
                <PieChart>
                  <Pie
                    data={[
                      { value: 50, color: '#ef4444' }, // Red <50
                      { value: 20, color: '#f59e0b' }, // Yellow 50-70
                      { value: 15, color: '#10b981' }, // Good 70-85
                      { value: 15, color: '#047857' }  // Excel >85
                    ]}
                    startAngle={180}
                    endAngle={0}
                    innerRadius={46}
                    outerRadius={60}
                    paddingAngle={0}
                    dataKey="value"
                    cx="50%"
                    cy="85%"
                    isAnimationActive={true}
                    animationDuration={2000}
                    animationEasing="ease-in-out"
                  >
                    <Cell fill="#ef4444" />
                    <Cell fill="#f59e0b" />
                    <Cell fill="#10b981" />
                    <Cell fill="#047857" />
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              {/* Needle Overlay */}
              <div 
                className="absolute bottom-5 left-1/2 w-14 h-1.5 bg-slate-800 rounded-full origin-left transition-all duration-1000 shadow-sm"
                style={{ transform: 'translateX(0px) rotate(-32.4deg)' }} // Rotated for 82% score
              />
              <div className="absolute bottom-[14px] left-[calc(50%-8px)] w-4 h-4 bg-slate-900 rounded-full border-2 border-white shadow-md z-10" />
            </div>
            <div className="text-center -mt-2">
              <span className="text-[16px] font-black text-slate-800">82%</span>
              <p className="text-[8px] text-slate-500 font-bold uppercase tracking-wider">Placement Readiness</p>
            </div>
            <div className="flex justify-between w-full text-[8px] text-slate-500 font-semibold px-2 mt-2">
              <span className="text-red-500">🔴 &lt;50% Need Focus</span>
              <span className="text-amber-500">🟡 50-70% Average</span>
              <span className="text-emerald-600">🟢 &gt;85% Excellent</span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2 of Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Participation Overview */}
        <div className="bg-white p-5 rounded-xl border border-purple-100 shadow-sm hover:shadow-md transition-shadow">
          <h3 className="text-xs font-bold text-purple-600 uppercase tracking-wider mb-4 text-center">Participation Overview</h3>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={participationOverview} layout="vertical" margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                <XAxis type="number" stroke="#64748b" fontSize={9} />
                <YAxis dataKey="name" type="category" stroke="#64748b" fontSize={8} width={65} />
                <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                <Bar
                  dataKey="count"
                  fill="#8b5cf6"
                  radius={[0, 6, 6, 0]}
                  isAnimationActive={true}
                  animationDuration={2000}
                  animationEasing="ease-in-out"
                >
                  {participationOverview.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#a78bfa' : '#c084fc'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Activity Percentage */}
        <div className="bg-white p-5 rounded-xl border border-blue-100 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <h3 className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-2 text-center">Activity Percentage</h3>
          <div className="flex items-center justify-between gap-2 h-40">
            <div className="w-[50%] h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activityPercentage}
                    outerRadius={55}
                    dataKey="value"
                    isAnimationActive={true}
                    animationDuration={2000}
                    animationEasing="ease-in-out"
                  >
                    {activityPercentage.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-[50%] space-y-1.5 text-[9px]">
              {activityPercentage.map((item, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                  <span className="text-slate-600 truncate font-semibold">{item.name}</span>
                  <span className="font-extrabold text-slate-800 ml-auto">{item.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Academic Performance Mix */}
        <div className="bg-white p-5 rounded-xl border border-pink-100 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
          <h3 className="text-xs font-bold text-[#ec4899] uppercase tracking-wider mb-2 text-center">Academic Performance Mix</h3>
          <div className="flex items-center justify-between gap-2 h-40">
            <div className="w-[50%] h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={academicPerformanceMix}
                    outerRadius={55}
                    dataKey="value"
                    isAnimationActive={true}
                    animationDuration={2000}
                    animationEasing="ease-in-out"
                  >
                    {academicPerformanceMix.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-[50%] space-y-1.5 text-[9px]">
              {academicPerformanceMix.map((item, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                  <span className="text-slate-600 truncate font-semibold">{item.name}</span>
                  <span className="font-extrabold text-slate-800 ml-auto">{item.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CRT Performance Distribution */}
        <div className="bg-white p-5 rounded-xl border border-orange-100 shadow-sm hover:shadow-md transition-shadow">
          <h3 className="text-xs font-bold text-orange-500 uppercase tracking-wider mb-4 text-center">CRT Performance Distribution</h3>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={crtPerformanceDistribution} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                <XAxis dataKey="range" stroke="#64748b" fontSize={9} />
                <YAxis stroke="#64748b" fontSize={9} />
                <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                <Bar
                  dataKey="count"
                  fill="#f97316"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={true}
                  animationDuration={2000}
                  animationEasing="ease-in-out"
                >
                  {crtPerformanceDistribution.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#f97316' : '#fdba74'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Section - Risk Analysis Table & Overall Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Risk Analysis Table */}
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-100 shadow-sm">
          <div className="border-l-4 border-l-red-500 pl-3 mb-4">
            <h3 className="text-xs font-black text-red-500 uppercase tracking-wider">Risk Analysis - Students Requiring Attention</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                  <th className="py-2.5 px-3">PARAMETER</th>
                  <th className="py-2.5 px-3">CONDITION</th>
                  <th className="py-2.5 px-3">HIGH RISK (🔴)</th>
                  <th className="py-2.5 px-3">MODERATE RISK (🟡)</th>
                  <th className="py-2.5 px-3">GOOD (🟢)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2.5 px-3 font-semibold">Attendance</td>
                  <td className="py-2.5 px-3 font-medium text-slate-500">&lt; 75%</td>
                  <td className="py-2.5 px-3 text-red-600 font-bold">620 (12.3%)</td>
                  <td className="py-2.5 px-3 text-yellow-600 font-semibold">1,250 (24.8%)</td>
                  <td className="py-2.5 px-3 text-green-600 font-semibold">3,173 (62.9%)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold">CGPA</td>
                  <td className="py-2.5 px-3 font-medium text-slate-500">&lt; 6.5</td>
                  <td className="py-2.5 px-3 text-red-600 font-bold">450 (9.0%)</td>
                  <td className="py-2.5 px-3 text-yellow-600 font-semibold">980 (19.4%)</td>
                  <td className="py-2.5 px-3 text-green-600 font-semibold">3,613 (71.6%)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold font-semibold">I Grades</td>
                  <td className="py-2.5 px-3 font-medium text-slate-500">&gt; 2</td>
                  <td className="py-2.5 px-3 text-red-600 font-bold">310 (6.2%)</td>
                  <td className="py-2.5 px-3 text-yellow-600 font-semibold">770 (15.3%)</td>
                  <td className="py-2.5 px-3 text-green-600 font-semibold">3,963 (78.5%)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold font-semibold">R Grades</td>
                  <td className="py-2.5 px-3 font-medium text-slate-500">&gt; 1</td>
                  <td className="py-2.5 px-3 text-red-600 font-bold">280 (5.6%)</td>
                  <td className="py-2.5 px-3 text-yellow-600 font-semibold">690 (13.7%)</td>
                  <td className="py-2.5 px-3 text-green-600 font-semibold">4,073 (80.7%)</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-semibold font-semibold">CRT Performance</td>
                  <td className="py-2.5 px-3 font-medium text-slate-500">&lt; 50%</td>
                  <td className="py-2.5 px-3 text-red-600 font-bold">540 (10.7%)</td>
                  <td className="py-2.5 px-3 text-yellow-600 font-semibold">1,130 (22.4%)</td>
                  <td className="py-2.5 px-3 text-green-600 font-semibold">3,373 (66.9%)</td>
                </tr>
              </tbody>
            </table>
          </div>
          <span className="text-[10px] text-slate-400 block mt-4 italic">
            Note: All percentages are calculated based on total strength.
          </span>
        </div>

        {/* Overall Summary Row */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-4 text-center border-b border-slate-100 pb-2">Overall Summary</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                <Users className="h-5 w-5 text-blue-500" />
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase block">TOTAL STUDENTS</span>
                  <p className="text-sm font-extrabold text-slate-800">5,043</p>
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                <Target className="h-5 w-5 text-emerald-500" />
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase block">PLACEMENT READY</span>
                  <p className="text-sm font-extrabold text-slate-800">78%</p>
                  <span className="text-[8px] text-slate-400 font-semibold">3,937 Students</span>
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                <GraduationCap className="h-5 w-5 text-purple-500" />
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase block">HIGHER STUDIES</span>
                  <p className="text-sm font-extrabold text-slate-800">65%</p>
                  <span className="text-[8px] text-slate-400 font-semibold">3,275 Students</span>
                </div>
              </div>
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                <TrendingUp className="h-5 w-5 text-cyan-500" />
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase block">EMPLOYABILITY INDEX</span>
                  <p className="text-sm font-extrabold text-slate-800">82%</p>
                  <span className="text-[8px] text-green-500 font-bold">Excellent</span>
                </div>
              </div>
            </div>
          </div>
          <div className="text-right text-[10px] text-slate-400 mt-4 font-medium">
            Last Updated: 25 May 2024 10:30 AM
          </div>
        </div>
      </div>

      {/* Timeline & Progress Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-5">
          <h3 className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-3 uppercase tracking-wider">Submission Timeline</h3>
          <div className="relative border-l border-slate-150 ml-2 space-y-5 pt-2">
            {recentAchievements.length === 0 ? (
              <p className="text-xs text-slate-500 italic pl-6">No achievements logged. Upload a certificate to get started!</p>
            ) : (
              recentAchievements.map((ach: any) => (
                <div key={ach._id} className="relative pl-6">
                  {/* Timeline dot */}
                  <span className="absolute -left-2 top-1.5 h-4 w-4 bg-white border-2 border-primary rounded-full flex items-center justify-center">
                    <span className="h-1.5 w-1.5 bg-primary rounded-full"></span>
                  </span>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">{ach.title}</h4>
                      <p className="text-[10px] text-slate-500">{ach.issuer}</p>
                      <span className="text-[9px] text-slate-400">{new Date(ach.date).toLocaleDateString()}</span>
                      {ach.remarks && (
                        <p className="text-[10px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100 mt-1 italic">
                          Remarks: "{ach.remarks}"
                        </p>
                      )}
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-semibold ${getStatusClass(ach.status)}`}>
                      {getStatusIcon(ach.status)} {ach.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Profile/Placement Prep side panel */}
        <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-6">
          <h3 className="text-xs font-bold text-slate-800 border-b border-slate-100 pb-3 uppercase tracking-wider">Placement Preparation</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">Profile Completion</span>
              <span className="text-xs font-bold text-primary">{summary.profileCompletion}%</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-1.5">
              <div
                className="bg-primary h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${summary.profileCompletion}%` }}
              ></div>
            </div>

            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Resume Uploaded</span>
                {summary.profileCompletion >= 50 ? (
                  <span className="text-emerald-600 font-bold">Yes</span>
                ) : (
                  <span className="text-rose-600 font-bold">No</span>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Active Backlogs</span>
                <span className={`font-bold ${summary.activeBacklogs > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {summary.activeBacklogs}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Eligibility Status</span>
                {isEligible ? (
                  <span className="text-emerald-600 font-bold uppercase tracking-wider">ELIGIBLE</span>
                ) : (
                  <span className="text-rose-600 font-bold uppercase tracking-wider">INELIGIBLE</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudentDashboard;
