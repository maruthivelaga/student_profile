import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  ZAxis,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import {
  Filter,
  Users,
  Award,
  GraduationCap,
  AlertTriangle,
  Briefcase,
  Shield,
  BookOpen,
  Code,
  FolderClosed,
  Activity,
  Star,
  FileText,
  Target,
  TrendingUp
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

export const HODDashboard: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  // Filters
  const [department, setDepartment] = useState('Computer Science & Engineering');
  const [year, setYear] = useState('');

  const loadHODData = async () => {
    try {
      setLoading(true);
      let query = `?department=${encodeURIComponent(department)}`;
      if (year) query += `&year=${year}`;

      const res = await apiFetch(`/analytics/hod/dashboard${query}`);
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHODData();
  }, [department, year]);

  if (loading && !data) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  const summary = data?.summary || {};
  const charts = data?.charts || {};

  // Formulate data for Year Distribution Chart
  const yearDistData = Object.keys(charts.studentCountByYear || {}).map(y => ({
    name: `${y} Year`,
    students: charts.studentCountByYear[y],
  }));

  // Formulate data for Performance Level Chart
  const perfData = [
    { name: 'Poor (<5.0)', count: charts.studentsOverPerformance?.poor || 0 },
    { name: 'Average (5.0-7.0)', count: charts.studentsOverPerformance?.average || 0 },
    { name: 'Good (7.0-8.5)', count: charts.studentsOverPerformance?.good || 0 },
    { name: 'Excellent (>=8.5)', count: charts.studentsOverPerformance?.excellent || 0 },
  ];

  // Formulate data for CGPA vs Attendance correlation Scatter plot
  const correlationData = (charts.cgpaVsAttendance || []).map((item: any) => ({
    x: item.attendance,
    y: item.cgpa,
    z: 1,
    rollNumber: item.rollNumber,
    name: item.name
  }));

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

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#0b1a50] text-white p-4 rounded-xl flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-7 w-7 text-white" />
          <h1 className="text-base md:text-lg font-bold uppercase tracking-wider text-white">HOD Intelligence Panel</h1>
        </div>
        <p className="hidden md:block text-xs text-white/80 max-w-sm text-right">Department performance analytics, comparative metrics, and academic distribution.</p>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-wrap gap-4 items-center justify-between">
        <div className="flex items-center gap-2">
          <Filter className="h-4.5 w-4.5 text-primary" />
          <span className="text-xs font-bold text-slate-700">Filters</span>
        </div>

        <div className="flex flex-wrap gap-3">
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-border rounded-lg text-xs text-slate-800 cursor-pointer focus:outline-none"
          >
            <option value="Computer Science & Engineering">Computer Science & Eng</option>
            <option value="Electronics & Communication Engineering">Electronics & Comm Eng</option>
            <option value="Information Technology">Information Technology</option>
          </select>

          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-border rounded-lg text-xs text-slate-800 cursor-pointer focus:outline-none"
          >
            <option value="">All Academic Years</option>
            <option value="1">1st Year</option>
            <option value="2">2nd Year</option>
            <option value="3">3rd Year</option>
            <option value="4">4th Year</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex h-32 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
        </div>
      ) : (
        <>
          {/* KPI Cards Grid */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-blue-755 uppercase tracking-wider block">Dept Students</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.totalStudents || 0}</p>
              </div>
              <div className="bg-blue-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <Users className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-purple-755 uppercase tracking-wider block">Average CGPA</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.avgCGPA || '0.00'}</p>
              </div>
              <div className="bg-purple-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <GraduationCap className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-teal-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-teal-755 uppercase tracking-wider block">Average Attendance</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.avgAttendance || 0}%</p>
              </div>
              <div className="bg-teal-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <Users className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-amber-755 uppercase tracking-wider block">Achievements Logged</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.totalAchievements || 0}</p>
              </div>
              <div className="bg-amber-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <Award className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow col-span-2 md:col-span-1">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-rose-755 uppercase tracking-wider block">Active Backlogs</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.totalBacklogs || 0}</p>
              </div>
              <div className="bg-rose-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-4.5 w-4.5" />
              </div>
            </div>
          </div>

          {/* Charts Area */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Year Wise student count */}
            <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
              <h3 className="text-xs font-bold text-slate-850 mb-6 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
                <Users className="h-4.5 w-4.5 text-primary" /> Student Batch Distribution
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yearDistData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                    <Bar
                      dataKey="students"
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

            {/* Performance Level */}
            <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
              <h3 className="text-xs font-bold text-slate-850 mb-6 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
                <Award className="h-4.5 w-4.5 text-primary" /> Academic Grade Distribution
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={perfData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                    <Bar
                      dataKey="count"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={true}
                      animationDuration={2000}
                      animationEasing="ease-in-out"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Scatter Plot Correlation */}
          <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow mt-6">
            <h3 className="text-xs font-bold text-slate-850 mb-4 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
              <Award className="h-4.5 w-4.5 text-[#ec4899]" /> CGPA vs Attendance Correlation Analysis
            </h3>
            <p className="text-[11px] text-slate-500 mb-4">This scatter plot visualizes the correlation between student Attendance (X-axis) and CGPA (Y-axis). The ideal quadrant is top-right (high attendance, high grades).</p>
            <div className="h-72 w-full">
              {correlationData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                    <XAxis type="number" dataKey="x" name="Attendance" unit="%" stroke="#64748b" fontSize={11} domain={[50, 100]} />
                    <YAxis type="number" dataKey="y" name="CGPA" stroke="#64748b" fontSize={11} domain={[0, 10]} />
                    <ZAxis type="number" dataKey="z" range={[60, 60]} />
                    <Tooltip 
                      cursor={{ strokeDasharray: '3 3' }} 
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px', fontSize: '11px' }}
                      formatter={(value, name) => {
                        if (name === "CGPA") return [`${value}`, "CGPA"];
                        if (name === "Attendance") return [`${value}%`, "Attendance"];
                        return [value, name];
                      }}
                      labelFormatter={() => ''}
                    />
                    <Scatter 
                      name="Students" 
                      data={correlationData} 
                      fill="#ec4899"
                      isAnimationActive={true}
                      animationDuration={2000}
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-450 italic">No correlation data available for the selected filters.</div>
              )}
            </div>
          </div>

          {/* Institution-Wide Benchmarks & Distributions */}
          <div className="border-l-4 border-l-purple-500 pl-3 mb-2 mt-6">
            <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">Institution-Wide Analytics & Benchmarks</h2>
            <p className="text-[10px] text-slate-500">Compare metrics against the institution-wide distributions, activities, and risk parameters.</p>
          </div>

          {/* Row 1: Compact KPI Blocks */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {/* 1. CGPA */}
            <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-purple-755 uppercase tracking-wider block">CGPA (Average)</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.avgCGPA || 8.45}</p>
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
                  <span className="text-[9px] font-bold text-blue-755 uppercase tracking-wider block">ATTENDANCE (Avg)</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.avgAttendance || 92.3}%</p>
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
                  <span className="text-[9px] font-bold text-emerald-755 uppercase tracking-wider block">I GRADE</span>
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
                  <span className="text-[9px] font-bold text-orange-755 uppercase tracking-wider block">R GRADE</span>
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
                  <span className="text-[9px] font-bold text-pink-755 uppercase tracking-wider block">EXTRA-CURRICULAR</span>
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
          </div>

          {/* Row 2: Larger Centered Placement Readiness Gauge */}
          <div className="grid grid-cols-2 md:grid-cols-[1fr_1fr_1.8fr_1fr_1fr] gap-4 items-center mt-4">
            {/* 6. Co-Curricular */}
            <div className="bg-white p-4 rounded-xl border border-teal-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-teal-755 uppercase tracking-wider block">CO-CURRICULAR</span>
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

            {/* 8. Placement Readiness Meter - Centered, Highlighted and Expanded */}
            <div className="bg-white p-5 rounded-2xl border-2 border-amber-300 shadow-md flex flex-col justify-between min-h-[175px] col-span-2 md:col-span-1 hover:shadow-lg transition-shadow">
              <div className="flex flex-col items-center justify-between h-full py-1">
                <span className="text-[10px] font-black text-amber-700 uppercase tracking-wider block text-center mb-1">Placement Readiness</span>
                <div className="relative w-full h-20 flex items-center justify-center">
                  <svg viewBox="0 0 100 55" className="w-36 h-20">
                    {/* Semicircle gauge segments */}
                    <path d="M 10 50 A 40 40 0 0 1 21.72 21.72" fill="none" stroke="#ef4444" strokeWidth="8" strokeLinecap="round" />
                    <path d="M 21.72 21.72 A 40 40 0 0 1 50 10" fill="none" stroke="#f97316" strokeWidth="8" />
                    <path d="M 50 10 A 40 40 0 0 1 78.28 21.72" fill="none" stroke="#eab308" strokeWidth="8" />
                    <path d="M 78.28 21.72 A 40 40 0 0 1 90 50" fill="none" stroke="#10b981" strokeWidth="8" strokeLinecap="round" />
                    
                    {/* Needle */}
                    <g transform="translate(50, 50)">
                      <line x1="0" y1="0" x2="32" y2="0" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" transform="rotate(-32.4)" />
                      <circle cx="0" cy="0" r="5" fill="#0f172a" />
                    </g>
                  </svg>
                  <div className="absolute bottom-1 text-center">
                    <span className="text-base font-black text-slate-800">82%</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[7.5px] text-slate-500 font-bold px-1 mt-2 leading-tight">
                  <span className="text-red-500 truncate">🔴 &lt;50% Focus</span>
                  <span className="text-orange-500 truncate">🟠 50-70% Avg</span>
                  <span className="text-yellow-600 truncate">🟡 70-85% Good</span>
                  <span className="text-green-600 truncate">🟢 &gt;85% Excel</span>
                </div>
              </div>
            </div>

            {/* 9. Managerial */}
            <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-blue-755 uppercase tracking-wider block">MANAGERIAL</span>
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

            {/* 10. NSS / NCC */}
            <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-emerald-755 uppercase tracking-wider block">NSS / NCC</span>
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
          </div>

          {/* Row 3: Compact KPI Blocks */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 mt-4">
            {/* 11. Star Coder */}
            <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-rose-755 uppercase tracking-wider block">STAR CODER</span>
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

            {/* 12. GRE / IELTS */}
            <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-purple-755 uppercase tracking-wider block">GRE / IELTS</span>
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

            {/* 13. Certifications */}
            <div className="bg-white p-4 rounded-xl border border-orange-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-orange-755 uppercase tracking-wider block">CERTIFICATIONS</span>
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

            {/* 14. CRT Performance */}
            <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-blue-755 uppercase tracking-wider block">CRT PERFORMANCE (Avg)</span>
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

            {/* 15. Projects */}
            <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-sm flex flex-col justify-between min-h-[110px] hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-emerald-755 uppercase tracking-wider block">PROJECTS</span>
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 my-6">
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
          </div>

          {/* Row 2 of Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 my-6">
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
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 my-6">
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
        </>
      )}
    </div>
  );
};

export default HODDashboard;
