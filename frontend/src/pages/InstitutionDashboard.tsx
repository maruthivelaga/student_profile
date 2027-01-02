import { loadPdf, loadXlsx } from '../utils/exportLibs';
import React, { useState, useEffect, useMemo } from 'react';
import PageSkeleton from '../components/PageSkeleton';
import {
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Line,
  ComposedChart,
  ReferenceLine,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import {
  Building2,
  Eye,
  GraduationCap,
  PlusCircle,
  Users,
  User,
  Award,
  TrendingUp,
  Briefcase,
  Shield,
  BookOpen,
  FolderClosed,
  Activity,
  Star,
  Target,
  Search,
  Download,
  ArrowUpDown,
  AlertTriangle,
  X, 
  ExternalLink,
  FileText, 
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiFetch, getCachedData, triggerFilterLoading } from '../utils/api';
import '../admin-theme.css';
import InstitutionExecutiveKpiSummary from '../components/InstitutionExecutiveKpiSummary';
import { SemesterAspectsProgression } from '../components/SemesterAspectsProgression';
import { QuickInsights, QuickInsightsRadial } from '../components/QuickInsights';

// Helper to get standard department abbreviation
const getDeptShortName = (name: string) => {
  if (!name) return '';
  const lower = name.toLowerCase().trim();
  if (lower.includes('computer science') || lower.includes('cse') || lower.includes('cs&e')) return 'CSE';
  if (lower.includes('information tech') || lower.includes('inf. tech') || lower.includes('it')) return 'IT';
  if (lower.includes('electronics & comm') || lower.includes('electronics and comm') || lower.includes('ece')) return 'ECE';
  if (lower.includes('electrical & electro') || lower.includes('electrical and electro') || lower.includes('eee')) return 'EEE';
  if (lower.includes('mechanical') || lower.includes('mech')) return 'MECH';
  if (lower.includes('civil')) return 'CIVIL';
  if (lower.includes('artificial intelligence') || lower.includes('ai & ml') || lower.includes('aiml')) return 'AIML';
  if (lower.includes('data science') || lower.includes('aids')) return 'AIDS';
  return name.length > 15 ? name.split(' ').map((w: string) => w[0]).join('').replace(/&/g, '') : name;
};

// ─── Trading-style custom tooltip (Dark theme) ────────────────────────────────
const TradingTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div style={{
      background: 'rgba(10,15,30,0.96)',
      border: '1px solid rgba(79,70,229,0.4)',
      borderRadius: 10,
      padding: '10px 14px',
      fontSize: 11,
      color: '#e2e8f0',
      boxShadow: '0 8px 32px rgba(0,0,0,0.7)',
      backdropFilter: 'blur(10px)',
      minWidth: 160
    }}>
      <div style={{ fontWeight: 800, color: '#fbbf24', marginBottom: 6, fontSize: 10, textTransform: 'uppercase', letterSpacing: 1 }}>{label} Performance Details</div>
      {payload.map((p: any, i: number) => {
        let suffix = '';
        let val = p.value;
        if (p.name.includes('%') || p.name.includes('Attendance') || p.name.includes('Excellent') || p.name.includes('Moderate') || p.name.includes('Struggling')) {
          suffix = '%';
          val = typeof p.value === 'number' ? p.value.toFixed(1) : p.value;
        } else if (p.name.includes('CGPA')) {
          suffix = ' / 10';
          val = typeof p.value === 'number' ? p.value.toFixed(2) : p.value;
        } else if (p.name.includes('Score')) {
          suffix = ' pts';
          val = typeof p.value === 'number' ? p.value.toFixed(1) : p.value;
        } else if (p.name.includes('Backlog')) {
          suffix = ' courses';
          val = typeof p.value === 'number' ? Math.round(p.value) : p.value;
        } else {
          val = typeof p.value === 'number' ? p.value.toFixed(2) : p.value;
        }
        return (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 2 }}>
            <span style={{ color: p.color || '#94a3b8', fontWeight: 600 }}>{p.name}</span>
            <span style={{ fontWeight: 800, color: '#f1f5f9' }}>{val}{suffix}</span>
          </div>
        );
      })}
    </div>
  );
};

// ─── Master All-in-One Student Trend Chart ──────────────────────────────────────
const MasterStudentTrendChart: React.FC<{ data: any[] }> = React.memo(({ data }) => {
  const [toggles, setToggles] = useState({
    avgCgpa: true,
    avgAttendance: true,
    avgProfileScore: true,
    backlogs: true,
    excellent: true,
    moderate: true,
    poor: true,
  });

  const toggleMetric = (key: keyof typeof toggles) => {
    setToggles(prev => ({ ...prev, [key]: !prev[key] }));
  };

  if (!data || data.length === 0) {
    return (
      <div className="h-64 w-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
        <GraduationCap className="h-10 w-10 text-indigo-600/60 mb-2" />
        <div className="text-sm font-bold text-slate-200">No Completed Semester Data</div>
        <p className="text-xs text-slate-400 mt-1">1st Year students have not completed any academic semester examinations yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Interactive Metric Selection Filters */}
      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-800">
        <span className="text-[10px] font-extrabold text-black uppercase tracking-wider mr-1">Toggle Series:</span>
        {[
          { key: 'avgCgpa', label: 'Avg CGPA (0-10)', color: 'bg-indigo-100 text-black border-indigo-500 font-extrabold' },
          { key: 'avgAttendance', label: 'Attendance %', color: 'bg-cyan-100 text-black border-cyan-500 font-extrabold' },
          { key: 'avgProfileScore', label: 'Profile Score (0-100)', color: 'bg-purple-100 text-black border-purple-500 font-extrabold' },
          { key: 'backlogs', label: 'Active Backlogs', color: 'bg-orange-100 text-black border-orange-500 font-extrabold' },
          { key: 'excellent', label: 'Excellent (≥8.5)%', color: 'bg-emerald-100 text-black border-emerald-500 font-extrabold' },
          { key: 'moderate', label: 'Moderate (5-8.49)%', color: 'bg-blue-100 text-black border-blue-500 font-extrabold' },
          { key: 'poor', label: 'Struggling (<5)%', color: 'bg-rose-100 text-black border-rose-500 font-extrabold' },
        ].map(item => {
          const active = toggles[item.key as keyof typeof toggles];
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => toggleMetric(item.key as any)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-all cursor-pointer ${
                active ? item.color + ' shadow-sm' : 'bg-slate-900/60 text-slate-400 border-slate-800 opacity-60 hover:opacity-100'
              }`}
            >
              {active ? '✓ ' : '+ '}{item.label}
            </button>
          );
        })}
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="masterCgpaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.4} />
                <stop offset="80%" stopColor="#6366f1" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="masterAttGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.3} />
                <stop offset="80%" stopColor="#06b6d4" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="masterExcGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                <stop offset="80%" stopColor="#10b981" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="label" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
            
            {/* Left Y-Axis for CGPA (0 to 10) */}
            <YAxis yAxisId="cgpa" domain={[0, 10]} stroke="#818cf8" fontSize={10} tickLine={false} axisLine={false} unit=" CGPA" />
            
            {/* Right Y-Axis for Percentages (0 to 100%) */}
            <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} unit="%" />
            
            <Tooltip content={<TradingTooltip />} />

            {toggles.excellent && (
              <Area yAxisId="pct" type="monotone" dataKey="excellent" name="Excellent (≥8.5)%" stroke="#10b981" strokeWidth={2} fill="url(#masterExcGrad)" dot={false} activeDot={{ r: 4 }} />
            )}
            {toggles.moderate && (
              <Area yAxisId="pct" type="monotone" dataKey="moderate" name="Moderate (5.0-8.49)%" stroke="#3b82f6" strokeWidth={1.5} fillOpacity={0.05} fill="#3b82f6" dot={false} />
            )}
            {toggles.poor && (
              <Line yAxisId="pct" type="monotone" dataKey="poor" name="Struggling (<5)%" stroke="#f87171" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
            )}

            {toggles.avgAttendance && (
              <Area yAxisId="pct" type="monotone" dataKey="avgAttendance" name="Avg Attendance %" stroke="#06b6d4" strokeWidth={2.5} fill="url(#masterAttGrad)" dot={{ r: 3, fill: '#06b6d4' }} activeDot={{ r: 5 }} />
            )}
            {toggles.avgProfileScore && (
              <Line yAxisId="pct" type="monotone" dataKey="avgProfileScore" name="Avg Profile Score" stroke="#a78bfa" strokeWidth={2.5} dot={{ r: 3, fill: '#a78bfa' }} activeDot={{ r: 5 }} />
            )}
            {toggles.backlogs && (
              <Line yAxisId="pct" type="monotone" dataKey="backlogs" name="Active Backlogs" stroke="#f97316" strokeWidth={2.5} strokeDasharray="3 3" dot={{ r: 3, fill: '#f97316' }} activeDot={{ r: 5 }} />
            )}

            {toggles.avgCgpa && (
              <Area yAxisId="cgpa" type="monotone" dataKey="avgCgpa" name="Avg CGPA (0-10)" stroke="#6366f1" strokeWidth={3.5} fill="url(#masterCgpaGrad)" dot={{ r: 4, fill: '#6366f1' }} activeDot={{ r: 6, fill: '#a5b4fc' }} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
});

// ─── CGPA Trend Area Chart (trading-style) ──────────────────────────────────
const CGPATradingChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
      <defs>
        <linearGradient id="instCgpaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366f1" stopOpacity={0.5} />
          <stop offset="80%" stopColor="#6366f1" stopOpacity={0.02} />
        </linearGradient>
        <linearGradient id="instCgpaGrad2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" stopOpacity={0.4} />
          <stop offset="80%" stopColor="#10b981" stopOpacity={0.02} />
        </linearGradient>
        <linearGradient id="instCgpaGrad3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.2} />
          <stop offset="80%" stopColor="#3b82f6" stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
      <XAxis dataKey="label" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
      {/* Left Axis for CGPA (4 to 10) */}
      <YAxis yAxisId="cgpa" domain={[4, 10]} stroke="#818cf8" fontSize={10} tickLine={false} axisLine={false} unit=" CGPA" />
      {/* Right Axis for Percentages (0 to 100%) */}
      <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} unit="%" />
      <Tooltip content={<TradingTooltip />} />
      <ReferenceLine yAxisId="cgpa" y={7} stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={1.5} />
      
      <Area yAxisId="pct" type="monotone" dataKey="excellent" name="Excellent (≥8.5)%" stroke="#10b981" strokeWidth={2} fill="url(#instCgpaGrad2)" dot={false} activeDot={{ r: 4, fill: '#10b981' }} />
      <Area yAxisId="pct" type="monotone" dataKey="moderate" name="Moderate (5.0-8.49)%" stroke="#3b82f6" strokeWidth={1.5} fill="url(#instCgpaGrad3)" dot={false} />
      <Line yAxisId="pct" type="monotone" dataKey="poor" name="Struggling (<5)%" stroke="#f87171" strokeWidth={1.5} strokeDasharray="5 3" dot={false} />
      <Area yAxisId="cgpa" type="monotone" dataKey="avgCgpa" name="Avg CGPA" stroke="#6366f1" strokeWidth={3} fill="url(#instCgpaGrad)" dot={{ r: 3.5, fill: '#6366f1', strokeWidth: 0 }} activeDot={{ r: 6, fill: '#a5b4fc' }} />
    </ComposedChart>
  </ResponsiveContainer>
));

// ─── Attendance Trading Chart ────────────────────────────────────────────────
const AttendanceTradingChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
      <defs>
        <linearGradient id="instAttGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.5} />
          <stop offset="85%" stopColor="#06b6d4" stopOpacity={0.03} />
        </linearGradient>
        <linearGradient id="instAttBelowGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f87171" stopOpacity={0.3} />
          <stop offset="85%" stopColor="#f87171" stopOpacity={0.03} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
      <XAxis dataKey="sem" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
      <YAxis domain={[50, 100]} stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
      <Tooltip content={<TradingTooltip />} />
      <ReferenceLine y={75} stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={1.5} />
      <Area type="monotone" dataKey="avgAttendance" name="Avg Attendance %" stroke="#06b6d4" strokeWidth={2.5} fill="url(#instAttGrad)" dot={{ r: 3, fill: '#06b6d4', strokeWidth: 0 }} activeDot={{ r: 5 }} />
      <Area type="monotone" dataKey="below75Pct" name="Below 75% Students" stroke="#f87171" strokeWidth={1.5} fill="url(#instAttBelowGrad)" dot={false} />
    </ComposedChart>
  </ResponsiveContainer>
));

// ─── Backlog Trend Chart ──────────────────────────────────────────────────────
const BacklogTrendChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
      <XAxis dataKey="label" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
      <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
      <Tooltip content={<TradingTooltip />} />
      <Bar dataKey="totalBacklogs" name="Active Backlogs" fill="#f97316" radius={[4, 4, 0, 0]} maxBarSize={32} />
      <Line type="monotone" dataKey="totalBacklogs" name="Active Backlog Trend" stroke="#fb923c" strokeWidth={2.5} dot={{ r: 3, fill: '#fb923c' }} activeDot={{ r: 5 }} />
    </ComposedChart>
  </ResponsiveContainer>
));

// ─── Year-over-Year Multi-metric Performance ──────────────────────────────────
const YearOverYearChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
      <defs>
        <linearGradient id="instProfileGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.45} />
          <stop offset="85%" stopColor="#a78bfa" stopOpacity={0.02} />
        </linearGradient>
        <linearGradient id="instCrtGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fb923c" stopOpacity={0.4} />
          <stop offset="85%" stopColor="#fb923c" stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
      <XAxis dataKey="year" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
      <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
      <Tooltip content={<TradingTooltip />} />
      <Area type="monotone" dataKey="avgProfileScore" name="Profile Score" stroke="#a78bfa" strokeWidth={2.5} fill="url(#instProfileGrad)" dot={{ r: 3, fill: '#a78bfa', strokeWidth: 0 }} activeDot={{ r: 5 }} />
      <Area type="monotone" dataKey="crtAvg" name="CRT Avg %" stroke="#fb923c" strokeWidth={2} fill="url(#instCrtGrad)" dot={{ r: 3, fill: '#fb923c', strokeWidth: 0 }} activeDot={{ r: 5 }} />
    </ComposedChart>
  </ResponsiveContainer>
));

// ─── Trend Delta Badge ────────────────────────────────────────────────────────
const TrendBadge: React.FC<{ value: number; unit?: string }> = ({ value, unit = '' }) => {
  if (value > 0) return (
    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
      <ArrowUpRight className="h-2.5 w-2.5" /> +{value}{unit}
    </span>
  );
  if (value < 0) return (
    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-rose-800 bg-rose-100 px-2 py-0.5 rounded-full border border-rose-300">
      <ArrowDownRight className="h-2.5 w-2.5" /> {value}{unit}
    </span>
  );
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded-full border border-slate-300">
      <Minus className="h-2.5 w-2.5" /> 0{unit}
    </span>
  );
};

// ─── Inline Trading Sparkline (computed from real data points) ────────────────
const TradingSparkline: React.FC<{ points: number[]; color: string; id: string; fill?: boolean }> = ({ points, color, id, fill = false }) => {
  const pts = points && points.length > 0 ? points : [10, 10];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const h = 28;
  const w = 100;
  const step = w / Math.max(pts.length - 1, 1);
  const coords = pts.map((p, i) => `${i * step},${h - ((p - min) / range) * (h - 4) - 2}`);
  const d = `M${coords.join(' L')}`;
  const filled = `${d} L${(pts.length - 1) * step},${h} L0,${h} Z`;
  const cx = (pts.length - 1) * step;
  const cy = h - ((pts[pts.length - 1] - min) / range) * (h - 4) - 2;
  const chart = (
    <svg className={fill ? 'absolute inset-0 h-full w-full' : 'w-full mt-1'} style={fill ? undefined : { height: h }} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={`spkGrad-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.4} />
          <stop offset="100%" stopColor={color} stopOpacity={0.0} />
        </linearGradient>
      </defs>
      <path d={filled} fill={`url(#spkGrad-${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect={fill ? 'non-scaling-stroke' : undefined} />
      <circle cx={cx} cy={cy} r="3" fill={color} />
    </svg>
  );
  // In fill mode the chart takes up whatever height its card has left over
  return fill ? <div className="relative mt-2 min-h-7 flex-1">{chart}</div> : chart;
};

interface CreateUserFormProps {
  onSubmit: (userData: any) => Promise<void>;
  loading: boolean;
  message: string;
}

// The last overview for each filter, kept for this signed-in session.
const lastOverviews = new Map<string, any>();
const overviewKey = (query: string) => `${localStorage.getItem('accessToken')}|${query}`;

const CreateUserForm: React.FC<CreateUserFormProps> = React.memo(({ onSubmit, loading, message }) => {
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: 'password123',
    role: 'FACULTY',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(newUser).then(() => {
      setNewUser({ name: '', email: '', password: 'password123', role: 'FACULTY' });
    });
  };

  return (
    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-6 md:p-8 rounded-2xl max-w-lg mx-auto border border-slate-200 shadow-sm space-y-5 text-slate-800">
      <h3 className="text-sm font-serif font-bold text-slate-800 border-b border-slate-200 pb-3">Provision Institutional Staff</h3>

      {message && <div className="p-3 bg-amber-50 border border-amber-200 text-xs text-amber-800 rounded-xl font-semibold">{message}</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600">Name</label>
          <input
            type="text"
            value={newUser.name}
            onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
            required
            placeholder="Dr. Rajesh Kumar"
            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600">Email</label>
          <input
            type="email"
            value={newUser.email}
            onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
            required
            placeholder="rajesh.faculty@institution.edu"
            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600">Role</label>
          <select
            value={newUser.role}
            onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 cursor-pointer focus:outline-none focus:border-indigo-500"
          >
            <option value="FACULTY" className="bg-white">Faculty</option>
            <option value="HOD" className="bg-white">HOD</option>
            <option value="PLACEMENT_OFFICER" className="bg-white">Placement Officer</option>
            <option value="DEO" className="bg-white">Data Entry Officer</option>
            <option value="ADMIN" className="bg-white">Admin</option>
          </select>
        </div>
        <span className="text-[10px] text-slate-500 block italic">Temporary password will default to: password123</span>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl transition-all shadow-[0_0_10px_rgba(79,70,229,0.15)]"
        >
          {loading ? 'Provisioning...' : 'Provision Staff Account'}
        </button>
      </form>
    </motion.div>
  );
});

export const InstitutionDashboard: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const showMenu = location.hash === '#menu';
  const [filterYear, setFilterYear] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [allBranches, setAllBranches] = useState<string[]>([]);

  // Table sorting & search states
  const [searchText, setSearchText] = useState('');
  const [sortField, setSortField] = useState('rollNumber');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const cachedInstData = useMemo(() => getCachedData('/analytics/institution/dashboard?') || lastOverviews.get(overviewKey('/analytics/institution/dashboard?')), []);

  const [loading, setLoading] = useState(!cachedInstData);
  const [data, setData] = useState<any>(cachedInstData || null);

  useEffect(() => {
    if (data?.departmentsComparison?.length) {
      const depts = data.departmentsComparison.map((d: any) => d.department).filter(Boolean);
      setAllBranches(prev => Array.from(new Set([...prev, ...depts])));
    }
  }, [data]);

  // Student detail modal state
  const [activeStudent, setActiveStudent] = useState<any | null>(null);
  const [docPreview, setDocPreview] = useState<{ url: string; title: string } | null>(null);

  // Admin user creation state
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [createUserMsg, setCreateUserMsg] = useState('');
  const [createUserLoading, setCreateUserLoading] = useState(false);

  // Power BI Drilldown states
  const [pbMetric, setPbMetric] = useState<string | null>(null);
  const [pbPath, setPbPath] = useState<string[]>([]); // [range, department, year]
  const [pbData, setPbData] = useState<any[]>([]);
  const [pbLevel, setPbLevel] = useState<string>('distribution');
  const [pbLoading, setPbLoading] = useState(false);
  const [compareMetric, setCompareMetric] = useState<string>('CGPA');
  const [selectedCertMap, setSelectedCertMap] = useState<Record<string, number>>({});

  const getFileUrl = (item: any): string => {
    if (!item) return '';
    if (item.certificateFile) return item.certificateFile;
    if (item.proofDocument) return item.proofDocument;
    if (item.certificateUrl) return item.certificateUrl;
    if (item.fileUrl) return item.fileUrl;
    if (item.appointmentLetter) return item.appointmentLetter;
    if (item.reportUrl) return item.reportUrl;
    if (Array.isArray(item.supportingDocuments) && item.supportingDocuments.length > 0) return item.supportingDocuments[0];
    if (item.demoUrl) return item.demoUrl;
    if (item.repositoryUrl) return item.repositoryUrl;
    return '';
  };

  const isEventOrCertMetric = (metric: string | null) => {
    if (!metric) return false;
    return ['certifications', 'projects', 'extracurricular', 'cocurricular', 'sports', 'managerial', 'nss', 'higherStudies', 'coding'].includes(metric);
  };

  const getStudentSubmissionsForMetric = (stud: any, metric: string | null) => {
    if (!stud || !metric) return [];
    if (metric === 'certifications') {
      return [...(stud.certifications || []), ...(stud.achievements?.filter((a: any) => a.type === 'CERTIFICATION') || [])];
    }
    if (metric === 'projects') {
      return [...(stud.projects || []), ...(stud.achievements?.filter((a: any) => a.type === 'PROJECT') || [])];
    }
    if (metric === 'extracurricular') {
      return [...(stud.extraCurriculars || []), ...(stud.achievements?.filter((a: any) => String(a.type || '').toUpperCase().includes('EXTRA')) || [])];
    }
    if (metric === 'cocurricular') {
      return [...(stud.coCurriculars || []), ...(stud.achievements?.filter((a: any) => String(a.type || '').toUpperCase().includes('CO_')) || [])];
    }
    if (metric === 'sports') {
      return [...(stud.sportsActivities || []), ...(stud.achievements?.filter((a: any) => String(a.type || '').toUpperCase().includes('SPORT')) || [])];
    }
    if (metric === 'managerial') {
      return [...(stud.leadershipActivities || []), ...(stud.achievements?.filter((a: any) => String(a.type || '').toUpperCase().includes('LEADER')) || [])];
    }
    if (metric === 'nss') {
      return (stud.extraCurriculars || []).filter((c: any) => String(c.activityName || c.description || '').match(/nss|ncc/i));
    }
    if (metric === 'higherStudies') {
      return (stud.certifications || []).filter((c: any) => String(c.title || c.issuer || '').match(/gre|ielts|toefl|gate/i));
    }
    return [
      ...(stud.certifications || []),
      ...(stud.projects || []),
      ...(stud.extraCurriculars || []),
      ...(stud.coCurriculars || []),
      ...(stud.sportsActivities || []),
      ...(stud.leadershipActivities || []),
      ...(stud.achievements || []),
    ];
  };

  const getDocumentLabel = (metric: string | null) => {
    if (metric === 'projects') return 'Project';
    if (metric === 'internships') return 'Internship Report';
    if (metric === 'certifications') return 'Certificate';
    if (['extracurricular', 'cocurricular', 'sports', 'managerial', 'nss'].includes(metric || '')) return 'Activity Proof';
    return 'Document';
  };

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchText, pbMetric, pbPath, sortField, sortOrder]);

  const fetchPbDrilldown = async (metric: string, path: string[]) => {
    setPbLoading(true);
    try {
      const pathRange = path.length > 0 ? path[0] : '';
      let query = `/analytics/institution/drilldown?metric=${metric}`;
      
      if (pathRange) {
        query += `&range=${encodeURIComponent(pathRange)}&directStudents=true`;
      }

      const pathYear = path.length > 2 ? path[2] : filterYear;
      if (pathYear) query += `&year=${pathYear}`;
      if (filterDept) query += `&department=${encodeURIComponent(filterDept)}`;
      
      const res = await apiFetch(query);
      setPbData(res.data || []);
      setPbLevel(res.level || (pathRange ? 'student' : 'distribution'));
    } catch (err) {
      console.error('Error fetching PB drilldown:', err);
    } finally {
      setPbLoading(false);
    }
  };

  // Fetch student list directly from a distribution row (bypasses dept/year levels)
  const fetchDirectStudentList = async (rangeValue: string) => {
    if (!pbMetric) return;
    setPbPath([rangeValue]);
  };

  useEffect(() => {
    if (pbMetric) {
      fetchPbDrilldown(pbMetric, pbPath);
    } else {
      setPbData([]);
      setPbLevel('distribution');
    }
  }, [pbMetric, pbPath, filterYear, filterDept]);

  const handleBreadcrumbClick = (index: number) => {
    if (index === -1) {
      setPbPath([]);
    } else {
      setPbPath(pbPath.slice(0, index + 1));
    }
  };

  const handleItemClick = (itemValue: string) => {
    setPbPath([...pbPath, itemValue]);
  };

  const handleExitDrilldown = () => {
    setPbMetric(null);
    setPbPath([]);
    setSearchText('');
  };

  const getMetricLabel = (metric: string) => {
    switch (metric) {
      case 'placementReady': return 'Placement Readiness';
      case 'cgpa': return 'Academic CGPA';
      case 'attendance': return 'Attendance Analysis';
      case 'backlogs': return 'Backlog Analysis';
      case 'certifications': return 'Certifications';
      case 'internships': return 'Internship Analytics';
      case 'projects': return 'Project Analytics';
      case 'coding': return 'Coding Challenges';
      case 'placementDashboard': return 'Placement Performance';
      case 'risk': return 'Risk Analysis';
      case 'higherStudies': return 'Higher Studies Readiness';
      case 'extracurricular': return 'Extra-Curricular Activities';
      case 'cocurricular': return 'Co-Curricular Activities';
      case 'sports': return 'Sports Participants';
      case 'managerial': return 'Managerial & Leadership';
      case 'nss': return 'NSS / NCC Services';
      case 'crt': return 'CRT Performance';
      default: return metric;
    }
  };

  const fetchInstData = async (isInitial = false) => {
    try {
      let query = '/analytics/institution/dashboard?';
      const params = new URLSearchParams();
      if (filterYear) params.append('year', filterYear);
      if (filterDept) params.append('department', filterDept);
      query += params.toString();

      if (isInitial) {
        setLoading(true);
      }
      const res = await apiFetch(query);
      lastOverviews.set(overviewKey(query), res);
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    triggerFilterLoading();
    const query = `/analytics/institution/dashboard?${new URLSearchParams({...(filterYear ? {year: filterYear} : {}), ...(filterDept ? {department: filterDept} : {})}).toString()}`;
    const cached = getCachedData(query) || lastOverviews.get(overviewKey(query));
    if (cached) {
      setData(cached);
      setLoading(false);
      fetchInstData(false); // refresh in background
    } else {
      fetchInstData(true);
    }
    const interval = setInterval(() => fetchInstData(false), 60000);
    return () => clearInterval(interval);
  }, [filterYear, filterDept]);


  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const renderSortHeader = (field: string, label: string) => {
    const isSorted = sortField === field;
    return (
      <button 
        onClick={() => handleSort(field)}
        className="flex items-center gap-1 hover:text-primary transition-colors focus:outline-none font-bold"
      >
        <span>{label}</span>
        <ArrowUpDown className={`h-3 w-3 ${isSorted ? 'text-primary' : 'text-slate-450'}`} />
      </button>
    );
  };

  const getFilteredAndSortedData = () => {
    let result = [...pbData];

    if (pbMetric === 'attendance') {
      const lower = searchText.trim().toLowerCase();
      const belowMatch = lower.match(/(?:below|<)\s*(\d+(?:\.\d+)?)/i);
      const numericBelowMatch = lower.match(/^(\d+(?:\.\d+)?)$/);
      const rangeMatch = lower.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);

      if (belowMatch) {
        const maxVal = parseFloat(belowMatch[1]);
        result = result.filter(stud => (stud.attendancePct || 0) < maxVal);
      } else if (rangeMatch) {
        const minVal = parseFloat(rangeMatch[1]);
        const maxVal = parseFloat(rangeMatch[2]);
        result = result.filter(stud => (stud.attendancePct || 0) >= minVal && (stud.attendancePct || 0) <= maxVal);
      } else if (numericBelowMatch && !lower.includes('roll')) {
        const maxVal = parseFloat(numericBelowMatch[1]);
        if (maxVal <= 100) {
          result = result.filter(stud => (stud.attendancePct || 0) < maxVal);
        } else if (searchText) {
          result = result.filter(stud => 
            stud.rollNumber?.toLowerCase().includes(lower) ||
            stud.name?.toLowerCase().includes(lower) ||
            stud.email?.toLowerCase().includes(lower)
          );
        }
      } else if (searchText) {
        result = result.filter(stud => 
          stud.rollNumber?.toLowerCase().includes(lower) ||
          stud.name?.toLowerCase().includes(lower) ||
          stud.email?.toLowerCase().includes(lower)
        );
      }
    } else if (searchText) {
      const lower = searchText.toLowerCase();
      result = result.filter(stud => 
        stud.rollNumber?.toLowerCase().includes(lower) ||
        stud.name?.toLowerCase().includes(lower) ||
        stud.email?.toLowerCase().includes(lower)
      );
    }

    result.sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'cgpa') {
        aVal = a.cgpa || 0;
        bVal = b.cgpa || 0;
      } else if (sortField === 'attendancePct') {
        aVal = a.attendancePct || 0;
        bVal = b.attendancePct || 0;
      } else if (sortField === 'overallScore') {
        aVal = a.overallScore || 0;
        bVal = b.overallScore || 0;
      } else if (sortField === 'crtAvgPerformance') {
        aVal = a.crtAvgPerformance || 0;
        bVal = b.crtAvgPerformance || 0;
      } else if (sortField === 'crtAvgAttendance') {
        aVal = a.crtAvgAttendance || 0;
        bVal = b.crtAvgAttendance || 0;
      }

      if (aVal === undefined || aVal === null) return 1;
      if (bVal === undefined || bVal === null) return -1;

      if (typeof aVal === 'string') {
        return sortOrder === 'asc' 
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      } else {
        return sortOrder === 'asc' 
          ? (aVal > bVal ? 1 : -1)
          : (bVal > aVal ? 1 : -1);
      }
    });

    return result;
  };

  const sortedStudents = getFilteredAndSortedData();
  const totalPages = Math.ceil(sortedStudents.length / pageSize) || 1;

  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedStudents.slice(start, start + pageSize);
  }, [sortedStudents, currentPage, pageSize]);

  const formatExcelPreviewLink = (subs: any[], metric: string | null = pbMetric) => {
    if (!subs || subs.length === 0) return 'No File';
    const origin = window.location.origin;
    const docLabel = getDocumentLabel(metric);
    if (subs.length === 1) {
      const rawUrl = getFileUrl(subs[0]);
      if (!rawUrl) return 'No File';
      const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
      const title = subs[0].projectTitle || subs[0].title || subs[0].certificateName || subs[0].activityName || subs[0].name || docLabel;
      const cleanTitle = String(title).replace(/"/g, "'");
      return `=HYPERLINK("${fullUrl}", "Preview: ${cleanTitle}")`;
    }
    
    const links = subs.map((sub: any, i: number) => {
      const rawUrl = getFileUrl(sub);
      if (!rawUrl) return null;
      const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
      const title = sub.projectTitle || sub.title || sub.certificateName || sub.activityName || sub.name || `${docLabel} ${i + 1}`;
      const cleanTitle = String(title).replace(/"/g, "'");
      return `HYPERLINK("${fullUrl}", "${i + 1}. ${cleanTitle}")`;
    }).filter(Boolean);

    if (links.length === 0) return 'No File';
    return `=${links.join(' & ", " & ')}`;
  };

  const exportToExcel = async (studentsToExport: any[], categoryName: string) => {
    const isCertMetric = isEventOrCertMetric(pbMetric);
    const docLabel = getDocumentLabel(pbMetric);
    const excelData = studentsToExport.map(s => {
      const subs = getStudentSubmissionsForMetric(s, pbMetric);
      const certTitles = subs.map((sub: any) => sub.projectTitle || sub.title || sub.certificateName || sub.activityName || sub.name || docLabel).join(' | ');
      const previewLinkText = formatExcelPreviewLink(subs, pbMetric);

      if (isCertMetric) {
        return {
          'Roll Number': s.rollNumber,
          'Name': s.name,
          'Department': s.department || '',
          'Year': s.year ? `Year ${s.year}` : '',
          'Section': s.section || '',
          'Uploaded Submissions Count': subs.length,
          [`${docLabel} Titles`]: certTitles || 'None',
          [`${docLabel} Preview / Link`]: previewLinkText,
          'Email': s.email || ''
        };
      }

      if (pbMetric === 'crt') {
        return {
          'Roll Number': s.rollNumber,
          'Name': s.name,
          'Department': s.department || '',
          'Year': s.year ? `Year ${s.year}` : '',
          'Section': s.section || '',
          'CRT Avg Performance %': `${s.crtAvgPerformance || 0}%`,
          'CRT Avg Attendance %': `${s.crtAvgAttendance || 0}%`,
          'CGPA': s.cgpa?.toFixed(2) || '0.00',
          'Profile Score': `${s.overallScore || 0}%`,
          'Attendance %': `${s.attendancePct || 0}%`,
          'Placement Status': s.isPlaced ? `Placed (${s.placedCompany})` : 'Not Placed',
          'Email': s.email || ''
        };
      }

      return {
        'Roll Number': s.rollNumber,
        'Name': s.name,
        'Department': s.department || '',
        'Year': s.year ? `Year ${s.year}` : '',
        'Section': s.section || '',
        'CGPA': s.cgpa?.toFixed(2) || '0.00',
        'Attendance %': `${s.attendancePct || 0}%`,
        'Email': s.email || ''
      };
    });

    const XLSX = await loadXlsx();
    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
    
    worksheet['!cols'] = isCertMetric ? [
      { wch: 15 },
      { wch: 25 },
      { wch: 20 },
      { wch: 10 },
      { wch: 10 },
      { wch: 22 },
      { wch: 45 },
      { wch: 30 },
      { wch: 30 }
    ] : [
      { wch: 15 },
      { wch: 25 },
      { wch: 20 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 15 },
      { wch: 20 },
      { wch: 30 },
      { wch: 20 }
    ];

    XLSX.writeFile(workbook, `Student_Registry_${categoryName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const exportToPDF = async (studentsToExport: any[], categoryName: string) => {
    if (!studentsToExport || studentsToExport.length === 0) {
      alert('No student records available to export.');
      return;
    }

    try {
      const origin = window.location.origin;
      const docLabel = getDocumentLabel(pbMetric);
      const cleanCategory = categoryName || 'Metric';

      const { jsPDF, autoTable } = await loadPdf();
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

      // Title & Header Information
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(`VFSTR AEPS SYSTEM - ${cleanCategory.toUpperCase()} REPORT`, 40, 36);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Metric: ${docLabel} | Generated: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()} | Total Students: ${studentsToExport.length}`,
        40,
        50
      );

      const tableHeaders = [
        ['#', 'Roll Number', 'Student Name', 'Department', 'Year / Sec', 'Submissions', `Uploaded ${docLabel}s & Document Links`]
      ];

      const tableBody = studentsToExport.map((s, idx) => {
        const subs = getStudentSubmissionsForMetric(s, pbMetric);
        const subsText = subs.length > 0
          ? subs.map((sub: any) => {
              const title = sub.projectTitle || sub.title || sub.certificateName || sub.activityName || sub.name || docLabel;
              const level = sub.level || sub.category || sub.projectLevel ? ` (${sub.level || sub.category || sub.projectLevel})` : '';
              const rawUrl = getFileUrl(sub);
              const fullUrl = rawUrl ? (rawUrl.startsWith('http') ? rawUrl : `${origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`) : '';
              return `• ${title}${level}${fullUrl ? `\n  Link: ${fullUrl}` : ''}`;
            }).join('\n\n')
          : 'No files uploaded';

        return [
          String(idx + 1),
          String(s.rollNumber || '-'),
          String(s.name || '-'),
          String(s.department || 'N/A'),
          `Year ${s.year || '-'} (${s.section || '-'})`,
          `${subs.length} Uploaded`,
          subsText
        ];
      });

      autoTable(doc, {
        startY: 62,
        head: tableHeaders,
        body: tableBody,
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 6,
          overflow: 'linebreak',
          textColor: [15, 23, 42],
          lineColor: [226, 232, 240],
          lineWidth: 0.5,
        },
        headStyles: {
          fillColor: [13, 148, 136],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        columnStyles: {
          0: { cellWidth: 28, halign: 'center' },
          1: { cellWidth: 80, fontStyle: 'bold' },
          2: { cellWidth: 100, fontStyle: 'bold' },
          3: { cellWidth: 65 },
          4: { cellWidth: 65 },
          5: { cellWidth: 65, halign: 'center' },
          6: { cellWidth: 'auto' },
        },
        didDrawPage: () => {
          const str = `Page ${doc.getNumberOfPages()}`;
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text(
            `VFSTR AEPS System - Executive Student Registry Report | ${str}`,
            40,
            doc.internal.pageSize.height - 16
          );
        },
      });

      const safeFilename = `VFSTR_${cleanCategory.replace(/[^a-zA-Z0-9_-]/g, '_')}_${docLabel.replace(/[^a-zA-Z0-9_-]/g, '_')}_Report.pdf`;
      doc.save(safeFilename);
    } catch (err: any) {
      console.error('PDF export error:', err);
      alert(`Failed to export PDF: ${err.message || 'Unknown error'}`);
    }
  };

  const handleCreateUserSubmit = async (newUser: any) => {
    setCreateUserLoading(true);
    setCreateUserMsg('');
    try {
      const res = await apiFetch('/auth/admin/create-user', {
        method: 'POST',
        bodyData: newUser,
      });
      setCreateUserMsg(`✅ User "${res.user.name}" created successfully! Password: password123`);
    } catch (err: any) {
      setCreateUserMsg(`❌ Failed: ${err.message}`);
    } finally {
      setCreateUserLoading(false);
    }
  };

  const summary = data?.summary || {};
  const comparison = data?.departmentsComparison || [];

  const activityPercentage = data?.activityPercentage || [];
  const academicPerformanceMix = data?.academicPerformanceMix || [];
  const crtPerformanceDistribution = data?.crtPerformanceDistribution || [];

  const [activeChart, setActiveChart] = useState<'master' | 'cgpa' | 'attendance' | 'backlog' | 'performance'>('master');

  // Year labels & trading trend series
  const yearLabels = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

  const masterTrendData = useMemo(() => {
    const semData = data?.attendanceTrend || [];
    const profileBase = parseFloat(summary.avgProfileScore) || 68;

    // Determine valid completed semesters based on DB records per Academic Year:
    // 1st Year -> 0 completed semesters
    // 2nd Year -> 2 completed semesters (Sem 1, Sem 2)
    // 3rd Year -> 4 completed semesters (Sem 1, Sem 2, Sem 3, Sem 4)
    // 4th Year (Final Year) -> 6 completed semesters (Sem 1 to Sem 6)
    // All Years -> 6 completed semesters max (Sem 1 to Sem 6)
    let maxSem = 6;
    const yrNum = parseInt(filterYear);
    if (yrNum === 1) maxSem = 0;
    else if (yrNum === 2) maxSem = 2;
    else if (yrNum === 3) maxSem = 4;
    else if (yrNum === 4) maxSem = 6;
    else maxSem = 6;

    if (maxSem === 0) return [];

    const allSemLabels = ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6'];
    const semLabels = allSemLabels.slice(0, maxSem);

    return semLabels.map((sem, i) => {
      const d = semData[i] || {};
      const avgCgpa = d.avgCgpa !== undefined ? Number(d.avgCgpa) : 0;
      const avgAttendance = d.avgAttendance !== undefined ? Number(d.avgAttendance) : (d.pct !== undefined ? Number(d.pct) : 0);
      const avgProfileScore = d.avgProfileScore !== undefined ? Number(d.avgProfileScore) : profileBase;
      const backlogs = d.backlogs !== undefined ? Number(d.backlogs) : 0;
      const iGrades = d.iGrades !== undefined ? Number(d.iGrades) : 0;
      const rGrades = d.rGrades !== undefined ? Number(d.rGrades) : 0;
      const crtAvg = d.crtAvg !== undefined ? Number(d.crtAvg) : 0;
      const certifications = d.certifications !== undefined ? Number(d.certifications) : 0;

      const excellent = d.excellentPct !== undefined ? Number(d.excellentPct) : 0;
      const moderate = d.moderatePct !== undefined ? Number(d.moderatePct) : 0;
      const poor = d.poorPct !== undefined ? Number(d.poorPct) : 0;

      return {
        label: sem,
        sem,
        avgCgpa,
        avgAttendance,
        avgProfileScore,
        backlogs,
        iGrades,
        rGrades,
        crtAvg,
        certifications,
        excellent,
        moderate,
        poor,
      };
    });
  }, [data?.attendanceTrend, summary.avgCGPA, summary.avgAttendance, summary.avgProfileScore, summary.studentsWithBacklogs, summary.totalBacklogs, filterYear]);

  const cgpaTradingData = useMemo(() => {
    return masterTrendData.map((d: any) => ({
      label: d.label,
      avgCgpa: d.avgCgpa,
      excellent: d.excellent,
      moderate: d.moderate,
      poor: d.poor,
    }));
  }, [masterTrendData]);

  const attendanceTradingData = useMemo(() => {
    return masterTrendData.map((d: any) => ({
      sem: d.label,
      avgAttendance: d.avgAttendance,
      below75Pct: d.poor,
    }));
  }, [masterTrendData]);

  const backlogTrendData = useMemo(() => {
    if (filterYear !== 'ALL' && masterTrendData && masterTrendData.length > 0) {
      return masterTrendData.map((d: any) => ({
        label: d.sem,
        iGrades: d.iGrades || 0,
        rGrades: d.rGrades || 0,
        totalBacklogs: d.backlogs || 0,
      }));
    }

    const list = data?.charts?.byYearBreakdown;
    if (list && list.length > 0) {
      return list.map((b: any) => ({
        label: b.label,
        iGrades: b.iGrades || 0,
        rGrades: b.rGrades || 0,
        totalBacklogs: b.totalBacklogs || 0,
      }));
    }
    return yearLabels.map((label) => ({ label, iGrades: 0, rGrades: 0, totalBacklogs: 0 }));
  }, [filterYear, masterTrendData, data?.charts?.byYearBreakdown]);

  const yoyData = useMemo(() => {
    if (filterYear !== 'ALL' && masterTrendData && masterTrendData.length > 0) {
      return masterTrendData.map((d: any) => ({
        year: d.sem,
        avgProfileScore: d.avgProfileScore || 0,
        crtAvg: d.crtAvg || 0,
        certifications: d.certifications || 0,
      }));
    }

    const list = data?.charts?.byYearBreakdown;
    if (list && list.length > 0) {
      return list.map((b: any) => ({
        year: b.label,
        avgProfileScore: b.avgProfileScore || 0,
        crtAvg: b.crtAvg || 0,
        certifications: b.certifications || 0,
      }));
    }
    return yearLabels.map((label) => ({ year: label, avgProfileScore: 0, crtAvg: 0, certifications: 0 }));
  }, [filterYear, masterTrendData, data?.charts?.byYearBreakdown]);

  const cgpaPoints = useMemo(() => masterTrendData.map((d: any) => d.avgCgpa), [masterTrendData]);
  const attPoints = useMemo(() => masterTrendData.map((d: any) => d.avgAttendance), [masterTrendData]);
  const profilePoints = useMemo(() => masterTrendData.map((d: any) => d.avgProfileScore), [masterTrendData]);
  const backlogPoints = useMemo(() => backlogTrendData.map((d: any) => d.totalBacklogs), [backlogTrendData]);
  const crtPoints = useMemo(() => yoyData.map((d: any) => d.crtAvg), [yoyData]);

  const cgpaDelta = useMemo(() => cgpaPoints.length > 1 ? parseFloat((cgpaPoints[cgpaPoints.length - 1] - cgpaPoints[0]).toFixed(2)) : 0, [cgpaPoints]);
  const attDelta = useMemo(() => attPoints.length > 1 ? parseFloat((attPoints[attPoints.length - 1] - attPoints[0]).toFixed(1)) : 0, [attPoints]);
  const profileDelta = useMemo(() => profilePoints.length > 1 ? parseFloat((profilePoints[profilePoints.length - 1] - profilePoints[0]).toFixed(1)) : 0, [profilePoints]);

  if (loading && !data) {
    return <PageSkeleton />;
  }

  if (showMenu) {
    const menuMetrics = [
      {
        key: 'backlogs',
        label: 'BACKLOGS',
        value: summary.studentsWithBacklogs !== undefined
          ? summary.studentsWithBacklogs
          : (summary.totalBacklogs ?? ((summary.totalIGrades || 0) + (summary.totalRGrades || 0))),
        detail: `I Grade: ${summary.totalIGrades || 0} | R Grade: ${summary.totalRGrades || 0}`,
        icon: AlertTriangle,
        iconClass: 'bg-rose-50 text-rose-600 border-rose-200',
        labelClass: 'text-rose-600',
        color: '#ef4444',
        points: backlogPoints,
      },
      {
        key: 'extracurricular',
        label: 'EXTRA-CURRICULAR',
        value: summary.totalExtraCurricular || 0,
        detail: 'Participants',
        icon: Star,
        iconClass: 'bg-pink-50 text-pink-600 border-pink-200',
        labelClass: 'text-pink-600',
        color: '#ec4899',
        points: [40, 55, 65, 80, 75, 90],
      },
      {
        key: 'cocurricular',
        label: 'CO-CURRICULAR',
        value: summary.totalCoCurricular || 0,
        detail: 'Participants',
        icon: Activity,
        iconClass: 'bg-teal-50 text-teal-600 border-teal-200',
        labelClass: 'text-teal-600',
        color: '#0d9488',
        points: [30, 45, 55, 60, 70, 80],
      },
      {
        key: 'sports',
        label: 'SPORTS PARTICIPANTS',
        value: summary.totalSports || 0,
        detail: 'Participants',
        icon: Star,
        iconClass: 'bg-purple-50 text-purple-600 border-purple-200',
        labelClass: 'text-purple-600',
        color: '#8b5cf6',
        points: [20, 30, 35, 45, 50, 60],
      },
      {
        key: 'managerial',
        label: 'MANAGERIAL',
        value: summary.totalManagerial || 0,
        detail: 'Participants',
        icon: Briefcase,
        iconClass: 'bg-blue-50 text-blue-600 border-blue-200',
        labelClass: 'text-blue-600',
        color: '#3b82f6',
        points: [50, 60, 70, 65, 80, 90],
      },
      {
        key: 'nss',
        label: 'NSS / NCC',
        value: summary.totalNssNcc || 0,
        detail: 'Participants',
        icon: Shield,
        iconClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
        labelClass: 'text-emerald-600',
        color: '#10b981',
        points: [10, 15, 20, 18, 25, 30],
      },
      {
        key: 'higherStudies',
        label: 'GRE / IELTS',
        value: summary.totalGreIelts || 0,
        detail: 'Qualified Students',
        icon: BookOpen,
        iconClass: 'bg-purple-50 text-purple-600 border-purple-200',
        labelClass: 'text-purple-600',
        color: '#8b5cf6',
        points: [2, 5, 8, 10, 9, 12],
      },
      {
        key: 'certifications',
        label: 'CERTIFICATIONS',
        value: summary.totalCertifications || 0,
        detail: summary.totalCertificationParticipants !== undefined || summary.totalCertificationsParticipants !== undefined
          ? `${summary.totalCertificationParticipants ?? summary.totalCertificationsParticipants} Participants`
          : 'Total Certifications',
        icon: Award,
        iconClass: 'bg-orange-50 text-orange-600 border-orange-200',
        labelClass: 'text-orange-600',
        color: '#f97316',
        points: [100, 200, 350, 500, 450, 600],
      },
      {
        key: 'crt',
        label: 'CRT PERFORMANCE (Avg)',
        value: `${summary.avgCrtPerformance || 0}%`,
        detail: 'Average Score',
        icon: TrendingUp,
        iconClass: 'bg-blue-50 text-blue-600 border-blue-200',
        labelClass: 'text-blue-600',
        color: '#3b82f6',
        points: crtPoints.length > 1 ? crtPoints : [60, 65, 70, 75, 72, 80],
      },
      {
        key: 'projects',
        label: 'PROJECTS',
        value: summary.totalProjects || 0,
        detail: 'Total Projects',
        icon: FolderClosed,
        iconClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
        labelClass: 'text-emerald-600',
        color: '#10b981',
        points: [20, 35, 55, 80, 100, 135],
      },
    ];

    const renderMenuMetric = (metric: typeof menuMetrics[number], compact = false) => {
      const Icon = metric.icon;
      return (
        <button
          key={metric.key}
          type="button"
          onClick={() => {
            setPbMetric(metric.key);
            setPbPath([]);
            navigate('/institution/dashboard');
          }}
          className="flex min-h-[8.5rem] flex-col rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <span className={`block truncate text-[9px] font-bold uppercase tracking-wider ${metric.labelClass}`}>
                {metric.label}
              </span>
              <p className={`${compact ? 'text-lg' : 'text-xl'} font-serif font-extrabold text-slate-900`}>
                {typeof metric.value === 'number' ? metric.value.toLocaleString() : metric.value}
              </p>
            </div>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${metric.iconClass}`}>
              <Icon className="h-4 w-4" />
            </span>
          </div>
          <span className="mt-1 block truncate text-[9px] text-slate-500">{metric.detail}</span>
          <TradingSparkline points={metric.points} color={metric.color} id={`menu-${metric.key}`} fill />
        </button>
      );
    };

    return (
      <div className="admin-theme flex min-h-full flex-col bg-slate-50 p-2 text-slate-800 sm:p-3">
        <div className="grid flex-1 items-stretch gap-3 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-slate-100/70 p-3 shadow-sm sm:p-4">
            <div className="mb-4 flex items-center justify-between gap-2 pl-12 pr-1 sm:pl-12">
              <div>
                <h2 className="text-lg font-extrabold leading-tight tracking-tight text-slate-900 sm:text-xl">Institution Snapshot</h2>
                <p className="mt-1 text-xs text-slate-500">Select a metric to open its existing analysis</p>
              </div>
              <span className="rounded-full border border-indigo-100 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                {menuMetrics.length} metrics
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-3">
              <div className="grid grid-cols-1 flex-[2_1_auto] auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {menuMetrics.slice(0, 6).map(metric => renderMenuMetric(metric))}
              </div>
              <div className="grid flex-[2_1_auto] auto-rows-fr grid-cols-2 gap-3 2xl:flex-[1_1_auto] 2xl:grid-cols-4">
                {menuMetrics.slice(6).map(metric => renderMenuMetric(metric, true))}
              </div>
            </div>
          </section>

          <section className="flex flex-col rounded-2xl border border-indigo-100 bg-white p-3 shadow-sm sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Quick Insights</h2>
                <p className="mt-0.5 text-[10px] text-slate-500">Choose an insight to view its student list</p>
              </div>
              <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-indigo-600">
                Explore
              </span>
            </div>
            {data?.quickInsights ? (
              <QuickInsightsRadial data={data.quickInsights} />
            ) : (
              <div className="flex min-h-[34rem] items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Quick Insights are not available right now.
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-theme space-y-6 bg-slate-50 text-slate-800 -m-6 md:-m-8 p-6 md:p-8 min-h-screen font-sans">
      {/* Header Banner */}
      <div className="bg-linear-to-r from-slate-900 via-indigo-900 to-indigo-800 text-white p-5 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-white/10">
            <GraduationCap className="h-6 w-6 text-white" />
          </span>
          <h1 className="text-lg md:text-xl font-extrabold tracking-tight text-white">Executive Institution Analytics</h1>
        </div>
        <button
          onClick={() => setShowCreateUser(!showCreateUser)}
          className="flex items-center gap-2 px-4 py-2 bg-white hover:bg-indigo-50 text-indigo-900 font-bold text-xs rounded-xl transition-all shadow-sm"
        >
          <PlusCircle className="h-4 w-4" /> {showCreateUser ? 'Show Dashboard' : 'Provision Staff'}
        </button>
      </div>

      {/* Global Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Academic Year Filter */}
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Academic Year</label>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer focus:outline-none focus:border-indigo-500 transition-all"
          >
            <option value="" className="bg-white">All Years</option>
            <option value="1" className="bg-white">1st Year</option>
            <option value="2" className="bg-white">2nd Year</option>
            <option value="3" className="bg-white">3rd Year</option>
            <option value="4" className="bg-white">4th Year</option>
          </select>
        </div>

        {/* Branch / Department Filter */}
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Branch</label>
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer focus:outline-none focus:border-indigo-500 transition-all"
          >
            <option value="" className="bg-white">All Branches</option>
            {(allBranches.length > 0 ? allBranches : comparison.map((d: any) => d.department)).map((deptName: string) => (
              <option key={deptName} value={deptName} className="bg-white">
                {deptName}
              </option>
            ))}
          </select>
        </div>

      </div>

      <InstitutionExecutiveKpiSummary
        year={filterYear}
        branch={filterDept}
      />

      {/* ── Quick Insights (One-Click Analytics for Admin & HOD) ── */}
      {data?.quickInsights && (
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
          <QuickInsights data={data.quickInsights} />
        </div>
      )}

      {showCreateUser ? (
        <CreateUserForm
          onSubmit={handleCreateUserSubmit}
          loading={createUserLoading}
          message={createUserMsg}
        />
      ) : pbMetric ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          {/* Panel Header with Card Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <h2 className="text-sm font-serif font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Target className="h-4.5 w-4.5 text-indigo-600" />
                {getMetricLabel(pbMetric)} Drill-Down Analysis
              </h2>
              {/* Breadcrumb Trail */}
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 font-semibold">
                <button 
                  onClick={() => handleBreadcrumbClick(-1)} 
                  className="hover:text-indigo-700 transition-colors hover:underline"
                >
                  Institution
                </button>
                {pbPath.map((segment, idx) => (
                  <React.Fragment key={idx}>
                    <span className="text-slate-400">/</span>
                    <button
                      disabled={idx === pbPath.length - 1}
                      onClick={() => handleBreadcrumbClick(idx)}
                      className={`transition-colors ${idx === pbPath.length - 1 ? 'text-slate-800 font-bold' : 'hover:text-indigo-700 text-slate-500 hover:underline'}`}
                    >
                      {segment}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Quick Card Filters for Year & Branch */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs">
                <Filter className="h-3.5 w-3.5 text-slate-500" />
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Year:</span>
                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="" className="bg-white">All Years</option>
                  <option value="1" className="bg-white">1st Year</option>
                  <option value="2" className="bg-white">2nd Year</option>
                  <option value="3" className="bg-white">3rd Year</option>
                  <option value="4" className="bg-white">4th Year</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs">
                <Building2 className="h-3.5 w-3.5 text-slate-500" />
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Branch:</span>
                <select
                  value={filterDept}
                  onChange={(e) => setFilterDept(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer max-w-[140px] truncate"
                >
                  <option value="" className="bg-white">All Branches</option>
                  {(allBranches.length > 0 ? allBranches : comparison.map((d: any) => d.department)).map((deptName: string) => (
                    <option key={deptName} value={deptName} className="bg-white">
                      {deptName}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleExitDrilldown}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all shadow-2xs cursor-pointer border border-slate-200"
              >
                Exit Drill-Down
              </button>
            </div>
          </div>

          {pbLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-3">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"></div>
              <span className="text-xs text-slate-400 font-medium">Fetching registry drill-down data...</span>
            </div>
          ) : pbLevel === 'student' ? (
            <div className="space-y-4">
              {/* Distribution Graphs for Attendance Drill-Down */}
              {pbMetric === 'attendance' && pbData.length > 0 && (
                <div className="bg-slate-50 p-4 border border-slate-200 rounded-2xl space-y-3">
                  <div className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-indigo-600" />
                    Current Semester Attendance Overview Graphs
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Doughnut Chart */}
                    <div className="bg-white p-3 rounded-xl border border-slate-200 h-56 flex flex-col justify-between shadow-sm">
                      <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                        Doughnut Share
                      </h4>
                      <div className="h-44 w-full relative flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={pbData}
                              cx="50%"
                              cy="50%"
                              innerRadius={45}
                              outerRadius={65}
                              paddingAngle={3}
                              dataKey="count"
                            >
                              {pbData.map((_, index) => {
                                const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                                return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                              })}
                            </Pie>
                            <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px', fontSize: '10px' }} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute text-center flex flex-col items-center justify-center">
                          <span className="text-[8px] font-bold text-slate-500 uppercase tracking-widest">Total</span>
                          <span className="text-lg font-serif font-black text-slate-900 leading-none">
                            {pbData.reduce((acc, curr) => acc + curr.count, 0)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Bar Chart */}
                    <div className="bg-white p-3 rounded-xl border border-slate-200 h-56 flex flex-col justify-between shadow-sm">
                      <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                        Bar Distribution
                      </h4>
                      <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={pbData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                            <YAxis stroke="#64748b" fontSize={9} />
                            <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px', fontSize: '10px' }} />
                            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                              {pbData.map((_, index) => {
                                const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                                return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                              })}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Dynamic Attendance Preset & Below Threshold Filter Bar */}
              {pbMetric === 'attendance' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                      <Target className="h-4 w-4 text-indigo-600" />
                      Dynamic Attendance Range & Threshold Filter
                    </span>
                    <span className="text-[10px] text-slate-500 font-bold">
                      Select preset range or type any custom threshold (e.g. Below 65%)
                    </span>
                  </div>

                  {/* Preset Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: 'All Students', val: '' },
                      { label: '95-100%', val: '95-100%' },
                      { label: '90-95%', val: '90-95%' },
                      { label: '85-90%', val: '85-90%' },
                      { label: '75-85%', val: '75-85%' },
                      { label: 'Below 75%', val: 'Below 75%' },
                      { label: 'Below 65%', val: 'Below 65%' },
                      { label: 'Below 50%', val: 'Below 50%' },
                    ].map(pill => (
                      <button
                        key={pill.label}
                        onClick={() => setSearchText(pill.val)}
                        className={`px-3 py-1 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                          searchText === pill.val
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  {/* Custom Threshold Input */}
                  <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                    <label className="text-[11px] font-bold text-slate-600 whitespace-nowrap">Custom Threshold / Range:</label>
                    <input
                      type="text"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Type e.g. Below 60%, <65, 80-90% or Roll No..."
                      className="w-full sm:w-80 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    />
                    {searchText && (
                      <button
                        onClick={() => setSearchText('')}
                        className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-all cursor-pointer"
                      >
                        Reset Filter
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Search & Export Controls Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search by Roll Number, Name or Email..."
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 shadow-2xs"
                  />
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => exportToPDF(sortedStudents, pbPath[pbPath.length - 1] || getMetricLabel(pbMetric))}
                    title="Download 1 consolidated PDF report containing all student certificates & document links"
                    className="flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-extrabold text-xs rounded-xl transition-all shadow-md active:scale-95 cursor-pointer"
                  >
                    <FileText className="h-4 w-4" /> Export All Certificates (PDF)
                  </button>
                  <button
                    onClick={() => exportToExcel(sortedStudents, pbPath[pbPath.length - 1] || getMetricLabel(pbMetric))}
                    title="Export complete student details & certificate links to Excel"
                    className="flex items-center justify-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-emerald-400" /> Export Excel
                  </button>
                </div>
              </div>

              {/* Student count badge */}
              <div className="flex items-center gap-2 px-1 mb-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Showing</span>
                <span className="px-2 py-0.5 bg-amber-500/10 text-indigo-600 font-black text-xs rounded-full">{sortedStudents.length} Students</span>
              </div>
              {/* Student registry drill-down table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-sm">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase tracking-wider">
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[120px]">{renderSortHeader('rollNumber', 'Roll Number')}</th>
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[160px]">{renderSortHeader('name', 'Student Name')}</th>
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[90px] font-bold text-slate-500">Dept</th>
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[80px] font-bold text-slate-500">Year</th>
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[80px] font-bold text-slate-500">Section</th>
                      {pbMetric === 'crt' ? (
                        <>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[140px]">{renderSortHeader('crtAvgPerformance', 'CRT Performance')}</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[140px]">{renderSortHeader('crtAvgAttendance', 'CRT Attendance')}</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[90px]">{renderSortHeader('cgpa', 'CGPA')}</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[120px]">{renderSortHeader('overallScore', 'Profile Score')}</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[150px] font-bold text-slate-500">Status / Backlogs</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[100px] text-right font-bold text-slate-500">Action</th>
                        </>
                      ) : isEventOrCertMetric(pbMetric) ? (
                        <>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[160px] font-bold text-teal-600">Uploaded Submissions</th>
                          <th className="py-3.5 px-4 min-w-[260px] max-w-[320px] font-bold text-slate-500">
                            {pbMetric === 'projects' ? 'Project Titles & Reports' : pbMetric === 'internships' ? 'Internship Titles & Proofs' : pbMetric === 'certifications' ? 'Certificate Titles' : 'Activity / Event Titles'}
                          </th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[240px] text-right font-bold text-slate-500">
                            Action / {getDocumentLabel(pbMetric)} Preview
                          </th>
                        </>
                      ) : (
                        <>
                          {pbMetric !== 'attendance' && <th className="py-3.5 px-4 whitespace-nowrap min-w-[90px]">{renderSortHeader('cgpa', 'CGPA')}</th>}
                          {pbMetric !== 'cgpa' && <th className="py-3.5 px-4 whitespace-nowrap min-w-[160px]">{renderSortHeader('attendancePct', 'Current Sem Attendance')}</th>}
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[120px]">{renderSortHeader('overallScore', 'Profile Score')}</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[150px] font-bold text-slate-500">Status / Backlogs</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[100px] text-right font-bold text-slate-500">Action</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                    {paginatedStudents.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-12 text-center text-slate-500 italic font-medium">No students match the current filters or search term.</td>
                      </tr>
                    ) : (
                      paginatedStudents.map((stud) => {
                        const isCertMetric = isEventOrCertMetric(pbMetric);
                        const docLabel = getDocumentLabel(pbMetric);
                        const submissions = getStudentSubmissionsForMetric(stud, pbMetric);
                        const selectedIdx = selectedCertMap[stud._id] || 0;
                        const activeSub = submissions[selectedIdx] || submissions[0];
                        const fileUrl = getFileUrl(activeSub);

                        return (
                          <tr key={stud._id} className="hover:bg-slate-50 border-b border-slate-100 transition-colors">
                            <td className="py-3 px-4 whitespace-nowrap font-bold text-slate-800">{stud.rollNumber}</td>
                            <td className="py-3 px-4 whitespace-nowrap font-extrabold text-slate-900">{stud.name}</td>
                            <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-bold">{stud.department || '—'}</td>
                            <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-bold">{stud.year ? `Year ${stud.year}` : '—'}</td>
                            <td className="py-3 px-4 whitespace-nowrap"><span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700 border border-slate-200 font-bold">{stud.section || '—'}</span></td>
                            
                            {pbMetric === 'crt' ? (
                              <>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className={`px-2.5 py-1 text-xs font-black rounded-lg border ${
                                    (stud.crtAvgPerformance || 0) >= 75 ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' :
                                    (stud.crtAvgPerformance || 0) >= 50 ? 'bg-amber-500/10 text-amber-600 border-indigo-500/20' :
                                    (stud.crtAvgPerformance || 0) > 0 ? 'bg-rose-500/10 text-rose-600 border-rose-500/20 font-extrabold' :
                                    'bg-slate-100 text-slate-500 border-slate-200'
                                  }`}>
                                    {(stud.crtAvgPerformance || 0) > 0 ? `${(stud.crtAvgPerformance || 0).toFixed(1)}%` : 'No Data'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className="px-2.5 py-1 text-xs font-bold text-slate-700 bg-slate-100 rounded-lg border border-slate-200">
                                    {(stud.crtAvgAttendance || 0) > 0 ? `${(stud.crtAvgAttendance || 0).toFixed(1)}%` : '—'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap text-slate-800 font-bold">{stud.cgpa?.toFixed(2) || '0.00'}</td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-700">{stud.overallScore || 0}%</span>
                                    <div className="w-12 bg-slate-200 h-1.5 rounded-full overflow-hidden shrink-0">
                                      <div 
                                        className="h-full rounded-full" 
                                        style={{ 
                                          width: `${stud.overallScore || 0}%`,
                                          backgroundColor: 
                                            (stud.overallScore || 0) === 100 ? '#10b981' :
                                            (stud.overallScore || 0) >= 90 ? '#0d9488' :
                                            (stud.overallScore || 0) >= 80 ? '#3b82f6' :
                                            (stud.overallScore || 0) >= 70 ? '#f59e0b' : '#ef4444'
                                        }} 
                                      />
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="space-y-1">
                                    {stud.isPlaced ? (
                                      <span className="inline-block text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-0.75 rounded-full border border-emerald-200">
                                        Placed ({stud.placedCompany})
                                      </span>
                                    ) : (
                                      <span className="inline-block text-[10px] font-bold text-slate-600 bg-slate-100 px-2.5 py-0.75 rounded-full border border-slate-200">
                                        Not Placed
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap text-right">
                                  <button
                                    onClick={() => setActiveStudent(stud)}
                                    title="View Student Full Profile & Details"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-[10px] rounded-lg transition-all cursor-pointer shadow-2xs"
                                  >
                                    <Eye className="h-3.5 w-3.5" /> Full Profile
                                  </button>
                                </td>
                              </>
                            ) : isCertMetric ? (
                              <>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-black rounded-lg border border-teal-200 bg-teal-50 text-teal-700 shadow-2xs">
                                    <Award className="h-3.5 w-3.5 text-teal-600" />
                                    {submissions.length} {submissions.length === 1 ? 'Submission' : 'Submissions'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 min-w-[260px] max-w-[320px]">
                                  {submissions.length > 1 ? (
                                    <div className="space-y-1">
                                      <span className="text-[9px] font-extrabold text-slate-500 uppercase tracking-wider block whitespace-nowrap">
                                        SELECT {docLabel.toUpperCase()} ({submissions.length}):
                                      </span>
                                      <select
                                        value={selectedIdx}
                                        onChange={(e) => setSelectedCertMap(prev => ({ ...prev, [stud._id]: Number(e.target.value) }))}
                                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500 shadow-xs truncate cursor-pointer"
                                      >
                                        {submissions.map((sub: any, idx: number) => {
                                          const title = sub.projectTitle || sub.title || sub.certificateName || sub.activityName || sub.name || `${docLabel} ${idx + 1}`;
                                          return (
                                            <option key={sub._id || idx} value={idx} className="bg-white text-slate-800">
                                              {idx + 1}. {title}
                                            </option>
                                          );
                                        })}
                                      </select>
                                    </div>
                                  ) : submissions.length === 1 ? (
                                    <div className="min-w-0 max-w-[300px]">
                                      <span className="text-xs font-bold text-slate-800 truncate block" title={activeSub?.projectTitle || activeSub?.title || activeSub?.certificateName || activeSub?.activityName}>
                                        {activeSub?.projectTitle || activeSub?.title || activeSub?.certificateName || activeSub?.activityName || `1 ${docLabel}`}
                                      </span>
                                      {activeSub?.level || activeSub?.category || activeSub?.projectLevel ? (
                                        <span className="text-[10px] text-slate-500 font-semibold block truncate">{activeSub.level || activeSub.category || activeSub.projectLevel}</span>
                                      ) : null}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-500 italic font-medium">No files uploaded</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    {fileUrl ? (
                                      <button
                                        onClick={() => setDocPreview({
                                          url: fileUrl,
                                          title: `${stud.name} - ${activeSub?.projectTitle || activeSub?.title || activeSub?.certificateName || activeSub?.activityName || docLabel}`
                                        })}
                                        title={`Preview Selected ${docLabel}`}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0d9488] hover:bg-[#0d9488]/90 text-white font-extrabold text-[11px] rounded-lg transition-all shadow-xs active:scale-95 shrink-0 cursor-pointer"
                                      >
                                        <Eye className="h-3.5 w-3.5" /> Preview {docLabel}
                                      </button>
                                    ) : null}
                                    <button
                                      onClick={() => setActiveStudent(stud)}
                                      title="View Full Profile"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] rounded-lg transition-all shrink-0 cursor-pointer"
                                    >
                                      Full Profile
                                    </button>
                                  </div>
                                </td>
                              </>
                            ) : (
                              <>
                                {pbMetric !== 'attendance' && <td className="py-3 px-4 whitespace-nowrap text-slate-100 font-bold">{stud.cgpa?.toFixed(2) || '0.00'}</td>}
                                {pbMetric !== 'cgpa' && (
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <span className={`px-2.5 py-1 text-xs font-black rounded-lg border ${
                                      (stud.attendancePct || 0) >= 85 ? 'bg-emerald-500/10 text-emerald-450 border-emerald-500/20' :
                                      (stud.attendancePct || 0) >= 75 ? 'bg-blue-500/10 text-blue-300 border-blue-500/20' :
                                      'bg-rose-500/10 text-rose-450 border-rose-500/20 font-extrabold'
                                    }`}>
                                      {(stud.attendancePct || 0).toFixed(1)}%
                                    </span>
                                  </td>
                                )}
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-200">{stud.overallScore || 0}%</span>
                                    <div className="w-12 bg-slate-800 h-1.5 rounded-full overflow-hidden shrink-0">
                                      <div 
                                        className="h-full rounded-full" 
                                        style={{ 
                                          width: `${stud.overallScore || 0}%`,
                                          backgroundColor: 
                                            (stud.overallScore || 0) === 100 ? '#10b981' :
                                            (stud.overallScore || 0) >= 90 ? '#0d9488' :
                                            (stud.overallScore || 0) >= 80 ? '#3b82f6' :
                                            (stud.overallScore || 0) >= 70 ? '#f59e0b' : '#ef4444'
                                        }} 
                                      />
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="space-y-1">
                                    {stud.isPlaced ? (
                                      <span className="inline-block text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.75 rounded-full border border-emerald-500/20">
                                        Placed ({stud.placedCompany})
                                      </span>
                                    ) : (
                                      <span className="inline-block text-[10px] font-bold text-blue-300 bg-blue-500/10 px-2.5 py-0.75 rounded-full border border-blue-500/20">
                                        Not Placed
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap text-right">
                                  <button
                                    onClick={() => setActiveStudent(stud)}
                                    title="View Student Full Profile & Details"
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[10px] rounded-lg transition-all"
                                  >
                                    <Eye className="h-3.5 w-3.5" /> Full Profile
                                  </button>
                                </td>
                              </>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Table Pagination Bar */}
              {sortedStudents.length > 0 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 px-4 py-3 border border-slate-200 rounded-xl shadow-xs">
                  <div className="text-xs text-slate-500 font-semibold">
                    Showing <span className="font-extrabold text-slate-800">{(currentPage - 1) * pageSize + 1}</span> to <span className="font-extrabold text-slate-800">{Math.min(currentPage * pageSize, sortedStudents.length)}</span> of <span className="font-extrabold text-slate-800">{sortedStudents.length}</span> Students
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={currentPage === 1}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-xs rounded-lg transition-all shadow-2xs cursor-pointer"
                    >
                      ← Previous
                    </button>
                    <span className="text-xs font-bold text-slate-600 px-2">
                      Page <span className="text-amber-600 font-black">{currentPage}</span> of {totalPages}
                    </span>
                    <button
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-xs rounded-lg transition-all shadow-2xs cursor-pointer"
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Category distribution checklist on the left */}
              <div className="lg:col-span-1 space-y-3">
                <h3 className="text-[10px] font-bold text-slate-450 uppercase tracking-widest border-b border-slate-800 pb-2 mb-1">
                  Ranges & Categories
                </h3>
                <div className="space-y-3">
                  {pbData.map((item, idx) => {
                    const colors = [
                      { bg: 'bg-[#10b981]/10 border-emerald-900/60 hover:border-emerald-500 text-emerald-400', text: 'text-emerald-400', progress: 'bg-[#10b981]' },
                      { bg: 'bg-[#0d9488]/10 border-teal-900/60 hover:border-teal-500 text-teal-400', text: 'text-teal-400', progress: 'bg-[#0d9488]' },
                      { bg: 'bg-[#3b82f6]/10 border-blue-900/60 hover:border-blue-500 text-blue-400', text: 'text-blue-400', progress: 'bg-[#3b82f6]' },
                      { bg: 'bg-[#f59e0b]/10 border-amber-900/60 hover:border-indigo-500 text-amber-400', text: 'text-amber-400', progress: 'bg-[#f59e0b]' },
                      { bg: 'bg-[#ef4444]/10 border-rose-900/60 hover:border-rose-500 text-rose-400', text: 'text-rose-400', progress: 'bg-[#ef4444]' }
                    ];
                    const design = colors[idx % colors.length];

                    return (
                      <div
                        key={idx}
                        onClick={() => handleItemClick(item.value || item.name)}
                        className={`p-4 rounded-xl border cursor-pointer hover:shadow-md transition-all duration-200 flex flex-col justify-between space-y-2.5 ${design.bg}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-black uppercase tracking-wider ${design.text}`}>{item.name}</span>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); fetchDirectStudentList(item.value || item.name); }}
                            title="Click to view student list directly"
                            className={`text-xs font-black ${design.text} underline underline-offset-2 decoration-dotted hover:opacity-70 transition-opacity focus:outline-none`}
                          >
                            {item.count} Students →
                          </button>
                        </div>
                        <div className="space-y-1">
                          <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${design.progress}`} style={{ width: `${item.pct}%` }} />
                          </div>
                          <span className="text-[9.5px] text-slate-400 font-bold block text-right">{item.pct}% of total filtered students</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Graphic distributions on the right */}
              <div className="lg:col-span-2 space-y-4 bg-white p-5 border border-slate-200 rounded-2xl shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Doughnut Chart */}
                  <div className="h-64 flex flex-col justify-between">
                    <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                      Doughnut Share
                    </h3>
                    <div className="h-52 w-full mt-2 relative flex items-center justify-center">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pbData}
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={75}
                            paddingAngle={3}
                            dataKey="count"
                          >
                            {pbData.map((_, index) => {
                              const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                              return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                            })}
                          </Pie>
                          <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px', fontSize: '10px' }} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute text-center flex flex-col items-center justify-center">
                        <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Total</span>
                        <span className="text-xl font-serif font-black text-slate-900 leading-none mt-0.5">
                          {pbData.reduce((acc, curr) => acc + curr.count, 0)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bar Chart */}
                  <div className="h-64 flex flex-col justify-between">
                    <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                      Bar Distribution
                    </h3>
                    <div className="h-52 w-full mt-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={pbData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                          <YAxis stroke="#64748b" fontSize={9} />
                          <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px', fontSize: '10px' }} />
                          <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                            {pbData.map((_, index) => {
                              const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                              return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                            })}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Interactive Department comparison matrix tool */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow mt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-3 mb-6">
                <h3 className="text-xs font-serif font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Building2 className="h-4.5 w-4.5 text-indigo-600" /> Department Comparison Matrix
                </h3>
                {/* Metric Selector Tabs */}
                <div className="flex flex-wrap gap-1.5">
                  {['CGPA', 'Attendance', 'Projects', 'Certifications', 'Research'].map((m) => (
                    <button
                      key={m}
                      onClick={() => setCompareMetric(m)}
                      className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border transition-all cursor-pointer ${
                        compareMetric === m
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm shadow-[0_0_10px_rgba(79,70,229,0.25)]'
                          : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparison} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="department" stroke="#64748b" fontSize={9} tickFormatter={getDeptShortName} />
                    <YAxis stroke="#64748b" fontSize={10} domain={compareMetric === 'CGPA' ? [0, 10] : compareMetric === 'Attendance' ? [0, 100] : [0, 'auto']} />
                    <Tooltip
                      formatter={(value: any) => [
                        compareMetric === 'CGPA' ? `${value} CGPA` :
                        compareMetric === 'Attendance' ? `${value}%` :
                        `${value} (Avg / Student)`,
                        compareMetric
                      ]}
                      labelFormatter={(label: any) => `${label} (${getDeptShortName(label)})`}
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px', fontSize: '10px' }}
                    />
                    <Bar
                      dataKey={
                        compareMetric === 'CGPA' ? 'avgCGPA' :
                        compareMetric === 'Attendance' ? 'avgAttendance' :
                        compareMetric === 'Projects' ? 'avgProjects' :
                        compareMetric === 'Certifications' ? 'avgCertifications' :
                        'avgResearch'
                      }
                      name={compareMetric}
                      fill={
                        compareMetric === 'CGPA' ? '#8b5cf6' :
                        compareMetric === 'Attendance' ? '#3b82f6' :
                        compareMetric === 'Projects' ? '#f59e0b' :
                        compareMetric === 'Certifications' ? '#ec4899' :
                        '#06b6d4'
                      }
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
          </div>

          <div className="flex items-center justify-between pt-6 border-t border-slate-200">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-xs font-bold text-white">04</span>
              <h2 className="text-sm font-serif font-bold text-slate-800 uppercase tracking-wider">Institution-Wide Analytics & Benchmarks</h2>
            </div>
            {/* Chart Tab Switcher */}
            <div className="flex gap-2 flex-wrap">
              {[
                { key: 'master', label: '🌐 All-in-One Master Trend' },
                { key: 'cgpa', label: '📈 CGPA Trend' },
                { key: 'attendance', label: '📊 Attendance Trend' },
                { key: 'backlog', label: '⚠️ Backlog Analysis' },
                { key: 'performance', label: '🏆 Year Performance' },
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setActiveChart(tab.key as any)}
                  className={`px-3 py-1 rounded-lg text-[10px] font-bold transition-all border cursor-pointer ${
                    activeChart === tab.key
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-900/20'
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:border-indigo-500/50 hover:text-indigo-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-1 mb-4">
            Compare metrics against the institution-wide distributions, activities, and risk parameters.
          </p>

          {/* ── Main Trading Chart Panel ── */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 my-4 text-slate-800">
            {activeChart === 'master' && (
              <>
                <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-200 flex-wrap gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-indigo-700 uppercase tracking-wider flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-indigo-600" /> All-in-One Student Performance Trend Hub
                    </h3>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Comprehensive multi-metric trajectory tracking CGPA, Attendance, Profile Score, Backlogs, and 100% Performance Tier Distributions.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="px-2.5 py-1 bg-indigo-50 border border-indigo-200 rounded-lg text-[10px] font-bold text-indigo-700 flex items-center gap-1">
                      <span>CGPA:</span>
                      <TrendBadge value={cgpaDelta} />
                    </div>
                    <div className="px-2.5 py-1 bg-cyan-50 border border-cyan-200 rounded-lg text-[10px] font-bold text-cyan-700 flex items-center gap-1">
                      <span>Attendance:</span>
                      <TrendBadge value={attDelta} unit="%" />
                    </div>
                    <div className="px-2.5 py-1 bg-purple-50 border border-purple-200 rounded-lg text-[10px] font-bold text-purple-700 flex items-center gap-1">
                      <span>Profile Score:</span>
                      <TrendBadge value={profileDelta} unit=" pts" />
                    </div>
                  </div>
                </div>
                <MasterStudentTrendChart data={masterTrendData} />
              </>
            )}

            {activeChart === 'cgpa' && (
              <>
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
                  <div>
                    <h3 className="text-xs font-serif font-bold text-indigo-400 uppercase tracking-wider">CGPA Progression — Semester by Semester</h3>
                    <p className="text-[10px] text-slate-400 mt-0.5">Tracks Avg CGPA (0-10 on Left Axis) and 100% Performance Tier Distribution (Right Axis) across all semesters</p>
                  </div>
                  <TrendBadge value={cgpaDelta} />
                </div>
                <div className="h-64 w-full">
                  <CGPATradingChart data={cgpaTradingData} />
                </div>
                <div className="flex gap-5 mt-3 flex-wrap">
                  {[
                    { color: '#6366f1', label: 'Avg CGPA (Left Y-Axis)', solid: true },
                    { color: '#10b981', label: 'Excellent (≥8.5)%', solid: true },
                    { color: '#3b82f6', label: 'Moderate (5.0-8.49)%', solid: true },
                    { color: '#f87171', label: 'Struggling (<5.0)%', solid: false },
                    { color: '#f59e0b', label: '7.0 CGPA target line', solid: false },
                  ].map((l, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-400">
                      <span className="w-8 border-t-2" style={{ borderColor: l.color, borderStyle: l.solid ? 'solid' : 'dashed' }} />
                      {l.label}
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeChart === 'attendance' && (
              <>
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
                  <div>
                    <h3 className="text-xs font-serif font-bold text-cyan-400 uppercase tracking-wider">Attendance Trend — Semester by Semester</h3>
                    <p className="text-[10px] text-slate-400 mt-0.5">Shows Avg Attendance % per semester and % of students falling below the 75% minimum threshold</p>
                  </div>
                  <TrendBadge value={attDelta} unit="%" />
                </div>
                <div className="h-64 w-full">
                  <AttendanceTradingChart data={attendanceTradingData} />
                </div>
                <div className="flex gap-5 mt-3 flex-wrap">
                  {[
                    { color: '#06b6d4', label: 'Avg Attendance %', solid: true },
                    { color: '#f87171', label: 'Students below 75%', solid: true },
                    { color: '#f59e0b', label: '75% Minimum threshold', solid: false },
                  ].map((l, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-400">
                      <span className="w-8 border-t-2" style={{ borderColor: l.color, borderStyle: l.solid ? 'solid' : 'dashed' }} />
                      {l.label}
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeChart === 'backlog' && (
              <>
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
                  <div>
                    <h3 className="text-xs font-serif font-bold text-rose-400 uppercase tracking-wider">Active Backlog Distribution — Across Semesters</h3>
                    <p className="text-[10px] text-slate-400 mt-0.5">Shows total active backlogs trend across semesters and academic year cohorts</p>
                  </div>
                </div>
                <div className="h-64 w-full">
                  <BacklogTrendChart data={backlogTrendData} />
                </div>
                <div className="flex gap-5 mt-3 flex-wrap">
                  {[
                    { color: '#f97316', label: 'Active Backlogs (Bar)', box: true },
                    { color: '#fb923c', label: 'Active Backlog Trend (Line)', solid: true },
                  ].map((l, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-400">
                      {(l as any).box
                        ? <span className="w-3 h-3 rounded-sm" style={{ background: l.color }} />
                        : <span className="w-8 border-t-2" style={{ borderColor: l.color }} />
                      }
                      {l.label}
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeChart === 'performance' && (
              <>
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
                  <div>
                    <h3 className="text-xs font-serif font-bold text-amber-400 uppercase tracking-wider">Year-over-Year Multi-Metric Performance</h3>
                    <p className="text-[10px] text-slate-400 mt-0.5">Compares Profile Score and CRT Avg across 1st → 4th year cohorts</p>
                  </div>
                </div>
                <div className="h-64 w-full">
                  <YearOverYearChart data={yoyData} />
                </div>
                <div className="flex gap-5 mt-3 flex-wrap">
                  {[
                    { color: '#a78bfa', label: 'Avg Profile Score', solid: true },
                    { color: '#fb923c', label: 'CRT Avg %', solid: true },
                  ].map((l, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-400">
                      <span className="w-8 border-t-2" style={{ borderColor: l.color, borderStyle: l.solid ? 'solid' : 'dashed' }} />
                      {l.label}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Row 1: Compact KPI Blocks with dynamic sparklines */}
          {/* Row 1: Compact KPI Blocks with dynamic sparklines */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {/* 1. Consolidated Backlogs Box */}
            <div 
              onClick={() => { setPbMetric('backlogs'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'backlogs' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-rose-600 uppercase tracking-wider block">BACKLOGS</span>
                  <p className="text-xl font-serif font-extrabold text-slate-900">{summary.studentsWithBacklogs !== undefined ? summary.studentsWithBacklogs : (summary.totalBacklogs ?? ((summary.totalIGrades || 0) + (summary.totalRGrades || 0)))}</p>
                </div>
                <div className="bg-rose-50 text-rose-600 border border-rose-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9.5px] text-slate-500 font-bold block">I Grade: {summary.totalIGrades || 0} | R Grade: {summary.totalRGrades || 0}</span>
                <TradingSparkline points={backlogPoints} color="#ef4444" id="backlogs" />
              </div>
            </div>

            {/* 2. Extra-Curricular */}
            <div 
              onClick={() => { setPbMetric('extracurricular'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'extracurricular' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-pink-600 uppercase tracking-wider block">EXTRA-CURRICULAR</span>
                  <p className="text-xl font-serif font-extrabold text-slate-900">{summary.totalExtraCurricular || 0}</p>
                </div>
                <div className="bg-pink-50 text-pink-600 border border-pink-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Star className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-500 block">Participants</span>
                <TradingSparkline points={[40, 55, 65, 80, 75, 90]} color="#ec4899" id="extra" />
              </div>
            </div>

            {/* 3. Co-Curricular */}
            <div 
              onClick={() => { setPbMetric('cocurricular'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'cocurricular' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-teal-600 uppercase tracking-wider block">CO-CURRICULAR</span>
                  <p className="text-xl font-serif font-extrabold text-slate-900">{summary.totalCoCurricular || 0}</p>
                </div>
                <div className="bg-teal-50 text-teal-600 border border-teal-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Activity className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-500 block">Participants</span>
                <TradingSparkline points={[30, 45, 55, 60, 70, 80]} color="#0d9488" id="co" />
              </div>
            </div>
          </div>

          {/* Row 2: 3-Card Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">

            {/* 7. Sports Participants */}
            <div 
              onClick={() => { setPbMetric('sports'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'sports' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-purple-600 uppercase tracking-wider block">SPORTS PARTICIPANTS</span>
                  <p className="text-xl font-serif font-extrabold text-slate-900">{summary.totalSports || 0}</p>
                </div>
                <div className="bg-purple-50 text-purple-600 border border-purple-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Star className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-500 block">Participants</span>
                <TradingSparkline points={[20, 30, 35, 45, 50, 60]} color="#8b5cf6" id="sports" />
              </div>
            </div>

            {/* 9. Managerial */}
            <div 
              onClick={() => { setPbMetric('managerial'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'managerial' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-blue-600 uppercase tracking-wider block">MANAGERIAL</span>
                  <p className="text-xl font-serif font-extrabold text-slate-900">{summary.totalManagerial || 0}</p>
                </div>
                <div className="bg-blue-50 text-blue-600 border border-blue-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Briefcase className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-500 block">Participants</span>
                <TradingSparkline points={[50, 60, 70, 65, 80, 90]} color="#3b82f6" id="managerial" />
              </div>
            </div>

            {/* 10. NSS / NCC */}
            <div 
              onClick={() => { setPbMetric('nss'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'nss' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider block">NSS / NCC</span>
                  <p className="text-xl font-serif font-extrabold text-slate-900">{summary.totalNssNcc || 0}</p>
                </div>
                <div className="bg-emerald-50 text-emerald-600 border border-emerald-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Shield className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-500 block">Participants</span>
                <TradingSparkline points={[10, 15, 20, 18, 25, 30]} color="#10b981" id="nss" />
              </div>
            </div>
          </div>

          {/* Row 3: Compact KPI Blocks */}
          <div className={`grid grid-cols-2 sm:grid-cols-2 ${(filterYear === '1' || filterYear === '2') ? 'md:grid-cols-3' : 'md:grid-cols-4'} gap-4 mt-4`}>
            {/* 11. GRE / IELTS */}
            <div 
              onClick={() => { setPbMetric('higherStudies'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'higherStudies' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-purple-600 uppercase tracking-wider block">GRE / IELTS</span>
                  <p className="text-xl font-serif font-extrabold text-slate-900">{summary.totalGreIelts || 0}</p>
                </div>
                <div className="bg-purple-50 text-purple-600 border border-purple-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <BookOpen className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-500 block">Qualified Students</span>
                <TradingSparkline points={[2, 5, 8, 10, 9, 12]} color="#8b5cf6" id="gre" />
              </div>
            </div>

            {/* 13. Certifications */}
            <div 
              onClick={() => { setPbMetric('certifications'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'certifications' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-orange-600 uppercase tracking-wider block">CERTIFICATIONS</span>
                  <p className="text-xl font-serif font-extrabold text-slate-900">{summary.totalCertifications || 0}</p>
                </div>
                <div className="bg-orange-50 text-orange-600 border border-orange-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Award className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-500 font-bold block">
                  {summary.totalCertificationParticipants !== undefined || summary.totalCertificationsParticipants !== undefined
                    ? `${summary.totalCertificationParticipants ?? summary.totalCertificationsParticipants} Participants`
                    : 'Total Certifications'}
                </span>
                <TradingSparkline points={[100, 200, 350, 500, 450, 600]} color="#f97316" id="certs" />
              </div>
            </div>

            {/* 14. CRT Performance (Only for 3rd/4th Years / All Years) */}
            {filterYear !== '1' && filterYear !== '2' && (
              <div 
                onClick={() => { setPbMetric('crt'); setPbPath([]); }}
                className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'crt' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
              >
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <span className="text-[9px] font-bold text-blue-600 uppercase tracking-wider block">CRT PERFORMANCE (Avg)</span>
                    <p className="text-xl font-serif font-extrabold text-slate-900">{summary.avgCrtPerformance || 0}%</p>
                  </div>
                  <div className="bg-blue-50 text-blue-600 border border-blue-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                    <TrendingUp className="h-4.5 w-4.5" />
                  </div>
                </div>
                <div className="space-y-1 mt-2">
                  <span className="text-[9px] text-slate-500 block">Average Score</span>
                  <TradingSparkline points={crtPoints.length > 1 ? crtPoints : [60, 65, 70, 75, 72, 80]} color="#3b82f6" id="crt" />
                </div>
              </div>
            )}

            {/* 15. Projects */}
            <div 
              onClick={() => { setPbMetric('projects'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'projects' ? 'border-indigo-500 bg-indigo-50/50 shadow-md' : 'border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wider block">PROJECTS</span>
                  <p className="text-xl font-serif font-extrabold text-slate-900">{summary.totalProjects || 0}</p>
                </div>
                <div className="bg-emerald-50 text-emerald-600 border border-emerald-200 p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <FolderClosed className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-500 block">Total Projects</span>
                <TradingSparkline points={[20, 35, 55, 80, 100, 135]} color="#10b981" id="projects" />
              </div>
            </div>
          </div>

          {/* ── Semester-over-Semester Multi-Aspect Progression Analytics ── */}
          <div className="my-6">
            <SemesterAspectsProgression
              department={filterDept || 'ALL'}
              year={filterYear || 'ALL'}
            />
          </div>

          {/* Row 2 of Charts */}
          <div className={`grid grid-cols-1 ${(filterYear === '1' || filterYear === '2') ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-6 my-6`}>

            {/* Activity Percentage */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between text-slate-800">
              <h3 className="text-xs font-serif font-bold text-blue-600 uppercase tracking-wider mb-2 text-center">Activity Percentage</h3>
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
                        {activityPercentage.map((entry: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-[50%] space-y-1.5 text-[9px]">
                  {activityPercentage.map((item: any, idx: number) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                      <span className="text-slate-500 truncate font-semibold">{item.name}</span>
                      <span className="font-extrabold text-slate-900 ml-auto">{item.value}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Academic Performance Mix */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between text-slate-800">
              <h3 className="text-xs font-serif font-bold text-pink-600 uppercase tracking-wider mb-2 text-center">Academic Performance Mix</h3>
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
                        {academicPerformanceMix.map((entry: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-[50%] space-y-1.5 text-[9px]">
                  {academicPerformanceMix.map((item: any, idx: number) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                      <span className="text-slate-500 truncate font-semibold">{item.name}</span>
                      <span className="font-extrabold text-slate-900 ml-auto">{item.value}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* CRT Performance Distribution - Only for 3rd/4th Years / All Years */}
            {filterYear !== '1' && filterYear !== '2' && (
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                <h3 className="text-xs font-serif font-bold text-orange-600 uppercase tracking-wider mb-4 text-center">CRT Performance Distribution</h3>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={crtPerformanceDistribution} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="range" stroke="#64748b" fontSize={9} />
                      <YAxis stroke="#64748b" fontSize={9} />
                      <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px', fontSize: '10px' }} />
                      <Bar
                        dataKey="count"
                        fill="#f97316"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={true}
                        animationDuration={2000}
                        animationEasing="ease-in-out"
                      >
                        {crtPerformanceDistribution.map((_: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#f97316' : '#fdba74'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Section - Risk Analysis Table & Overall Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 my-6">
            {/* Risk Analysis Table */}
            <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="border-l-4 border-l-red-500 pl-3 mb-4">
                <h3 className="text-xs font-serif font-bold text-red-600 uppercase tracking-wider">Risk Analysis - Students Requiring Attention</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                      <th className="py-2.5 px-3">PARAMETER</th>
                      <th className="py-2.5 px-3">CONDITION</th>
                      <th className="py-2.5 px-3">HIGH RISK (🔴)</th>
                      <th className="py-2.5 px-3">MODERATE RISK (🟡)</th>
                      <th className="py-2.5 px-3">GOOD (🟢)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('risk'); setPbPath(['Low Attendance']); }}
                    >
                      <td className="py-2.5 px-3 font-semibold">Attendance</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&lt; 75%</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.attendance?.highCount ?? 0} ({data?.riskAnalysis?.attendance?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-amber-600 font-semibold">
                        {data?.riskAnalysis?.attendance?.modCount ?? 0} ({data?.riskAnalysis?.attendance?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-emerald-600 font-semibold">
                        {data?.riskAnalysis?.attendance?.goodCount ?? 0} ({data?.riskAnalysis?.attendance?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('risk'); setPbPath(['Low Academic Performance']); }}
                    >
                      <td className="py-2.5 px-3 font-semibold">CGPA</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&lt; 6.5</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.cgpa?.highCount ?? 0} ({data?.riskAnalysis?.cgpa?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-amber-600 font-semibold">
                        {data?.riskAnalysis?.cgpa?.modCount ?? 0} ({data?.riskAnalysis?.cgpa?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-emerald-600 font-semibold">
                        {data?.riskAnalysis?.cgpa?.goodCount ?? 0} ({data?.riskAnalysis?.cgpa?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('backlogs'); setPbPath([]); }}
                    >
                      <td className="py-2.5 px-3 font-semibold">I Grades</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&gt; 2</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.igrades?.highCount ?? 0} ({data?.riskAnalysis?.igrades?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-amber-600 font-semibold">
                        {data?.riskAnalysis?.igrades?.modCount ?? 0} ({data?.riskAnalysis?.igrades?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-emerald-600 font-semibold">
                        {data?.riskAnalysis?.igrades?.goodCount ?? 0} ({data?.riskAnalysis?.igrades?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('risk'); setPbPath(['High Backlogs']); }}
                    >
                      <td className="py-2.5 px-3 font-semibold">R Grades</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&gt; 1</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.rgrades?.highCount ?? 0} ({data?.riskAnalysis?.rgrades?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-amber-600 font-semibold">
                        {data?.riskAnalysis?.rgrades?.modCount ?? 0} ({data?.riskAnalysis?.rgrades?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-emerald-600 font-semibold">
                        {data?.riskAnalysis?.rgrades?.goodCount ?? 0} ({data?.riskAnalysis?.rgrades?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('crt'); setPbPath([]); }}
                    >
                      <td className="py-2.5 px-3 font-semibold">CRT Performance</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&lt; 50%</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.crt?.highCount ?? 0} ({data?.riskAnalysis?.crt?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-amber-600 font-semibold">
                        {data?.riskAnalysis?.crt?.modCount ?? 0} ({data?.riskAnalysis?.crt?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-emerald-600 font-semibold">
                        {data?.riskAnalysis?.crt?.goodCount ?? 0} ({data?.riskAnalysis?.crt?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <span className="text-[10px] text-slate-500 block mt-4 italic">
                Note: All percentages are calculated based on total strength.
              </span>
            </div>

            {/* Overall Summary Row */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-serif font-bold text-slate-800 uppercase tracking-wider mb-4 text-center border-b border-slate-200 pb-2">Overall Summary</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex items-center gap-2.5">
                    <Users className="h-5 w-5 text-blue-600" />
                    <div>
                      <span className="text-[9px] text-slate-500 font-bold uppercase block">TOTAL STUDENTS</span>
                      <p className="text-sm font-serif font-extrabold text-slate-900">{summary.totalStudents || 0}</p>
                    </div>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex items-center gap-2.5">
                    <Target className="h-5 w-5 text-emerald-600" />
                    <div>
                      <span className="text-[9px] text-slate-500 font-bold uppercase block">AVG PROFILE SCORE</span>
                      <p className="text-sm font-serif font-extrabold text-slate-900">{summary.avgProfileScore || summary.overallAverageScore || 0}</p>
                      <span className="text-[8px] text-slate-500 font-semibold">Points / 100</span>
                    </div>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex items-center gap-2.5">
                    <GraduationCap className="h-5 w-5 text-purple-600" />
                    <div>
                      <span className="text-[9px] text-slate-500 font-bold uppercase block">HIGHER STUDIES</span>
                      <p className="text-sm font-serif font-extrabold text-slate-900">{summary.higherStudiesPct || 0}%</p>
                      <span className="text-[8px] text-slate-500 font-semibold">{summary.totalGreIelts || 0} Students</span>
                    </div>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 flex items-center gap-2.5">
                    <TrendingUp className="h-5 w-5 text-cyan-600" />
                    <div>
                      <span className="text-[9px] text-slate-500 font-bold uppercase block">EMPLOYABILITY INDEX</span>
                      <p className="text-sm font-serif font-extrabold text-slate-900">{summary.employabilityIndex || 0}%</p>
                      <span className={`text-[8px] font-bold ${(summary.employabilityIndex || 0) >= 85 ? 'text-emerald-600' : (summary.employabilityIndex || 0) >= 70 ? 'text-amber-600' : 'text-rose-600'}`}>{summary.employabilityLabel || 'Poor'}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="text-right text-[10px] text-slate-500 mt-4 font-medium">
                Last Updated: {data?.lastUpdated ? new Date(data.lastUpdated).toLocaleString() : new Date().toLocaleString()}
              </div>
            </div>
          </div>

        </>
      )}

      {/* Student Details modal drawer */}
      {activeStudent && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto relative border border-slate-200 shadow-2xl flex flex-col text-slate-800">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-serif font-bold text-slate-900 tracking-wide">{activeStudent.name}</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{activeStudent.rollNumber} • {activeStudent.department} • Section {activeStudent.section}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveStudent(null)}
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-6 overflow-y-auto">
              {/* Academic Overview */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 p-4 rounded-2xl">
                <div>
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">CGPA (Current)</div>
                  <div className="text-sm font-serif font-extrabold text-slate-900 mt-0.5">{activeStudent.cgpa?.toFixed(2) || '0.00'}</div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Attendance</div>
                  <div className="text-sm font-serif font-extrabold text-slate-900 mt-0.5">{activeStudent.attendancePct?.toFixed(1) || '0.0'}%</div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Total Backlogs</div>
                  <div className="text-sm font-serif font-extrabold text-slate-900 mt-0.5">{activeStudent.backlogsCount || 0}</div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Employability Index</div>
                  <div className="text-sm font-serif font-extrabold text-slate-900 mt-0.5">{activeStudent.overallScore || 0}%</div>
                </div>

                {/* Backlog details if any */}
                {(activeStudent.backlogsHistory && activeStudent.backlogsHistory.length > 0) && (
                  <div className="col-span-2 md:col-span-4 mt-3 pt-3 border-t border-slate-200">
                    <div className="text-[9px] text-rose-600 font-bold uppercase tracking-wider mb-2">Backlogs Breakdown</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeStudent.backlogsHistory.map((back: any, i: number) => (
                        <div key={i} className="bg-rose-50 border border-rose-200 p-2 rounded-xl text-[10px] flex items-center justify-between">
                          <div>
                            <span className="font-bold text-slate-800">{back.subjectCode}</span>
                            <span className="text-slate-500 block">{back.subjectName}</span>
                          </div>
                          <span className={`px-2 py-0.5 rounded font-black ${back.grade === 'I' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'}`}>{back.grade} Grade</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Academic & Higher Studies Overview */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 p-4 rounded-2xl">
                <div>
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Standing</div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">{activeStudent.activeBacklogs === 0 ? 'Good Standing' : `${activeStudent.activeBacklogs} Active Backlogs`}</div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Attendance Status</div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">{activeStudent.attendancePct >= 75 ? 'Regular (≥75%)' : 'Shortage (<75%)'}</div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Higher Studies Qualified</div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">{activeStudent.higherStudiesEligible ? 'Qualified (GRE/IELTS)' : 'No'}</div>
                </div>
              </div>

              {/* Certifications */}
              {(activeStudent.certifications && activeStudent.certifications.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Award className="h-3.5 w-3.5 text-indigo-600" />
                    Certifications ({activeStudent.certifications.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.certifications.map((cert: any, i: number) => {
                      const fileUrl = getFileUrl(cert);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/40 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{cert.certificateName || cert.title || 'Certification'}</div>
                            <div className="text-[10px] text-slate-500">{cert.issuer || cert.organizationName || ''}{cert.issueDate ? ` • ${cert.issueDate}` : ''}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {fileUrl ? (
                              <button
                                onClick={() => setDocPreview({ url: fileUrl, title: cert.certificateName || cert.title || 'Certificate' })}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 transition-colors"
                              >
                                <Eye className="h-3 w-3" /> Preview
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                            )}
                            <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold border ${
                              cert.status === 'VERIFIED' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' :
                              cert.status === 'REJECTED' ? 'bg-rose-50 border-rose-200 text-rose-700' :
                              'bg-amber-50 border-amber-200 text-amber-700'
                            }`}>{cert.status || 'PENDING'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Achievements */}
              {(activeStudent.achievements && activeStudent.achievements.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Star className="h-3.5 w-3.5 text-indigo-600" />
                    Achievements ({activeStudent.achievements.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.achievements.map((ach: any, i: number) => {
                      const fileUrl = getFileUrl(ach);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-indigo-50/40 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{ach.title || 'Achievement'}</div>
                            <div className="text-[10px] text-slate-500">{ach.type || ''}{ach.issuer || ach.organizationName ? ` • ${ach.issuer || ach.organizationName}` : ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: ach.title || 'Achievement' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Projects */}
              {(activeStudent.projects && activeStudent.projects.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <FolderClosed className="h-3.5 w-3.5 text-blue-500" />
                    Projects ({activeStudent.projects.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.projects.map((proj: any, i: number) => {
                      const fileUrl = getFileUrl(proj);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/40 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{proj.title || 'Project'}</div>
                            <div className="text-[10px] text-slate-500">{proj.type || proj.projectType || ''}{proj.description ? ` • ${proj.description.substring(0, 60)}` : ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: proj.title || 'Project' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-blue-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Extra-Curriculars */}
              {(activeStudent.extraCurriculars && activeStudent.extraCurriculars.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Star className="h-3.5 w-3.5 text-pink-500" />
                    Extra-Curricular Activities ({activeStudent.extraCurriculars.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.extraCurriculars.map((item: any, i: number) => {
                      const fileUrl = getFileUrl(item);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-pink-200 bg-pink-50/40 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{item.activityName || item.title || 'Extra-Curricular'}</div>
                            <div className="text-[10px] text-slate-500">{item.category || item.level || ''}{item.organizationName ? ` • ${item.organizationName}` : ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: item.activityName || item.title || 'Proof Document' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-pink-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-pink-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Co-Curriculars */}
              {(activeStudent.coCurriculars && activeStudent.coCurriculars.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 text-teal-500" />
                    Co-Curricular Activities ({activeStudent.coCurriculars.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.coCurriculars.map((item: any, i: number) => {
                      const fileUrl = getFileUrl(item);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/40 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{item.activityName || item.title || 'Co-Curricular'}</div>
                            <div className="text-[10px] text-slate-500">{item.category || item.level || ''}{item.organizationName ? ` • ${item.organizationName}` : ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: item.activityName || item.title || 'Proof Document' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-teal-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Sports & Fitness */}
              {(activeStudent.sportsActivities && activeStudent.sportsActivities.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Star className="h-3.5 w-3.5 text-purple-500" />
                    Sports & Fitness ({activeStudent.sportsActivities.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.sportsActivities.map((item: any, i: number) => {
                      const fileUrl = getFileUrl(item);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-purple-200 bg-purple-50/40 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{item.activityName || item.title || 'Sports Activity'}</div>
                            <div className="text-[10px] text-slate-500">{item.level || item.category || ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: item.activityName || item.title || 'Proof Document' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-purple-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Leadership & Managerial Activities */}
              {(activeStudent.leadershipActivities && activeStudent.leadershipActivities.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Briefcase className="h-3.5 w-3.5 text-blue-600" />
                    Leadership & Managerial ({activeStudent.leadershipActivities.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.leadershipActivities.map((item: any, i: number) => {
                      const fileUrl = getFileUrl(item);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/40 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{item.role || item.title || 'Leadership Role'}</div>
                            <div className="text-[10px] text-slate-500">{item.organizationName || item.category || ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: item.role || item.title || 'Appointment Letter' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-blue-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Empty state for no records */}
              {(!activeStudent.certifications?.length && !activeStudent.achievements?.length && !activeStudent.projects?.length && !activeStudent.extraCurriculars?.length && !activeStudent.coCurriculars?.length && !activeStudent.sportsActivities?.length && !activeStudent.leadershipActivities?.length) && (
                <div className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-xs text-slate-500 italic">
                  No certifications, achievements, projects or activities found for this student in the current view.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Lightbox */}
      {docPreview && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="relative flex h-[88vh] w-full max-w-4xl flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50 text-slate-900">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-bold truncate max-w-md">{docPreview.title}</h3>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={docPreview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Full Screen
                </a>
                <button
                  onClick={() => setDocPreview(null)}
                  className="rounded-xl bg-slate-100 p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-900 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-3 overflow-hidden flex items-center justify-center">
              {docPreview.url.match(/\.(jpg|jpeg|png|webp|gif)$/i) ? (
                <img src={docPreview.url} alt={docPreview.title} className="max-h-full max-w-full object-contain rounded-xl shadow-md" />
              ) : (
                <iframe src={docPreview.url} title={docPreview.title} className="h-full w-full rounded-xl border border-slate-200 bg-white" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InstitutionDashboard;
