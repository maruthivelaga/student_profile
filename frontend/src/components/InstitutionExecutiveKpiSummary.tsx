import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpDown,
  Award,
  ChevronRight,
  Download,
  Eye,
  FileText,
  GraduationCap,
  Search,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { apiFetch } from '../utils/api';

type KpiKey = 'totalStudents' | 'avgCgpa' | 'avgAttendance' | 'avgProfileScore' | 'studentsWithBacklogs';
type ModalStep = 'departments' | 'departmentDetails' | 'students' | 'profile';
type SortOrder = 'asc' | 'desc';

interface Props {
  year: string;
  branch: string;
}

interface SummaryState {
  totalStudents: number;
  avgCgpa: number;
  avgAttendance: number;
  avgProfileScore: number;
  studentsWithBacklogs: number;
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
  averageBacklogs: number;
  highestBacklogs: number;
  isPlaced: boolean;
  placedCompany: string;
  salaryPackage: number;
  placementReady: boolean;
  latestSemester: number;
  skillsCount: number;
  subjectsCount: number;
}

interface StudentProfileState {
  student: any;
  analytics: any;
}

const KPI_META: Record<KpiKey, { title: string; subtitle: string; icon: React.ElementType; iconBg: string; accent: string; valueClass: string }> = {
  totalStudents: {
    title: 'Total Students',
    subtitle: 'Active student records from MongoDB',
    icon: Users,
    iconBg: 'bg-sky-50 text-sky-600',
    accent: 'border-sky-200',
    valueClass: 'text-slate-900',
  },
  avgCgpa: {
    title: 'Average CGPA',
    subtitle: 'Institution-wide cumulative GPA',
    icon: GraduationCap,
    iconBg: 'bg-violet-50 text-violet-600',
    accent: 'border-violet-200',
    valueClass: 'text-slate-900',
  },
  avgAttendance: {
    title: 'Average Attendance',
    subtitle: 'Filtered attendance percentage',
    icon: TrendingUp,
    iconBg: 'bg-emerald-50 text-emerald-600',
    accent: 'border-emerald-200',
    valueClass: 'text-slate-900',
  },
  avgProfileScore: {
    title: 'Average Profile Score',
    subtitle: 'Overall profile strength score',
    icon: Award,
    iconBg: 'bg-amber-50 text-amber-600',
    accent: 'border-amber-200',
    valueClass: 'text-slate-900',
  },
  studentsWithBacklogs: {
    title: 'Students with Backlogs',
    subtitle: 'Active backlog count from academics',
    icon: AlertTriangle,
    iconBg: 'bg-rose-50 text-rose-600',
    accent: 'border-rose-200',
    valueClass: 'text-slate-900',
  },
};

const metricDefaultSort: Record<KpiKey, { sortBy: string; sortOrder: SortOrder; placementStatus?: string; backlogsOnly?: boolean }> = {
  totalStudents: { sortBy: 'rollNumber', sortOrder: 'asc' },
  avgCgpa: { sortBy: 'cgpa', sortOrder: 'desc' },
  avgAttendance: { sortBy: 'attendancePct', sortOrder: 'desc' },
  avgProfileScore: { sortBy: 'profileScore', sortOrder: 'desc' },
  studentsWithBacklogs: { sortBy: 'activeBacklogs', sortOrder: 'desc', backlogsOnly: true },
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

const formatKpiValue = (key: KpiKey, value: number): string => {
  if (key === 'totalStudents' || key === 'studentsWithBacklogs') return value.toLocaleString();
  if (key === 'avgCgpa') return formatDecimal(value, 2);
  return formatDecimal(value, key === 'avgAttendance' ? 1 : 2);
};

const buildBaseParams = (filters: Props): URLSearchParams => {
  const params = new URLSearchParams();
  if (filters.year) params.set('year', filters.year);
  if (filters.branch) params.set('department', filters.branch);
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

const InstitutionExecutiveKpiSummary: React.FC<Props> = ({ year, branch }) => {
  const filters = useMemo(() => ({ year, branch }), [year, branch]);
  const [summary, setSummary] = useState<SummaryState | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  const [isOpen, setIsOpen] = useState(false);
  const [activeKpi, setActiveKpi] = useState<KpiKey>('totalStudents');
  const [step, setStep] = useState<ModalStep>('departments');

  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [departmentDetails, setDepartmentDetails] = useState<DepartmentDetailsState>({ department: null, charts: { cgpaDistribution: [], attendanceDistribution: [] }, attentionStudents: [] });
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [studentProfile, setStudentProfile] = useState<StudentProfileState | null>(null);

  const [selectedDepartment, setSelectedDepartment] = useState<DepartmentRow | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentRow | null>(null);

  const [studentSearch, setStudentSearch] = useState('');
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

  const fetchSummary = async () => {
    try {
      setSummaryLoading(true);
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

  const fetchDepartments = async (kpi: KpiKey) => {
    try {
      setDepartmentLoading(true);
      const params = buildBaseParams(filters);
      params.set('metric', kpi);
      const res = await apiFetch(`/analytics/institution/kpi-departments?${params.toString()}`);
      setDepartments(res.departments || []);
    } finally {
      setDepartmentLoading(false);
    }
  };

  const fetchDepartmentDetails = async (departmentName: string) => {
    try {
      setDepartmentLoading(true);
      const params = buildBaseParams(filters);
      params.set('department', departmentName);
      const res = await apiFetch(`/analytics/institution/kpi-department-details?${params.toString()}`);
      setDepartmentDetails({
        department: res.department || null,
        charts: res.charts || { cgpaDistribution: [], attendanceDistribution: [] },
        attentionStudents: res.attentionStudents || [],
      });
    } finally {
      setDepartmentLoading(false);
    }
  };

  const fetchStudents = async (overridePage = page, overrideExport = false) => {
    try {
      setStudentLoading(true);
      const params = buildBaseParams(filters);
      params.set('metric', activeKpi);
      if (selectedDepartment?.department) params.set('department', selectedDepartment.department);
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
    setPlacementStatus('ALL');
    setBacklogsOnly(!!metricDefaultSort[kpi].backlogsOnly);
    setSortBy(metricDefaultSort[kpi].sortBy);
    setSortOrder(metricDefaultSort[kpi].sortOrder);
    setPage(1);
    setIsOpen(true);
    setStep('departments');
    await fetchDepartments(kpi);
  };

  const openDepartmentDetails = async (department: DepartmentRow) => {
    setSelectedDepartment(department);
    setStep('departmentDetails');
    setSelectedStudent(null);
    setStudentProfile(null);
    await fetchDepartmentDetails(department.department);
  };

  const openStudents = async () => {
    setStep('students');
    setSelectedStudent(null);
    setStudentProfile(null);
    await fetchStudents(1);
  };

  const openProfile = async (student: StudentRow) => {
    setSelectedStudent(student);
    setStep('profile');
    await fetchStudentProfile(student.studentId);
  };

  const closeModal = () => {
    setIsOpen(false);
    setStep('departments');
    setSelectedDepartment(null);
    setSelectedStudent(null);
    setStudentProfile(null);
  };

  const exportStudents = async (format: 'xlsx' | 'csv') => {
    const params = buildBaseParams(filters);
    params.set('metric', activeKpi);
    if (selectedDepartment?.department) params.set('department', selectedDepartment.department);
    params.set('search', studentSearch);
    params.set('placementStatus', placementStatus);
    params.set('backlogsOnly', String(backlogsOnly));
    params.set('sortBy', kpiApiToSortField[sortBy] || sortBy);
    params.set('sortOrder', sortOrder);
    params.set('export', 'true');
    const res = await apiFetch(`/analytics/institution/kpi-students?${params.toString()}`);
    const rows = (res.students || []).map((student: StudentRow) => ({
      'Roll Number': student.rollNumber,
      'Student Name': student.name,
      'Academic Year': student.year,
      'Semester': student.semester,
      CGPA: student.cgpa,
      Attendance: student.attendancePct,
      'Profile Score': student.profileScore,
      Backlogs: student.activeBacklogs,
      'Placement Status': student.isPlaced ? `Placed (${student.placedCompany})` : 'Not Placed',
    }));

    const fileName = `${(selectedDepartment?.department || activeKpi).replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}`;
    if (format === 'xlsx') {
      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
      XLSX.writeFile(workbook, `${fileName}.xlsx`);
      return;
    }

    const blob = new Blob([buildCsv(rows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${fileName}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    void fetchSummary();
  }, [filters.year, filters.branch]);

  useEffect(() => {
    if (!isOpen) return;
    if (step === 'departments') {
      void fetchDepartments(activeKpi);
    }
    if (step === 'departmentDetails' && selectedDepartment) {
      void fetchDepartmentDetails(selectedDepartment.department);
    }
    if (step === 'students') {
      void fetchStudents(page);
    }
    if (step === 'profile' && selectedStudent) {
      void fetchStudentProfile(selectedStudent.studentId);
    }
  }, [filters.year, filters.branch, isOpen, step, activeKpi]);

  useEffect(() => {
    if (!isOpen || step !== 'students') return;
    const timer = window.setTimeout(() => {
      void fetchStudents(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [studentSearch, placementStatus, backlogsOnly, sortBy, sortOrder]);

  useEffect(() => {
    if (!isOpen || step !== 'students') return;
    void fetchStudents(page);
  }, [page]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void fetchSummary();
      if (!isOpen) return;
      if (step === 'departments') void fetchDepartments(activeKpi);
      if (step === 'departmentDetails' && selectedDepartment) void fetchDepartmentDetails(selectedDepartment.department);
      if (step === 'students') void fetchStudents(page);
      if (step === 'profile' && selectedStudent) void fetchStudentProfile(selectedStudent.studentId);
    }, 60000);
    return () => window.clearInterval(timer);
  }, [isOpen, step, activeKpi, selectedDepartment?.department, selectedStudent?.studentId, page]);

  const breadcrumbItems = [
    { label: 'KPI Summary', active: step === 'departments' || !isOpen, onClick: () => { if (isOpen) setStep('departments'); } },
    { label: 'Department List', active: step === 'departments', onClick: () => setStep('departments') },
    { label: 'Department Details', active: step === 'departmentDetails', onClick: () => setStep('departmentDetails') },
    { label: 'Student List', active: step === 'students', onClick: () => setStep('students') },
    { label: 'Student Profile', active: step === 'profile', onClick: () => setStep('profile') },
  ];

  const summaryCards = ([
    { key: 'totalStudents', value: summary?.totalStudents || 0 },
    { key: 'avgCgpa', value: summary?.avgCgpa || 0 },
    { key: 'avgAttendance', value: summary?.avgAttendance || 0 },
    { key: 'avgProfileScore', value: summary?.avgProfileScore || 0 },
    { key: 'studentsWithBacklogs', value: summary?.studentsWithBacklogs || 0 },
  ] as Array<{ key: KpiKey; value: number }>);

  const selectedDepartmentDetails = departmentDetails.department;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">Executive KPI Summary</h2>
          <p className="text-[10px] text-slate-500">Live MongoDB-backed KPIs that update with the existing filters.</p>
        </div>
        {(filters.year || filters.branch) && (
          <div className="text-[10px] font-semibold text-slate-500 bg-white border border-slate-200 rounded-full px-3 py-1">
            Filters: {filters.year || 'All'} / {filters.branch || 'All'}
          </div>
        )}
      </div>

      {summaryError && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{summaryError}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {summaryCards.map((item) => {
          const meta = KPI_META[item.key];
          const Icon = meta.icon;
          const isActive = isOpen && activeKpi === item.key;
          return (
            <button
              key={item.key}
              onClick={() => void openKpi(item.key)}
              className={`group w-full text-left h-full min-h-[150px] rounded-2xl border bg-white shadow-sm hover:shadow-md transition-all p-4 flex flex-col justify-between ${meta.accent} ${isActive ? 'ring-2 ring-primary/30' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${meta.iconBg}`}>
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">KPI</span>
                  </div>
                  <div>
                    <div className="text-2xl font-black text-slate-900 leading-none">{summaryLoading ? '—' : formatKpiValue(item.key, item.value)}</div>
                    <div className="mt-1 text-xs font-bold text-slate-700">{meta.title}</div>
                    <div className="mt-1 text-[10px] text-slate-500">{meta.subtitle}</div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
              </div>
            </button>
          );
        })}
      </div>

      {summaryLoading && <div className="text-[10px] text-slate-400 font-medium">Loading live KPI values...</div>}

      {isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6">
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.985 }}
            className="w-full max-w-7xl h-[92vh] bg-slate-50 rounded-3xl border border-white shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="bg-white border-b border-slate-200 px-5 md:px-6 py-4 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                    {breadcrumbItems.map((item, index) => (
                      <React.Fragment key={item.label}>
                        <button
                          onClick={item.onClick}
                          className={`transition-colors ${item.active ? 'text-slate-900 font-black' : 'hover:text-primary'}`}
                        >
                          {item.label}
                        </button>
                        {index < breadcrumbItems.length - 1 && <span className="text-slate-300">/</span>}
                      </React.Fragment>
                    ))}
                  </div>
                  <h3 className="mt-2 text-base md:text-lg font-black text-slate-900 uppercase tracking-wider">
                    {KPI_META[activeKpi].title} Workflow
                  </h3>
                  <p className="text-[10px] text-slate-500">Click through each step without leaving the current dashboard.</p>
                </div>
                <button onClick={closeModal} className="h-9 w-9 rounded-full border border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-all flex items-center justify-center">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 text-[10px] font-semibold text-slate-500">
                <span className="rounded-full bg-slate-100 px-3 py-1">Academic Year: {filters.year || 'All'}</span>
                <span className="rounded-full bg-slate-100 px-3 py-1">Branch: {filters.branch || 'All'}</span>
              </div>
            </div>

            <div className="flex-1 overflow-hidden">
              {step === 'departments' && (
                <div className="h-full overflow-y-auto p-5 md:p-6 space-y-5">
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
                          className="text-left rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-md transition-all p-4 flex flex-col gap-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-black text-slate-900">{department.department}</div>
                              <div className="mt-1 text-[10px] text-slate-500">Department summary cards</div>
                            </div>
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-black text-slate-600">{department.totalStudents}</span>
                          </div>
                          <div className="grid grid-cols-2 gap-3 text-[11px]">
                            <div className="rounded-xl bg-slate-50 p-3">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Average CGPA</div>
                              <div className="mt-1 text-base font-black text-slate-900">{formatDecimal(department.avgCgpa, 2)}</div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Average Attendance</div>
                              <div className="mt-1 text-base font-black text-slate-900">{formatDecimal(department.avgAttendance, 1)}%</div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Average Profile Score</div>
                              <div className="mt-1 text-base font-black text-slate-900">{formatDecimal(department.avgProfileScore, 2)}</div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Backlogs</div>
                              <div className="mt-1 text-base font-black text-slate-900">{department.studentsWithBacklogs}</div>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {step === 'departmentDetails' && selectedDepartmentDetails && (
                <div className="h-full overflow-y-auto p-5 md:p-6 space-y-6">
                  {departmentLoading ? (
                    <div className="flex h-full items-center justify-center py-24 text-xs text-slate-500">Loading department details...</div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                        <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                            <div>
                              <div className="text-xs font-bold uppercase tracking-widest text-slate-400">Department Details</div>
                              <h4 className="mt-1 text-xl font-black text-slate-900">{selectedDepartmentDetails.department}</h4>
                            </div>
                            <button onClick={() => void openStudents()} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary/95">
                              View Students <ChevronRight className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                            {[
                              ['Total Students', selectedDepartmentDetails.totalStudents],
                              ['Male Students', selectedDepartmentDetails.maleStudents],
                              ['Female Students', selectedDepartmentDetails.femaleStudents],
                              ['Average CGPA', formatDecimal(selectedDepartmentDetails.avgCgpa, 2)],
                              ['Average Attendance', `${formatDecimal(selectedDepartmentDetails.avgAttendance, 1)}%`],
                              ['Average Profile Score', formatDecimal(selectedDepartmentDetails.avgProfileScore, 2)],
                              ['Students with Backlogs', selectedDepartmentDetails.studentsWithBacklogs],
                              ['Placement Ready Students', selectedDepartmentDetails.placementReadyStudents],
                              ['Students Requiring Attention', selectedDepartmentDetails.studentsRequiringAttention],
                            ].map(([label, value]) => (
                              <div key={String(label)} className="rounded-xl bg-slate-50 p-4">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
                                <div className="mt-1 text-base font-black text-slate-900">{value}</div>
                              </div>
                            ))}
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                              <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">CGPA Distribution</div>
                              <div className="h-56">
                                <ResponsiveContainer width="100%" height="100%">
                                  <BarChart data={departmentDetails.charts.cgpaDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                    <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
                                    <YAxis stroke="#64748b" fontSize={10} />
                                    <Tooltip />
                                    <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                                  </BarChart>
                                </ResponsiveContainer>
                              </div>
                            </div>

                            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                              <div className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">Attendance Distribution</div>
                              <div className="h-56">
                                <ResponsiveContainer width="100%" height="100%">
                                  <LineChart data={departmentDetails.charts.attendanceDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                    <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
                                    <YAxis stroke="#64748b" fontSize={10} />
                                    <Tooltip />
                                    <Line type="monotone" dataKey="count" stroke="#0ea5e9" strokeWidth={3} dot={{ r: 4 }} />
                                  </LineChart>
                                </ResponsiveContainer>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                          <div className="text-xs font-black uppercase tracking-widest text-slate-400">Top Performer</div>
                          {selectedDepartmentDetails.topPerformer ? (
                            <div className="rounded-xl bg-slate-50 p-4 space-y-2">
                              <div className="text-sm font-black text-slate-900">{selectedDepartmentDetails.topPerformer.name}</div>
                              <div className="text-[10px] text-slate-500">{selectedDepartmentDetails.topPerformer.rollNumber}</div>
                              <div className="grid grid-cols-2 gap-3 pt-2 text-[11px]">
                                <div>
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">CGPA</div>
                                  <div className="font-black text-slate-900">{formatDecimal(selectedDepartmentDetails.topPerformer.cgpa, 2)}</div>
                                </div>
                                <div>
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Profile Score</div>
                                  <div className="font-black text-slate-900">{formatDecimal(selectedDepartmentDetails.topPerformer.profileScore, 2)}</div>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="text-xs text-slate-500">No top performer data available.</div>
                          )}

                          <div className="text-xs font-black uppercase tracking-widest text-slate-400 pt-3">Students Requiring Attention</div>
                          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                            {departmentDetails.attentionStudents.length === 0 ? (
                              <div className="text-xs text-slate-500">No students require attention in this department.</div>
                            ) : (
                              departmentDetails.attentionStudents.map((student) => (
                                <div key={student.studentId} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-[11px]">
                                  <div className="font-bold text-slate-900">{student.name}</div>
                                  <div className="text-slate-500">{student.rollNumber}</div>
                                  <div className="mt-2 grid grid-cols-3 gap-2">
                                    <span className="rounded-full bg-white px-2 py-1 text-center font-bold text-slate-700">CGPA {formatDecimal(student.cgpa, 2)}</span>
                                    <span className="rounded-full bg-white px-2 py-1 text-center font-bold text-slate-700">Att {formatDecimal(student.attendancePct, 1)}%</span>
                                    <span className="rounded-full bg-white px-2 py-1 text-center font-bold text-slate-700">Backlogs {student.activeBacklogs}</span>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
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
                        <div className="text-xs font-black uppercase tracking-widest text-slate-400">Student List</div>
                        <div className="text-sm font-bold text-slate-900">{selectedDepartment?.department || 'All Departments'}</div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => void exportStudents('xlsx')} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                          <Download className="h-4 w-4" /> Export Excel
                        </button>
                        <button onClick={() => void exportStudents('csv')} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800">
                          <FileText className="h-4 w-4" /> Export CSV
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-5 gap-3">
                      <div className="relative xl:col-span-2">
                        <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                        <input
                          value={studentSearch}
                          onChange={(e) => { setStudentSearch(e.target.value); setPage(1); }}
                          placeholder="Search by roll number, name, or email"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs text-slate-800 focus:border-primary focus:outline-none"
                        />
                      </div>
                      <select
                        value={placementStatus}
                        onChange={(e) => { setPlacementStatus(e.target.value); setPage(1); }}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 focus:border-primary focus:outline-none"
                      >
                        <option value="ALL">Placement Status</option>
                        <option value="PLACED">Placed</option>
                        <option value="UNPLACED">Not Placed</option>
                      </select>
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
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                            <th className="px-4 py-3 font-bold">Roll Number</th>
                            <th className="px-4 py-3 font-bold">Student Name</th>
                            <th className="px-4 py-3 font-bold">Academic Year</th>
                            <th className="px-4 py-3 font-bold">Semester</th>
                            <th className="px-4 py-3 font-bold">CGPA</th>
                            <th className="px-4 py-3 font-bold">Attendance</th>
                            <th className="px-4 py-3 font-bold">Profile Score</th>
                            <th className="px-4 py-3 font-bold">Backlogs</th>
                            <th className="px-4 py-3 font-bold">Placement Status</th>
                            <th className="px-4 py-3 font-bold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700">
                          {studentLoading ? (
                            <tr>
                              <td colSpan={10} className="px-4 py-10 text-center text-slate-500">Loading students...</td>
                            </tr>
                          ) : students.length === 0 ? (
                            <tr>
                              <td colSpan={10} className="px-4 py-10 text-center text-slate-500">No students match the current filters.</td>
                            </tr>
                          ) : (
                            students.map((student) => (
                              <tr key={student.studentId} className="hover:bg-slate-50/80 transition-colors">
                                <td className="px-4 py-3 font-bold text-slate-900">{student.rollNumber}</td>
                                <td className="px-4 py-3 font-semibold text-slate-900">{student.name}</td>
                                <td className="px-4 py-3">Year {student.year}</td>
                                <td className="px-4 py-3">{student.semester}</td>
                                <td className="px-4 py-3 font-bold">{formatDecimal(student.cgpa, 2)}</td>
                                <td className="px-4 py-3 font-bold">{formatDecimal(student.attendancePct, 1)}%</td>
                                <td className="px-4 py-3 font-bold">{formatDecimal(student.profileScore, 2)}</td>
                                <td className="px-4 py-3 font-bold">{student.activeBacklogs}</td>
                                <td className="px-4 py-3">
                                  {student.isPlaced ? (
                                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">Placed</span>
                                  ) : (
                                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">Not Placed</span>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <button onClick={() => void openProfile(student)} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-[10px] font-bold text-white hover:bg-slate-800">
                                    <Eye className="h-3.5 w-3.5" /> Profile
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[10px] font-semibold text-slate-500">
                      <div>
                        Showing {students.length} of {totalStudents} students
                      </div>
                      <div className="flex items-center gap-2">
                        <button disabled={page <= 1 || studentLoading} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:opacity-40">
                          Previous
                        </button>
                        <span>Page {page}</span>
                        <button disabled={page * pageSize >= totalStudents || studentLoading} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:opacity-40">
                          Next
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
                            <p className="mt-1 text-[10px] text-slate-500">Roll Number: {studentProfile.student.rollNumber}</p>
                          </div>
                          <button onClick={() => setStep('students')} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-white">
                            Back to Student List
                          </button>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          {[
                            ['CGPA', formatDecimal(studentProfile.student.cgpa, 2)],
                            ['Attendance', `${formatDecimal(studentProfile.student.attendancePct, 1)}%`],
                            ['Profile Score', formatDecimal(studentProfile.student.profileScore, 2)],
                            ['Profile Completion', `${studentProfile.student.profileCompletion || 0}%`],
                          ].map(([label, value]) => (
                            <div key={String(label)} className="rounded-xl bg-slate-50 p-4">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
                              <div className="mt-1 text-base font-black text-slate-900">{value}</div>
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                            <div className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">Academic Trend</div>
                            <div className="h-56">
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={studentProfile.analytics.academicTrend || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                  <XAxis dataKey="semester" stroke="#64748b" fontSize={10} />
                                  <YAxis stroke="#64748b" fontSize={10} domain={[0, 10]} />
                                  <Tooltip />
                                  <Line type="monotone" dataKey="sgpa" stroke="#8b5cf6" strokeWidth={3} dot={{ r: 4 }} />
                                </LineChart>
                              </ResponsiveContainer>
                            </div>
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
                              <div className="grid grid-cols-2 gap-3 pt-2">
                                {[
                                  ['GitHub', studentProfile.student.profiles?.github],
                                  ['LinkedIn', studentProfile.student.profiles?.linkedin],
                                  ['LeetCode', studentProfile.student.profiles?.leetcode],
                                  ['HackerRank', studentProfile.student.profiles?.hackerrank],
                                  ['CodeChef', studentProfile.student.profiles?.codechef],
                                  ['Portfolio', studentProfile.student.profiles?.portfolio],
                                ].map(([label, value]) => (
                                  <div key={String(label)} className="rounded-xl bg-white p-3">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
                                    <div className="mt-1 text-[11px] font-bold text-slate-900 break-all">{value || 'Not linked'}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                            <div className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">Academic Certifications</div>
                            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                              {(studentProfile.analytics.certifications || []).length === 0 ? (
                                <div className="text-xs text-slate-500">No approved certifications found.</div>
                              ) : (
                                studentProfile.analytics.certifications.map((cert: any, index: number) => (
                                  <div key={`${cert.name}-${index}`} className="rounded-xl bg-white p-3 flex items-center justify-between gap-3">
                                    <div>
                                      <div className="text-[11px] font-bold text-slate-900">{cert.name}</div>
                                      <div className="text-[10px] text-slate-500">{cert.issuer} {cert.category ? `• ${cert.category}` : ''}</div>
                                    </div>
                                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-black text-amber-700">+{cert.score || 0}</span>
                                  </div>
                                ))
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
    </div>
  );
};

export default InstitutionExecutiveKpiSummary;
