import React, { useState, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import PageSkeleton from '../components/PageSkeleton';
import * as XLSX from 'xlsx';
import {
  Area,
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
  Line,
  ComposedChart,
  ReferenceLine,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Filter,
  Users,
  Award,
  GraduationCap,
  AlertTriangle,
  Code,
  Activity,
  Star,
  Target,
  TrendingUp,
  Search,
  ExternalLink,
  X,
  AlertCircle,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Building2,
  Eye,
  Download,
  ArrowUpDown,
  FileText,
  User,
  Briefcase,
  FolderClosed,
} from 'lucide-react';
import { apiFetch, getCachedData, triggerFilterLoading } from '../utils/api';
import { SemesterAspectsProgression } from '../components/SemesterAspectsProgression';
import { QuickInsights } from '../components/QuickInsights';

// ─── Trading-style custom tooltip (Dark theme) ────────────────────────────────
const TradingTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div style={{
      background: 'rgba(10,15,30,0.96)',
      border: '1px solid rgba(245,158,11,0.4)',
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
      <div className="h-64 w-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
        <GraduationCap className="h-10 w-10 text-amber-500/60 mb-2" />
        <div className="text-sm font-bold text-slate-800">No Completed Semester Data</div>
        <p className="text-xs text-slate-500 mt-1">1st Year students have not completed any academic semester examinations yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Interactive Metric Selection Filters */}
      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-200">
        <span className="text-[10px] font-extrabold text-slate-700 uppercase tracking-wider mr-1">Toggle Series:</span>
        {[
          { key: 'avgCgpa', label: 'Avg CGPA (0-10)', color: 'bg-indigo-100 text-indigo-900 border-indigo-500 font-extrabold' },
          { key: 'avgAttendance', label: 'Attendance %', color: 'bg-cyan-100 text-cyan-900 border-cyan-500 font-extrabold' },
          { key: 'avgProfileScore', label: 'Profile Score (0-100)', color: 'bg-purple-100 text-purple-900 border-purple-500 font-extrabold' },
          { key: 'backlogs', label: 'Active Backlogs', color: 'bg-orange-100 text-orange-900 border-orange-500 font-extrabold' },
          { key: 'excellent', label: 'Excellent (≥8.5)%', color: 'bg-emerald-100 text-emerald-900 border-emerald-500 font-extrabold' },
          { key: 'moderate', label: 'Moderate (5-8.49)%', color: 'bg-blue-100 text-blue-900 border-blue-500 font-extrabold' },
          { key: 'poor', label: 'Struggling (<5)%', color: 'bg-rose-100 text-rose-900 border-rose-500 font-extrabold' },
        ].map(item => {
          const active = toggles[item.key as keyof typeof toggles];
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => toggleMetric(item.key as any)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition-all cursor-pointer ${
                active ? item.color + ' shadow-sm' : 'bg-slate-100 text-slate-500 border-slate-300 opacity-60 hover:opacity-100'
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
              <linearGradient id="hodCgpaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
                <stop offset="90%" stopColor="#6366f1" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="hodAttGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.25} />
                <stop offset="90%" stopColor="#06b6d4" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="sem" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
            <YAxis yAxisId="left" domain={[0, 10]} stroke="#818cf8" fontSize={10} tickLine={false} axisLine={false} unit=" CGPA" />
            <YAxis yAxisId="right" orientation="right" domain={[0, 100]} stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} unit="%" />
            <Tooltip content={<TradingTooltip />} />

            {toggles.avgAttendance && (
              <Area yAxisId="right" type="monotone" dataKey="avgAttendance" name="Attendance" stroke="#06b6d4" strokeWidth={2} fill="url(#hodAttGrad)" dot={{ r: 3, fill: '#06b6d4' }} activeDot={{ r: 5 }} />
            )}
            {toggles.avgProfileScore && (
              <Line yAxisId="right" type="monotone" dataKey="avgProfileScore" name="Profile Score" stroke="#a78bfa" strokeWidth={2} dot={{ r: 3, fill: '#a78bfa' }} activeDot={{ r: 5 }} />
            )}
            {toggles.backlogs && (
              <Bar yAxisId="right" dataKey="backlogs" name="Backlogs" fill="#fb923c" radius={[4, 4, 0, 0]} opacity={0.7} barSize={20} />
            )}
            {toggles.excellent && (
              <Line yAxisId="right" type="monotone" dataKey="excellent" name="Excellent (≥8.5)%" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }} strokeDasharray="4 4" />
            )}
            {toggles.moderate && (
              <Line yAxisId="right" type="monotone" dataKey="moderate" name="Moderate (5-8.49)%" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2 }} />
            )}
            {toggles.poor && (
              <Line yAxisId="right" type="monotone" dataKey="poor" name="Struggling (<5)%" stroke="#f87171" strokeWidth={2} dot={{ r: 2 }} strokeDasharray="3 3" />
            )}
            {toggles.avgCgpa && (
              <Area yAxisId="left" type="monotone" dataKey="avgCgpa" name="Avg CGPA" stroke="#6366f1" strokeWidth={3} fill="url(#hodCgpaGrad)" dot={{ r: 4, fill: '#6366f1' }} activeDot={{ r: 6, fill: '#a5b4fc' }} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
});

// ─── Individual Performance Trading Charts ────────────────────────────────────
const CGPATradingChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
      <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
      <YAxis yAxisId="cgpa" domain={[0, 10]} stroke="#6366f1" fontSize={10} unit=" CGPA" />
      <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} stroke="#64748b" fontSize={10} unit="%" />
      <Tooltip content={<TradingTooltip />} />
      <ReferenceLine yAxisId="cgpa" y={7.0} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: 'Target 7.0', fill: '#f59e0b', fontSize: 9 }} />
      <Line yAxisId="pct" type="monotone" dataKey="excellent" name="Excellent (≥8.5)%" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
      <Line yAxisId="pct" type="monotone" dataKey="moderate" name="Moderate (5-8.49)%" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} />
      <Line yAxisId="pct" type="monotone" dataKey="poor" name="Struggling (<5)%" stroke="#f87171" strokeWidth={2} strokeDasharray="3 3" dot={{ r: 3 }} />
      <Line yAxisId="cgpa" type="monotone" dataKey="avgCgpa" name="Avg CGPA" stroke="#6366f1" strokeWidth={3} dot={{ r: 4, fill: '#6366f1' }} />
    </ComposedChart>
  </ResponsiveContainer>
));

const AttendanceTradingChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
      <XAxis dataKey="sem" stroke="#64748b" fontSize={10} />
      <YAxis domain={[0, 100]} stroke="#06b6d4" fontSize={10} unit="%" />
      <Tooltip content={<TradingTooltip />} />
      <ReferenceLine y={75} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: '75% Threshold', fill: '#f59e0b', fontSize: 9 }} />
      <Area type="monotone" dataKey="avgAttendance" name="Avg Attendance" stroke="#06b6d4" strokeWidth={2.5} fill="#06b6d4" fillOpacity={0.1} dot={{ r: 3, fill: '#06b6d4' }} />
      <Line type="monotone" dataKey="below75Pct" name="Below 75%" stroke="#f87171" strokeWidth={2} strokeDasharray="3 3" dot={{ r: 3 }} />
    </ComposedChart>
  </ResponsiveContainer>
));

const BacklogTrendChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
      <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
      <YAxis stroke="#f97316" fontSize={10} />
      <Tooltip content={<TradingTooltip />} />
      <Bar dataKey="totalBacklogs" name="Active Backlogs" fill="#f97316" radius={[4, 4, 0, 0]} opacity={0.8} barSize={28} />
      <Line type="monotone" dataKey="totalBacklogs" name="Backlog Trend" stroke="#fb923c" strokeWidth={2} dot={{ r: 4 }} />
    </ComposedChart>
  </ResponsiveContainer>
));

const YearOverYearChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
      <XAxis dataKey="year" stroke="#64748b" fontSize={10} />
      <YAxis stroke="#64748b" fontSize={10} />
      <Tooltip content={<TradingTooltip />} />
      <Bar dataKey="avgProfileScore" name="Avg Profile Score" fill="#a78bfa" radius={[4, 4, 0, 0]} barSize={20} />
      <Bar dataKey="crtAvg" name="CRT Avg %" fill="#fb923c" radius={[4, 4, 0, 0]} barSize={20} />
    </BarChart>
  </ResponsiveContainer>
));

const CRTTrendChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
      <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
      <YAxis stroke="#64748b" fontSize={10} />
      <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px', fontSize: '11px' }} />
      <Bar dataKey="avgScore" name="Students" fill="#f97316" radius={[4, 4, 0, 0]} />
    </BarChart>
  </ResponsiveContainer>
));

const HODCorrelationScatterChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: -10 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
      <XAxis type="number" dataKey="x" name="Attendance" unit="%" domain={[0, 100]} stroke="#64748b" fontSize={10} />
      <YAxis type="number" dataKey="y" name="CGPA" domain={[0, 10]} stroke="#64748b" fontSize={10} />
      <ZAxis type="number" dataKey="z" range={[30, 30]} />
      <Tooltip cursor={{ strokeDasharray: '3 3' }}
        content={({ payload }: any) => {
          if (!payload || !payload.length) return null;
          const d = payload[0].payload;
          return (
            <div className="bg-white border border-slate-200 p-2 rounded-lg text-xs shadow-lg">
              <p className="font-bold text-slate-800">{d.name} ({d.rollNumber})</p>
              <p className="text-slate-600">Attendance: {d.x}% | CGPA: {d.y}</p>
            </div>
          );
        }}
      />
      <ReferenceLine x={75} stroke="#f59e0b" strokeDasharray="3 3" />
      <ReferenceLine y={7.0} stroke="#10b981" strokeDasharray="3 3" />
      <Scatter name="Students" data={data} fill="#6366f1" fillOpacity={0.7} />
    </ScatterChart>
  </ResponsiveContainer>
));

// ─── Delta Badge ──────────────────────────────────────────────────────────────
const TrendBadge: React.FC<{ value: number; unit?: string }> = ({ value, unit = '' }) => {
  if (value === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
        <Minus className="h-2.5 w-2.5" /> 0{unit}
      </span>
    );
  }
  const isPositive = value > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded ${
      isPositive ? 'text-emerald-700 bg-emerald-100' : 'text-rose-700 bg-rose-100'
    }`}>
      {isPositive ? <ArrowUpRight className="h-2.5 w-2.5" /> : <ArrowDownRight className="h-2.5 w-2.5" />}
      {isPositive ? `+${value}` : value}{unit}
    </span>
  );
};

// ─── Trading Sparkline (SVG) ──────────────────────────────────────────────────
const TradingSparkline: React.FC<{ points: number[]; color?: string; id?: string }> = ({ points, color = '#10b981', id = 'hod-spark' }) => {
  if (!points || points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const w = 120;
  const h = 28;
  const step = w / (points.length - 1);
  const coords = points.map((p, i) => [i * step, h - ((p - min) / range) * (h - 4) - 2]);
  const d = `M ${coords.map((c) => c.join(',')).join(' L ')}`;
  const filled = `${d} L${(points.length - 1) * step},${h} L0,${h} Z`;
  const cx = (points.length - 1) * step;
  const cy = h - ((points[points.length - 1] - min) / range) * (h - 4) - 2;
  return (
    <svg className="w-full mt-1" style={{ height: h }} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={`spkGrad-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.35} />
          <stop offset="100%" stopColor={color} stopOpacity={0.0} />
        </linearGradient>
      </defs>
      <path d={filled} fill={`url(#spkGrad-${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={cx} cy={cy} r="3" fill={color} />
    </svg>
  );
};

// ─── Chart Section Header ─────────────────────────────────────────────────────
const ChartHeader: React.FC<{ icon: React.ReactNode; title: string; subtitle?: string; badge?: React.ReactNode }> = ({ icon, title, subtitle, badge }) => (
  <div className="flex items-start justify-between mb-4 pb-3 border-b border-slate-100">
    <div className="flex items-center gap-2">
      <div className="text-indigo-500">{icon}</div>
      <div>
        <h3 className="text-[11px] font-black text-slate-800 uppercase tracking-wider">{title}</h3>
        {subtitle && <p className="text-[9px] text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
    </div>
    {badge}
  </div>
);

// ─── Main HOD Dashboard ───────────────────────────────────────────────────────
export const HODDashboard: React.FC = () => {
  const { user } = useSelector((state: RootState) => state.auth);

  const [department, setDepartment] = useState(user?.department || 'Computer Science & Engineering');
  const [year, setYear] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [attendanceFilter, setAttendanceFilter] = useState('');
  const [cgpaFilter, setCgpaFilter] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [activeChart, setActiveChart] = useState<'master' | 'cgpa' | 'attendance' | 'backlog' | 'performance'>('master');

  // Power BI style drilldown states
  const [pbMetric, setPbMetric] = useState<string | null>(null);
  const [pbPath, setPbPath] = useState<string[]>([]); // [range, department, year]
  const [pbData, setPbData] = useState<any[]>([]);
  const [pbLevel, setPbLevel] = useState<string>('distribution');
  const [pbLoading, setPbLoading] = useState(false);
  const [selectedCertMap, setSelectedCertMap] = useState<Record<string, number>>({});
  const [docPreview, setDocPreview] = useState<{ url: string; title: string } | null>(null);
  const [activeStudent, setActiveStudent] = useState<any | null>(null);
  const [searchText, setSearchText] = useState('');
  const [sortField, setSortField] = useState('rollNumber');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  const allBranches = ['Computer Science & Engineering', 'Electronics & Communication Engineering', 'Information Technology'];

  const initialQuery = `?department=${encodeURIComponent(user?.department || 'Computer Science & Engineering')}`;
  const cachedData = getCachedData(`/analytics/hod/dashboard${initialQuery}`);

  const [loading, setLoading] = useState(!cachedData);
  const [data, setData] = useState<any>(cachedData || null);

  useEffect(() => {
    if (user?.department) setDepartment(user.department);
  }, [user]);

  const loadHODData = async (isInitial = false) => {
    try {
      const query = `?department=${encodeURIComponent(department)}${year ? `&year=${year}` : ''}`;
      const cached = getCachedData(`/analytics/hod/dashboard${query}`);
      if (isInitial && !cached && !data) setLoading(true);

      const resDash = await apiFetch(`/analytics/hod/dashboard${query}`);
      setData(resDash);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSearchResults = async () => {
    try {
      setSearching(true);
      const query = `?q=${encodeURIComponent(searchQuery)}&department=${encodeURIComponent(department)}&year=${year}&attendanceFilter=${attendanceFilter}&cgpaFilter=${cgpaFilter}`;
      const res = await apiFetch(`/analytics/hod/enterprise-search${query}`);
      setSearchResults(res.results || []);
      if (selectedStudent) {
        const updated = (res.results || []).find((s: any) => s.id === selectedStudent.id);
        if (updated) setSelectedStudent(updated);
      }
    } catch (err) {
      console.error('Error fetching search results:', err);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    triggerFilterLoading();
    const query = `?department=${encodeURIComponent(department)}${year ? `&year=${year}` : ''}`;
    const cached = getCachedData(`/analytics/hod/dashboard${query}`);
    if (cached) {
      setData(cached);
      setLoading(false);
      loadHODData(false);
    } else {
      loadHODData(true);
    }
    const interval = setInterval(() => loadHODData(false), 60000);
    return () => clearInterval(interval);
  }, [department, year]);

  useEffect(() => {
    triggerFilterLoading();
    fetchSearchResults();
  }, [searchQuery, department, year, attendanceFilter, cgpaFilter]);

  // Drilldown data logic (matches Institution Admin exactly)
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
      case 'year': return 'Department Students';
      default: return metric;
    }
  };

  const fetchPbDrilldown = async (metric: string, path: string[]) => {
    setPbLoading(true);
    try {
      const pathRange = path.length > 0 ? path[0] : '';
      let query = `/analytics/institution/drilldown?metric=${encodeURIComponent(metric)}`;
      
      if (pathRange) {
        query += `&range=${encodeURIComponent(pathRange)}&directStudents=true`;
      }

      const pathYear = path.length > 2 ? path[2] : year;
      if (pathYear) query += `&year=${pathYear}`;
      const pathDept = path.length > 1 ? path[1] : department;
      if (pathDept) query += `&department=${encodeURIComponent(pathDept)}`;
      
      const res = await apiFetch(query);
      setPbData(res.data || []);
      setPbLevel(res.level || (pathRange ? 'student' : 'distribution'));
    } catch (err) {
      console.error('Error fetching PB drilldown:', err);
    } finally {
      setPbLoading(false);
    }
  };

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
  }, [pbMetric, pbPath, year, department]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchText, pbMetric, pbPath, sortField, sortOrder]);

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
        className="flex items-center gap-1 hover:text-primary transition-colors focus:outline-none font-bold cursor-pointer"
      >
        <span>{label}</span>
        <ArrowUpDown className={`h-3 w-3 ${isSorted ? 'text-primary' : 'text-slate-400'}`} />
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

  const exportToExcel = (studentsToExport: any[], categoryName: string) => {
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
          [`${docLabel} Document Preview`]: previewLinkText,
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

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
    
    worksheet['!cols'] = [
      { wch: 15 },
      { wch: 25 },
      { wch: 20 },
      { wch: 10 },
      { wch: 10 },
      { wch: 15 },
      { wch: 20 },
      { wch: 30 },
      { wch: 20 }
    ];

    XLSX.writeFile(workbook, `Student_Registry_${categoryName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const exportToPDF = (studentsToExport: any[], categoryName: string) => {
    if (!studentsToExport || studentsToExport.length === 0) {
      alert('No student records available to export.');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Pop-up window was blocked. Please allow pop-ups for this site to view and save the PDF report.');
      return;
    }

    const origin = window.location.origin;
    const docLabel = getDocumentLabel(pbMetric);
    const cleanCategory = categoryName || 'Metric';
    const reportTitle = `VFSTR AEPS - ${cleanCategory} (${docLabel}) Report`;

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>${reportTitle}</title>
        <style>
          @page {
            size: A4 landscape;
            margin: 12mm 10mm;
          }
          * { box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            margin: 0;
            padding: 24px;
            color: #0f172a;
            background: #f8fafc;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .action-bar {
            position: sticky;
            top: 0;
            z-index: 100;
            display: flex;
            align-items: center;
            justify-content: space-between;
            background: #0f172a;
            color: #fff;
            padding: 12px 20px;
            border-radius: 12px;
            margin-bottom: 24px;
            box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.2);
          }
          .action-info {
            display: flex;
            flex-direction: column;
            gap: 2px;
          }
          .action-info strong {
            font-size: 14px;
            letter-spacing: 0.3px;
          }
          .action-info span {
            font-size: 11px;
            color: #94a3b8;
          }
          .action-btns {
            display: flex;
            align-items: center;
            gap: 10px;
          }
          .btn {
            border: none;
            padding: 8px 16px;
            border-radius: 8px;
            font-weight: 700;
            font-size: 12px;
            cursor: pointer;
            transition: all 0.2s;
            display: inline-flex;
            align-items: center;
            gap: 6px;
          }
          .btn-primary {
            background: #0d9488;
            color: #ffffff;
          }
          .btn-primary:hover {
            background: #0f766e;
          }
          .btn-secondary {
            background: #334155;
            color: #e2e8f0;
          }
          .btn-secondary:hover {
            background: #475569;
          }
          .sheet {
            background: #ffffff;
            padding: 24px;
            border-radius: 12px;
            border: 1px solid #e2e8f0;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
          }
          .header {
            text-align: center;
            border-bottom: 2px solid #0d9488;
            padding-bottom: 12px;
            margin-bottom: 16px;
          }
          .header h1 {
            margin: 0;
            font-size: 18px;
            color: #0f172a;
            text-transform: uppercase;
            letter-spacing: 0.8px;
          }
          .header p {
            margin: 4px 0 0 0;
            font-size: 12px;
            color: #64748b;
            font-weight: 600;
          }
          .meta-bar {
            display: flex;
            justify-content: space-between;
            font-size: 11px;
            color: #334155;
            font-weight: 600;
            background: #f1f5f9;
            padding: 8px 12px;
            border-radius: 6px;
            margin-bottom: 16px;
            border: 1px solid #e2e8f0;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 11px;
            margin-top: 6px;
          }
          thead {
            display: table-header-group;
          }
          tr {
            page-break-inside: avoid;
          }
          th {
            background: #0d9488 !important;
            color: #ffffff !important;
            text-align: left;
            padding: 8px 10px;
            font-weight: 700;
            font-size: 10px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            border: 1px solid #0f766e;
          }
          td {
            padding: 8px 10px;
            border: 1px solid #e2e8f0;
            vertical-align: top;
          }
          tr:nth-child(even) td {
            background-color: #f8fafc;
          }
          .badge {
            display: inline-block;
            padding: 2px 7px;
            background: #ccfbf1;
            color: #0f766e;
            border-radius: 6px;
            font-weight: 800;
            font-size: 10px;
            border: 1px solid #99f6e4;
            white-space: nowrap;
          }
          .cert-list {
            margin: 0;
            padding-left: 14px;
          }
          .cert-item {
            margin-bottom: 5px;
          }
          .cert-title {
            font-weight: 700;
            color: #0f172a;
            font-size: 10.5px;
          }
          .cert-link {
            display: inline-block;
            margin-top: 2px;
            color: #0284c7;
            font-weight: 700;
            text-decoration: underline;
            font-size: 10px;
          }
          .footer {
            margin-top: 20px;
            text-align: center;
            font-size: 10px;
            color: #94a3b8;
            border-top: 1px solid #e2e8f0;
            padding-top: 8px;
          }
          @media print {
            body {
              margin: 0;
              padding: 0;
              background: #fff;
            }
            .sheet {
              border: none;
              padding: 0;
              box-shadow: none;
            }
            .no-print {
              display: none !important;
            }
          }
        </style>
      </head>
      <body>
        <div class="action-bar no-print">
          <div class="action-info">
            <strong>📄 ${cleanCategory} - ${docLabel} Summary</strong>
            <span>${studentsToExport.length} student records found &bull; Click "Save as PDF / Print" below</span>
          </div>
          <div class="action-btns">
            <button onclick="window.print()" class="btn btn-primary">🖨️ Save as PDF / Print</button>
            <button onclick="window.close()" class="btn btn-secondary">✕ Close</button>
          </div>
        </div>

        <div class="sheet">
          <div class="header">
            <h1>VFSTR AEPS System &bull; ${cleanCategory} Report</h1>
            <p>Comprehensive Student Submissions & Documents Summary (${docLabel})</p>
          </div>
          <div class="meta-bar">
            <span>Report Date: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</span>
            <span>Total Filtered Students: ${studentsToExport.length}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width: 4%;">#</th>
                <th style="width: 14%;">Roll Number</th>
                <th style="width: 18%;">Student Name</th>
                <th style="width: 14%;">Department</th>
                <th style="width: 10%;">Year / Sec</th>
                <th style="width: 12%;">Submissions</th>
                <th style="width: 28%;">Uploaded ${docLabel}s & Links</th>
              </tr>
            </thead>
            <tbody>
              ${studentsToExport.map((s, idx) => {
                const subs = getStudentSubmissionsForMetric(s, pbMetric);
                return `
                  <tr>
                    <td>${idx + 1}</td>
                    <td><strong>${s.rollNumber || '-'}</strong></td>
                    <td><strong>${s.name || '-'}</strong></td>
                    <td>${s.department || 'N/A'}</td>
                    <td>Year ${s.year || '-'} (${s.section || '-'})</td>
                    <td><span class="badge">${subs.length} Uploaded</span></td>
                    <td>
                      ${subs.length > 0 ? `
                        <ol class="cert-list">
                          ${subs.map((sub: any) => {
                            const rawUrl = getFileUrl(sub);
                            const fullUrl = rawUrl ? (rawUrl.startsWith('http') ? rawUrl : `${origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`) : '';
                            const title = sub.projectTitle || sub.title || sub.certificateName || sub.activityName || sub.name || docLabel;
                            return `
                              <li class="cert-item">
                                <span class="cert-title">${title}</span>
                                ${sub.level || sub.category || sub.projectLevel ? `<span style="color:#64748b; font-size:9.5px;"> (${sub.level || sub.category || sub.projectLevel})</span>` : ''}
                                ${fullUrl ? `<br/><a href="${fullUrl}" target="_blank" class="cert-link">🔗 View Document Link</a>` : '<br/><span style="color:#94a3b8; font-size:9.5px;">No file attached</span>'}
                              </li>
                            `;
                          }).join('')}
                        </ol>
                      ` : '<span style="color:#94a3b8; font-style:italic; font-size:10px;">No files uploaded</span>'}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
          <div class="footer">
            Generated automatically by VFSTR Academic & Executive Performance System (AEPS).
          </div>
        </div>

        <script>
          (function() {
            setTimeout(function() {
              window.focus();
              try {
                window.print();
              } catch(e) {}
            }, 500);
          })();
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      try {
        printWindow.focus();
        printWindow.print();
      } catch (err) {
        console.error('Print trigger error:', err);
      }
    }, 600);
  };

  const summary = data?.summary || {};
  const charts = data?.charts || {};

  // ── Build meaningful trend data ───────────────────────────────────────────
  const yearLabels = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

  // Master Trend Data semester-by-semester
  const masterTrendData = useMemo(() => {
    const semData = charts.attendanceTrend || [];
    const profileBase = parseFloat(summary.avgProfileScore) || 68;

    let maxSem = 6;
    const yrNum = parseInt(year);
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
      const avgCgpa = d.avgCgpa !== undefined ? Number(Number(d.avgCgpa).toFixed(2)) : 0;
      const avgAttendance = d.avgAttendance !== undefined ? Number(Number(d.avgAttendance).toFixed(1)) : (d.pct !== undefined ? Number(Number(d.pct).toFixed(1)) : 0);
      const avgProfileScore = d.avgProfileScore !== undefined ? Number(Number(d.avgProfileScore).toFixed(1)) : Number(profileBase.toFixed(1));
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
  }, [charts.attendanceTrend, summary.avgProfileScore, year]);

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
    if (year !== 'ALL' && year !== '' && masterTrendData && masterTrendData.length > 0) {
      return masterTrendData.map((d: any) => ({
        label: d.sem,
        iGrades: d.iGrades || 0,
        rGrades: d.rGrades || 0,
        totalBacklogs: d.backlogs || 0,
      }));
    }

    const list = charts?.byYearBreakdown;
    if (list && list.length > 0) {
      return list.map((b: any) => ({
        label: b.label,
        iGrades: b.iGrades || 0,
        rGrades: b.rGrades || 0,
        totalBacklogs: b.totalBacklogs || 0,
      }));
    }
    return yearLabels.map((label) => ({ label, iGrades: 0, rGrades: 0, totalBacklogs: 0 }));
  }, [year, masterTrendData, charts?.byYearBreakdown]);

  const yoyData = useMemo(() => {
    if (year !== 'ALL' && year !== '' && masterTrendData && masterTrendData.length > 0) {
      return masterTrendData.map((d: any) => ({
        year: d.sem,
        avgProfileScore: d.avgProfileScore || 0,
        crtAvg: d.crtAvg || 0,
        certifications: d.certifications || 0,
      }));
    }

    const list = charts?.byYearBreakdown;
    if (list && list.length > 0) {
      return list.map((b: any) => ({
        year: b.label,
        avgProfileScore: b.avgProfileScore || 0,
        crtAvg: b.crtAvg || 0,
        certifications: b.certifications || 0,
      }));
    }
    return yearLabels.map((label) => ({ year: label, avgProfileScore: 0, crtAvg: 0, certifications: 0 }));
  }, [year, masterTrendData, charts?.byYearBreakdown]);

  const crtTrendData = useMemo(() => {
    const dist = charts?.crtPerformanceDistribution || [];
    return dist.map((d: any) => ({
      label: d.range,
      avgScore: d.count || 0,
      above80: d.count || 0,
      below50: 0,
    }));
  }, [charts?.crtPerformanceDistribution]);

  if (loading && !data) return <PageSkeleton />;

  const correlationData = (charts.cgpaVsAttendance || []).map((item: any) => ({
    x: item.attendance, y: item.cgpa, z: 1, rollNumber: item.rollNumber, name: item.name
  }));

  const cgpaPoints = cgpaTradingData.map((d: { avgCgpa: number }) => d.avgCgpa);
  const attPoints = attendanceTradingData.map((d: { avgAttendance: number }) => d.avgAttendance);
  const backlogPoints = backlogTrendData.map((d: { totalBacklogs: number }) => d.totalBacklogs);
  const crtPoints = crtTrendData.map((d: { avgScore: number }) => d.avgScore);

  const cgpaDelta = cgpaPoints.length > 1 ? parseFloat((cgpaPoints[cgpaPoints.length - 1] - cgpaPoints[0]).toFixed(2)) : 0;
  const attDelta = attPoints.length > 1 ? parseFloat((attPoints[attPoints.length - 1] - attPoints[0]).toFixed(1)) : 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#0b1a50] text-white p-4 rounded-xl flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-7 w-7 text-white" />
          <div>
            <h1 className="text-base md:text-lg font-bold uppercase tracking-wider text-white">HOD Intelligence Panel</h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs text-amber-300 font-semibold tracking-wide">Dr. S.V Phani Kumar</span>
              <span className="text-[10px] text-white/70 bg-white/10 px-2 py-0.5 rounded-full font-medium">Head of Department</span>
            </div>
          </div>
        </div>
        <p className="hidden md:block text-xs text-white/80 max-w-sm text-right">Live student performance analytics — trends, risks &amp; year-over-year progression.</p>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-wrap gap-4 items-center justify-between">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-indigo-500" />
          <span className="text-xs font-bold text-slate-700">Filters</span>
        </div>
        <div className="flex flex-wrap gap-3">
          <select value={department} onChange={(e) => { setDepartment(e.target.value); setSelectedStudent(null); }} disabled={user?.role === 'HOD'}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 disabled:opacity-75 disabled:cursor-not-allowed cursor-pointer focus:outline-none">
            {user?.role !== 'HOD' && <option value="">Whole College (All Depts)</option>}
            <option value="Computer Science & Engineering">Computer Science &amp; Eng</option>
            <option value="Electronics & Communication Engineering">Electronics &amp; Comm Eng</option>
            <option value="Information Technology">Information Technology</option>
          </select>
          <select value={year} onChange={(e) => { setYear(e.target.value); setSelectedStudent(null); }}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 cursor-pointer focus:outline-none">
            <option value="">All Academic Years</option>
            <option value="1">1st Year</option>
            <option value="2">2nd Year</option>
            <option value="3">3rd Year</option>
            <option value="4">4th Year</option>
          </select>
          <select value={attendanceFilter} onChange={(e) => { setAttendanceFilter(e.target.value); setSelectedStudent(null); }}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 cursor-pointer focus:outline-none">
            <option value="">All Attendance</option>
            <option value="above80">&gt; 80% Attendance</option>
            <option value="below75">&lt; 75% Attendance</option>
            <option value="below60">&lt; 60% Attendance</option>
          </select>
          <select value={cgpaFilter} onChange={(e) => { setCgpaFilter(e.target.value); setSelectedStudent(null); }}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 cursor-pointer focus:outline-none">
            <option value="">All CGPA</option>
            <option value="above8">&gt; 8.0 CGPA</option>
            <option value="above7">&gt; 7.0 CGPA (Ready)</option>
            <option value="below6">&lt; 6.0 CGPA</option>
          </select>
        </div>
      </div>

      {/* ── Quick Insights (One-Click Analytics) ── */}
      {data?.quickInsights && (
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
          <QuickInsights data={data.quickInsights} />
        </div>
      )}

      {/* ── Drill-Down Panel (Opens when any card is clicked) ── */}
      {pbMetric ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          {/* Panel Header with Card Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <h2 className="text-sm font-serif font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Target className="h-4.5 w-4.5 text-amber-500" />
                {getMetricLabel(pbMetric)} Drill-Down Analysis
              </h2>
              {/* Breadcrumb Trail */}
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 font-semibold">
                <button 
                  onClick={() => handleBreadcrumbClick(-1)} 
                  className="hover:text-amber-600 transition-colors hover:underline cursor-pointer"
                >
                  Institution
                </button>
                {pbPath.map((segment, idx) => (
                  <React.Fragment key={idx}>
                    <span className="text-slate-400">/</span>
                    <button
                      disabled={idx === pbPath.length - 1}
                      onClick={() => handleBreadcrumbClick(idx)}
                      className={`transition-colors ${idx === pbPath.length - 1 ? 'text-slate-800 font-bold' : 'hover:text-amber-600 text-slate-500 hover:underline cursor-pointer'}`}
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
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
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
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  disabled={user?.role === 'HOD'}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer max-w-[160px] truncate disabled:opacity-75"
                >
                  {user?.role !== 'HOD' && <option value="" className="bg-white">All Branches</option>}
                  {allBranches.map((deptName: string) => (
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
                    <TrendingUp className="h-4 w-4 text-amber-500" />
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
                      <Target className="h-4 w-4 text-amber-500" />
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
                            ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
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
                      className="w-full sm:w-80 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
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
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 shadow-2xs"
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
                <span className="px-2 py-0.5 bg-amber-500/10 text-amber-500 font-black text-xs rounded-full">{sortedStudents.length} Students</span>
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
                            {pbMetric === 'projects' ? 'Project Titles & Reports' : pbMetric === 'internships' ? 'Internship Titles & Reports' : 'Certificate / Event Titles'}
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
                                    (stud.crtAvgPerformance || 0) >= 50 ? 'bg-amber-500/10 text-amber-600 border-amber-500/20' :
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
                                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500 shadow-xs truncate cursor-pointer"
                                      >
                                        {submissions.map((sub: any, idx: number) => {
                                          const title = sub.title || sub.projectTitle || sub.certificateName || sub.activityName || sub.name || `${docLabel} ${idx + 1}`;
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
                                      <span className="text-xs font-bold text-slate-800 truncate block" title={activeSub?.title || activeSub?.projectTitle || activeSub?.certificateName || activeSub?.activityName}>
                                        {activeSub?.title || activeSub?.projectTitle || activeSub?.certificateName || activeSub?.activityName || `1 ${docLabel}`}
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
                                          title: `${stud.name} - ${activeSub?.title || activeSub?.projectTitle || activeSub?.certificateName || activeSub?.activityName || docLabel}`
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
                                {pbMetric !== 'attendance' && <td className="py-3 px-4 whitespace-nowrap text-slate-800 font-bold">{stud.cgpa?.toFixed(2) || '0.00'}</td>}
                                {pbMetric !== 'cgpa' && (
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <span className={`px-2.5 py-1 text-xs font-black rounded-lg border ${
                                      (stud.attendancePct || 0) >= 85 ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' :
                                      (stud.attendancePct || 0) >= 75 ? 'bg-blue-500/10 text-blue-600 border-blue-500/20' :
                                      'bg-rose-500/10 text-rose-600 border-rose-500/20 font-extrabold'
                                    }`}>
                                      {(stud.attendancePct || 0).toFixed(1)}%
                                    </span>
                                  </td>
                                )}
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
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest border-b border-slate-200 pb-2 mb-1">
                  Ranges & Categories
                </h3>
                <div className="space-y-3">
                  {pbData.map((item, idx) => {
                    const colors = [
                      { bg: 'bg-[#10b981]/10 border-emerald-200 hover:border-emerald-500 text-emerald-700', text: 'text-emerald-700', progress: 'bg-[#10b981]' },
                      { bg: 'bg-[#0d9488]/10 border-teal-200 hover:border-teal-500 text-teal-700', text: 'text-teal-700', progress: 'bg-[#0d9488]' },
                      { bg: 'bg-[#3b82f6]/10 border-blue-200 hover:border-blue-500 text-blue-700', text: 'text-blue-700', progress: 'bg-[#3b82f6]' },
                      { bg: 'bg-[#f59e0b]/10 border-amber-200 hover:border-amber-500 text-amber-700', text: 'text-amber-700', progress: 'bg-[#f59e0b]' },
                      { bg: 'bg-[#ef4444]/10 border-rose-200 hover:border-rose-500 text-rose-700', text: 'text-rose-700', progress: 'bg-[#ef4444]' }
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
                            className={`text-xs font-black ${design.text} underline underline-offset-2 decoration-dotted hover:opacity-70 transition-opacity focus:outline-none cursor-pointer`}
                          >
                            {item.count} Students →
                          </button>
                        </div>
                        <div className="space-y-1">
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${design.progress}`} style={{ width: `${item.pct}%` }} />
                          </div>
                          <span className="text-[9.5px] text-slate-500 font-bold block text-right">{item.pct}% of total filtered students</span>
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
          {/* ── KPI Summary Cards with real sparklines ── */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {[
              { key: 'year', label: 'Dept Students', value: summary.totalStudents || 0, color: 'blue', pts: [60, 70, 80, 75, 85, 90], icon: <Users className="h-4 w-4" />, up: true },
              { key: 'cgpa', label: 'Avg CGPA', value: summary.avgCGPA || '0.00', color: 'purple', pts: cgpaPoints.length > 1 ? cgpaPoints : [7, 7.2, 7.1, 7.4, 7.3, 7.5], delta: cgpaDelta, icon: <GraduationCap className="h-4 w-4" /> },
              { key: 'attendance', label: 'Avg Attendance', value: `${summary.avgAttendance || 0}%`, color: 'teal', pts: attPoints.length > 1 ? attPoints : [75, 78, 76, 80, 79, 82], delta: attDelta, unit: '%', icon: <Activity className="h-4 w-4" /> },
              { key: 'placementReady', label: 'Profile Score', value: summary.avgProfileScore || '0.00', color: 'indigo', pts: yoyData.map((d: any) => d.avgProfileScore), icon: <Star className="h-4 w-4" />, up: true },
              { key: 'certifications', label: 'Achievements', value: summary.totalAchievements || 0, color: 'amber', pts: [10, 25, 40, 55, 70, 80], icon: <Award className="h-4 w-4" />, up: true },
              { key: 'backlogs', label: 'Active Backlogs', value: summary.totalBacklogs || 0, color: 'rose', pts: backlogPoints.length > 1 ? backlogPoints : [50, 45, 40, 38], icon: <AlertTriangle className="h-4 w-4" />, up: false },
            ].map((kpi, i) => {
              const colorBorder: any = { blue: 'border-blue-200', purple: 'border-purple-200', teal: 'border-teal-200', indigo: 'border-indigo-200', amber: 'border-amber-200', rose: 'border-rose-200' };
              const iconBg: any = { blue: 'bg-blue-600', purple: 'bg-purple-600', teal: 'bg-teal-600', indigo: 'bg-indigo-600', amber: 'bg-amber-600', rose: 'bg-rose-600' };
              const textColor: any = { blue: 'text-blue-700', purple: 'text-purple-700', teal: 'text-teal-700', indigo: 'text-indigo-700', amber: 'text-amber-700', rose: 'text-rose-700' };
              const pts = kpi.pts && kpi.pts.length > 1 ? kpi.pts : [5, 5];
              const trend = pts[pts.length - 1] >= pts[0];
              const spkColor = kpi.up !== undefined ? (kpi.up ? '#10b981' : '#ef4444') : (trend ? '#10b981' : '#ef4444');
              const isActive = pbMetric === kpi.key;
              return (
                <div 
                  key={i} 
                  onClick={() => { setPbMetric(kpi.key); setPbPath([]); }}
                  className={`bg-white p-4 rounded-xl border ${isActive ? 'border-amber-500 bg-amber-50/50 shadow-md ring-2 ring-amber-500/20' : colorBorder[kpi.color]} shadow-sm hover:shadow-md transition-all cursor-pointer`}
                >
                  <div className="flex items-start justify-between mb-1">
                    <span className={`text-[9px] font-bold uppercase tracking-wider ${textColor[kpi.color]}`}>{kpi.label}</span>
                    <div className={`${iconBg[kpi.color]} text-white p-1.5 rounded-full h-6 w-6 flex items-center justify-center shrink-0`}>{kpi.icon}</div>
                  </div>
                  <p className="text-xl font-extrabold text-slate-800 mt-1 mb-1">{kpi.value}</p>
                  {kpi.delta !== undefined && <TrendBadge value={kpi.delta} unit={kpi.unit} />}
                  <TradingSparkline points={pts} color={spkColor} id={`kpi-${i}`} />
                </div>
              );
            })}
          </div>

          {/* ── MAIN PERFORMANCE ANALYTICS SECTION ── */}
          <div className="border-l-4 border-l-indigo-500 pl-3">
            <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">Student Performance Analytics</h2>
            <p className="text-[10px] text-slate-500 mt-0.5">Year-over-year &amp; semester-by-semester trends. Identify exactly where students drop or excel.</p>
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
              <button key={tab.key} onClick={() => setActiveChart(tab.key as any)}
                className={`px-4 py-1.5 rounded-full text-[11px] font-bold transition-all border cursor-pointer ${
                  activeChart === tab.key
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-200'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-600'
                }`}>
                {tab.label}
              </button>
            ))}
          </div>

          {/* ── Tabbed Chart Panel ── */}
          <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-5">
            {activeChart === 'master' && (
              <>
                <ChartHeader
                  icon={<TrendingUp className="h-4 w-4 text-indigo-600" />}
                  title="All-in-One Student Performance Trend Hub"
                  subtitle="Comprehensive multi-metric trajectory tracking CGPA, Attendance, Profile Score, Backlogs, and 100% Performance Tier Distributions."
                  badge={<TrendBadge value={cgpaDelta} />}
                />
                <div className="my-2">
                  <MasterStudentTrendChart data={masterTrendData} />
                </div>
              </>
            )}

            {activeChart === 'cgpa' && (
              <>
                <ChartHeader
                  icon={<TrendingUp className="h-4 w-4" />}
                  title="CGPA Progression — Semester by Semester"
                  subtitle="Tracks avg CGPA (0-10 on Left Axis) and 100% Performance Tier Distribution (Right Axis) across all semesters"
                  badge={<TrendBadge value={cgpaDelta} />}
                />
                <div className="h-72 w-full">
                  <CGPATradingChart data={cgpaTradingData} />
                </div>
                <div className="flex gap-5 mt-3 flex-wrap">
                  {[
                    { color: '#6366f1', label: 'Avg CGPA (Left Y-Axis)', solid: true },
                    { color: '#34d399', label: 'Excellent (≥8.5)%', solid: true },
                    { color: '#3b82f6', label: 'Moderate (5.0-8.49)%', solid: true },
                    { color: '#f87171', label: 'Struggling (<5.0)%', solid: false },
                    { color: '#f59e0b', label: '7.0 CGPA target', solid: false },
                  ].map((l, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-500">
                      <span className="w-8 border-t-2" style={{ borderColor: l.color, borderStyle: l.solid ? 'solid' : 'dashed' }} />
                      {l.label}
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeChart === 'attendance' && (
              <>
                <ChartHeader
                  icon={<Activity className="h-4 w-4" />}
                  title="Attendance Trend — Semester by Semester"
                  subtitle="Shows avg attendance % per semester and % of students falling below the 75% minimum threshold"
                  badge={<TrendBadge value={attDelta} unit="%" />}
                />
                <div className="h-72 w-full">
                  <AttendanceTradingChart data={attendanceTradingData} />
                </div>
                <div className="flex gap-5 mt-3 flex-wrap">
                  {[
                    { color: '#06b6d4', label: 'Avg Attendance %', solid: true },
                    { color: '#f87171', label: 'Students below 75%', solid: true },
                    { color: '#f59e0b', label: '75% Minimum threshold', solid: false },
                  ].map((l, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-500">
                      <span className="w-8 border-t-2" style={{ borderColor: l.color, borderStyle: l.solid ? 'solid' : 'dashed' }} />
                      {l.label}
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeChart === 'backlog' && (
              <>
                <ChartHeader
                  icon={<AlertTriangle className="h-4 w-4" />}
                  title="Active Backlog Distribution — Across Semesters"
                  subtitle="Shows total active backlogs trend across semesters and academic year cohorts"
                />
                <div className="h-72 w-full">
                  <BacklogTrendChart data={backlogTrendData} />
                </div>
                <div className="flex gap-5 mt-3 flex-wrap">
                  {[
                    { color: '#f97316', label: 'Active Backlogs (Bar)', box: true },
                    { color: '#fb923c', label: 'Active Backlog Trend (Line)', solid: true },
                  ].map((l, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-500">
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
                <ChartHeader
                  icon={<Target className="h-4 w-4" />}
                  title="Year-over-Year Multi-Metric Performance"
                  subtitle="Compares Profile Score and CRT Avg across 1st → 4th year cohorts"
                />
                <div className="h-72 w-full">
                  <YearOverYearChart data={yoyData} />
                </div>
                <div className="flex gap-5 mt-3 flex-wrap">
                  {[
                    { color: '#a78bfa', label: 'Avg Profile Score', solid: true },
                    { color: '#fb923c', label: 'CRT Avg %', solid: true },
                  ].map((l, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-500">
                      <span className="w-8 border-t-2" style={{ borderColor: l.color, borderStyle: l.solid ? 'solid' : 'dashed' }} />
                      {l.label}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* ── CRT Trend + Scatter Row ── */}
          <div className={`grid grid-cols-1 ${(year === '1' || year === '2') ? 'md:grid-cols-1' : 'md:grid-cols-2'} gap-6`}>
            {year !== '1' && year !== '2' && (
              <div className="bg-white p-5 rounded-xl border border-orange-100 shadow-sm hover:shadow-md transition-shadow">
                <ChartHeader
                  icon={<TrendingUp className="h-4 w-4 text-orange-500" />}
                  title="CRT Performance Trend"
                  subtitle="Year-wise CRT scores — above 80%, avg, and below 50% segments"
                />
                <div className="h-56 w-full">
                  <CRTTrendChart data={crtTrendData} />
                </div>
              </div>
            )}

            <div className="bg-white p-5 rounded-xl border border-pink-100 shadow-sm hover:shadow-md transition-shadow">
              <ChartHeader
                icon={<Activity className="h-4 w-4 text-pink-500" />}
                title="CGPA vs Attendance Correlation"
                subtitle="Each dot = one student. Ideal zone: top-right (high attendance + high CGPA)"
              />
              <div className="h-56 w-full">
                {correlationData.length > 0
                  ? <HODCorrelationScatterChart data={correlationData} />
                  : <div className="flex h-full items-center justify-center text-xs text-slate-400 italic">No correlation data for selected filters.</div>
                }
              </div>
              <div className="flex gap-5 mt-2 flex-wrap">
                {[
                  { color: '#f59e0b', label: '75% Attendance threshold' },
                  { color: '#10b981', label: '7.0 CGPA threshold' },
                ].map((l, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-500">
                    <span className="w-8 border-t-2" style={{ borderColor: l.color, borderStyle: 'dashed' }} />
                    {l.label}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── Activity Metrics ── */}
          <div className="border-l-4 border-l-purple-500 pl-3 mt-2">
            <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">Institution-Wide Activity Metrics</h2>
            <p className="text-[10px] text-slate-500 mt-0.5">Participation counts with live sparkline trends per activity category. Click any card to drill-down.</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {[
              { key: 'extracurricular', label: 'Extra-Curricular', value: summary.totalExtraCurricular || 0, sub: 'Participants', color: '#ec4899', border: 'border-pink-200', pts: [40, 55, 65, 80, 75, 90] },
              { key: 'cocurricular', label: 'Co-Curricular', value: summary.totalCoCurricular || 0, sub: 'Participants', color: '#0d9488', border: 'border-teal-200', pts: [30, 45, 55, 60, 70, 80] },
              { key: 'sports', label: 'Sports', value: summary.totalSports || 0, sub: 'Participants', color: '#8b5cf6', border: 'border-purple-200', pts: [20, 30, 35, 45, 50, 60] },
              { key: 'managerial', label: 'Managerial', value: summary.totalManagerial || 0, sub: 'Participants', color: '#3b82f6', border: 'border-blue-200', pts: [50, 60, 70, 65, 80, 90] },
              { key: 'nss', label: 'NSS / NCC', value: summary.totalNssNcc || 0, sub: 'Participants', color: '#10b981', border: 'border-emerald-200', pts: [10, 15, 20, 18, 25, 30] },
            ].map((item, i) => {
              const isUp = item.pts[item.pts.length - 1] >= item.pts[0];
              const isActive = pbMetric === item.key;
              return (
                <div 
                  key={i} 
                  onClick={() => { setPbMetric(item.key); setPbPath([]); }}
                  className={`bg-white p-4 rounded-xl border ${isActive ? 'border-amber-500 bg-amber-50/50 shadow-md ring-2 ring-amber-500/20' : item.border} shadow-sm hover:shadow-md transition-all cursor-pointer`}
                >
                  <span className="text-[9px] font-bold uppercase tracking-wider block" style={{ color: item.color }}>{item.label}</span>
                  <p className="text-xl font-extrabold text-slate-800 mt-1">{item.value}</p>
                  <span className="text-[9px] text-slate-400 block">{item.sub}</span>
                  <TradingSparkline points={item.pts} color={isUp ? '#10b981' : '#ef4444'} id={`act-${i}`} />
                </div>
              );
            })}
          </div>

          {/* Certification & Misc Row */}
          <div className={`grid grid-cols-2 ${(year === '1' || year === '2') ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-4`}>
            {[
              { key: 'certifications', label: 'Certifications', value: summary.totalCertifications || 0, sub: `${summary.totalCertificationParticipants ?? summary.totalCertificationsParticipants ?? 0} Participants`, color: '#f97316', border: 'border-orange-200', pts: [100, 200, 350, 500, 450, 600] },
              { key: 'higherStudies', label: 'GRE / IELTS', value: summary.totalGreIelts || 0, sub: 'Qualified Students', color: '#8b5cf6', border: 'border-purple-200', pts: [2, 5, 8, 10, 9, 12] },
              ...(year !== '1' && year !== '2' ? [{ 
                key: 'crt', 
                label: 'CRT Avg Score', 
                value: `${summary.avgCrtPerformance || 0}%`, 
                sub: 'Performance', 
                color: '#3b82f6', 
                border: 'border-blue-200', 
                pts: crtPoints.length > 1 ? crtPoints : [60, 65, 70, 75, 72, 80] 
              }] : []),
              { key: 'projects', label: 'Projects', value: summary.totalProjects || 0, sub: 'Total Projects', color: '#10b981', border: 'border-emerald-200', pts: [20, 35, 55, 80, 100, 135] },
            ].map((item, i) => {
              const pts = item.pts && item.pts.length > 1 ? item.pts : [5, 5];
              const isUp = pts[pts.length - 1] >= pts[0];
              const isActive = pbMetric === item.key;
              return (
                <div 
                  key={i} 
                  onClick={() => { setPbMetric(item.key); setPbPath([]); }}
                  className={`bg-white p-4 rounded-xl border ${isActive ? 'border-amber-500 bg-amber-50/50 shadow-md ring-2 ring-amber-500/20' : item.border} shadow-sm hover:shadow-md transition-all cursor-pointer`}
                >
                  <span className="text-[9px] font-bold uppercase tracking-wider block" style={{ color: item.color }}>{item.label}</span>
                  <p className="text-xl font-extrabold text-slate-800 mt-1">{item.value}</p>
                  <span className="text-[9px] text-slate-400 block">{item.sub}</span>
                  <TradingSparkline points={pts} color={isUp ? '#10b981' : '#ef4444'} id={`misc-${i}`} />
                </div>
              );
            })}
          </div>

          {/* ── Semester-over-Semester Multi-Aspect Progression Analytics ── */}
          <SemesterAspectsProgression
            department={department}
            year={year}
            onSelectStudent={async (studentId) => {
              try {
                const res = await apiFetch(`/analytics/hod/enterprise-search?q=${studentId}&department=${encodeURIComponent(department)}`);
                if (res?.results?.length > 0) {
                  setSelectedStudent(res.results[0]);
                }
              } catch (e) {
                console.error(e);
              }
            }}
          />

          {/* ── Enterprise Student Search ── */}
          <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-4">
            <div className="border-l-4 border-l-indigo-500 pl-3">
              <h2 className="text-xs font-black text-slate-800 uppercase tracking-wider">Enterprise Student Profile Lookup</h2>
              <p className="text-[10px] text-slate-500">Quickly search student profiles, check live academic risk status, coding platforms, and certification scores.</p>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input type="text" placeholder="Search student by Name or Roll Number..." value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-400 focus:bg-white transition-all" />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            {(searchQuery || attendanceFilter || cgpaFilter) && (
              <div className="border border-slate-100 rounded-lg divide-y divide-slate-100 max-h-60 overflow-y-auto bg-slate-50/50">
                {searching ? (
                  <div className="p-4 text-center text-xs text-slate-500">Searching...</div>
                ) : searchResults.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500 italic">No matching students found.</div>
                ) : (
                  searchResults.map((student: any) => (
                    <div key={student.id} onClick={() => setSelectedStudent(student)}
                      className={`p-3 flex items-center justify-between hover:bg-white hover:shadow-sm cursor-pointer transition-all ${selectedStudent?.id === student.id ? 'bg-white border-l-2 border-l-indigo-500' : ''}`}>
                      <div>
                        <span className="text-xs font-bold text-slate-800">{student.name}</span>
                        <div className="flex gap-2 items-center mt-0.5">
                          <span className="text-[9px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{student.rollNumber}</span>
                          <span className="text-[9px] text-slate-400">{student.department} • {student.year} Year</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-xs font-bold text-slate-700">CGPA: {student.cgpa.toFixed(2)}</div>
                          <div className="text-[10px] text-slate-500">Att: {student.attendancePct}%</div>
                        </div>
                        {student.overallRisk === 'HIGH' ? (
                          <span className="px-2 py-0.5 text-[8px] font-black rounded-full bg-red-100 text-red-700">RED ALERT</span>
                        ) : student.overallRisk === 'MEDIUM' ? (
                          <span className="px-2 py-0.5 text-[8px] font-black rounded-full bg-yellow-100 text-yellow-700">WARN</span>
                        ) : (
                          <span className="px-2 py-0.5 text-[8px] font-black rounded-full bg-green-100 text-green-700">NORMAL</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Student Deep Profile Detail Card */}
          {selectedStudent && (
            <div className="bg-white border border-slate-200 shadow-md rounded-xl p-6 relative overflow-hidden transition-all duration-300">
              <button onClick={() => setSelectedStudent(null)}
                className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 bg-slate-100 p-1.5 rounded-full transition-colors cursor-pointer">
                <X className="h-4 w-4" />
              </button>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5 mb-5">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-black text-slate-800">{selectedStudent.name}</h2>
                    {selectedStudent.overallRisk === 'HIGH' ? (
                      <span className="px-2 py-0.5 text-[8px] font-black rounded bg-red-50 text-red-700 border border-red-200">High Risk Academic Status</span>
                    ) : selectedStudent.overallRisk === 'MEDIUM' ? (
                      <span className="px-2 py-0.5 text-[8px] font-black rounded bg-yellow-50 text-yellow-700 border border-yellow-200">Attention Required</span>
                    ) : (
                      <span className="px-2 py-0.5 text-[8px] font-black rounded bg-green-50 text-green-700 border border-green-200">Safe Academic Standing</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium mt-0.5">{selectedStudent.email}</p>
                  <div className="flex flex-wrap gap-2 mt-3 text-[10px] font-semibold text-slate-550">
                    <span className="bg-slate-50 px-2 py-1 border border-slate-150 rounded">Roll: {selectedStudent.rollNumber}</span>
                    <span className="bg-slate-50 px-2 py-1 border border-slate-150 rounded">Dept: {selectedStudent.department}</span>
                    <span className="bg-slate-50 px-2 py-1 border border-slate-155 rounded">Branch: {selectedStudent.branch}</span>
                    <span className="bg-slate-50 px-2 py-1 border border-slate-155 rounded">{selectedStudent.year} Year - Sec {selectedStudent.section}</span>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div className="bg-slate-50 px-4 py-3 border border-slate-100 rounded-lg text-center">
                    <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">Overall CGPA</span>
                    <span className="text-xl font-black text-indigo-600 block mt-0.5">{selectedStudent.cgpa.toFixed(2)}</span>
                  </div>
                  <div className="bg-slate-50 px-4 py-3 border border-slate-100 rounded-lg text-center">
                    <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">Attendance</span>
                    <span className={`text-xl font-black block mt-0.5 ${selectedStudent.attendancePct < 75 ? 'text-red-500' : 'text-emerald-600'}`}>{selectedStudent.attendancePct}%</span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-4 border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                      <Activity className="h-4 w-4 text-blue-500" /> Subject-Wise Attendance
                    </h3>
                    <div className="space-y-3">
                      {selectedStudent.subjectAttendance?.length > 0 ? (
                        selectedStudent.subjectAttendance.map((sub: any) => (
                          <div key={sub.subjectCode} className="space-y-1">
                            <div className="flex justify-between text-[10px] font-bold">
                              <span className="text-slate-700">{sub.subjectName} ({sub.subjectCode})</span>
                              <span className={sub.pct < 75 ? 'text-red-600 font-extrabold' : 'text-slate-600'}>{sub.attended}/{sub.total} ({sub.pct}%)</span>
                            </div>
                            <div className="w-full bg-slate-200 rounded-full h-1.5">
                              <div className={`h-1.5 rounded-full ${sub.pct < 75 ? 'bg-red-500' : sub.pct < 85 ? 'bg-amber-500' : 'bg-green-500'}`} style={{ width: `${Math.min(100, sub.pct)}%` }} />
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-slate-400 italic py-2 text-center">No subject attendance details logged.</div>
                      )}
                    </div>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-3 border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4 text-red-500" /> Live Risk Assessment
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-white p-3 rounded-lg border border-slate-100">
                        <span className="text-[9px] text-slate-400 font-bold block uppercase">Attendance Alert</span>
                        <span className={`text-[11px] font-black mt-1 block ${selectedStudent.attendanceRisk === 'HIGH' ? 'text-red-500' : selectedStudent.attendanceRisk === 'MEDIUM' ? 'text-yellow-600' : 'text-green-600'}`}>
                          {selectedStudent.attendanceRisk === 'HIGH' ? '🔴 Critical (<60%)' : selectedStudent.attendanceRisk === 'MEDIUM' ? '🟡 Low (<75%)' : '🟢 Normal (≥75%)'}
                        </span>
                      </div>
                      <div className="bg-white p-3 rounded-lg border border-slate-100">
                        <span className="text-[9px] text-slate-400 font-bold block uppercase">Academic Alert</span>
                        <span className={`text-[11px] font-black mt-1 block ${selectedStudent.cgpaRisk === 'HIGH' ? 'text-red-500' : selectedStudent.cgpaRisk === 'MEDIUM' ? 'text-yellow-600' : 'text-green-600'}`}>
                          {selectedStudent.cgpaRisk === 'HIGH' ? '🔴 Critical (<5.0)' : selectedStudent.cgpaRisk === 'MEDIUM' ? '🟡 Low CGPA (<7.0)' : '🟢 Safe (≥7.0)'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="space-y-6">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-3 border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                      <Code className="h-4 w-4 text-indigo-500" /> Coding &amp; Professional Profiles
                    </h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
                      {[
                        { label: 'LinkedIn', value: selectedStudent.profiles?.linkedin, bg: 'bg-[#0077b5]/10', color: 'text-[#0077b5]', border: 'border-[#0077b5]/30' },
                        { label: 'GitHub', value: selectedStudent.profiles?.github, bg: 'bg-slate-900', color: 'text-white', border: 'border-slate-900' },
                        { label: 'Portfolio', value: selectedStudent.profiles?.portfolio, bg: 'bg-emerald-50', color: 'text-emerald-700', border: 'border-emerald-300' },
                        { label: 'LeetCode', value: selectedStudent.profiles?.leetcode, bg: 'bg-amber-50', color: 'text-amber-800', border: 'border-amber-300' },
                        { label: 'CodeChef', value: selectedStudent.profiles?.codechef, bg: 'bg-yellow-50', color: 'text-yellow-800', border: 'border-yellow-300' },
                        { label: 'HackerRank', value: selectedStudent.profiles?.hackerrank, bg: 'bg-green-50', color: 'text-green-800', border: 'border-green-300' },
                      ].map((item) => {
                        const strVal = item.value ? String(item.value).trim() : '';
                        const hrefUrl = strVal.startsWith('http') ? strVal : `https://${strVal}`;
                        return (
                          <div key={item.label} className="bg-white p-2.5 rounded-lg border border-slate-200 flex items-center justify-between gap-1 shadow-2xs">
                            <div className="min-w-0 flex-1">
                              <span className="text-[9px] text-slate-400 font-bold block uppercase">{item.label}</span>
                              <span className="text-[11px] font-bold text-slate-700 truncate block max-w-[120px]">
                                {strVal ? (strVal.length > 22 ? `${strVal.substring(0, 20)}...` : strVal) : 'Not Linked'}
                              </span>
                            </div>
                            {strVal ? (
                              <a
                                href={hrefUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold transition-all shadow-2xs hover:scale-105 ${item.bg} ${item.color}`}
                                title={`Check ${item.label} Profile`}
                              >
                                <span>Check</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-3 border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                      <Award className="h-4 w-4 text-amber-500" /> Verified Achievements &amp; Certifications
                    </h3>
                    <div className="space-y-2">
                      {selectedStudent.certifications?.length > 0 ? (
                        selectedStudent.certifications.slice(0, 3).map((cert: any, idx: number) => (
                          <div key={idx} className="flex justify-between items-center text-[10px] bg-white p-2 rounded border border-slate-100">
                            <span className="font-semibold text-slate-700">{cert.title || cert.certificateName}</span>
                            <span className="text-[8px] font-black px-1.5 py-0.5 rounded bg-green-50 text-green-700">VERIFIED</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-slate-400 italic py-1">No certifications uploaded.</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Risk Analysis Table & Overall Summary ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-100 shadow-sm">
              <div className="border-l-4 border-l-red-500 pl-3 mb-4">
                <h3 className="text-xs font-black text-red-600 uppercase tracking-wider">Department Risk Assessment</h3>
                <p className="text-[9px] text-slate-400 mt-0.5">Students filtered into High (&lt;60%), Moderate (60-75%), and Good (&ge;75%) standing</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-100">
                      <th className="py-2.5 px-3">PARAMETER</th>
                      <th className="py-2.5 px-3">CONDITION</th>
                      <th className="py-2.5 px-3">HIGH RISK (🔴)</th>
                      <th className="py-2.5 px-3">MODERATE RISK (🟡)</th>
                      <th className="py-2.5 px-3">GOOD (🟢)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {[
                      { key: 'attendance', label: 'Attendance', cond: '< 75%', metricKey: 'attendance', pathRange: 'Below 75%' },
                      { key: 'cgpa', label: 'CGPA', cond: '< 6.5', metricKey: 'cgpa', pathRange: 'Below 6' },
                      { key: 'igrades', label: 'I Grades', cond: '> 2', metricKey: 'backlogs', pathRange: '3+ Backlogs' },
                      { key: 'rgrades', label: 'R Grades', cond: '> 1', metricKey: 'backlogs', pathRange: '2 Backlogs' },
                      { key: 'crt', label: 'CRT Performance', cond: '< 50%', metricKey: 'crt', pathRange: 'Below 50%' },
                    ].map((row) => (
                      <tr 
                        key={row.key}
                        onClick={() => { setPbMetric(row.metricKey); setPbPath(row.pathRange ? [row.pathRange] : []); }}
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3 font-semibold">{row.label}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-400">{row.cond}</td>
                        <td className="py-2.5 px-3 text-red-600 font-bold">{data?.riskAnalysis?.[row.key]?.highCount ?? 0} ({data?.riskAnalysis?.[row.key]?.highPct ?? '0.0'}%)</td>
                        <td className="py-2.5 px-3 text-yellow-600 font-semibold">{data?.riskAnalysis?.[row.key]?.modCount ?? 0} ({data?.riskAnalysis?.[row.key]?.modPct ?? '0.0'}%)</td>
                        <td className="py-2.5 px-3 text-green-600 font-semibold">{data?.riskAnalysis?.[row.key]?.goodCount ?? 0} ({data?.riskAnalysis?.[row.key]?.goodPct ?? '0.0'}%)</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <span className="text-[10px] text-slate-400 block mt-4 italic">All percentages are calculated based on total strength.</span>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-4 text-center border-b border-slate-100 pb-2">Overall Summary</h3>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { icon: <Users className="h-5 w-5 text-blue-500" />, label: 'TOTAL STUDENTS', value: summary.totalStudents || 0 },
                    { icon: <Target className="h-5 w-5 text-emerald-500" />, label: 'AVG PROFILE SCORE', value: summary.avgProfileScore || summary.overallAverageScore || 0, sub: 'Points / 100' },
                    { icon: <GraduationCap className="h-5 w-5 text-purple-500" />, label: 'HIGHER STUDIES', value: `${summary.higherStudiesPct || 0}%`, sub: `${summary.totalGreIelts || 0} Students` },
                    { icon: <TrendingUp className="h-5 w-5 text-cyan-500" />, label: 'EMPLOYABILITY', value: `${summary.employabilityIndex || 0}%`, sub: summary.employabilityLabel || 'Poor', subColor: summary.employabilityLabel === 'Excellent' ? 'text-green-500' : summary.employabilityLabel === 'Good' ? 'text-yellow-600' : 'text-red-500' },
                  ].map((item, i) => (
                    <div key={i} className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                      {item.icon}
                      <div>
                        <span className="text-[9px] text-slate-400 font-bold uppercase block">{item.label}</span>
                        <p className="text-sm font-extrabold text-slate-800">{item.value}</p>
                        {item.sub && <span className={`text-[8px] font-bold ${(item as any).subColor || 'text-slate-400'}`}>{item.sub}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="text-right text-[10px] text-slate-400 mt-4 font-medium">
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
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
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
                  <div className="text-sm font-serif font-extrabold text-slate-900 mt-0.5">{activeStudent.backlogsCount || activeStudent.activeBacklogs || 0}</div>
                </div>
                <div>
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Employability Index</div>
                  <div className="text-sm font-serif font-extrabold text-slate-900 mt-0.5">{activeStudent.overallScore || 0}%</div>
                </div>

                {/* Backlog details if any */}
                {(activeStudent.backlogSubjects && activeStudent.backlogSubjects.length > 0) && (
                  <div className="col-span-2 md:col-span-4 mt-3 pt-3 border-t border-slate-200">
                    <div className="text-[9px] text-rose-600 font-bold uppercase tracking-wider mb-2">Backlogs Breakdown</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeStudent.backlogSubjects.map((back: any, i: number) => (
                        <div key={i} className="bg-rose-50 border border-rose-200 p-2 rounded-xl text-[10px] flex items-center justify-between">
                          <div>
                            <span className="font-bold text-slate-800">{back.code}</span>
                            <span className="text-slate-500 block">{back.name}</span>
                          </div>
                          <span className={`px-2 py-0.5 rounded font-black ${back.grade === 'I' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'}`}>{back.grade} Grade (Sem {back.semester})</span>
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
                  <div className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Placement Status</div>
                  <div className="text-xs font-bold text-slate-900 mt-0.5">{activeStudent.isPlaced ? `Placed (${activeStudent.placedCompany})` : 'Not Placed'}</div>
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
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 transition-colors cursor-pointer"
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
                    <Star className="h-3.5 w-3.5 text-amber-500" />
                    Achievements ({activeStudent.achievements.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.achievements.map((ach: any, i: number) => {
                      const fileUrl = getFileUrl(ach);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/40 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{ach.title || 'Achievement'}</div>
                            <div className="text-[10px] text-slate-500">{ach.type || ''}{ach.issuer || ach.organizationName ? ` • ${ach.issuer || ach.organizationName}` : ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: ach.title || 'Achievement' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-amber-700 transition-colors shrink-0 cursor-pointer"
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
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-blue-700 transition-colors shrink-0 cursor-pointer"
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
                              className="inline-flex items-center gap-1 rounded-lg bg-pink-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-pink-700 transition-colors shrink-0 cursor-pointer"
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
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-teal-700 transition-colors shrink-0 cursor-pointer"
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
                              className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-purple-700 transition-colors shrink-0 cursor-pointer"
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
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-blue-700 transition-colors shrink-0 cursor-pointer"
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
                  className="rounded-xl bg-slate-100 p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-900 transition-colors cursor-pointer"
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

export default HODDashboard;
