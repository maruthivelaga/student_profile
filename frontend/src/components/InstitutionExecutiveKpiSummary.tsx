import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Award,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  GraduationCap,
  Search,
  Target,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { apiFetch, triggerFilterLoading } from '../utils/api';

type KpiKey = 'totalStudents' | 'avgCgpa' | 'avgAttendance' | 'avgProfileScore' | 'studentsWithBacklogs' | 'iGradeStudents' | 'rGradeStudents';
type ModalStep = 'departments' | 'departmentDetails' | 'students' | 'profile';
type SortOrder = 'asc' | 'desc';

const calcExactPct = (filledVal: number, totalVal: number): string => {
  if (!totalVal || totalVal <= 0) return '0';
  if (filledVal >= totalVal) return '100';
  const raw = (filledVal / totalVal) * 100;
  if (raw >= 99.5) return raw.toFixed(1);
  const rounded = Math.round(raw);
  return rounded === 100 ? '99.9' : String(rounded);
};

// ─── Student Profile Multi-Metric Trend Chart ──────────────────────────────────────
const StudentMultiMetricTrendChart: React.FC<{ data: any[] }> = React.memo(({ data }) => {
  const [toggles, setToggles] = useState({
    sgpa: true,
    attendancePct: true,
    profileScore: true,
    backlogs: true,
  });

  const toggleMetric = (key: keyof typeof toggles) => {
    setToggles(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const chartData = useMemo(() => {
    if (!data || data.length === 0) return [];
    return data
      .filter((d: any) => d && (Number(d.sgpa || d.avgCgpa || 0) > 0 || Number(d.attendancePct || d.avgAttendance || d.pct || 0) > 0 || Number(d.profileScore || d.avgProfileScore || 0) > 0))
      .map((d: any, i: number) => ({
        label: d.label || d.sem || `Sem ${d.semester || i + 1}`,
        sgpa: Number(d.sgpa || d.avgCgpa || 0),
        attendancePct: Number(d.attendancePct || d.avgAttendance || d.pct || 0),
        profileScore: Number(d.profileScore || d.avgProfileScore || 0),
        backlogs: Number(d.backlogs || 0),
      }));
  }, [data]);

  return (
    <div className="space-y-3 bg-slate-900 text-white p-4 rounded-2xl border border-slate-800 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
          <TrendingUp className="h-4 w-4 text-amber-400" />
          <span>Student Multi-Metric Semester Trajectory</span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {[
            { key: 'sgpa', label: 'SGPA / CGPA (0-10)', color: 'bg-indigo-600/40 text-indigo-300 border-indigo-500' },
            { key: 'attendancePct', label: 'Attendance %', color: 'bg-cyan-600/40 text-cyan-300 border-cyan-500' },
            { key: 'profileScore', label: 'Profile Score', color: 'bg-purple-600/40 text-purple-300 border-purple-500' },
            { key: 'backlogs', label: 'Backlogs', color: 'bg-orange-600/40 text-orange-300 border-orange-500' },
          ].map(item => {
            const active = toggles[item.key as keyof typeof toggles];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleMetric(item.key as any)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                  active ? item.color + ' shadow-sm' : 'bg-slate-950 text-slate-500 border-slate-800 opacity-60 hover:opacity-100'
                }`}
              >
                {active ? '✓ ' : '+ '}{item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 15, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id="studentCgpaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.4} />
                <stop offset="80%" stopColor="#6366f1" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="studentAttGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.3} />
                <stop offset="80%" stopColor="#06b6d4" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="label" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
            <YAxis yAxisId="cgpa" domain={[0, 10]} stroke="#818cf8" fontSize={10} tickLine={false} axisLine={false} unit=" CGPA" />
            <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} unit="%" />
            <Tooltip
              content={({ active, payload, label }: any) => {
                if (!active || !payload || payload.length === 0) return null;
                return (
                  <div className="bg-slate-950/95 border border-amber-500/40 rounded-xl p-3 text-xs text-slate-100 shadow-xl backdrop-blur-md min-w-[150px]">
                    <div className="font-extrabold text-amber-400 mb-1 text-[10px] uppercase">{label} Performance</div>
                    {payload.map((p: any, i: number) => (
                      <div key={i} className="flex justify-between gap-3 text-[11px] mb-0.5">
                        <span style={{ color: p.color }} className="font-semibold">{p.name}</span>
                        <span className="font-extrabold text-white">
                          {typeof p.value === 'number' ? p.value.toFixed(2) : p.value}
                          {p.name.includes('%') || p.name.includes('Attendance') ? '%' : p.name.includes('CGPA') || p.name.includes('SGPA') ? ' / 10' : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              }}
            />

            {toggles.attendancePct && (
              <Area yAxisId="pct" type="monotone" dataKey="attendancePct" name="Attendance %" stroke="#06b6d4" strokeWidth={2.5} fill="url(#studentAttGrad)" dot={{ r: 3, fill: '#06b6d4' }} activeDot={{ r: 5 }} />
            )}
            {toggles.profileScore && (
              <Line yAxisId="pct" type="monotone" dataKey="profileScore" name="Profile Score" stroke="#a78bfa" strokeWidth={2.5} dot={{ r: 3, fill: '#a78bfa' }} activeDot={{ r: 5 }} />
            )}
            {toggles.backlogs && (
              <Line yAxisId="pct" type="monotone" dataKey="backlogs" name="Active Backlogs" stroke="#f97316" strokeWidth={2.5} strokeDasharray="3 3" dot={{ r: 3, fill: '#f97316' }} activeDot={{ r: 5 }} />
            )}
            {toggles.sgpa && (
              <Area yAxisId="cgpa" type="monotone" dataKey="sgpa" name="SGPA (0-10)" stroke="#6366f1" strokeWidth={3.5} fill="url(#studentCgpaGrad)" dot={{ r: 4, fill: '#6366f1' }} activeDot={{ r: 6, fill: '#a5b4fc' }} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
});

export interface InstitutionExecutiveKpiSummaryProps {
  year?: string;
  branch?: string;
  section?: string;
  readOnly?: boolean;
}

type Props = InstitutionExecutiveKpiSummaryProps;

interface SummaryState {
  totalStudents: number;
  avgCgpa: number;
  avgAttendance: number;
  avgProfileScore: number;
  studentsWithBacklogs: number;
  iGradeStudentsCount?: number;
  rGradeStudentsCount?: number;
  certifiedStudentsCount?: number;
}

interface DepartmentRow {
  department: string;
  totalStudents: number;
  avgCgpa: number;
  avgAttendance: number;
  avgProfileScore: number;
  studentsWithBacklogs: number;
  maleStudents: number;
  femaleStudents: number;
  placementReadyStudents: number;
  topPerformer: any;
  distribution?: Array<{ label: string; count: number }>;
}

interface DepartmentDetailsState {
  department: {
    department: string;
    totalStudents: number;
    maleStudents: number;
    femaleStudents: number;
    avgCgpa: number;
    highestCgpa: number;
    lowestCgpa: number;
    avgAttendance: number;
    highestAttendance: number;
    lowestAttendance: number;
    avgProfileScore: number;
    highestProfileScore: number;
    lowestProfileScore: number;
    studentsWithBacklogs: number;
    averageBacklogs: number;
    highestBacklogs: number;
    placementReadyStudents: number;
    topPerformer: any;
    studentsRequiringAttention: number;
  } | null;
  charts: {
    cgpaDistribution: Array<{ label: string; count: number }>;
    attendanceDistribution: Array<{ label: string; count: number }>;
    semesterWiseAttendance: Array<{ name: string; semester: number; avgAttendance: number }>;
  };
  attentionStudents: any[];
}

interface StudentRow {
  id: string;
  studentId: string;
  name: string;
  email: string;
  rollNumber: string;
  branch: string;
  department: string;
  year: number;
  semester: number;
  section: string;
  gender: string;
  cgpa: number;
  attendancePct: number;
  profileScore: number;
  profileCompletion: number;
  activeBacklogs: number;
  rGradeCount?: number;
  iGradeCount?: number;
  averageBacklogs: number;
  highestBacklogs: number;
  isPlaced: boolean;
  placedCompany: string;
  placementReady: boolean;
  latestSemester: number;
  skillsCount: number;
  subjectsCount: number;
  cgpaScore?: number;
  attendanceScore?: number;
  codingScore?: number;
  certScore?: number;
  crtScore?: number;
  extraScore?: number;
  backlogSubjects?: any[];
  prevSgpa?: number;
  latestSgpa?: number;
  cgpaDelta?: number;
  cgpaStatus?: 'UPGRADED' | 'DOWNGRADED' | 'STABLE';
  prevAttPct?: number;
  latestAttPct?: number;
  attDelta?: number;
  attStatus?: 'UPGRADED' | 'DOWNGRADED' | 'STABLE';
  backlogStatus?: 'UPGRADED' | 'DOWNGRADED' | 'STABLE';
  overallTrajectory?: 'UPGRADED' | 'DOWNGRADED' | 'STABLE';
  counsellingPriority?: 'URGENT' | 'HIGH' | 'NONE';
}

interface StudentProfileState {
  student: any;
  analytics: any;
}

const KPI_META: Record<KpiKey, { title: string; subtitle: string; icon: React.ElementType; iconBg: string; cardBg: string; titleClass: string; subtitleClass: string; badgeBg: string }> = {
  totalStudents: {
    title: 'Total Students',
    subtitle: 'Active student records from MongoDB',
    icon: Users,
    iconBg: 'bg-white/20 text-white backdrop-blur-md',
    cardBg: 'bg-gradient-to-br from-sky-500 via-sky-600 to-blue-700 text-white border-sky-400 shadow-md hover:shadow-sky-500/20',
    titleClass: 'text-white/95',
    subtitleClass: 'text-sky-100',
    badgeBg: 'bg-white/20 text-white border-white/30 backdrop-blur-md',
  },
  avgCgpa: {
    title: 'Average CGPA',
    subtitle: 'Institution-wide cumulative GPA',
    icon: GraduationCap,
    iconBg: 'bg-white/20 text-white backdrop-blur-md',
    cardBg: 'bg-gradient-to-br from-purple-600 via-indigo-600 to-violet-700 text-white border-purple-400 shadow-md hover:shadow-purple-500/20',
    titleClass: 'text-white/95',
    subtitleClass: 'text-purple-100',
    badgeBg: 'bg-white/20 text-white border-white/30 backdrop-blur-md',
  },
  avgAttendance: {
    title: 'Average Attendance',
    subtitle: 'Filtered attendance percentage',
    icon: TrendingUp,
    iconBg: 'bg-white/20 text-white backdrop-blur-md',
    cardBg: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 text-white border-emerald-400 shadow-md hover:shadow-emerald-500/20',
    titleClass: 'text-white/95',
    subtitleClass: 'text-emerald-100',
    badgeBg: 'bg-white/20 text-white border-white/30 backdrop-blur-md',
  },
  avgProfileScore: {
    title: 'Average Profile Score',
    subtitle: 'Overall profile strength score',
    icon: Award,
    iconBg: 'bg-white/20 text-white backdrop-blur-md',
    cardBg: 'bg-gradient-to-br from-amber-500 via-orange-600 to-amber-700 text-white border-amber-400 shadow-md hover:shadow-amber-500/20',
    titleClass: 'text-white/95',
    subtitleClass: 'text-amber-100',
    badgeBg: 'bg-white/20 text-white border-white/30 backdrop-blur-md',
  },
  studentsWithBacklogs: {
    title: 'Students with Backlogs',
    subtitle: 'Active backlog count from academics',
    icon: AlertTriangle,
    iconBg: 'bg-white/20 text-white backdrop-blur-md',
    cardBg: 'bg-gradient-to-br from-rose-500 via-rose-600 to-pink-700 text-white border-rose-400 shadow-md hover:shadow-rose-500/20',
    titleClass: 'text-white/95',
    subtitleClass: 'text-rose-100',
    badgeBg: 'bg-white/20 text-white border-white/30 backdrop-blur-md',
  },
  iGradeStudents: {
    title: 'I-Grade Students',
    subtitle: 'Incomplete / Internal Backlogs',
    icon: AlertTriangle,
    iconBg: 'bg-white/20 text-white backdrop-blur-md',
    cardBg: 'bg-gradient-to-br from-amber-500 via-amber-600 to-orange-700 text-white border-amber-400 shadow-md hover:shadow-amber-500/20',
    titleClass: 'text-white/95',
    subtitleClass: 'text-amber-100',
    badgeBg: 'bg-white/20 text-white border-white/30 backdrop-blur-md',
  },
  rGradeStudents: {
    title: 'R-Grade Students',
    subtitle: 'Repeat / Regular Backlogs',
    icon: AlertTriangle,
    iconBg: 'bg-white/20 text-white backdrop-blur-md',
    cardBg: 'bg-gradient-to-br from-rose-600 via-rose-700 to-red-800 text-white border-rose-400 shadow-md hover:shadow-rose-500/20',
    titleClass: 'text-white/95',
    subtitleClass: 'text-rose-100',
    badgeBg: 'bg-white/20 text-white border-white/30 backdrop-blur-md',
  },
};

const metricDefaultSort: Record<KpiKey, { sortBy: string; sortOrder: SortOrder; placementStatus?: string; backlogsOnly?: boolean }> = {
  totalStudents: { sortBy: 'rollNumber', sortOrder: 'asc' },
  avgCgpa: { sortBy: 'cgpa', sortOrder: 'desc' },
  avgAttendance: { sortBy: 'attendancePct', sortOrder: 'desc' },
  avgProfileScore: { sortBy: 'profileScore', sortOrder: 'desc' },
  studentsWithBacklogs: { sortBy: 'activeBacklogs', sortOrder: 'desc', backlogsOnly: true },
  iGradeStudents: { sortBy: 'activeBacklogs', sortOrder: 'desc', backlogsOnly: true },
  rGradeStudents: { sortBy: 'activeBacklogs', sortOrder: 'desc', backlogsOnly: true },
};

const kpiApiToSortField: Record<string, string> = {
  rollNumber: 'rollNumber',
  name: 'name',
  cgpa: 'cgpa',
  attendancePct: 'attendancePct',
  profileScore: 'profileScore',
  activeBacklogs: 'activeBacklogs',
  latestSemester: 'latestSemester',
  department: 'department',
  placementReady: 'placementReady',
};

const formatDecimal = (value: number, digits = 2): string => Number.isFinite(value) ? value.toFixed(digits) : `0.${'0'.repeat(digits)}`;





const buildBaseParams = (filters: Props, modalYearOverride?: string, modalBranchOverride?: string): URLSearchParams => {
  const params = new URLSearchParams();
  const y = modalYearOverride !== undefined ? modalYearOverride : filters.year;
  const b = modalBranchOverride !== undefined ? modalBranchOverride : filters.branch;
  const s = filters.section;
  if (y && y !== 'ALL' && y !== 'All Years' && y !== 'all' && !y.toLowerCase().includes('all')) {
    params.set('year', y);
  }
  if (b && b !== 'ALL' && b !== 'All Branches' && b !== 'All Departments' && b !== 'all' && !b.toLowerCase().includes('all')) {
    params.set('department', b);
  }
  if (s && s !== 'ALL' && s !== 'All Sections' && s !== 'all' && !s.toLowerCase().includes('all')) {
    params.set('section', s);
  }
  return params;
};

const buildCsv = (rows: any[]): string => {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const escapeCell = (value: any) => {
    const text = value === null || value === undefined ? '' : String(value);
    if (/[",\n]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };
  return [headers.join(','), ...rows.map((row) => headers.map((header) => escapeCell(row[header])).join(','))].join('\n');
};

export const InstitutionExecutiveKpiSummary: React.FC<Props> = ({ year, branch, section, readOnly = false }) => {
  const filters = useMemo(() => ({ year, branch, section, readOnly }), [year, branch, section, readOnly]);
  const [modalYear, setModalYear] = useState<string>(year || '');
  const [modalBranch, setModalBranch] = useState<string>(branch || '');

  useEffect(() => {
    setModalYear(year || '');
    setModalBranch(branch || '');
  }, [year, branch]);

  const [summary, setSummary] = useState<SummaryState | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  const [isOpen, setIsOpen] = useState(false);
  const [activeKpi, setActiveKpi] = useState<KpiKey>('totalStudents');
  const [step, setStep] = useState<ModalStep>('departments');
  const [previousStep, setPreviousStep] = useState<ModalStep>('students');

  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [, setDepartmentDetails] = useState<DepartmentDetailsState>({ department: null, charts: { cgpaDistribution: [], attendanceDistribution: [], semesterWiseAttendance: [] }, attentionStudents: [] });
  const [semWiseAtt, setSemWiseAtt] = useState<Array<{ name: string; semester: number; avgAttendance: number }>>([]);
  const [drilldownRanges, setDrilldownRanges] = useState<any[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [studentProfile, setStudentProfile] = useState<StudentProfileState | null>(null);

  const [selectedDepartment, setSelectedDepartment] = useState<DepartmentRow | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentRow | null>(null);

  const [studentSearch, setStudentSearch] = useState('');
  const [selectedRange, setSelectedRange] = useState('');
  const [placementStatus, setPlacementStatus] = useState('ALL');
  const [backlogsOnly, setBacklogsOnly] = useState(false);
  const [sortBy, setSortBy] = useState('rollNumber');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalStudents, setTotalStudents] = useState(0);
  const [studentLoading, setStudentLoading] = useState(false);
  const [departmentLoading, setDepartmentLoading] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [docPreview, setDocPreview] = useState<{ url: string; title: string } | null>(null);

  const fetchSummary = async () => {
    try {
      setSummaryLoading(true);
      triggerFilterLoading();
      setSummaryError('');
      const params = buildBaseParams(filters);
      const res = await apiFetch(`/analytics/institution/kpi-summary?${params.toString()}`);
      setSummary(res.summary || null);
    } catch (error: any) {
      setSummaryError(error.message || 'Failed to load KPI summary.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const fetchDepartments = async (kpi: KpiKey, yVal = modalYear, bVal = modalBranch) => {
    try {
      setDepartmentLoading(true);
      const params = buildBaseParams(filters, yVal, bVal);
      params.set('metric', kpi);
      const res = await apiFetch(`/analytics/institution/kpi-departments?${params.toString()}`);
      setDepartments(res.departments || []);
    } finally {
      setDepartmentLoading(false);
    }
  };

  const fetchDepartmentDetails = async (departmentName: string, yVal = modalYear, bVal = modalBranch) => {
    try {
      setDepartmentLoading(true);
      const params = buildBaseParams(filters, yVal, bVal);
      params.set('department', departmentName);
      const res = await apiFetch(`/analytics/institution/kpi-department-details?${params.toString()}`);
      setDepartmentDetails({
        department: res.department || null,
        charts: res.charts || { cgpaDistribution: [], attendanceDistribution: [], semesterWiseAttendance: [] },
        attentionStudents: res.attentionStudents || [],
      });
      setSemWiseAtt(res.charts?.semesterWiseAttendance || []);

      const metricMap: Record<KpiKey, string> = {
        totalStudents: 'year',
        avgCgpa: 'cgpa',
        avgAttendance: 'attendance',
        avgProfileScore: 'scores',
        studentsWithBacklogs: 'backlogs',
        iGradeStudents: 'backlogs',
        rGradeStudents: 'backlogs',
      };

      let drillMetric = metricMap[activeKpi] || 'attendance';
      let drillUrl = `/analytics/institution/drilldown?metric=${drillMetric}&department=${encodeURIComponent(departmentName)}`;
      if (yVal) drillUrl += `&year=${yVal}`;
      const ddRes = await apiFetch(drillUrl);
      setDrilldownRanges(ddRes.data || []);
    } catch (err) {
      console.error(err);
      setDrilldownRanges([]);
    } finally {
      setDepartmentLoading(false);
    }
  };

  const fetchStudents = async (overridePage = page, overrideExport = false, overrideRange = selectedRange, overrideTrajectory = 'ALL') => {
    try {
      setStudentLoading(true);
      const params = buildBaseParams(filters, modalYear, modalBranch);
      params.set('metric', activeKpi);
      if (selectedDepartment?.department) params.set('department', selectedDepartment.department);
      if (overrideRange) params.set('range', overrideRange);
      if (overrideTrajectory && overrideTrajectory !== 'ALL') params.set('trajectory', overrideTrajectory);
      params.set('search', studentSearch);
      params.set('placementStatus', placementStatus);
      params.set('backlogsOnly', String(backlogsOnly));
      params.set('sortBy', kpiApiToSortField[sortBy] || sortBy);
      params.set('sortOrder', sortOrder);
      params.set('page', String(overridePage));
      params.set('limit', String(pageSize));
      if (overrideExport) params.set('export', 'true');
      const res = await apiFetch(`/analytics/institution/kpi-students?${params.toString()}`);
      setStudents(res.students || []);
      setTotalStudents(res.totalCount || 0);
      setPageSize(res.pageSize || pageSize);
      setPage(res.page || overridePage);
    } finally {
      setStudentLoading(false);
    }
  };

  const fetchStudentProfile = async (studentId: string) => {
    try {
      setProfileLoading(true);
      const res = await apiFetch(`/analytics/institution/kpi-student-profile?studentId=${encodeURIComponent(studentId)}`);
      setStudentProfile(res);
    } finally {
      setProfileLoading(false);
    }
  };

  const openKpi = async (kpi: KpiKey) => {
    setActiveKpi(kpi);
    setSelectedDepartment(null);
    setSelectedStudent(null);
    setStudentProfile(null);
    setStudentSearch('');
    setSelectedRange('');
    setPlacementStatus('ALL');
    setBacklogsOnly(!!metricDefaultSort[kpi].backlogsOnly);
    setSortBy(metricDefaultSort[kpi].sortBy);
    setSortOrder(metricDefaultSort[kpi].sortOrder);
    setPage(1);
    setIsOpen(true);
    if (kpi === 'avgProfileScore' || kpi === 'iGradeStudents' || kpi === 'rGradeStudents') {
      setStep('students');
      await fetchStudents(1);
    } else {
      setStep('departments');
      await fetchDepartments(kpi, modalYear, modalBranch);
    }
  };

  const openDepartmentDetails = async (department: DepartmentRow) => {
    setSelectedDepartment(department);
    setStep('departmentDetails');
    setSelectedStudent(null);
    setStudentProfile(null);
    await fetchDepartmentDetails(department.department, modalYear, modalBranch);
  };


  const openStudentsForRange = async (rangeName: string) => {
    setStep('students');
    setSelectedStudent(null);
    setStudentProfile(null);
    setSelectedRange(rangeName);
    setStudentSearch('');
    await fetchStudents(1, false, rangeName);
  };

  const openProfile = async (student: StudentRow) => {
    setPreviousStep(step);
    setSelectedStudent(student);
    setStep('profile');
    await fetchStudentProfile(student.studentId);
  };

  const resolveFileUrl = (url?: string): string => {
    if (!url) return '';
    const str = String(url).trim();
    if (str.startsWith('http://') || str.startsWith('https://')) return str;
    const cleanPath = str.startsWith('/') ? str : `/${str}`;
    const apiPrefix = (import.meta as any).env?.VITE_API_URL ? String((import.meta as any).env.VITE_API_URL).replace(/\/mad$/, '').replace(/\/api$/, '') : '';
    if (apiPrefix && !cleanPath.startsWith(apiPrefix)) {
      return `${apiPrefix}${cleanPath}`;
    }
    return cleanPath;
  };

  const handleGoBack = () => {
    if (step === 'profile') {
      setStep(previousStep || 'students');
    } else if (step === 'students') {
      setStep(selectedDepartment ? 'departmentDetails' : 'departments');
    } else if (step === 'departmentDetails') {
      setStep('departments');
    }
  };

  const closeModal = () => {
    setIsOpen(false);
    setStep('departments');
    setSelectedDepartment(null);
    setSelectedStudent(null);
    setStudentProfile(null);
    setSelectedRange('');
  };

  const exportStudents = async (format: 'xlsx' | 'csv' | 'pdf') => {
    try {
      const params = buildBaseParams(filters, modalYear, modalBranch);
      params.set('metric', activeKpi);
      if (selectedDepartment?.department) params.set('department', selectedDepartment.department);
      if (selectedRange) params.set('range', selectedRange);
      if (studentSearch) params.set('search', studentSearch);
      if (placementStatus && placementStatus !== 'ALL') params.set('placementStatus', placementStatus);
      params.set('backlogsOnly', String(backlogsOnly));
      params.set('sortBy', kpiApiToSortField[sortBy] || sortBy);
      params.set('sortOrder', sortOrder);
      params.set('export', 'true');
      const res = await apiFetch(`/analytics/institution/kpi-students?${params.toString()}`);
      const rows = (res.students || []).map((student: StudentRow) => {
        const iCount = student.iGradeCount ?? (student.backlogSubjects?.filter((s: any) => String(s.grade || '').toUpperCase().includes('I')).length || 0);
        const subsList = (student.backlogSubjects || []).map((s: any) => `[${s.grade || 'F'}] ${s.code}: ${s.name}`).join('; ');

        const rowData: any = {
          'Roll Number': student.rollNumber,
          'Student Name': student.name,
          'Academic Year': student.year,
          'Semester': student.semester,
          'Branch': student.department,
          'Section': student.section,
          'Gender': student.gender,
        };

        if (activeKpi === 'studentsWithBacklogs' || activeKpi === 'iGradeStudents' || activeKpi === 'rGradeStudents') {
          rowData['I Grade Count'] = iCount;
          rowData['Active Backlogs'] = student.activeBacklogs;
          rowData['Backlog Subjects'] = subsList || 'None';
        } else {
          if (activeKpi !== 'avgAttendance') rowData['CGPA'] = formatDecimal(student.cgpa, 2);
          if (activeKpi !== 'avgCgpa') rowData['Attendance %'] = `${formatDecimal(student.attendancePct, 1)}%`;
          if (activeKpi !== 'avgCgpa' && activeKpi !== 'avgAttendance') {
            rowData['Profile Score'] = formatDecimal(student.profileScore, 2);
            rowData['Active Backlogs'] = student.activeBacklogs;
            rowData['Placement Status'] = student.isPlaced ? `Yes (${student.placedCompany || 'Placed'})` : 'No';
          }
        }

        return rowData;
      });

      if (!rows.length) {
        alert('No student records found matching the active filters.');
        return;
      }

      const rangeSuffix = selectedRange ? `_${selectedRange.replace(/[^a-zA-Z0-9]/g, '_')}` : '';
      const exportTitle = (KPI_META[activeKpi]?.title || activeKpi).replace(/[^a-zA-Z0-9_]/g, '_');

      if (format === 'csv') {
        const csv = buildCsv(rows);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `${exportTitle}_students${rangeSuffix}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        return;
      }

      if (format === 'pdf') {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
          alert('Pop-up was blocked. Please allow pop-ups for this site to export PDF reports.');
          return;
        }

        const columns = Object.keys(rows[0] || {});
        const htmlContent = `
          <!DOCTYPE html>
          <html lang="en">
          <head>
            <meta charset="UTF-8">
            <title>${exportTitle}_Students_Report</title>
            <style>
              @page { size: A4 landscape; margin: 12mm 10mm; }
              * { box-sizing: border-box; }
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 20px; color: #0f172a; background: #f8fafc; }
              .action-bar { position: sticky; top: 0; z-index: 100; display: flex; align-items: center; justify-content: space-between; background: #0f172a; color: #fff; padding: 12px 20px; border-radius: 10px; margin-bottom: 20px; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.2); }
              .action-info { font-size: 13px; font-weight: 700; }
              .action-info span { display: block; font-size: 11px; color: #94a3b8; font-weight: 500; }
              .btn { border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; font-size: 12px; cursor: pointer; transition: all 0.2s; }
              .btn-primary { background: #0d9488; color: #fff; }
              .btn-secondary { background: #334155; color: #e2e8f0; margin-left: 8px; }
              .sheet { background: #fff; padding: 20px; border-radius: 10px; border: 1px solid #e2e8f0; }
              .header { text-align: center; border-bottom: 2px solid #0d9488; padding-bottom: 10px; margin-bottom: 14px; }
              .header h1 { margin: 0; font-size: 18px; color: #0f172a; text-transform: uppercase; }
              .header p { margin: 4px 0 0; font-size: 11px; color: #64748b; font-weight: 600; }
              .meta-bar { display: flex; justify-content: space-between; font-size: 11px; color: #334155; background: #f1f5f9; padding: 8px 12px; border-radius: 6px; margin-bottom: 14px; }
              table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
              thead { display: table-header-group; }
              tr { page-break-inside: avoid; }
              th { background: #0d9488 !important; color: #ffffff !important; text-align: left; padding: 7px 8px; font-weight: 700; font-size: 9.5px; text-transform: uppercase; border: 1px solid #0f766e; }
              td { padding: 7px 8px; border: 1px solid #e2e8f0; vertical-align: middle; }
              tr:nth-child(even) td { background-color: #f8fafc; }
              .footer { margin-top: 16px; text-align: center; font-size: 9.5px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 6px; }
              @media print {
                body { margin: 0; padding: 0; background: #fff; }
                .sheet { border: none; padding: 0; }
                .no-print { display: none !important; }
              }
            </style>
          </head>
          <body>
            <div class="action-bar no-print">
              <div class="action-info">
                <strong>📄 ${exportTitle.replace(/_/g, ' ')} Report</strong>
                <span>${rows.length} student records found &bull; Click "Save as PDF / Print" to save as PDF</span>
              </div>
              <div>
                <button onclick="window.print()" class="btn btn-primary">🖨️ Save as PDF / Print</button>
                <button onclick="window.close()" class="btn btn-secondary">✕ Close</button>
              </div>
            </div>
            <div class="sheet">
              <div class="header">
                <h1>VFSTR AEPS &bull; ${exportTitle.replace(/_/g, ' ')}</h1>
                <p>Filtered Student Performance Registry Report</p>
              </div>
              <div class="meta-bar">
                <span>Report Date: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</span>
                <span>Total Students: ${rows.length}</span>
              </div>
              <table>
                <thead>
                  <tr>
                    <th style="width: 3%;">#</th>
                    ${columns.map(c => `<th>${c}</th>`).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${rows.map((r: any, idx: number) => `
                    <tr>
                      <td>${idx + 1}</td>
                      ${columns.map(c => `<td><strong>${r[c] !== undefined && r[c] !== null ? r[c] : '-'}</strong></td>`).join('')}
                    </tr>
                  `).join('')}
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
                  try { window.print(); } catch(e) {}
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
          } catch (e) {}
        }, 600);
        return;
      }

      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Filtered Students');
      worksheet['!cols'] = Object.keys(rows[0] || {}).map(() => ({ wch: 18 }));
      XLSX.writeFile(workbook, `${exportTitle}_students${rangeSuffix}.xlsx`);
    } catch (err: any) {
      console.error('Export error:', err);
      alert(`Export error: ${err.message || 'Failed to generate export file'}`);
    }
  };

  useEffect(() => {
    void fetchSummary();
  }, [filters]);

  useEffect(() => {
    if (isOpen) {
      if (step === 'departments') {
        void fetchDepartments(activeKpi, modalYear, modalBranch);
      } else if (step === 'departmentDetails' && selectedDepartment) {
        void fetchDepartmentDetails(selectedDepartment.department, modalYear, modalBranch);
      } else if (step === 'students') {
        void fetchStudents(1);
      }
    }
  }, [modalYear, modalBranch]);

  useEffect(() => {
    if (isOpen && step === 'students') {
      void fetchStudents(1);
    }
  }, [studentSearch, placementStatus, backlogsOnly, sortBy, sortOrder, pageSize, selectedRange]);

  // Separate effect for page changes to avoid resetting to page 1 on page change
  useEffect(() => {
    if (isOpen && step === 'students') {
      void fetchStudents(page);
    }
  }, [page]);


  const breadcrumbItems = useMemo(() => {
    const items = [{ label: 'Dashboard Summary', onClick: () => setStep('departments'), active: step === 'departments' }];
    if (selectedDepartment && (step === 'departmentDetails' || step === 'students' || step === 'profile')) {
      items.push({ label: selectedDepartment.department, onClick: () => setStep('departmentDetails'), active: step === 'departmentDetails' });
    }
    if (step === 'students' || (step === 'profile' && selectedStudent)) {
      items.push({ label: 'Student List', onClick: () => setStep('students'), active: step === 'students' });
    }
    if (selectedStudent && step === 'profile') {
      items.push({ label: selectedStudent.name, onClick: () => {}, active: true });
    }
    return items;
  }, [step, selectedDepartment, selectedStudent]);

  return (
    <div className="space-y-4">
      {summaryError && <div className="rounded-xl border border-rose-900/50 bg-rose-950/20 px-4 py-3 text-xs font-semibold text-rose-400">{summaryError}</div>}

      {/* 01 Institution Vitals Block */}
      <div className="flex items-center gap-2 mt-2">
        <span className="text-amber-500 font-serif text-sm font-bold tracking-wider">01</span>
        <h2 className="text-sm font-serif font-bold text-slate-800 uppercase tracking-wider">Institution Vitals</h2>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          {/* Column 1: Total Students */}
          <button
            type="button"
            onClick={() => void openKpi('totalStudents')}
            className={`p-5 flex flex-col justify-between items-start text-left w-full hover:bg-slate-50 transition-all group ${
              isOpen && activeKpi === 'totalStudents' ? 'bg-amber-50/50 ring-2 ring-amber-500/50' : ''
            }`}
          >
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Total Students</span>
              <div className="text-3xl font-serif font-bold text-slate-900 mt-2 leading-none">
                {summaryLoading ? '—' : (summary?.totalStudents || 0).toLocaleString()}
              </div>
              {summary && summary.certifiedStudentsCount !== undefined && (
                <div className="mt-3.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                  <span>{summary.certifiedStudentsCount.toLocaleString()} / {summary.totalStudents.toLocaleString()} uploaded</span>
                </div>
              )}
            </div>
          </button>

          {/* Column 2: Avg CGPA */}
          <button
            type="button"
            onClick={() => void openKpi('avgCgpa')}
            className={`p-5 flex flex-col justify-between items-start text-left w-full hover:bg-slate-50 transition-all group ${
              isOpen && activeKpi === 'avgCgpa' ? 'bg-amber-50/50 ring-2 ring-amber-500/50' : ''
            }`}
          >
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Average CGPA</span>
              <div className="text-3xl font-serif font-bold text-slate-900 mt-2 leading-none">
                {summaryLoading ? '—' : (summary?.avgCgpa || 0).toFixed(2)}
              </div>
              <span className="text-[10px] text-slate-500 block mt-3">Scale of 10.0</span>
            </div>
          </button>

          {/* Column 3: Avg Attendance */}
          <button
            type="button"
            onClick={() => void openKpi('avgAttendance')}
            className={`p-5 flex flex-col justify-between items-start text-left w-full hover:bg-slate-50 transition-all group ${
              isOpen && activeKpi === 'avgAttendance' ? 'bg-amber-50/50 ring-2 ring-amber-500/50' : ''
            }`}
          >
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Average Attendance</span>
              <div className="text-3xl font-serif font-bold text-slate-900 mt-2 leading-none">
                {summaryLoading ? '—' : `${(summary?.avgAttendance || 0).toFixed(1)}%`}
              </div>
              <span className="text-[10px] text-slate-500 block mt-3">Target threshold: &gt;75%</span>
            </div>
          </button>
        </div>
      </div>

      {/* 02 Risk & Standing Block */}
      <div className="flex items-center gap-2 pt-4">
        <span className="text-amber-500 font-serif text-sm font-bold tracking-wider">02</span>
        <h2 className="text-sm font-serif font-bold text-slate-800 uppercase tracking-wider">Risk & Standing</h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* KPI 4: Avg Profile Score */}
        <button
          type="button"
          onClick={() => void openKpi('avgProfileScore')}
          className={`group w-full text-left rounded-xl bg-white border border-slate-200 border-l-4 border-l-red-500 p-5 hover:bg-slate-50 shadow-sm transition-all ${(summary?.avgProfileScore ?? 0) < 40 ? 'animate-border-blink-red' : (summary?.avgProfileScore ?? 0) < 70 ? 'animate-border-blink-orange' : 'animate-border-blink-green'} ${
            isOpen && activeKpi === 'avgProfileScore' ? 'ring-2 ring-red-500/50 bg-red-50/30' : ''
          }`}
        >
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Average Profile Score</span>
          <div className="text-3xl font-serif font-bold text-red-600 mt-2 leading-none">
            {summaryLoading ? '—' : (summary?.avgProfileScore || 0).toFixed(2)}
          </div>
          <span className="text-[10px] text-slate-500 block mt-3">Employability baseline</span>
        </button>

        {/* KPI 5: Students with Backlogs */}
        <button
          type="button"
          onClick={() => void openKpi('studentsWithBacklogs')}
          className={`group w-full text-left rounded-xl bg-white border border-slate-200 border-l-4 border-l-red-500 p-5 hover:bg-slate-50 shadow-sm transition-all ${(summary?.studentsWithBacklogs ?? 0) > 0 ? 'animate-border-blink-red' : ''} ${
            isOpen && activeKpi === 'studentsWithBacklogs' ? 'ring-2 ring-red-500/50 bg-red-50/30' : ''
          }`}
        >
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Students with Backlogs</span>
          <div className="text-3xl font-serif font-bold text-red-600 mt-2 leading-none">
            {summaryLoading ? '—' : (summary?.studentsWithBacklogs || 0).toLocaleString()}
          </div>
          <span className="text-[10px] text-slate-500 block mt-3">Active failed papers</span>
        </button>
      </div>

      {summaryLoading && <div className="text-[10px] text-slate-400 font-medium">Loading live KPI values...</div>}

      {isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 md:p-6">
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.985 }}
            className="w-full max-w-7xl h-[92vh] bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col text-slate-800"
          >
            <div className="bg-slate-50 border-b border-slate-200 px-5 md:px-6 py-4 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                    {breadcrumbItems.map((item, index) => (
                      <React.Fragment key={item.label}>
                        <button
                          onClick={item.onClick}
                          className={`transition-colors ${item.active ? 'text-slate-900 font-black' : 'hover:text-amber-600'}`}
                        >
                          {item.label}
                        </button>
                        {index < breadcrumbItems.length - 1 && <span className="text-slate-400">/</span>}
                      </React.Fragment>
                    ))}
                  </div>
                  <h3 className="mt-2 text-base md:text-lg font-black text-slate-900 uppercase tracking-wider font-serif">
                    {KPI_META[activeKpi].title} Workflow
                  </h3>
                  <p className="text-[10px] text-slate-500">Click through each step without leaving the current dashboard.</p>
                </div>
                <div className="flex items-center gap-2">
                  {step !== 'departments' && (
                    <button
                      onClick={handleGoBack}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs rounded-xl transition-all border border-slate-200 shadow-sm cursor-pointer"
                      title="Go back to previous step"
                    >
                      <ArrowLeft className="h-4 w-4 text-slate-500" />
                      <span>Back</span>
                    </button>
                  )}
                  <button onClick={closeModal} className="h-9 w-9 rounded-full border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-all flex items-center justify-center">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 bg-white p-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 shadow-xs">
                <div className="flex items-center gap-2">
                  <label className="text-[10px] font-black uppercase text-amber-600">Year:</label>
                  <select
                    value={modalYear}
                    onChange={(e) => setModalYear(e.target.value)}
                    className="px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 cursor-pointer focus:outline-none focus:border-amber-500"
                  >
                    <option value="">All Years</option>
                    <option value="1">1st Year</option>
                    <option value="2">2nd Year</option>
                    <option value="3">3rd Year</option>
                    <option value="4">4th Year</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[10px] font-black uppercase text-amber-600">Branch:</label>
                  <select
                    value={modalBranch}
                    onChange={(e) => setModalBranch(e.target.value)}
                    className="px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 cursor-pointer focus:outline-none focus:border-amber-500"
                  >
                    <option value="">All Branches</option>
                    <option value="CSE">CSE</option>
                    <option value="ECE">ECE</option>
                    <option value="EEE">EEE</option>
                    <option value="ME">ME</option>
                    <option value="CE">CE</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-hidden">
              {step === 'departments' && (
                <div className="h-full overflow-y-auto p-5 md:p-6 space-y-5 bg-slate-50">
                  {departmentLoading ? (
                    <div className="flex h-full items-center justify-center py-24 text-xs text-slate-500">
                      Loading department summaries...
                    </div>
                  ) : departments.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                      No department data found for the selected filters.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {departments.map((department) => (
                        <button
                          key={department.department}
                          onClick={() => void openDepartmentDetails(department)}
                          className="text-left rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-md hover:border-slate-300 transition-all p-5 flex flex-col justify-between gap-4 group"
                        >
                          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                            <div>
                              <div className="text-base font-black text-slate-900 group-hover:text-amber-600 transition-colors">{department.department}</div>
                              <div className="mt-0.5 text-[10px] text-slate-500 font-semibold">Click to open detailed drill-down graph</div>
                            </div>
                            <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-black text-amber-700 border border-amber-200">{department.totalStudents} Students</span>
                          </div>
                          {/* Visual Department Bar Chart Graph */}
                          <div className="h-44 w-full bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col justify-between">
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                              <span>{KPI_META[activeKpi].title} Graph</span>
                              <span className="text-amber-600 font-black">
                                {activeKpi === 'totalStudents'
                                  ? `Total ${department.totalStudents}`
                                  : activeKpi === 'avgAttendance'
                                  ? `Avg ${formatDecimal(department.avgAttendance, 1)}%`
                                  : activeKpi === 'avgCgpa'
                                  ? `Avg ${formatDecimal(department.avgCgpa, 2)}`
                                  : activeKpi === 'avgProfileScore'
                                  ? `Avg ${formatDecimal(department.avgProfileScore, 2)}`
                                  : `Backlogs: ${department.studentsWithBacklogs}`}
                              </span>
                            </div>
                            <div className="h-32 w-full">
                              <ResponsiveContainer width="100%" height="100%">
                                {activeKpi === 'totalStudents' ? (
                                  <ComposedChart data={department.distribution || []} margin={{ top: 8, right: 5, left: -25, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                    <XAxis dataKey="label" stroke="#64748b" fontSize={9} />
                                    <YAxis stroke="#64748b" fontSize={9} />
                                    <Tooltip
                                      content={({ active, payload }) => {
                                        if (active && payload && payload.length) {
                                          const d = payload[0].payload;
                                          const totalVal = d.total ?? d.count ?? 0;
                                          const filledVal = d.uploaded ?? 0;
                                          const pct = calcExactPct(filledVal, totalVal);
                                          return (
                                            <div className="bg-white border border-slate-200 text-slate-900 px-3 py-2 rounded-xl text-xs shadow-xl space-y-1">
                                              <div className="font-extrabold text-slate-900">{d.label}</div>
                                              <div className="text-[11px] text-emerald-600 font-extrabold flex items-center gap-1.5">
                                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                                                Total: {totalVal}
                                              </div>
                                              <div className="text-[11px] text-indigo-600 font-extrabold flex items-center gap-1.5">
                                                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block" />
                                                Filled: {filledVal} ({pct}%)
                                              </div>
                                            </div>
                                          );
                                        }
                                        return null;
                                      }}
                                    />
                                    <Bar dataKey="count" name="Total Students" radius={[4, 4, 0, 0]}>
                                      {(department.distribution || []).map((_: any, idx: number) => {
                                        const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                                        return <Cell key={`cell-${idx}`} fill={hexColors[idx % hexColors.length]} />;
                                      })}
                                    </Bar>
                                    <Line
                                      type="monotone"
                                      dataKey="uploaded"
                                      name="Filled Profiles"
                                      stroke="#6366f1"
                                      strokeWidth={2.5}
                                      dot={{ r: 3.5, fill: '#6366f1', stroke: '#ffffff', strokeWidth: 1.5 }}
                                      activeDot={{ r: 5.5 }}
                                    />
                                  </ComposedChart>
                                ) : (
                                  <BarChart data={department.distribution || []} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                    <XAxis dataKey="label" stroke="#64748b" fontSize={9} />
                                    <YAxis stroke="#64748b" fontSize={9} />
                                    <Tooltip
                                      content={({ active, payload }) => {
                                        if (active && payload && payload.length) {
                                          const d = payload[0].payload;
                                          return (
                                            <div className="bg-white border border-slate-200 text-slate-900 px-3 py-2 rounded-xl text-xs shadow-xl space-y-1">
                                              <div className="font-extrabold text-slate-900">{d.label}</div>
                                              <div className="text-[11px] text-blue-600 font-bold">
                                                Count: {d.count}
                                              </div>
                                            </div>
                                          );
                                        }
                                        return null;
                                      }}
                                    />
                                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                                      {(department.distribution || []).map((_: any, idx: number) => {
                                        const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                                        return <Cell key={`cell-${idx}`} fill={hexColors[idx % hexColors.length]} />;
                                      })}
                                    </Bar>
                                  </BarChart>
                                )}
                              </ResponsiveContainer>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-xs font-bold text-amber-600 pt-2 border-t border-slate-100">
                            <span>Open Detailed Analysis Graph</span>
                            <ChevronRight className="h-4.5 w-4.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {step === 'departmentDetails' && (
                <div className="h-full overflow-y-auto p-5 md:p-6 space-y-6">
                  {departmentLoading ? (
                    <div className="flex h-full items-center justify-center py-24 text-xs text-slate-500">Loading department drill-down...</div>
                  ) : (
                    <>
                      {/* Image 4 Header Bar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-primary/10 text-primary rounded-xl">
                            <Target className="h-5 w-5" />
                          </div>
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Drill-Down View</span>
                            <h3 className="text-base font-black text-slate-900 uppercase tracking-wider">
                              {KPI_META[activeKpi].title} DRILL-DOWN ANALYSIS
                            </h3>
                            <p className="text-xs text-slate-500 font-semibold">{selectedDepartment?.department || 'Department'}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setStep('departments')}
                          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all self-start sm:self-auto"
                        >
                          Exit Drill-Down
                        </button>
                      </div>

                      {/* Image 4 Graphic Distribution Layout */}
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Left Column: Ranges & Categories */}
                        <div className="lg:col-span-1 space-y-3">
                          <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest border-b border-slate-200 pb-2 mb-1">
                            RANGES & CATEGORIES
                          </h3>
                          <div className="space-y-3">
                            {drilldownRanges.length === 0 ? (
                              <div className="p-6 text-center text-xs text-slate-400 italic bg-white rounded-xl border">No category breakdown data available.</div>
                            ) : (
                              drilldownRanges.map((item: any, idx: number) => {
                                const colors = [
                                  { bg: 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-450', text: 'text-emerald-800', progress: 'bg-[#10b981]' },
                                  { bg: 'bg-teal-50/70 border-teal-200 hover:border-teal-450', text: 'text-teal-800', progress: 'bg-[#0d9488]' },
                                  { bg: 'bg-blue-50/70 border-blue-200 hover:border-blue-450', text: 'text-blue-800', progress: 'bg-[#3b82f6]' },
                                  { bg: 'bg-amber-50/70 border-amber-200 hover:border-amber-450', text: 'text-amber-800', progress: 'bg-[#f59e0b]' },
                                  { bg: 'bg-rose-50/70 border-rose-200 hover:border-rose-450', text: 'text-rose-800', progress: 'bg-[#ef4444]' }
                                ];
                                const design = colors[idx % colors.length];
                                return (
                                  <div
                                    key={idx}
                                    onClick={() => void openStudentsForRange(item.name || item.value)}
                                    className={`p-4 rounded-xl border cursor-pointer hover:shadow-md transition-all duration-200 flex flex-col justify-between space-y-2.5 ${design.bg}`}
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className={`text-xs font-black uppercase tracking-wider ${design.text}`}>{item.name || item.value}</span>
                                      <div className="text-right">
                                        <span className={`text-xs font-black ${design.text}`}>{item.count} Students</span>
                                        {activeKpi === 'totalStudents' && item.uploaded !== undefined && (
                                          <span className="text-[10px] font-extrabold text-indigo-600 block">
                                            Filled: {item.uploaded} ({calcExactPct(item.uploaded, item.count)}%)
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="space-y-1">
                                      <div className="w-full bg-slate-200/60 h-2 rounded-full overflow-hidden">
                                        <div className={`h-full rounded-full ${design.progress}`} style={{ width: `${item.pct}%` }} />
                                      </div>
                                      <span className="text-[9.5px] text-slate-500 font-bold block text-right">{item.pct}% of total filtered students</span>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>

                        {/* Right Column: Doughnut Share & Bar Distribution */}
                        <div className="lg:col-span-2 space-y-4 bg-white p-5 border border-slate-200 shadow-sm rounded-2xl">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Doughnut Chart */}
                            <div className="h-64 flex flex-col justify-between">
                              <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                                DOUGHNUT SHARE
                              </h3>
                              <div className="h-52 w-full mt-2 relative flex items-center justify-center">
                                <ResponsiveContainer width="100%" height="100%">
                                  <PieChart>
                                    <Pie
                                      data={drilldownRanges}
                                      cx="50%"
                                      cy="50%"
                                      innerRadius={55}
                                      outerRadius={75}
                                      paddingAngle={3}
                                      dataKey="count"
                                    >
                                      {drilldownRanges.map((_: any, index: number) => {
                                        const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                                        return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                                      })}
                                    </Pie>
                                    <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                                  </PieChart>
                                </ResponsiveContainer>
                                <div className="absolute text-center flex flex-col items-center justify-center">
                                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">TOTAL</span>
                                  <span className="text-xl font-black text-slate-800 leading-none mt-0.5">
                                    {drilldownRanges.reduce((acc: number, curr: any) => acc + (curr.count || 0), 0)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Bar Chart */}
                            <div className="h-64 flex flex-col justify-between">
                              <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                                  {activeKpi === 'totalStudents' ? 'TOTAL & FILLED DISTRIBUTION' : 'BAR DISTRIBUTION'}
                                </h3>
                                {activeKpi === 'totalStudents' && (
                                  <div className="flex items-center gap-2.5 text-[9.5px] font-extrabold">
                                    <span className="flex items-center gap-1 text-slate-700">
                                      <span className="w-2 h-2 rounded-xs bg-emerald-500 inline-block" /> Total
                                    </span>
                                    <span className="flex items-center gap-1 text-indigo-600">
                                      <span className="w-2 h-0.5 bg-indigo-600 inline-block" /> Line: Filled
                                    </span>
                                  </div>
                                )}
                              </div>
                              <div className="h-52 w-full mt-2">
                                <ResponsiveContainer width="100%" height="100%">
                                  {activeKpi === 'totalStudents' ? (
                                    <ComposedChart data={drilldownRanges} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                      <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                                      <YAxis stroke="#64748b" fontSize={9} />
                                      <Tooltip
                                        content={({ active, payload }) => {
                                          if (active && payload && payload.length) {
                                            const d = payload[0].payload;
                                            const totalVal = d.count ?? 0;
                                            const filledVal = d.uploaded ?? 0;
                                            const pct = calcExactPct(filledVal, totalVal);
                                            return (
                                              <div className="bg-slate-900 border border-slate-700 text-white px-3 py-2 rounded-xl text-xs shadow-xl space-y-1">
                                                <div className="font-extrabold text-slate-200">{d.name}</div>
                                                <div className="text-[11px] text-emerald-400 font-extrabold flex items-center gap-1.5">
                                                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                                                  Total Students: {totalVal}
                                                </div>
                                                <div className="text-[11px] text-indigo-300 font-extrabold flex items-center gap-1.5">
                                                  <span className="w-2 h-2 rounded-full bg-indigo-400 inline-block" />
                                                  Filled Profiles: {filledVal} ({pct}%)
                                                </div>
                                              </div>
                                            );
                                          }
                                          return null;
                                        }}
                                      />
                                      <Bar dataKey="count" name="Total Students" radius={[4, 4, 0, 0]}>
                                        {drilldownRanges.map((_: any, index: number) => {
                                          const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                                          return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                                        })}
                                      </Bar>
                                      <Line
                                        type="monotone"
                                        dataKey="uploaded"
                                        name="Filled Profiles"
                                        stroke="#6366f1"
                                        strokeWidth={3}
                                        dot={{ r: 4, fill: '#6366f1', stroke: '#ffffff', strokeWidth: 2 }}
                                        activeDot={{ r: 6 }}
                                      />
                                    </ComposedChart>
                                  ) : (
                                    <BarChart data={drilldownRanges} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                                      <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                                      <YAxis stroke="#64748b" fontSize={9} />
                                      <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                                        {drilldownRanges.map((_: any, index: number) => {
                                          const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                                          return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                                        })}
                                      </Bar>
                                    </BarChart>
                                  )}
                                </ResponsiveContainer>
                              </div>
                            </div>
                          </div>

                          {/* Semester-wise Attendance Line Chart — shown only for avgAttendance */}
                          {activeKpi === 'avgAttendance' && semWiseAtt.length > 0 && (
                            <div className="mt-4 bg-blue-50/60 border border-blue-200 rounded-xl p-4">
                              <h3 className="text-[10px] font-bold text-blue-700 uppercase tracking-widest text-center mb-3">
                                SEMESTER-WISE AVG ATTENDANCE (All Years)
                              </h3>
                              <div className="h-52 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                  <BarChart data={semWiseAtt} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#bfdbfe" vertical={false} />
                                    <XAxis dataKey="name" stroke="#1e40af" fontSize={9} />
                                    <YAxis domain={[0, 100]} stroke="#1e40af" fontSize={9} tickFormatter={(v) => `${v}%`} />
                                    <Tooltip
                                      formatter={(v: any) => [`${v}%`, 'Avg Attendance']}
                                      contentStyle={{ fontSize: '10px', borderRadius: '8px', background: '#1e3a8a', color: '#fff', border: 'none' }}
                                    />
                                    <Bar dataKey="avgAttendance" name="Avg Attendance" radius={[4, 4, 0, 0]}>
                                      {semWiseAtt.map((_: any, idx: number) => {
                                        const semColors = ['#10b981','#0d9488','#3b82f6','#6366f1','#8b5cf6','#f59e0b','#ef4444','#ec4899'];
                                        return <Cell key={`sem-${idx}`} fill={semColors[idx % semColors.length]} />;
                                      })}
                                    </Bar>
                                  </BarChart>
                                </ResponsiveContainer>
                              </div>
                              <div className="flex flex-wrap justify-center gap-2 mt-2">
                                {semWiseAtt.map((s, idx) => {
                                  const semColors = ['#10b981','#0d9488','#3b82f6','#6366f1','#8b5cf6','#f59e0b','#ef4444','#ec4899'];
                                  return (
                                    <div key={idx} className="flex items-center gap-1.5 text-[10px] font-bold text-slate-700">
                                      <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: semColors[idx % semColors.length] }} />
                                      {s.name}: <span className={`font-black ${
                                        s.avgAttendance >= 85 ? 'text-emerald-700' : s.avgAttendance >= 75 ? 'text-blue-700' : 'text-rose-700'
                                      }`}>{s.avgAttendance}%</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {step === 'students' && (
                <div className="h-full overflow-y-auto p-5 md:p-6 space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-4">
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-black uppercase tracking-widest text-slate-400">
                          {activeKpi === 'avgProfileScore' ? 'Student Profile Scores & Itemized Performance Table' : 'Student List'}
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {activeKpi === 'avgProfileScore'
                            ? 'Showing exact score breakdowns (CGPA, Attendance, Skills, Backlogs, Certifications) for each student'
                            : (selectedDepartment?.department || 'All Departments')}
                        </div>
                        {selectedRange && (
                          <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 bg-primary/10 text-primary border border-primary/20 rounded-xl text-xs font-bold">
                            <span>Range Filter: {selectedRange}</span>
                            <button
                              onClick={() => {
                                setSelectedRange('');
                                void fetchStudents(1, false, '');
                              }}
                              className="hover:text-rose-600 transition-colors"
                              title="Clear range filter"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => void exportStudents('xlsx')} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 shadow-sm cursor-pointer transition-all">
                          <Download className="h-4 w-4" /> Export Excel
                        </button>
                        <button onClick={() => void exportStudents('csv')} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 shadow-sm cursor-pointer transition-all">
                          <FileText className="h-4 w-4" /> Export CSV
                        </button>
                        <button onClick={() => void exportStudents('pdf')} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 shadow-sm cursor-pointer transition-all">
                          <FileText className="h-4 w-4" /> Export PDF
                        </button>
                      </div>
                    </div>

                    {activeKpi === 'avgProfileScore' && (
                      <div className="bg-purple-50/80 border border-purple-200 rounded-xl p-3.5 space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-xs font-black uppercase tracking-wider text-purple-900 flex items-center gap-1.5">
                            <Target className="h-4 w-4 text-purple-600" /> Profile Score Range Filter
                          </span>
                          <span className="text-[10px] text-purple-700 font-bold">Filter students by score bracket or custom range</span>
                        </div>

                        {/* Dropdown & Preset Pills */}
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={selectedRange}
                            onChange={(e) => {
                              setSelectedRange(e.target.value);
                              setPage(1);
                              void fetchStudents(1, false, e.target.value);
                            }}
                            className="px-3 py-1.5 bg-white border border-purple-300 rounded-lg text-xs font-bold text-purple-900 focus:outline-none focus:border-purple-600"
                          >
                            <option value="">All Scores (0–100 pts)</option>
                            <option value="90-100">90–100 pts (Exceptional Tier)</option>
                            <option value="75-89">75–89 pts (High Performers)</option>
                            <option value="60-74">60–74 pts (Moderate Tier)</option>
                            <option value="50-59">50–59 pts (Needs Support)</option>
                            <option value="Below 50">Below 50 pts (Critical Attention)</option>
                          </select>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              { label: 'All', val: '' },
                              { label: '90-100 pts', val: '90-100' },
                              { label: '75-89 pts', val: '75-89' },
                              { label: '60-74 pts', val: '60-74' },
                              { label: '50-59 pts', val: '50-59' },
                              { label: '<50 pts', val: 'Below 50' },
                            ].map((pill) => (
                              <button
                                key={pill.label}
                                onClick={() => {
                                  setSelectedRange(pill.val);
                                  setPage(1);
                                  void fetchStudents(1, false, pill.val);
                                }}
                                className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                                  selectedRange === pill.val
                                    ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                                    : 'bg-white text-purple-900 border-purple-200 hover:bg-purple-100'
                                }`}
                              >
                                {pill.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Custom Range / Threshold Input */}
                        <div className="flex flex-col sm:flex-row items-center gap-2 pt-1 border-t border-purple-100">
                          <label className="text-[11px] font-bold text-slate-700 whitespace-nowrap">Custom Score Range / Threshold:</label>
                          <input
                            type="text"
                            value={selectedRange}
                            onChange={(e) => {
                              setSelectedRange(e.target.value);
                              setPage(1);
                              void fetchStudents(1, false, e.target.value);
                            }}
                            placeholder="Type e.g. 60-80, Below 50, <45..."
                            className="w-full sm:w-80 px-3 py-1.5 bg-white border border-purple-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                          />
                          {selectedRange && (
                            <button
                              onClick={() => {
                                setSelectedRange('');
                                setPage(1);
                                void fetchStudents(1, false, '');
                              }}
                              className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-all cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {activeKpi === 'avgAttendance' && (
                      <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                            <Target className="h-4 w-4 text-blue-600" /> Dynamic Attendance Filter
                          </span>
                          <span className="text-[10px] text-blue-700 font-bold">Preset range or custom below % (e.g. Below 65%)</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { label: 'All', val: '' },
                            { label: '95-100%', val: '95-100%' },
                            { label: '90-95%', val: '90-95%' },
                            { label: '85-90%', val: '85-90%' },
                            { label: '75-85%', val: '75-85%' },
                            { label: 'Below 75%', val: 'Below 75%' },
                            { label: 'Below 65%', val: 'Below 65%' },
                            { label: 'Below 50%', val: 'Below 50%' },
                          ].map((pill) => (
                            <button
                              key={pill.label}
                              onClick={() => {
                                setSelectedRange(pill.val);
                                setPage(1);
                                void fetchStudents(1, false, pill.val);
                              }}
                              className={`px-3 py-1 text-xs font-bold rounded-lg border transition-all ${
                                selectedRange === pill.val
                                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                  : 'bg-white text-blue-900 border-blue-200 hover:bg-blue-100'
                              }`}
                            >
                              {pill.label}
                            </button>
                          ))}
                        </div>
                        {/* Custom Threshold Input */}
                        <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                          <label className="text-[11px] font-bold text-slate-700 whitespace-nowrap">Custom Threshold / Range:</label>
                          <input
                            type="text"
                            value={selectedRange}
                            onChange={(e) => {
                              setSelectedRange(e.target.value);
                              setPage(1);
                              void fetchStudents(1, false, e.target.value);
                            }}
                            placeholder="Type e.g. Below 60%, <65, 80-90%..."
                            className="w-full sm:w-80 px-3 py-1.5 bg-white border border-blue-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                          />
                          {selectedRange && (
                            <button
                              onClick={() => {
                                setSelectedRange('');
                                setPage(1);
                                void fetchStudents(1, false, '');
                              }}
                              className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-all"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {(activeKpi === 'studentsWithBacklogs' || activeKpi === 'iGradeStudents' || activeKpi === 'rGradeStudents') && (
                      <div className="bg-rose-50/80 border border-rose-200 rounded-xl p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black uppercase tracking-wider text-rose-900 flex items-center gap-1.5">
                            <AlertTriangle className="h-4 w-4 text-rose-600" /> Backlog Range Filter
                          </span>
                          <span className="text-[10px] text-rose-700 font-bold">Filter students by exact active backlog count</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { label: 'All Backlog Students', val: '' },
                            { label: '3+ Backlogs', val: '3+ Backlogs' },
                            { label: '2 Backlogs', val: '2 Backlogs' },
                            { label: '1 Backlog', val: '1 Backlog' },
                          ].map((pill) => (
                            <button
                              key={pill.label}
                              onClick={() => {
                                setSelectedRange(pill.val);
                                setPage(1);
                                void fetchStudents(1, false, pill.val);
                              }}
                              className={`px-3 py-1 text-xs font-bold rounded-lg border transition-all ${
                                selectedRange === pill.val
                                  ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                                  : 'bg-white text-rose-900 border-rose-200 hover:bg-rose-100'
                              }`}
                            >
                              {pill.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div className="relative md:col-span-2">
                        <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                        <input
                          value={studentSearch}
                          onChange={(e) => { setStudentSearch(e.target.value); setPage(1); }}
                          placeholder="Search by roll number, name, or email"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs text-slate-800 focus:border-primary focus:outline-none"
                        />
                      </div>
                      <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={backlogsOnly}
                          onChange={(e) => { setBacklogsOnly(e.target.checked); setPage(1); }}
                          className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                        />
                        Backlogs Only
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 focus:border-primary focus:outline-none"
                        >
                          <option value="rollNumber">Roll Number</option>
                          <option value="name">Student Name</option>
                          <option value="cgpa">CGPA</option>
                          <option value="attendancePct">Attendance</option>
                          <option value="profileScore">Profile Score</option>
                          <option value="activeBacklogs">Backlogs</option>
                        </select>
                        <button
                          onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-white"
                        >
                          <ArrowUpDown className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[1000px] text-left text-xs">
                        <thead>
                          {activeKpi === 'avgProfileScore' ? (
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                              <th className="px-4 py-3 font-bold">Roll Number</th>
                              <th className="px-4 py-3 font-bold">Student Name & Total Score</th>
                              <th className="px-4 py-3 font-bold">Branch & Year</th>
                              <th className="px-4 py-3 font-bold">CGPA Score</th>
                              <th className="px-4 py-3 font-bold">Attendance Score</th>
                              <th className="px-4 py-3 font-bold">CRT & Prep Score</th>
                              <th className="px-4 py-3 font-bold">Coding & Tech Score</th>
                              <th className="px-4 py-3 font-bold">Certs & Projects Score</th>
                              <th className="px-4 py-3 font-bold">Co/Extra-Curricular</th>
                              <th className="px-4 py-3 font-bold">Backlogs</th>
                              <th className="px-4 py-3 font-bold text-right">Details</th>
                            </tr>
                          ) : (
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                              <th className="px-4 py-3 font-bold">Roll Number</th>
                              <th className="px-4 py-3 font-bold">Student Name</th>
                              <th className="px-4 py-3 font-bold">Academic Year</th>
                              <th className="px-4 py-3 font-bold">Semester</th>
                              {activeKpi === 'studentsWithBacklogs' || activeKpi === 'iGradeStudents' || activeKpi === 'rGradeStudents' ? (
                                <>
                                  <th className="px-4 py-3 font-bold text-amber-700">I Grade</th>
                                  <th className="px-4 py-3 font-bold">Backlog Subjects</th>
                                </>
                              ) : (
                                <>
                                  {activeKpi !== 'avgAttendance' && <th className="px-4 py-3 font-bold">CGPA</th>}
                                  {activeKpi !== 'avgCgpa' && <th className="px-4 py-3 font-bold">Current Sem Attendance</th>}
                                  {activeKpi !== 'avgCgpa' && activeKpi !== 'avgAttendance' && (
                                    <>
                                      <th className="px-4 py-3 font-bold">Profile Score</th>
                                      <th className="px-4 py-3 font-bold">Backlogs</th>
                                    </>
                                  )}
                                </>
                              )}
                              <th className="px-4 py-3 font-bold text-right">Action</th>
                            </tr>
                          )}
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700">
                          {studentLoading ? (
                            <tr>
                              <td colSpan={10} className="px-4 py-10 text-center text-slate-500">Loading student scores...</td>
                            </tr>
                          ) : students.length === 0 ? (
                            <tr>
                              <td colSpan={10} className="px-4 py-10 text-center text-slate-500">No students match the current filters.</td>
                            </tr>
                          ) : (
                            students.map((student) => (
                              activeKpi === 'avgProfileScore' ? (
                                <tr key={student.studentId} className="hover:bg-purple-50/40 transition-colors">
                                  <td className="px-4 py-3 font-bold text-slate-900">{student.rollNumber}</td>
                                  <td className="px-4 py-3 font-semibold text-slate-900">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span>{student.name}</span>
                                      <span className="inline-flex items-center rounded-full bg-purple-100 border border-purple-200 px-2.5 py-0.5 text-xs font-black text-purple-800">
                                        {formatDecimal(student.profileScore, 2)} pts
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-slate-600">{student.department || student.branch} (Year {student.year})</td>
                                  <td className="px-4 py-3 font-bold text-slate-800">
                                    {formatDecimal(student.cgpaScore || 0, 2)} pts
                                    <span className="text-[10px] text-slate-400 font-medium block">({formatDecimal(student.cgpa, 2)} CGPA)</span>
                                  </td>
                                  <td className="px-4 py-3 font-bold text-slate-800">
                                    {formatDecimal(student.attendanceScore || 0, 2)} pts
                                    <span className="text-[10px] text-slate-400 font-medium block">({formatDecimal(student.attendancePct, 1)}%)</span>
                                  </td>
                                  <td className="px-4 py-3 font-bold text-slate-800">
                                    {formatDecimal(student.crtScore || 0, 2)} pts
                                  </td>
                                  <td className="px-4 py-3 font-bold text-slate-800">
                                    {formatDecimal(student.codingScore || 0, 2)} pts
                                    <span className="text-[10px] text-slate-400 font-medium block">({student.skillsCount || 0} Skills)</span>
                                  </td>
                                  <td className="px-4 py-3 font-bold text-slate-800">
                                    {formatDecimal(student.certScore || 0, 2)} pts
                                    <span className="text-[10px] text-slate-400 font-medium block">({student.profileCompletion || 0}% Comp)</span>
                                  </td>
                                  <td className="px-4 py-3 font-bold text-slate-800">
                                    {formatDecimal(student.extraScore || 0, 2)} pts
                                  </td>
                                  <td className="px-4 py-3 font-bold text-slate-800">
                                    <span>{student.activeBacklogs || 0}</span>
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <button onClick={() => void openProfile(student)} className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-2 text-[10px] font-bold text-white hover:bg-purple-700 shadow-sm">
                                      <Eye className="h-3.5 w-3.5" /> Details
                                    </button>
                                  </td>
                                </tr>
                              ) : (
                                <tr key={student.studentId} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="px-4 py-3 font-bold text-slate-900">{student.rollNumber}</td>
                                  <td className="px-4 py-3 font-semibold text-slate-900">{student.name}</td>
                                  <td className="px-4 py-3">Year {student.year}</td>
                                  <td className="px-4 py-3">{student.semester}</td>

                                  {activeKpi === 'studentsWithBacklogs' || activeKpi === 'iGradeStudents' || activeKpi === 'rGradeStudents' ? (
                                    <>
                                      <td className="px-4 py-3 font-black text-amber-700">
                                        {student.iGradeCount ?? (student.backlogSubjects?.filter((s: any) => String(s.grade || '').toUpperCase().includes('I')).length || 0)}
                                      </td>
                                      <td className="px-4 py-3">
                                        {(() => {
                                          const subs = student.backlogSubjects || [];
                                          if (subs.length === 0) {
                                            return <span className="text-emerald-600 font-bold text-xs">No Backlogs</span>;
                                          }
                                          if (subs.length === 1) {
                                            const sub = subs[0];
                                            return (
                                              <span className="px-2.5 py-1 text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 rounded-lg inline-block max-w-[240px] truncate" title={`${sub.code}: ${sub.name}`}>
                                                [{sub.grade || 'F'}] {sub.code}: {sub.name}
                                              </span>
                                            );
                                          }
                                          return (
                                            <select
                                              className="px-2.5 py-1 text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 rounded-xl cursor-pointer focus:outline-none focus:ring-1 focus:ring-rose-400 max-w-[220px] truncate"
                                              defaultValue=""
                                            >
                                              <option value="" disabled>{subs.length} Backlog Subjects ▾</option>
                                              {subs.map((sub: any, idx: number) => (
                                                <option key={idx} disabled className="text-slate-800 bg-white font-semibold">
                                                  [{sub.grade || 'F'}] {sub.code}: {sub.name} (Sem {sub.semester})
                                                </option>
                                              ))}
                                            </select>
                                          );
                                        })()}
                                      </td>
                                    </>
                                  ) : (
                                    <>
                                      {activeKpi !== 'avgAttendance' && <td className="px-4 py-3 font-bold">{formatDecimal(student.cgpa, 2)}</td>}
                                      {activeKpi !== 'avgCgpa' && (
                                        <td className="px-4 py-3">
                                          <span className={`px-2.5 py-1 text-xs font-black rounded-lg border ${
                                            (student.attendancePct || 0) >= 85
                                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                              : (student.attendancePct || 0) >= 75
                                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                                              : 'bg-rose-50 text-rose-700 border-rose-200 font-extrabold'
                                          }`}>
                                            {(student.attendancePct || 0).toFixed(1)}%
                                          </span>
                                        </td>
                                      )}
                                      {activeKpi !== 'avgCgpa' && activeKpi !== 'avgAttendance' && (
                                        <>
                                          <td className="px-4 py-3 font-bold">{formatDecimal(student.profileScore, 2)}</td>
                                          <td className="px-4 py-3 font-bold">
                                            <span>{student.activeBacklogs || 0}</span>
                                          </td>
                                        </>
                                      )}
                                    </>
                                  )}
                                  <td className="px-4 py-3 text-right">
                                    <button onClick={() => void openProfile(student)} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[10px] font-bold text-white hover:bg-slate-800">
                                      <Eye className="h-3.5 w-3.5" /> Profile
                                    </button>
                                  </td>
                                </tr>
                              )
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[10px] font-semibold text-slate-500">
                      <div>
                        Showing {students.length} of {totalStudents} students (Page {page} of {Math.max(1, Math.ceil(totalStudents / pageSize))})
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={page <= 1 || studentLoading}
                          onClick={() => {
                            const newPage = Math.max(1, page - 1);
                            setPage(newPage);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:opacity-40 hover:bg-slate-50 font-semibold transition-colors"
                        >
                          ← Previous
                        </button>
                        <span className="px-2 py-1 bg-primary/10 text-primary font-black rounded-lg text-[11px]">Page {page}</span>
                        <button
                          disabled={page * pageSize >= totalStudents || studentLoading}
                          onClick={() => {
                            const newPage = page + 1;
                            setPage(newPage);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:opacity-40 hover:bg-slate-50 font-semibold transition-colors"
                        >
                          Next →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === 'profile' && studentProfile && selectedStudent && (
                <div className="h-full overflow-y-auto p-5 md:p-6">
                  {profileLoading ? (
                    <div className="flex h-full items-center justify-center py-24 text-xs text-slate-500">Loading student profile...</div>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                      <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
                        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                          <div>
                            <div className="text-xs font-bold uppercase tracking-widest text-slate-400">Student Profile</div>
                            <h4 className="mt-1 text-xl font-black text-slate-900">{studentProfile.student.name}</h4>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              <span className="text-[11px] font-semibold text-slate-500">Roll: <strong className="text-slate-800">{studentProfile.student.rollNumber}</strong></span>
                              <span className="text-slate-300">•</span>
                              <span className="text-[11px] font-semibold text-slate-500">{studentProfile.student.department || selectedStudent.department}</span>
                            </div>

                            {/* Scholarship Concession Badge */}
                            {studentProfile.student.scholarshipInfo?.initialConcession > 0 ? (
                              studentProfile.student.scholarshipInfo?.scholarshipEligible ? (
                                <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-2 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-extrabold shadow-2xs">
                                  <Award className="h-4 w-4 text-emerald-600" />
                                  <span>🎓 Scholarship Eligible ({studentProfile.student.scholarshipInfo.initialConcession}% Concession)</span>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-2 bg-rose-50 text-rose-800 border border-rose-300 rounded-lg text-xs font-extrabold shadow-2xs">
                                  <Award className="h-4 w-4 text-rose-600" />
                                  <span>⚠️ Scholarship Suspended (SGPA &lt; 7.0 or Active Backlogs)</span>
                                </div>
                              )
                            ) : (
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 mt-2 bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[11px] font-bold">
                                <span>No Concession</span>
                              </div>
                            )}

                            {/* Quick Profile Check Badges */}
                            <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                              {studentProfile.student.profiles?.linkedin && (
                                <a
                                  href={studentProfile.student.profiles.linkedin.startsWith('http') ? studentProfile.student.profiles.linkedin : `https://${studentProfile.student.profiles.linkedin}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0077b5]/10 hover:bg-[#0077b5]/20 text-[#0077b5] border border-[#0077b5]/30 rounded-lg text-[11px] font-bold transition-all shadow-2xs hover:scale-105"
                                  title="Check LinkedIn Profile"
                                >
                                  <svg className="h-3 w-3 fill-current" viewBox="0 0 24 24"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>
                                  <span>LinkedIn</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                              {studentProfile.student.profiles?.github && (
                                <a
                                  href={studentProfile.student.profiles.github.startsWith('http') ? studentProfile.student.profiles.github : `https://${studentProfile.student.profiles.github}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 text-white hover:bg-slate-800 rounded-lg text-[11px] font-bold transition-all shadow-2xs hover:scale-105"
                                  title="Check GitHub Profile"
                                >
                                  <svg className="h-3 w-3 fill-current" viewBox="0 0 24 24"><path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.1-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2z"/></svg>
                                  <span>GitHub</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                              {studentProfile.student.profiles?.portfolio && (
                                <a
                                  href={studentProfile.student.profiles.portfolio.startsWith('http') ? studentProfile.student.profiles.portfolio : `https://${studentProfile.student.profiles.portfolio}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs hover:scale-105"
                                  title="Check Portfolio Website"
                                >
                                  <Globe className="h-3 w-3" />
                                  <span>Portfolio</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                              {studentProfile.student.profiles?.leetcode && (
                                <a
                                  href={studentProfile.student.profiles.leetcode.startsWith('http') ? studentProfile.student.profiles.leetcode : `https://${studentProfile.student.profiles.leetcode}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs hover:scale-105"
                                  title="Check LeetCode Profile"
                                >
                                  <span>⚡ LeetCode</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                              {studentProfile.student.profiles?.codechef && (
                                <a
                                  href={studentProfile.student.profiles.codechef.startsWith('http') ? studentProfile.student.profiles.codechef : `https://${studentProfile.student.profiles.codechef}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-yellow-50 hover:bg-yellow-100 text-yellow-800 border border-yellow-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs hover:scale-105"
                                  title="Check CodeChef Profile"
                                >
                                  <span>🍳 CodeChef</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                              {studentProfile.student.profiles?.hackerrank && (
                                <a
                                  href={studentProfile.student.profiles.hackerrank.startsWith('http') ? studentProfile.student.profiles.hackerrank : `https://${studentProfile.student.profiles.hackerrank}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-green-50 hover:bg-green-100 text-green-800 border border-green-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs hover:scale-105"
                                  title="Check HackerRank Profile"
                                >
                                  <span>🟢 HackerRank</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                              {studentProfile.student.profiles?.hackerearth && (
                                <a
                                  href={studentProfile.student.profiles.hackerearth.startsWith('http') ? studentProfile.student.profiles.hackerearth : `https://${studentProfile.student.profiles.hackerearth}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 rounded-lg text-[11px] font-bold transition-all shadow-2xs hover:scale-105"
                                  title="Check HackerEarth Profile"
                                >
                                  <span>🌐 HackerEarth</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={handleGoBack}
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-100 hover:bg-white px-4 py-2 text-xs font-bold text-slate-800 shadow-sm transition-all hover:shadow cursor-pointer"
                          >
                            <ArrowLeft className="h-4 w-4 text-slate-600" />
                            <span>
                              Back to {previousStep === 'departmentDetails' ? (selectedDepartment?.department || 'Department Details') : previousStep === 'departments' ? 'Dashboard Summary' : 'Student List'}
                            </span>
                          </button>
                        </div>

                        {/* QUANTIFIED PROFILE SCORE Banner & 4 Year Cards Grid */}
                        <div className="bg-gradient-to-r from-slate-900 to-[#1e1b4b] text-white p-5 rounded-2xl border border-indigo-900/50 shadow-md space-y-4">
                          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <Award className="h-5 w-5 text-indigo-400" />
                                <h3 className="text-xs font-black uppercase tracking-wider text-white">QUANTIFIED PROFILE SCORE</h3>
                              </div>
                              <p className="text-[10px] text-indigo-200 mt-1">Rule-based scoring calculation out of 100 based on CGPA, attendance, and verified achievements.</p>
                            </div>
                            <div className="flex gap-3 shrink-0 flex-wrap items-center">
                              <div className="bg-[#122b7d] px-4 py-1.5 rounded-xl border border-indigo-500/30 flex items-center gap-3">
                                <span className="text-[9px] text-indigo-300 font-bold uppercase tracking-wider">Year {selectedStudent.year || 1} Score</span>
                                <span className="text-xl font-black text-white">
                                  {studentProfile.student.yearScores?.find((y: any) => y.year === selectedStudent.year)?.score ?? 0}
                                  <span className="text-[10px] text-indigo-400 font-normal"> / 100</span>
                                </span>
                              </div>
                              <div className="bg-indigo-900/60 px-5 py-2 rounded-xl border border-indigo-400/50 flex items-center gap-3 shadow-[0_0_15px_rgba(99,102,241,0.25)]">
                                <span className="text-[10px] text-indigo-300 font-extrabold uppercase tracking-wider">Overall Profile Score</span>
                                <span className="text-3xl font-black text-white">
                                  {formatDecimal(studentProfile.student.profileScore || studentProfile.student.overallScore || 0, 2)}
                                  <span className="text-xs text-indigo-400 font-normal"> / 100</span>
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* 4 Year Cards Grid */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
                            {[1, 2, 3, 4].map((yr) => {
                              const yrScoreObj = studentProfile.student.yearScores?.find((y: any) => y.year === yr);
                              const scoreVal = yrScoreObj ? yrScoreObj.score : null;
                              const isActive = selectedStudent.year === yr;

                              return (
                                <div
                                  key={yr}
                                  className={`p-3.5 rounded-xl border transition-all select-none ${
                                    isActive
                                      ? 'bg-indigo-950/80 border-primary ring-2 ring-primary/40 shadow-md scale-[1.01]'
                                      : scoreVal !== null
                                        ? 'bg-indigo-950/40 border-indigo-500/25 shadow-sm'
                                        : 'bg-slate-900/40 border-slate-800 opacity-65'
                                  }`}
                                >
                                  <div className="flex justify-between items-center mb-1.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400">Year {yr}</span>
                                      {isActive && <span className="h-1.5 w-1.5 bg-primary rounded-full animate-ping"></span>}
                                    </div>
                                    {scoreVal !== null && (
                                      <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-lg font-bold">{scoreVal} / 100</span>
                                    )}
                                  </div>

                                  {scoreVal !== null && yrScoreObj ? (
                                    <div className="space-y-1.5 mt-2.5">
                                      {Object.keys(yrScoreObj.breakdown || {}).map((cat) => {
                                        const val = yrScoreObj.breakdown[cat];
                                        if (val > 0) {
                                          return (
                                            <div key={cat} className="flex justify-between text-[10px] text-indigo-100">
                                              <span className="capitalize font-medium">{cat.replace(/([A-Z])/g, ' $1')}</span>
                                              <span className="font-bold text-emerald-400">+{val}</span>
                                            </div>
                                          );
                                        }
                                        return null;
                                      })}
                                    </div>
                                  ) : (
                                    <div className="text-[10px] text-slate-400 italic mt-4 text-center py-2">
                                      Academic Year Pending
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div>
                            <StudentMultiMetricTrendChart data={studentProfile.analytics.academicTrend || []} />
                          </div>
                          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                            <div className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">Subject Attendance</div>
                            <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                              {(studentProfile.analytics.subjectAttendance || []).length === 0 ? (
                                <div className="text-xs text-slate-500">No attendance records available.</div>
                              ) : (
                                studentProfile.analytics.subjectAttendance.map((subject: any) => (
                                  <div key={subject.subjectCode} className="space-y-1">
                                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
                                      <span>{subject.subjectName} ({subject.subjectCode})</span>
                                      <span>{subject.pct}%</span>
                                    </div>
                                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, subject.pct)}%` }} />
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                            <div className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">Skills & Profiles</div>
                            <div className="space-y-3 text-xs text-slate-700">
                              <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Technical Skills</div>
                                <div className="flex flex-wrap gap-2">
                                  {(studentProfile.student.skills?.technical || []).length === 0 ? (
                                    <span className="text-[10px] text-slate-500">No technical skills listed.</span>
                                  ) : (
                                    studentProfile.student.skills.technical.map((skill: string) => (
                                      <span key={skill} className="rounded-full bg-white px-3 py-1 font-semibold text-slate-700">{skill}</span>
                                    ))
                                  )}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Soft Skills</div>
                                <div className="flex flex-wrap gap-2">
                                  {(studentProfile.student.skills?.soft || []).length === 0 ? (
                                    <span className="text-[10px] text-slate-500">No soft skills listed.</span>
                                  ) : (
                                    studentProfile.student.skills.soft.map((skill: string) => (
                                      <span key={skill} className="rounded-full bg-white px-3 py-1 font-semibold text-slate-700">{skill}</span>
                                    ))
                                  )}
                                </div>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                                {[
                                  { label: 'LinkedIn', value: studentProfile.student.profiles?.linkedin, color: 'text-[#0077b5]', bg: 'bg-[#0077b5]/10', border: 'border-[#0077b5]/30' },
                                  { label: 'GitHub', value: studentProfile.student.profiles?.github, color: 'text-slate-900', bg: 'bg-slate-100', border: 'border-slate-300' },
                                  { label: 'Portfolio', value: studentProfile.student.profiles?.portfolio, color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-300' },
                                  { label: 'LeetCode', value: studentProfile.student.profiles?.leetcode, color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-300' },
                                  { label: 'CodeChef', value: studentProfile.student.profiles?.codechef, color: 'text-yellow-800', bg: 'bg-yellow-50', border: 'border-yellow-300' },
                                  { label: 'HackerRank', value: studentProfile.student.profiles?.hackerrank, color: 'text-green-800', bg: 'bg-green-50', border: 'border-green-300' },
                                  { label: 'HackerEarth', value: studentProfile.student.profiles?.hackerearth, color: 'text-blue-800', bg: 'bg-blue-50', border: 'border-blue-300' },
                                ].map((item) => {
                                  const strVal = item.value ? String(item.value).trim() : '';
                                  const hrefUrl = strVal.startsWith('http://') || strVal.startsWith('https://') ? strVal : `https://${strVal}`;
                                  return (
                                    <div key={item.label} className="rounded-xl bg-white p-3 border border-slate-200 shadow-2xs flex items-center justify-between gap-2 hover:border-indigo-300 transition-colors">
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{item.label}</span>
                                          {strVal ? (
                                            <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 text-[9px] font-extrabold rounded">LINKED</span>
                                          ) : (
                                            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-400 text-[9px] font-bold rounded">NOT LINKED</span>
                                          )}
                                        </div>
                                        {strVal ? (
                                          <p className="mt-1 text-[11px] font-semibold text-slate-700 truncate max-w-[180px]">{strVal}</p>
                                        ) : (
                                          <p className="mt-1 text-[11px] text-slate-400 italic">No URL provided</p>
                                        )}
                                      </div>
                                      {strVal ? (
                                        <a
                                          href={hrefUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all shadow-2xs hover:scale-105 ${item.bg} ${item.color} border ${item.border}`}
                                          title={`Check ${item.label} profile in new tab`}
                                        >
                                          <span>Check</span>
                                          <ExternalLink className="h-3 w-3" />
                                        </a>
                                      ) : null}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                            <div className="flex items-center justify-between mb-3">
                              <div className="text-xs font-black uppercase tracking-widest text-slate-700">Certifications & Achievements ({((studentProfile.analytics.certifications || []).length + (studentProfile.analytics.achievements || []).length)})</div>
                            </div>
                            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                              {((studentProfile.analytics.certifications || []).length === 0 && (studentProfile.analytics.achievements || []).length === 0) ? (
                                <div className="text-xs text-slate-500 py-3 text-center">No certifications or uploaded achievements found.</div>
                              ) : (
                                <>
                                  {(studentProfile.analytics.certifications || []).map((cert: any, index: number) => {
                                    const fileUrl = resolveFileUrl(cert.fileUrl);
                                    return (
                                      <div key={`cert-${index}`} className="rounded-xl bg-white border border-slate-200/80 p-2.5 flex items-center justify-between gap-3 shadow-xs">
                                        <div>
                                          <div className="text-[11px] font-bold text-slate-900">{cert.name}</div>
                                          <div className="text-[10px] text-slate-500">{cert.issuer} {cert.category ? `• ${cert.category}` : ''}</div>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {fileUrl ? (
                                            <>
                                              <button
                                                onClick={() => setDocPreview({ url: fileUrl, title: cert.name })}
                                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 shadow-xs transition-colors"
                                                title="Preview Document"
                                              >
                                                <Eye className="h-3 w-3" /> Preview
                                              </button>
                                              <a
                                                href={fileUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold text-white hover:bg-slate-900 shadow-xs transition-colors"
                                                title="Open File in New Tab"
                                              >
                                                <ExternalLink className="h-3 w-3" /> Open
                                              </a>
                                            </>
                                          ) : (
                                            <span className="text-[10px] text-slate-400 italic">No File</span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}

                                  {(studentProfile.analytics.achievements || []).map((ach: any, index: number) => {
                                    const fileUrl = resolveFileUrl(ach.fileUrl);
                                    return (
                                      <div key={`ach-${index}`} className="rounded-xl bg-white border border-slate-200/80 p-2.5 flex items-center justify-between gap-3 shadow-xs">
                                        <div>
                                          <div className="flex items-center gap-1.5">
                                            <span className="text-[11px] font-bold text-slate-900">{ach.title}</span>
                                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[9px] font-bold text-emerald-700">{ach.type || 'ACHIEVEMENT'}</span>
                                          </div>
                                          <div className="text-[10px] text-slate-500 mt-0.5">{ach.issuer} {ach.description ? `• ${ach.description}` : ''}</div>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {fileUrl ? (
                                            <>
                                              <button
                                                onClick={() => setDocPreview({ url: ach.fileUrl, title: ach.title })}
                                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 shadow-xs transition-colors"
                                                title="Preview Document"
                                              >
                                                <Eye className="h-3 w-3" /> Preview
                                              </button>
                                              <a
                                                href={fileUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold text-white hover:bg-slate-900 shadow-xs transition-colors"
                                                title="Open File in New Tab"
                                              >
                                                <ExternalLink className="h-3 w-3" /> Open
                                              </a>
                                            </>
                                          ) : (
                                            <span className="text-[10px] text-slate-400 italic">No File</span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                        <div className="text-xs font-black uppercase tracking-widest text-slate-400">Live Risk Snapshot</div>
                        <div className="rounded-xl bg-slate-50 p-4 space-y-3">
                          <div className="flex items-center gap-2 text-sm font-black text-slate-900">
                            <span className={`h-2.5 w-2.5 rounded-full ${studentProfile.analytics.overallRisk === 'HIGH' ? 'bg-rose-500' : studentProfile.analytics.overallRisk === 'MEDIUM' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                            {studentProfile.analytics.overallRisk} Risk
                          </div>
                          <div className="grid grid-cols-1 gap-2 text-[11px] text-slate-700">
                            <div className="rounded-lg bg-white p-3 font-semibold">Attendance Risk: {studentProfile.analytics.attendanceRisk}</div>
                            <div className="rounded-lg bg-white p-3 font-semibold">CGPA Risk: {studentProfile.analytics.cgpaRisk}</div>
                            <div className="rounded-lg bg-white p-3 font-semibold">Current Backlogs: {studentProfile.student.activeBacklogs}</div>
                            <div className="rounded-lg bg-white p-3 font-semibold">Placement Status: {studentProfile.student.isPlaced ? `Placed (${studentProfile.student.placedCompany})` : 'Not Placed'}</div>
                          </div>
                        </div>

                        <div className="text-xs font-black uppercase tracking-widest text-slate-400 pt-2">Profile Summary</div>
                        <div className="space-y-2 text-[11px] text-slate-700">
                          <div className="rounded-xl bg-slate-50 p-3"><span className="font-bold text-slate-500">Department:</span> {studentProfile.student.department}</div>
                          <div className="rounded-xl bg-slate-50 p-3"><span className="font-bold text-slate-500">Branch:</span> {studentProfile.student.branch}</div>
                          <div className="rounded-xl bg-slate-50 p-3"><span className="font-bold text-slate-500">Year / Semester:</span> Year {studentProfile.student.year} / Sem {selectedStudent.semester}</div>
                          <div className="rounded-xl bg-slate-50 p-3"><span className="font-bold text-slate-500">Profile Completion:</span> {studentProfile.student.profileCompletion || 0}%</div>
                          <div className="rounded-xl bg-slate-50 p-3"><span className="font-bold text-slate-500">Resume:</span> {studentProfile.student.resumeUrl ? 'Uploaded' : 'Not uploaded'}</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {/* Document Lightbox Preview Modal */}
      {docPreview && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/80 p-4 backdrop-blur-sm">
          <div className="relative flex h-[85vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-900 text-white">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-indigo-400" />
                <h3 className="text-sm font-bold truncate max-w-md">{docPreview.title}</h3>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={docPreview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 shadow-xs transition-colors"
                >
                  Open Fullscreen ↗
                </a>
                <button
                  onClick={() => setDocPreview(null)}
                  className="rounded-xl bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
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

export default InstitutionExecutiveKpiSummary;
