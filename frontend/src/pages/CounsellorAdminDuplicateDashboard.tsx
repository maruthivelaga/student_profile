import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Line,
  ComposedChart,
} from 'recharts';
import {
  Building2,
  Eye,
  GraduationCap,
  Users,
  User,
  TrendingUp,
  Shield,
  Target,
  Search,
  ArrowUpDown,
  X,
  Filter,
  Layers,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { apiFetch, getCachedData, triggerFilterLoading } from '../utils/api';
import { InstitutionExecutiveKpiSummary } from '../components/InstitutionExecutiveKpiSummary';
import { SemesterAspectsProgression } from '../components/SemesterAspectsProgression';
import { QuickInsights } from '../components/QuickInsights';

// ─── Trading-style custom tooltip (Dark theme) ────────────────────────────────
const TradingTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      style={{
        background: 'rgba(10,15,30,0.96)',
        border: '1px solid rgba(245,158,11,0.4)',
        borderRadius: 10,
        padding: '10px 14px',
        fontSize: 11,
        color: '#e2e8f0',
        boxShadow: '0 8px 32px rgba(0,0,0,0.7)',
        backdropFilter: 'blur(10px)',
        minWidth: 160,
      }}
    >
      <div
        style={{
          fontWeight: 800,
          color: '#fbbf24',
          marginBottom: 6,
          fontSize: 10,
          textTransform: 'uppercase',
          letterSpacing: 1,
        }}
      >
        {label} Performance Details
      </div>
      {payload.map((p: any, i: number) => {
        const val = typeof p.value === 'number' ? p.value.toFixed(2) : p.value;
        let suffix = '';
        if (
          p.name.includes('%') ||
          p.name.includes('Attendance') ||
          p.name.includes('Excellent') ||
          p.name.includes('Moderate') ||
          p.name.includes('Struggling')
        ) {
          suffix = '%';
        } else if (p.name.includes('CGPA')) {
          suffix = ' / 10';
        } else if (p.name.includes('Score')) {
          suffix = ' pts';
        }
        return (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 2 }}>
            <span style={{ color: p.color || '#94a3b8', fontWeight: 600 }}>{p.name}</span>
            <span style={{ fontWeight: 800, color: '#f1f5f9' }}>
              {val}
              {suffix}
            </span>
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
    setToggles((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (!data || data.length === 0) {
    return (
      <div className="h-64 w-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
        <GraduationCap className="h-10 w-10 text-amber-500/60 mb-2" />
        <div className="text-sm font-bold text-slate-200">No Academic Semester Data Found</div>
        <p className="text-xs text-slate-400 mt-1">Select different year or section filters to view trend metrics.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Interactive Metric Selection Filters */}
      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-800">
        <span className="text-[10px] font-extrabold text-slate-300 uppercase tracking-wider mr-1">Toggle Series:</span>
        {[
          { key: 'avgCgpa', label: 'Avg CGPA (0-10)', color: 'bg-indigo-100 text-black border-indigo-500 font-extrabold' },
          { key: 'avgAttendance', label: 'Attendance %', color: 'bg-cyan-100 text-black border-cyan-500 font-extrabold' },
          { key: 'avgProfileScore', label: 'Profile Score (0-100)', color: 'bg-purple-100 text-black border-purple-500 font-extrabold' },
          { key: 'backlogs', label: 'Active Backlogs', color: 'bg-orange-100 text-black border-orange-500 font-extrabold' },
          { key: 'excellent', label: 'Excellent (≥8.5)%', color: 'bg-emerald-100 text-black border-emerald-500 font-extrabold' },
          { key: 'moderate', label: 'Moderate (5-8.49)%', color: 'bg-blue-100 text-black border-blue-500 font-extrabold' },
          { key: 'poor', label: 'Struggling (<5)%', color: 'bg-rose-100 text-black border-rose-500 font-extrabold' },
        ].map((item) => {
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
              {active ? '✓ ' : '+ '}
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="name" stroke="#94a3b8" tick={{ fill: '#cbd5e1', fontSize: 11 }} />
            <YAxis yAxisId="cgpa" domain={[0, 10]} stroke="#6366f1" tick={{ fill: '#818cf8', fontSize: 10 }} />
            <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} stroke="#06b6d4" tick={{ fill: '#22d3ee', fontSize: 10 }} />
            <Tooltip content={<TradingTooltip />} />
            {toggles.avgCgpa && <Line yAxisId="cgpa" type="monotone" dataKey="avgCgpa" stroke="#6366f1" strokeWidth={3} dot={{ r: 4 }} name="Avg CGPA" />}
            {toggles.avgAttendance && <Line yAxisId="pct" type="monotone" dataKey="avgAttendance" stroke="#06b6d4" strokeWidth={3} dot={{ r: 4 }} name="Avg Attendance %" />}
            {toggles.avgProfileScore && <Line yAxisId="pct" type="monotone" dataKey="avgProfileScore" stroke="#a855f7" strokeWidth={2.5} strokeDasharray="4 4" dot={{ r: 3 }} name="Profile Score" />}
            {toggles.backlogs && <Bar yAxisId="cgpa" dataKey="backlogs" fill="#f97316" opacity={0.6} barSize={20} name="Total Backlogs" />}
            {toggles.excellent && <Line yAxisId="pct" type="monotone" dataKey="excellent" stroke="#10b981" strokeWidth={2} name="Excellent %" />}
            {toggles.moderate && <Line yAxisId="pct" type="monotone" dataKey="moderate" stroke="#3b82f6" strokeWidth={2} name="Moderate %" />}
            {toggles.poor && <Line yAxisId="pct" type="monotone" dataKey="poor" stroke="#ef4444" strokeWidth={2} name="Struggling %" />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
});

export const CounsellorAdminDuplicateDashboard: React.FC = () => {
  const [filterYear, setFilterYear] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [allBranches, setAllBranches] = useState<string[]>([]);

  // Table sorting & search states
  const [searchText, setSearchText] = useState('');
  const [sortField, setSortField] = useState('rollNumber');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const cachedInstData = useMemo(() => getCachedData('/analytics/institution/dashboard?'), []);
  const [loading, setLoading] = useState(!cachedInstData);
  const [data, setData] = useState<any>(cachedInstData || null);

  // Student detail modal state (view-only)
  const [activeStudent, setActiveStudent] = useState<any | null>(null);

  // Power BI Drilldown states
  const [pbMetric, setPbMetric] = useState<string | null>(null);
  const [pbPath, setPbPath] = useState<string[]>([]);
  const [pbData, setPbData] = useState<any[]>([]);
  const [pbLevel, setPbLevel] = useState<string>('distribution');
  const [pbLoading, setPbLoading] = useState(false);
  const [compareMetric, setCompareMetric] = useState<string>('CGPA');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  const YEAR_SECTIONS: Record<string, string[]> = {
    '1': Array.from({ length: 19 }, (_, i) => String(i + 1)),
    '2': Array.from({ length: 19 }, (_, i) => String(i + 1)),
    '3': Array.from({ length: 22 }, (_, i) => String(i + 1)),
    '4': [...Array.from({ length: 19 }, (_, i) => String(i + 1)), 'Y'],
    '': [...Array.from({ length: 22 }, (_, i) => String(i + 1)), 'Y']
  };

  const activeSections = useMemo(() => {
    const yearBase = YEAR_SECTIONS[filterYear] || YEAR_SECTIONS[''];
    if (data?.availableSections && Array.isArray(data.availableSections) && data.availableSections.length > 0 && !filterSection) {
      return Array.from(new Set([...yearBase, ...data.availableSections])).sort((a: string, b: string) => {
        const numA = parseInt(a, 10);
        const numB = parseInt(b, 10);
        if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
        return a.localeCompare(b);
      });
    }
    return yearBase;
  }, [data?.availableSections, filterYear, filterSection]);

  useEffect(() => {
    if (filterSection && !activeSections.includes(filterSection)) {
      setFilterSection('');
    }
  }, [filterYear, activeSections]);

  useEffect(() => {
    if (data?.departmentsComparison?.length) {
      const depts = data.departmentsComparison.map((d: any) => d.department).filter(Boolean);
      setAllBranches((prev) => Array.from(new Set([...prev, ...depts])));
    }
  }, [data]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchText, pbMetric, pbPath, sortField, sortOrder, filterYear, filterSection, filterDept]);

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
      if (filterSection) query += `&section=${encodeURIComponent(filterSection)}`;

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
  }, [pbMetric, pbPath, filterYear, filterSection, filterDept]);

  const handleBreadcrumbClick = (index: number) => {
    if (index === -1) {
      setPbPath([]);
    } else {
      setPbPath(pbPath.slice(0, index + 1));
    }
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
      if (filterSection) params.append('section', filterSection);
      if (filterDept) params.append('department', filterDept);
      query += params.toString();

      if (isInitial) {
        setLoading(true);
      }
      const res = await apiFetch(query);
      setData(res);

      // Also fetch drilldown students for the view-only academic roster
      const regParams = new URLSearchParams();
      regParams.append('type', 'registry');
      if (filterYear) regParams.append('year', filterYear);
      if (filterSection) regParams.append('section', filterSection);
      if (filterDept) regParams.append('department', filterDept);
      const regRes = await apiFetch(`/analytics/institution/dashboard?${regParams.toString()}`);
      if (regRes?.drilldownStudents) {
        setData((prev: any) => ({ ...(prev || res), drilldownStudents: regRes.drilldownStudents }));
      }
    } catch (err) {
      console.error('Failed to load institution analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    triggerFilterLoading();
    const queryKey = `/analytics/institution/dashboard?${new URLSearchParams({
      ...(filterYear ? { year: filterYear } : {}),
      ...(filterSection ? { section: filterSection } : {}),
      ...(filterDept ? { department: filterDept } : {}),
    }).toString()}`;

    const cached = getCachedData(queryKey);
    if (cached) {
      setData(cached);
      setLoading(false);
      fetchInstData(false);
    } else {
      fetchInstData(true);
    }
  }, [filterYear, filterSection, filterDept]);

  // Sorting & Filtering for the Main Student Registry Table
  const rawStudents: any[] = useMemo(() => {
    if (pbMetric && pbLevel === 'student') return pbData;
    return data?.drilldownStudents || [];
  }, [pbMetric, pbLevel, pbData, data]);

  const filteredAndSortedStudents = useMemo(() => {
    let list = [...rawStudents];
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      list = list.filter(
        (s: any) =>
          s.rollNumber?.toLowerCase().includes(q) ||
          s.name?.toLowerCase().includes(q) ||
          s.placedCompany?.toLowerCase().includes(q)
      );
    }
    list.sort((a: any, b: any) => {
      let aVal = a[sortField];
      let bVal = b[sortField];
      if (typeof aVal === 'string') {
        return sortOrder === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return sortOrder === 'asc' ? (aVal || 0) - (bVal || 0) : (bVal || 0) - (aVal || 0);
    });
    return list;
  }, [rawStudents, searchText, sortField, sortOrder]);

  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedStudents.slice(start, start + pageSize);
  }, [filteredAndSortedStudents, currentPage, pageSize]);

  const totalPages = Math.ceil(filteredAndSortedStudents.length / pageSize) || 1;

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const comparison = data?.departmentsComparison || [];
  
  const trendData = useMemo(() => {
    const semData = data?.attendanceTrend || data?.charts?.attendanceTrend || [];
    const profileBase = parseFloat(data?.summary?.avgProfileScore) || 68;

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
      const excellent = d.excellentPct !== undefined ? Number(d.excellentPct) : (d.excellent !== undefined ? Number(d.excellent) : 0);
      const moderate = d.moderatePct !== undefined ? Number(d.moderatePct) : (d.moderate !== undefined ? Number(d.moderate) : 0);
      const poor = d.poorPct !== undefined ? Number(d.poorPct) : (d.poor !== undefined ? Number(d.poor) : 0);

      return {
        name: sem,
        label: sem,
        sem,
        avgCgpa,
        avgAttendance,
        avgProfileScore,
        backlogs,
        excellent,
        moderate,
        poor,
      };
    });
  }, [data?.attendanceTrend, data?.charts?.attendanceTrend, data?.summary?.avgProfileScore, filterYear]);

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* ── Top Header Banner with View-Only Notice ── */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl backdrop-blur-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-3 py-1 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-black rounded-xl uppercase tracking-wider flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-amber-400" /> View-Only Admin Duplicate Dashboard
              </span>
              <span className="px-2.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-extrabold rounded-md uppercase tracking-wider">
                Counsellor Access
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
              Institutional Performance & Executive Analytics
            </h1>
            <p className="text-xs text-slate-400 max-w-3xl">
              Complete duplicate of the Institutional Administration Dashboard with dynamic <strong>Section</strong> and <strong>Year</strong> filters. Data is displayed in strict view-only mode (data retrieval, raw downloads, and mutations are disabled).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchInstData(true)}
              disabled={loading}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* ── Filters Toolbar with Year, Section & Department ── */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Year Filter */}
            <div className="flex items-center gap-1.5 bg-slate-950/80 border border-slate-700/80 px-3 py-1.5 rounded-xl shadow-inner">
              <Filter className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Year:</span>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
              >
                <option value="" className="bg-slate-900 text-white">All Years</option>
                <option value="1" className="bg-slate-900 text-white">1st Year</option>
                <option value="2" className="bg-slate-900 text-white">2nd Year</option>
                <option value="3" className="bg-slate-900 text-white">3rd Year</option>
                <option value="4" className="bg-slate-900 text-white">4th Year</option>
              </select>
            </div>

            {/* Section Filter Dropdown */}
            <div className="flex items-center gap-1.5 bg-slate-950/80 border border-slate-700/80 px-3 py-1.5 rounded-xl shadow-inner">
              <Layers className="h-3.5 w-3.5 text-indigo-400" />
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Section:</span>
              <select
                value={filterSection}
                onChange={(e) => setFilterSection(e.target.value)}
                className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
              >
                <option value="" className="bg-slate-900 text-white">All Sections</option>
                {activeSections.map((sec: string) => (
                  <option key={sec} value={sec} className="bg-slate-900 text-white">
                    Section {sec}
                  </option>
                ))}
              </select>
            </div>

            {/* Department / Branch Filter */}
            <div className="flex items-center gap-1.5 bg-slate-950/80 border border-slate-700/80 px-3 py-1.5 rounded-xl shadow-inner">
              <Building2 className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Branch:</span>
              <select
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
                className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer max-w-[150px] truncate"
              >
                <option value="" className="bg-slate-900 text-white">All Branches</option>
                {(allBranches.length > 0 ? allBranches : comparison.map((d: any) => d.department)).map((deptName: string) => (
                  <option key={deptName} value={deptName} className="bg-slate-900 text-white">
                    {deptName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Active Filter Tags */}
          <div className="flex items-center gap-2 text-xs">
            {(filterYear || filterSection || filterDept) && (
              <button
                onClick={() => {
                  setFilterYear('');
                  setFilterSection('');
                  setFilterDept('');
                }}
                className="px-2.5 py-1 text-[10px] font-bold text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 rounded-lg border border-rose-500/30 transition-all cursor-pointer"
              >
                Clear All Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Executive KPI Summary Cards (View-Only) ── */}
      <InstitutionExecutiveKpiSummary
        year={filterYear}
        branch={filterDept}
        section={filterSection}
        readOnly={true}
      />

      {/* ── Quick Insights Component (View-Only, Export Disabled) ── */}
      {data?.quickInsights && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <QuickInsights data={data.quickInsights} readOnly={true} />
        </div>
      )}

      {/* ── Semester Aspects Progression Component (View-Only, Year/Section Filtered) ── */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <SemesterAspectsProgression
          department={filterDept || 'ALL'}
          year={filterYear || 'ALL'}
          section={filterSection || 'ALL'}
          readOnly={true}
        />
      </div>

      {/* ── Power BI Style Interactive Drill-Down Analysis ── */}
      {pbMetric ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <h2 className="text-sm font-serif font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Target className="h-4.5 w-4.5 text-amber-500" />
                {getMetricLabel(pbMetric)} Drill-Down Analysis
              </h2>
              {/* Breadcrumbs */}
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 font-semibold">
                <button
                  onClick={() => handleBreadcrumbClick(-1)}
                  className="hover:text-amber-600 transition-colors hover:underline"
                >
                  Institution
                </button>
                {pbPath.map((segment, idx) => (
                  <React.Fragment key={idx}>
                    <span className="text-slate-400">/</span>
                    <button
                      disabled={idx === pbPath.length - 1}
                      onClick={() => handleBreadcrumbClick(idx)}
                      className={`transition-colors ${
                        idx === pbPath.length - 1
                          ? 'text-slate-800 font-bold'
                          : 'hover:text-amber-600 text-slate-500 hover:underline'
                      }`}
                    >
                      {segment}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExitDrilldown}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all shadow-xs cursor-pointer border border-slate-200"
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
          ) : pbLevel === 'distribution' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {pbData.map((item, index) => (
                <div
                  key={index}
                  onClick={() => fetchDirectStudentList(item.range)}
                  className="bg-slate-50 border border-slate-200 rounded-2xl p-4 hover:border-amber-400 hover:shadow-md transition-all cursor-pointer group"
                >
                  <span className="text-xs font-bold text-slate-500 block mb-1">{item.range}</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-black text-slate-800">{item.count}</span>
                    <span className="text-xs font-bold text-amber-600 group-hover:underline">View Roster →</span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ── Trend Analytics & Master Charts ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-md space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-indigo-400" />
              Master Multi-Metric Academic Progression Trend
            </h3>
            <span className="text-[10px] text-slate-400 font-mono">Real-time Batch Aggregates</span>
          </div>
          <MasterStudentTrendChart data={trendData} />
        </div>

        {/* Department Comparison Chart */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-emerald-600" />
              Branch Benchmark ({compareMetric})
            </h3>
            <select
              value={compareMetric}
              onChange={(e) => setCompareMetric(e.target.value)}
              className="text-[10px] font-bold bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 focus:outline-none"
            >
              <option value="CGPA">CGPA</option>
              <option value="Attendance">Attendance</option>
              <option value="ProfileScore">Profile Score</option>
              <option value="PlacementRate">Placement Rate %</option>
            </select>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparison} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" stroke="#94a3b8" tick={{ fontSize: 10 }} />
                <YAxis dataKey="department" type="category" stroke="#94a3b8" tick={{ fontSize: 10 }} width={70} />
                <Tooltip content={<TradingTooltip />} />
                <Bar
                  dataKey={
                    compareMetric === 'CGPA'
                      ? 'avgCGPA'
                      : compareMetric === 'Attendance'
                      ? 'avgAttendance'
                      : compareMetric === 'PlacementRate'
                      ? 'placementRatePct'
                      : 'avgProfileScore'
                  }
                  fill="#4f46e5"
                  radius={[0, 6, 6, 0]}
                  barSize={16}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ── Student Performance Registry Table (Strictly View-Only) ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              Student Academic Registry (View-Only Roster)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredAndSortedStudents.length} student records for selected filters
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search roll no, name..."
                className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-primary font-mono shadow-2xs"
              />
            </div>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-slate-600 font-extrabold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4 cursor-pointer hover:bg-slate-200/60" onClick={() => handleSort('rollNumber')}>
                  Roll Number <ArrowUpDown className="h-3 w-3 inline ml-1 text-slate-400" />
                </th>
                <th className="py-3 px-4 cursor-pointer hover:bg-slate-200/60" onClick={() => handleSort('name')}>
                  Student Name <ArrowUpDown className="h-3 w-3 inline ml-1 text-slate-400" />
                </th>
                <th className="py-3 px-4 cursor-pointer hover:bg-slate-200/60" onClick={() => handleSort('cgpa')}>
                  CGPA <ArrowUpDown className="h-3 w-3 inline ml-1 text-slate-400" />
                </th>
                <th className="py-3 px-4 cursor-pointer hover:bg-slate-200/60" onClick={() => handleSort('attendancePct')}>
                  Attendance % <ArrowUpDown className="h-3 w-3 inline ml-1 text-slate-400" />
                </th>
                <th className="py-3 px-4 cursor-pointer hover:bg-slate-200/60" onClick={() => handleSort('activeBacklogs')}>
                  Backlogs <ArrowUpDown className="h-3 w-3 inline ml-1 text-slate-400" />
                </th>
                <th className="py-3 px-4 cursor-pointer hover:bg-slate-200/60" onClick={() => handleSort('isPlaced')}>
                  Placement Status <ArrowUpDown className="h-3 w-3 inline ml-1 text-slate-400" />
                </th>
                <th className="py-3 px-4 text-center">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {paginatedStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400 text-xs">
                    No matching student records found for the selected criteria.
                  </td>
                </tr>
              ) : (
                paginatedStudents.map((st: any) => (
                  <tr key={st._id || st.rollNumber} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{st.rollNumber}</td>
                    <td className="py-3 px-4 font-bold text-slate-800">{st.name}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-mono font-bold ${
                          st.cgpa >= 8.5
                            ? 'text-emerald-600'
                            : st.cgpa >= 7.0
                            ? 'text-blue-600'
                            : st.cgpa >= 6.0
                            ? 'text-amber-600'
                            : 'text-rose-600'
                        }`}
                      >
                        {st.cgpa?.toFixed(2) || '0.00'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <span className={st.attendancePct < 75 ? 'text-rose-600 font-bold' : 'text-slate-800 font-bold'}>
                        {st.attendancePct?.toFixed(1) || '0.0'}%
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {st.activeBacklogs > 0 ? (
                        <span className="px-2 py-0.5 bg-rose-100 text-rose-700 font-bold rounded-md text-[10px]">
                          {st.activeBacklogs} Backlogs
                        </span>
                      ) : (
                        <span className="text-emerald-600 font-bold">0</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {st.isPlaced ? (
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded-md text-[10px]">
                          Placed ({st.placedCompany || 'Selected'})
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">Unplaced</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => setActiveStudent(st)}
                        className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                        title="View Student Profile (Read-Only)"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            Page {currentPage} of {totalPages} &middot; ({filteredAndSortedStudents.length} total records)
          </span>
          <div className="flex gap-2">
            <button
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 bg-white border border-slate-200 rounded-lg font-bold disabled:opacity-40 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Previous
            </button>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 bg-white border border-slate-200 rounded-lg font-bold disabled:opacity-40 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ── View-Only Student Detail Modal ── */}
      {activeStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black tracking-tight">{activeStudent.name}</h3>
                  <p className="text-xs text-slate-400 font-mono">
                    Roll No: <span className="text-amber-400 font-bold">{activeStudent.rollNumber}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveStudent(null)}
                className="p-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-xs text-amber-800">
                <Shield className="h-4 w-4 text-amber-600 shrink-0" />
                <span>View-only mode enabled. Data retrieval and document downloads are not permitted.</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">CGPA</span>
                  <p className="text-xl font-black text-indigo-600 mt-1">{activeStudent.cgpa?.toFixed(2) || '0.00'}</p>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Attendance</span>
                  <p className="text-xl font-black text-cyan-600 mt-1">{activeStudent.attendancePct?.toFixed(1) || '0.0'}%</p>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Active Backlogs</span>
                  <p className="text-xl font-black text-rose-600 mt-1">{activeStudent.activeBacklogs || 0}</p>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-center">
                  <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Placement Status</span>
                  <p className="text-xs font-black text-emerald-600 mt-2">
                    {activeStudent.isPlaced ? (activeStudent.placedCompany || 'Placed') : 'Unplaced'}
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200">
                <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Academic Record Details</h4>
                <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <p><strong>Department / Branch:</strong> {activeStudent.department || activeStudent.branch || 'N/A'}</p>
                  <p><strong>Year / Section:</strong> Year {activeStudent.year || 'N/A'} - Section {activeStudent.section || 'N/A'}</p>
                  <p><strong>Placement Ready:</strong> {activeStudent.isEligible ? '✅ Yes' : '❌ Needs Improvement'}</p>
                  <p><strong>Recorded Skills Count:</strong> {activeStudent.skillsCount || 0} skills</p>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-100 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setActiveStudent(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CounsellorAdminDuplicateDashboard;
