import { loadPdf, loadXlsx } from '../utils/exportLibs';
import React, { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Line,
  Bar,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import {
  TrendingDown,
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Users,
  Search,
  Eye,
  X,
  FileSpreadsheet,
  FileText,
  Filter,
  GraduationCap,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch } from '../utils/api';

interface SemesterAgg {
  semester: number;
  semLabel: string;
  studentCount: number;
  avgSgpa: number;
  sgpaDistribution: {
    excellent: number;
    moderate: number;
    struggling: number;
    excellentPct: number;
    moderatePct: number;
    strugglingPct: number;
  };
  avgAttendance: number;
  lowAttendanceCount: number;
  lowAttendancePct: number;
  totalBacklogs: number;
  studentsWithBacklogs: number;
  backlogFreeStudents: number;
  compositeIndex: number;
}

interface StudentChangeRecord {
  studentId: string;
  rollNumber: string;
  name: string;
  department: string;
  year: number;
  section: string;
  fromValue: number;
  toValue: number;
  diff: number;
  status: string;
  isUnderperforming?: boolean;
}

interface UnderperformingStudent {
  studentId: string;
  rollNumber: string;
  name: string;
  department: string;
  year: number;
  section: string;
  sgpaFrom: number;
  sgpaTo: number;
  sgpaDiff: number;
  sgpaStatus: string;
  attFrom: number;
  attTo: number;
  attDiff: number;
  attStatus: string;
  backlogsFrom: number;
  backlogsTo: number;
  underperformFlags: string[];
  primaryReason: string;
  severity: 'HIGH' | 'MEDIUM';
}

interface AspectTransition {
  fromAvg: number;
  toAvg: number;
  delta: number;
  trend: string;
  improvedCount: number;
  improvedPct: number;
  criticalDropCount?: number;
  criticalDropPct?: number;
  moderateDeclineCount?: number;
  moderateDeclinePct?: number;
  marginalOkCount?: number;
  declinedCount: number;
  declinedPct: number;
  stableCount: number;
  stablePct: number;
  students: StudentChangeRecord[];
}

interface TransitionRecord {
  fromSem: number;
  toSem: number;
  transitionLabel: string;
  eligibleStudentsCount: number;
  aspects: {
    sgpa: AspectTransition;
    attendance: AspectTransition;
    backlogs: {
      fromTotal: number;
      toTotal: number;
      delta: number;
      trend: string;
      improvedCount: number;
      improvedPct: number;
      declinedCount: number;
      declinedPct: number;
      stableCount: number;
      stablePct: number;
      students: StudentChangeRecord[];
    };
    composite: {
      fromScore: number;
      toScore: number;
      delta: number;
      trend: string;
      momentumStatus: string;
    };
    underperformance?: {
      totalUnderperformingCount: number;
      criticalSgpaDropCount: number;
      attendanceDropCount: number;
      newBacklogsCount: number;
      students: UnderperformingStudent[];
    };
  };
}

export interface SemesterAspectsProgressionProps {
  department?: string;
  year?: string | number;
  section?: string;
  readOnly?: boolean;
  onSelectStudent?: (studentId: string) => void;
}

// ─── Custom Tooltip ──────────────────────────────────────────
const CustomProgressionTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      style={{
        background: 'rgba(15, 23, 42, 0.96)',
        border: '1px solid rgba(99, 102, 241, 0.4)',
        borderRadius: 10,
        padding: '12px 16px',
        fontSize: 12,
        color: '#f8fafc',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
        backdropFilter: 'blur(8px)',
        minWidth: 190,
      }}
    >
      <div className="font-bold text-indigo-300 pb-1.5 mb-2 border-b border-slate-700/80">
        <span>{label}</span>
      </div>
      <div className="space-y-1.5">
        {payload.map((p: any, i: number) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-300 text-xs">
              <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: p.color || p.fill }} />
              {p.name}:
            </span>
            <span className="font-mono font-bold text-white text-xs">
              {typeof p.value === 'number' ? (p.value % 1 === 0 ? p.value : p.value.toFixed(2)) : p.value}
              {p.unit || ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SemesterAspectsProgression: React.FC<SemesterAspectsProgressionProps> = ({
  department = 'ALL',
  year = 'ALL',
  section = 'ALL',
  readOnly = false,
  onSelectStudent,
}) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    semesters: SemesterAgg[];
    transitions: TransitionRecord[];
    summary: any;
  } | null>(null);

  const [activeAspect, setActiveAspect] = useState<'all' | 'sgpa' | 'attendance' | 'backlogs' | 'underperformance'>('all');
  const [selectedTransitionIdx, setSelectedTransitionIdx] = useState<number | null>(null);
  const [drilldownModalOpen, setDrilldownModalOpen] = useState(false);
  const [drilldownAspect, setDrilldownAspect] = useState<'sgpa' | 'attendance' | 'backlogs' | 'underperformance'>('sgpa');
  const [drilldownStatusFilter, setDrilldownStatusFilter] = useState<string>('ALL');
  const [drilldownSearch, setDrilldownSearch] = useState('');
  const [drilldownPage, setDrilldownPage] = useState(1);
  const pageSize = 15;

  // Fetch Semester Aspects Data (Sem 1 to Sem 6)
  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      setLoading(true);
      try {
        const queryParams = new URLSearchParams();
        if (department && department !== 'ALL') queryParams.append('department', department);
        if (year && year !== 'ALL') queryParams.append('year', String(year));
        if (section && section !== 'ALL') queryParams.append('section', String(section));

        const res = await apiFetch(`/analytics/semester-aspects-trend?${queryParams.toString()}`);
        if (isMounted) {
          setData(res);
          if (res?.transitions?.length > 0) {
            setSelectedTransitionIdx(res.transitions.length - 1);
          }
        }
      } catch (err) {
        console.error('Failed to load semester aspects progression data:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchData();
    return () => {
      isMounted = false;
    };
  }, [department, year, section]);

  const activeTransition = useMemo(() => {
    if (!data?.transitions || data.transitions.length === 0) return null;
    if (selectedTransitionIdx === null || selectedTransitionIdx < 0 || selectedTransitionIdx >= data.transitions.length) {
      return data.transitions[data.transitions.length - 1];
    }
    return data.transitions[selectedTransitionIdx];
  }, [data, selectedTransitionIdx]);

  const semRangeLabel = useMemo(() => {
    if (!data?.semesters || data.semesters.length === 0) return 'Sem 1 to 6';
    const first = data.semesters[0].semLabel;
    const last = data.semesters[data.semesters.length - 1].semLabel;
    return first === last ? first : `${first} to ${last}`;
  }, [data?.semesters]);

  // Filtered Students for Drill-down Modal
  const modalStudents = useMemo(() => {
    if (!activeTransition) return [];

    if (drilldownAspect === 'underperformance') {
      const underperfList = activeTransition.aspects.underperformance?.students || [];
      return underperfList.filter((s) => {
        const matchSearch =
          s.name.toLowerCase().includes(drilldownSearch.toLowerCase()) ||
          s.rollNumber.toLowerCase().includes(drilldownSearch.toLowerCase()) ||
          s.department.toLowerCase().includes(drilldownSearch.toLowerCase());

        let matchStatus = true;
        if (drilldownStatusFilter === 'CRITICAL_SGPA') {
          matchStatus = s.underperformFlags.includes('CRITICAL_SGPA_DROP');
        } else if (drilldownStatusFilter === 'ATTENDANCE_DROP') {
          matchStatus = s.underperformFlags.includes('ATTENDANCE_DROP');
        } else if (drilldownStatusFilter === 'NEW_BACKLOGS') {
          matchStatus = s.underperformFlags.includes('NEW_BACKLOGS');
        } else if (drilldownStatusFilter === 'HIGH_SEVERITY') {
          matchStatus = s.severity === 'HIGH';
        }
        return matchSearch && matchStatus;
      });
    }

    let studentsList: StudentChangeRecord[] = [];
    if (drilldownAspect === 'sgpa') studentsList = activeTransition.aspects.sgpa.students || [];
    else if (drilldownAspect === 'attendance') studentsList = activeTransition.aspects.attendance.students || [];
    else if (drilldownAspect === 'backlogs') studentsList = activeTransition.aspects.backlogs.students || [];

    return studentsList.filter((s) => {
      const matchSearch =
        s.name.toLowerCase().includes(drilldownSearch.toLowerCase()) ||
        s.rollNumber.toLowerCase().includes(drilldownSearch.toLowerCase()) ||
        s.department.toLowerCase().includes(drilldownSearch.toLowerCase());

      let matchStatus = true;
      if (drilldownStatusFilter === 'CRITICAL_DROP') {
        matchStatus = s.status === 'CRITICAL_DROP';
      } else if (drilldownStatusFilter === 'MODERATE_DECLINE') {
        matchStatus = s.status === 'MODERATE_DECLINE';
      } else if (drilldownStatusFilter === 'MARGINAL_DIP') {
        matchStatus = s.status === 'MARGINAL_DIP';
      } else if (drilldownStatusFilter === 'IMPROVED') {
        matchStatus = s.status === 'IMPROVED' || s.status === 'CLEARED';
      } else if (drilldownStatusFilter === 'DECLINED') {
        matchStatus = s.status === 'DECLINED' || s.status === 'CRITICAL_DROP' || s.status === 'MODERATE_DECLINE' || s.status === 'INCREASED';
      } else if (drilldownStatusFilter === 'STABLE') {
        matchStatus = s.status === 'STABLE' || s.status === 'MARGINAL_DIP';
      }
      return matchSearch && matchStatus;
    });
  }, [activeTransition, drilldownAspect, drilldownSearch, drilldownStatusFilter]);

  const paginatedStudents = useMemo(() => {
    const start = (drilldownPage - 1) * pageSize;
    return modalStudents.slice(start, start + pageSize);
  }, [modalStudents, drilldownPage]);

  const totalPages = Math.ceil(modalStudents.length / pageSize) || 1;

  // Export functions
  const handleExportExcel = async () => {
    if (!activeTransition) return;
    const aspectTitle = drilldownAspect.toUpperCase();
    const rows = modalStudents.map((s: any, idx) => ({
      '#': idx + 1,
      'Roll Number': s.rollNumber,
      'Student Name': s.name,
      Department: s.department,
      Year: `Year ${s.year}`,
      Section: s.section,
      [`From (Sem ${activeTransition.fromSem})`]: s.fromValue !== undefined ? s.fromValue : s.sgpaFrom,
      [`To (Sem ${activeTransition.toSem})`]: s.toValue !== undefined ? s.toValue : s.sgpaTo,
      Change: s.diff !== undefined ? (s.diff > 0 ? `+${s.diff}` : s.diff) : (s.sgpaDiff > 0 ? `+${s.sgpaDiff}` : s.sgpaDiff),
      Status: s.status || s.primaryReason || 'Underperforming',
    }));

    const XLSX = await loadXlsx();
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Progression_Drilldown');
    XLSX.writeFile(wb, `${aspectTitle}_${activeTransition.transitionLabel.replace(/\s+/g, '_')}_Drilldown.xlsx`);
  };

  const handleExportPDF = async () => {
    try {
      if (!activeTransition) {
        alert('No progression transition selected.');
        return;
      }
      if (!modalStudents || modalStudents.length === 0) {
        alert('No students found in the current drilldown.');
        return;
      }

      const { jsPDF, autoTable } = await loadPdf();
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const transitionTitle = activeTransition.transitionLabel || `Sem ${activeTransition.fromSem} to Sem ${activeTransition.toSem}`;
      const aspectTitle = drilldownAspect ? drilldownAspect.toUpperCase() : 'PROGRESSION';

      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(`Semester Progression Drill-Down: ${transitionTitle} (${aspectTitle})`, 40, 36);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Generated on: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()} | Total Students: ${modalStudents.length}`,
        40,
        50
      );

      const tableHeaders = [
        ['#', 'Roll Number', 'Student Name', 'Department', `Sem ${activeTransition.fromSem}`, `Sem ${activeTransition.toSem}`, 'Delta', 'Status / Flag']
      ];

      const tableBody = modalStudents.map((s: any, idx: number) => {
        const fromVal = s.fromValue !== undefined && s.fromValue !== null ? s.fromValue : (s.sgpaFrom !== undefined ? s.sgpaFrom : '-');
        const toVal = s.toValue !== undefined && s.toValue !== null ? s.toValue : (s.sgpaTo !== undefined ? s.sgpaTo : '-');
        const diffVal = s.diff !== undefined && s.diff !== null ? s.diff : s.sgpaDiff;
        let diffStr = '-';
        if (diffVal !== undefined && diffVal !== null && !isNaN(Number(diffVal))) {
          const num = Number(diffVal);
          diffStr = num > 0 ? `+${num.toFixed(2)}` : `${num.toFixed(2)}`;
        }

        const statusText = s.status || s.primaryReason || s.category || '-';

        return [
          String(idx + 1),
          String(s.rollNumber || '-'),
          String(s.name || '-'),
          String(s.department || '-'),
          String(fromVal),
          String(toVal),
          diffStr,
          String(statusText)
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
          cellPadding: 5.5,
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
          2: { cellWidth: 140, fontStyle: 'bold' },
          3: { cellWidth: 85 },
          4: { cellWidth: 65, halign: 'center' },
          5: { cellWidth: 65, halign: 'center' },
          6: { cellWidth: 60, halign: 'center' },
          7: { cellWidth: 'auto' },
        },
        didDrawPage: () => {
          const str = `Page ${doc.getNumberOfPages()}`;
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text(
            `VFSTR AEPS System - Progression Analytics Drilldown | ${str}`,
            40,
            doc.internal.pageSize.height - 16
          );
        },
      });

      const safeFilename = `${aspectTitle}_${transitionTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}_Report.pdf`;
      doc.save(safeFilename);
    } catch (err: any) {
      console.error('Error saving PDF:', err);
      alert(`Failed to save PDF report: ${err.message || 'Unknown error'}`);
    }
  };

  const openDrilldown = (aspect: 'sgpa' | 'attendance' | 'backlogs' | 'underperformance', filter = 'ALL') => {
    setDrilldownAspect(aspect);
    setDrilldownStatusFilter(filter);
    setDrilldownSearch('');
    setDrilldownPage(1);
    setDrilldownModalOpen(true);
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-8 flex flex-col items-center justify-center min-h-[360px]">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent mb-3" />
        <p className="text-xs font-semibold text-slate-500 tracking-wide">Calculating Semester-to-Semester Performance & Underperformance Trends (Sem 1 to 6)...</p>
      </div>
    );
  }

  if (!data || !data.semesters || data.semesters.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-8 text-center">
        <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto mb-2" />
        <p className="text-sm font-bold text-slate-700">No Semester-over-Semester progression data found</p>
        <p className="text-xs text-slate-400 mt-1">Check selected department or academic year filters.</p>
      </div>
    );
  }

  const { semesters, transitions, summary } = data || { semesters: [], transitions: [], summary: {} };

  return (
    <div className="space-y-6">
      {/* ── Main Section Header with Aspect Filter Tabs ── */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-lg border border-indigo-500/20">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-indigo-900/60">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 bg-indigo-500/20 rounded-xl border border-indigo-400/30 text-indigo-300 shadow-inner">
                <Activity className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-black tracking-tight flex items-center gap-2">
                  Semester-to-Semester Performance & Underperformance Hub
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 rounded-full uppercase tracking-wider">
                    {semRangeLabel}
                  </span>
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Tracks increases (↑), normal marginal variations (e.g. 8.0 → 7.9), and severe underperformance drops (e.g. 8.0 → 7.5 or below) across semesters.
                </p>
              </div>
            </div>
          </div>

          {/* High-Level Momentum Badges */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="bg-indigo-900/40 border border-indigo-500/30 px-3 py-1.5 rounded-xl text-right">
              <span className="text-[9px] uppercase font-bold text-indigo-300 tracking-wider block">Cohort Analyzed</span>
              <span className="text-sm font-extrabold text-white font-mono">{summary.totalStudentsAnalyzed} Students</span>
            </div>
            <div className="bg-emerald-950/40 border border-emerald-500/30 px-3 py-1.5 rounded-xl text-right">
              <span className="text-[9px] uppercase font-bold text-emerald-300 tracking-wider block">Peak Growth Sem</span>
              <span className="text-sm font-extrabold text-emerald-300 font-mono">{summary.fastestImprovingSem}</span>
            </div>
          </div>
        </div>

        {/* ── Aspect Navigation Tabs ── */}
        <div className="flex items-center gap-2 pt-4 flex-wrap">
          {[
            { id: 'all', label: 'All Aspects Composite', icon: Layers },
            { id: 'underperformance', label: 'Underperforming Students Radar', icon: ShieldAlert, badge: activeTransition?.aspects.underperformance?.totalUnderperformingCount },
            { id: 'sgpa', label: 'Academics (SGPA Progression)', icon: GraduationCap },
            { id: 'attendance', label: 'Attendance % Trajectory', icon: Activity },
            { id: 'backlogs', label: 'Backlogs & Clearances', icon: AlertTriangle },
          ].map((tab) => {
            const isSelected = activeAspect === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveAspect(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isSelected
                    ? tab.id === 'underperformance'
                      ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/30 ring-2 ring-rose-400'
                      : 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 ring-2 ring-indigo-400'
                    : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/60'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[9px] font-black">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Semester Transition Cards Carousel / Grid ── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600" />
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">
              Consecutive Semester Transitions (Sem 1 → Sem 6)
            </h3>
          </div>
          <span className="text-[11px] text-slate-500">
            Click any transition card to inspect exact student underperformance drops and grade shifts
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {transitions.map((tr, idx) => {
            const isSelected = selectedTransitionIdx === idx;
            const sgpaDelta = tr.aspects.sgpa.delta;
            const attDelta = tr.aspects.attendance.delta;
            const backlogDelta = tr.aspects.backlogs.delta;
            const isSgpaUp = sgpaDelta >= 0;
            const isAttUp = attDelta >= 0;
            const isBacklogResolved = backlogDelta <= 0;
            const underperfCount = tr.aspects.underperformance?.totalUnderperformingCount || 0;

            return (
              <div
                key={idx}
                onClick={() => setSelectedTransitionIdx(idx)}
                className={`p-4 rounded-xl border transition-all cursor-pointer relative overflow-hidden ${
                  isSelected
                    ? 'bg-gradient-to-b from-indigo-50/80 to-white border-indigo-500 shadow-md ring-2 ring-indigo-500/20'
                    : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-xs font-black text-slate-800 font-mono tracking-tight">{tr.transitionLabel}</span>
                  {underperfCount > 0 ? (
                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                      {underperfCount} Underperf
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {tr.eligibleStudentsCount} Students
                    </span>
                  )}
                </div>

                <div className="space-y-2 mt-3 text-xs">
                  {/* SGPA Delta */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1 text-[11px]">
                      <GraduationCap className="h-3 w-3 text-indigo-500" /> SGPA Avg:
                    </span>
                    <span
                      className={`font-mono font-bold flex items-center gap-0.5 text-xs ${
                        isSgpaUp ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {isSgpaUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                      {sgpaDelta > 0 ? `+${sgpaDelta}` : sgpaDelta}
                    </span>
                  </div>

                  {/* Attendance Delta */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1 text-[11px]">
                      <Activity className="h-3 w-3 text-cyan-500" /> Att Avg:
                    </span>
                    <span
                      className={`font-mono font-bold flex items-center gap-0.5 text-xs ${
                        isAttUp ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {isAttUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                      {attDelta > 0 ? `+${attDelta}%` : `${attDelta}%`}
                    </span>
                  </div>

                  {/* Backlogs Delta */}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1 text-[11px]">
                      <AlertTriangle className="h-3 w-3 text-amber-500" /> Backlogs:
                    </span>
                    <span
                      className={`font-mono font-bold text-xs ${
                        isBacklogResolved ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {backlogDelta < 0 ? `${backlogDelta} cleared` : backlogDelta > 0 ? `+${backlogDelta} added` : '0 change'}
                    </span>
                  </div>
                </div>

                {/* Mini Visual Student Distribution Bar */}
                <div className="mt-3 pt-2 border-t border-slate-100">
                  <div className="flex justify-between text-[9px] text-slate-400 mb-1">
                    <span className="text-emerald-600 font-bold">{tr.aspects.sgpa.improvedCount} Up</span>
                    <span className="text-slate-500 font-bold">{tr.aspects.sgpa.stableCount} Stable</span>
                    <span className="text-rose-600 font-bold">{tr.aspects.sgpa.declinedCount} Down</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 flex overflow-hidden">
                    <div
                      style={{ width: `${tr.aspects.sgpa.improvedPct}%` }}
                      className="bg-emerald-500 h-full"
                      title={`${tr.aspects.sgpa.improvedPct}% Improved`}
                    />
                    <div
                      style={{ width: `${tr.aspects.sgpa.stablePct}%` }}
                      className="bg-slate-300 h-full"
                      title={`${tr.aspects.sgpa.stablePct}% Stable`}
                    />
                    <div
                      style={{ width: `${tr.aspects.sgpa.declinedPct}%` }}
                      className="bg-rose-500 h-full"
                      title={`${tr.aspects.sgpa.declinedPct}% Declined`}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Active Transition Deep-Dive Banner ── */}
      {activeTransition && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-mono font-extrabold text-xs">
                  {activeTransition.transitionLabel}
                </span>
                <h4 className="text-sm font-bold text-slate-800">
                  Detailed Semester-to-Semester Performance & Underperformance Analysis
                </h4>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Comparing {activeTransition.eligibleStudentsCount} students between Semester {activeTransition.fromSem} and Semester {activeTransition.toSem}.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => openDrilldown('underperformance')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl border border-rose-200 transition-all cursor-pointer shadow-sm"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                Underperforming Students ({activeTransition.aspects.underperformance?.totalUnderperformingCount || 0})
              </button>
              <button
                onClick={() => openDrilldown('sgpa')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-xl border border-indigo-200 transition-all cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" /> All Students Roster
              </button>
            </div>
          </div>

          {/* ── Underperformance Breakdown Alert Grid ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* 1. Critical SGPA Drops */}
            <div
              onClick={() => openDrilldown('sgpa', 'CRITICAL_DROP')}
              className="bg-rose-50/70 border border-rose-200/80 rounded-xl p-3.5 hover:shadow-md transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-rose-800 tracking-wider flex items-center gap-1">
                  <TrendingDown className="h-3.5 w-3.5 text-rose-600" /> Critical Grade Drops
                </span>
                <span className="text-xs font-black text-rose-700 font-mono">
                  {activeTransition.aspects.sgpa.criticalDropCount || 0} Students
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-2 font-medium">
                Dropped by <span className="font-bold text-rose-700">≥0.50 SGPA</span> (e.g. 8.0 → 7.5 or below)
              </p>
              <div className="mt-2 text-[10px] text-rose-600 font-bold group-hover:underline flex items-center gap-1">
                Click to view students <ArrowUpRight className="h-3 w-3" />
              </div>
            </div>

            {/* 2. Marginal Dips (OK / Expected Variations) */}
            <div
              onClick={() => openDrilldown('sgpa', 'MARGINAL_DIP')}
              className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 hover:shadow-md transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-slate-700 tracking-wider flex items-center gap-1">
                  <Activity className="h-3.5 w-3.5 text-slate-500" /> Marginal Dips (OK)
                </span>
                <span className="text-xs font-black text-slate-800 font-mono">
                  {activeTransition.aspects.sgpa.marginalOkCount || 0} Students
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-2 font-medium">
                Minor dip of <span className="font-bold text-slate-700">≤0.10 SGPA</span> (e.g. 8.0 → 7.9) — Acceptable
              </p>
              <div className="mt-2 text-[10px] text-indigo-600 font-bold group-hover:underline flex items-center gap-1">
                Click to view students <ArrowUpRight className="h-3 w-3" />
              </div>
            </div>

            {/* 3. Attendance Drops */}
            <div
              onClick={() => openDrilldown('attendance', 'CRITICAL_DROP')}
              className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3.5 hover:shadow-md transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> Attendance Drops
                </span>
                <span className="text-xs font-black text-amber-800 font-mono">
                  {activeTransition.aspects.attendance.criticalDropCount || 0} Students
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-2 font-medium">
                Dropped by <span className="font-bold text-amber-700">≥5.0% Att</span> or fallen below 75%
              </p>
              <div className="mt-2 text-[10px] text-amber-700 font-bold group-hover:underline flex items-center gap-1">
                Click to view students <ArrowUpRight className="h-3 w-3" />
              </div>
            </div>

            {/* 4. New Incurred Backlogs */}
            <div
              onClick={() => openDrilldown('backlogs', 'DECLINED')}
              className="bg-purple-50/70 border border-purple-200/80 rounded-xl p-3.5 hover:shadow-md transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-purple-800 tracking-wider flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 text-purple-600" /> New Backlogs Incurred
                </span>
                <span className="text-xs font-black text-purple-800 font-mono">
                  {activeTransition.aspects.backlogs.declinedCount || 0} Students
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-2 font-medium">
                Students who accumulated <span className="font-bold text-purple-700">+1 or more arrears</span>
              </p>
              <div className="mt-2 text-[10px] text-purple-700 font-bold group-hover:underline flex items-center gap-1">
                Click to view students <ArrowUpRight className="h-3 w-3" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Main Graphical Trajectory Panels (Based on Active Aspect) ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
        {/* 1. ALL ASPECTS COMPOSITE GRAPH */}
        {activeAspect === 'all' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h4 className="text-sm font-black text-slate-800 tracking-tight flex items-center gap-2">
                  <Layers className="h-4 w-4 text-indigo-600" /> Multi-Aspect Progression Trajectory (Semesters 1 to 6)
                </h4>
                <p className="text-xs text-slate-500">
                  Simultaneous tracking of SGPA (0-10 Left Axis), Attendance % (0-100 Right Axis), Active Backlogs, and Overall Health Index.
                </p>
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={semesters} margin={{ top: 10, right: 30, left: 10, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="semLabel" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#cbd5e1' }} />
                  <YAxis
                    yAxisId="left"
                    domain={[0, 10]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickFormatter={(v) => `${v} GPA`}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip content={<CustomProgressionTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                  <ReferenceLine yAxisId="left" y={7.0} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: '7.0 GPA Target', fill: '#f59e0b', fontSize: 10 }} />
                  <ReferenceLine yAxisId="right" y={75} stroke="#06b6d4" strokeDasharray="4 4" label={{ value: '75% Min Att', fill: '#06b6d4', fontSize: 10 }} />

                  <Bar yAxisId="left" dataKey="totalBacklogs" name="Total Backlogs" fill="#f87171" opacity={0.65} barSize={24} radius={[4, 4, 0, 0]} />
                  <Line yAxisId="left" type="monotone" dataKey="avgSgpa" name="Avg SGPA" stroke="#6366f1" strokeWidth={3.5} dot={{ r: 5, fill: '#6366f1' }} activeDot={{ r: 8 }} />
                  <Line yAxisId="right" type="monotone" dataKey="avgAttendance" name="Avg Attendance %" stroke="#0ea5e9" strokeWidth={3} dot={{ r: 4, fill: '#0ea5e9' }} />
                  <Line yAxisId="right" type="monotone" dataKey="compositeIndex" name="Health Momentum Index" stroke="#10b981" strokeWidth={2.5} strokeDasharray="5 5" dot={{ r: 4, fill: '#10b981' }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* 2. UNDERPERFORMANCE RADAR TAB */}
        {activeAspect === 'underperformance' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h4 className="text-sm font-black text-rose-800 tracking-tight flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-600" /> Semester-to-Semester Underperformance Analysis
                </h4>
                <p className="text-xs text-slate-500">
                  Breakdown of students experiencing Critical Grade Drops (≥0.50 SGPA drop), Attendance drops, and newly incurred backlogs.
                </p>
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={transitions.map((t) => ({
                    transitionLabel: t.transitionLabel,
                    criticalSgpa: t.aspects.underperformance?.criticalSgpaDropCount || 0,
                    attendanceDrop: t.aspects.underperformance?.attendanceDropCount || 0,
                    newBacklogs: t.aspects.underperformance?.newBacklogsCount || 0,
                  }))}
                  margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="transitionLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip content={<CustomProgressionTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />

                  <Bar dataKey="criticalSgpa" name="Critical Grade Drops (≥0.5 SGPA Drop)" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="attendanceDrop" name="Attendance Drop (≥5% or <75%)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="newBacklogs" name="Incurred New Backlogs" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* 3. SGPA ACADEMICS GRAPH */}
        {activeAspect === 'sgpa' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h4 className="text-sm font-black text-slate-800 tracking-tight flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-indigo-600" /> Academic SGPA & Performance Tier Shifts ({semRangeLabel})
                </h4>
                <p className="text-xs text-slate-500">
                  Left Axis: Average SGPA | Right Axis: Percentage of Excellent (≥8.5), Moderate (5-8.49), and Struggling (&lt;5) students.
                </p>
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={semesters.map((s) => ({
                    semLabel: s.semLabel,
                    avgSgpa: s.avgSgpa,
                    excellentPct: s.sgpaDistribution.excellentPct,
                    moderatePct: s.sgpaDistribution.moderatePct,
                    strugglingPct: s.sgpaDistribution.strugglingPct,
                  }))}
                  margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="semLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis yAxisId="left" domain={[0, 10]} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v} SGPA`} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                  <Tooltip content={<CustomProgressionTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                  <ReferenceLine yAxisId="left" y={7.0} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: '7.0 Cutoff', fill: '#f59e0b', fontSize: 10 }} />

                  <Bar yAxisId="right" dataKey="excellentPct" name="Excellent (≥8.5) %" stackId="tier" fill="#10b981" opacity={0.8} />
                  <Bar yAxisId="right" dataKey="moderatePct" name="Moderate (5-8.49) %" stackId="tier" fill="#3b82f6" opacity={0.7} />
                  <Bar yAxisId="right" dataKey="strugglingPct" name="Struggling (<5) %" stackId="tier" fill="#ef4444" opacity={0.8} />
                  <Line yAxisId="left" type="monotone" dataKey="avgSgpa" name="Avg SGPA" stroke="#4f46e5" strokeWidth={4} dot={{ r: 6, fill: '#4f46e5' }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* 4. ATTENDANCE GRAPH */}
        {activeAspect === 'attendance' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h4 className="text-sm font-black text-slate-800 tracking-tight flex items-center gap-2">
                  <Activity className="h-4 w-4 text-cyan-600" /> Attendance Progression & At-Risk (&lt;75%) Students
                </h4>
                <p className="text-xs text-slate-500">
                  Left Axis: Average Attendance % | Right Axis: Percentage of students falling below the mandatory 75% attendance threshold.
                </p>
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={semesters.map((s) => ({
                    semLabel: s.semLabel,
                    avgAttendance: s.avgAttendance,
                    lowAttendancePct: s.lowAttendancePct,
                    lowAttendanceCount: s.lowAttendanceCount,
                  }))}
                  margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="semLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis yAxisId="left" domain={[50, 100]} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 50]} tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                  <Tooltip content={<CustomProgressionTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
                  <ReferenceLine yAxisId="left" y={75} stroke="#f59e0b" strokeWidth={2} strokeDasharray="4 4" label={{ value: '75% Minimum Threshold', fill: '#f59e0b', fontSize: 10 }} />

                  <Bar yAxisId="right" dataKey="lowAttendancePct" name="Below 75% Att Rate (%)" fill="#f43f5e" opacity={0.75} barSize={28} radius={[4, 4, 0, 0]} />
                  <Line yAxisId="left" type="monotone" dataKey="avgAttendance" name="Avg Attendance %" stroke="#06b6d4" strokeWidth={4} dot={{ r: 6, fill: '#06b6d4' }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* 5. BACKLOGS GRAPH */}
        {activeAspect === 'backlogs' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h4 className="text-sm font-black text-slate-800 tracking-tight flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" /> Active Backlogs Trend & Resolution Rate
                </h4>
                <p className="text-xs text-slate-500">
                  Total accumulated active backlogs per semester versus count of completely backlog-free students.
                </p>
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={semesters.map((s) => ({
                    semLabel: s.semLabel,
                    totalBacklogs: s.totalBacklogs,
                    studentsWithBacklogs: s.studentsWithBacklogs,
                    backlogFreeStudents: s.backlogFreeStudents,
                  }))}
                  margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="semLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip content={<CustomProgressionTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />

                  <Area yAxisId="left" type="monotone" dataKey="totalBacklogs" name="Total Active Backlogs" fill="#fed7aa" stroke="#f97316" strokeWidth={2} />
                  <Line yAxisId="left" type="monotone" dataKey="backlogFreeStudents" name="Backlog-Free Students" stroke="#10b981" strokeWidth={3} dot={{ r: 5, fill: '#10b981' }} />
                  <Line yAxisId="left" type="monotone" dataKey="studentsWithBacklogs" name="Students With Backlogs" stroke="#ef4444" strokeWidth={2.5} dot={{ r: 4, fill: '#ef4444' }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ── Student Movement Stacked Bar Chart for Transitions ── */}
        <div className="pt-6 border-t border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Users className="h-4 w-4 text-indigo-600" /> Student Progression Dynamics (Improved vs Stable vs Critical Drop)
              </h4>
              <p className="text-[11px] text-slate-500">
                Shows exact counts of students improving (green), maintaining stability/marginal dip (gray), and suffering critical drops (red).
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={transitions.map((t) => ({
                  transitionLabel: t.transitionLabel,
                  improved: t.aspects.sgpa.improvedCount,
                  stable: t.aspects.sgpa.stableCount,
                  declined: t.aspects.sgpa.declinedCount,
                }))}
                margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="transitionLabel" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip content={<CustomProgressionTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />

                <Bar dataKey="improved" name="Improved SGPA (>+0.1)" stackId="a" fill="#10b981" radius={[0, 0, 4, 4]} />
                <Bar dataKey="stable" name="Stable / Marginal Dip (≤0.1)" stackId="a" fill="#94a3b8" />
                <Bar dataKey="declined" name="Declined / Underperforming (<-0.1)" stackId="a" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ── Comprehensive Semester-by-Semester Matrix Table ({semRangeLabel}) ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 overflow-hidden">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h4 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-600" /> Semester Progression Performance Matrix ({semRangeLabel})
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Side-by-side comparison of active semesters ({semRangeLabel}) with health momentum scores.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-[10px] font-black uppercase text-slate-500 tracking-wider border-y border-slate-200">
              <tr>
                <th className="py-3 px-4">Semester</th>
                <th className="py-3 px-4">Student Count</th>
                <th className="py-3 px-4">Avg SGPA</th>
                <th className="py-3 px-4">Tier Distribution</th>
                <th className="py-3 px-4">Avg Attendance</th>
                <th className="py-3 px-4">Below 75% Att</th>
                <th className="py-3 px-4">Active Backlogs</th>
                <th className="py-3 px-4 text-center">Health Momentum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {semesters.map((s, i) => (
                <tr key={i} className="hover:bg-indigo-50/40 transition-colors">
                  <td className="py-3 px-4 font-bold text-slate-900 font-mono flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" /> {s.semLabel}
                  </td>
                  <td className="py-3 px-4 font-mono">{s.studentCount}</td>
                  <td className="py-3 px-4 font-bold text-indigo-700 font-mono text-sm">{s.avgSgpa}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1 text-[10px]">
                      <span className="text-emerald-700 font-bold">{s.sgpaDistribution.excellentPct}% Exc</span>
                      <span className="text-slate-300">|</span>
                      <span className="text-blue-700">{s.sgpaDistribution.moderatePct}% Mod</span>
                      <span className="text-slate-300">|</span>
                      <span className="text-rose-700 font-bold">{s.sgpaDistribution.strugglingPct}% Str</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-bold text-cyan-700 font-mono text-sm">{s.avgAttendance}%</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${s.lowAttendanceCount > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                      {s.lowAttendanceCount} students ({s.lowAttendancePct}%)
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-amber-800">{s.totalBacklogs}</td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                        s.compositeIndex >= 75
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : s.compositeIndex >= 60
                          ? 'bg-blue-100 text-blue-800 border border-blue-300'
                          : 'bg-rose-100 text-rose-800 border border-rose-300'
                      }`}
                    >
                      {s.compositeIndex} / 100
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Drill-Down Modal with Underperformance Details ── */}
      {drilldownModalOpen && activeTransition && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-indigo-500 text-white rounded text-xs font-mono font-bold">
                    {activeTransition.transitionLabel}
                  </span>
                  <h3 className="text-base font-bold">
                    {drilldownAspect === 'underperformance'
                      ? '🚨 Underperforming Students Roster'
                      : `Student Progression Roster: ${drilldownAspect.toUpperCase()}`}
                  </h3>
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Individual student score transitions between Semester {activeTransition.fromSem} and Semester {activeTransition.toSem}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!readOnly && (
                  <>
                    <button
                      onClick={handleExportExcel}
                      className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                      title="Export to Excel"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                    </button>
                    <button
                      onClick={handleExportPDF}
                      className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                      title="Export to PDF"
                    >
                      <FileText className="h-3.5 w-3.5" /> PDF
                    </button>
                  </>
                )}
                <button
                  onClick={() => setDrilldownModalOpen(false)}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition-all cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Modal Filter Toolbar */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-600 flex items-center gap-1">
                  <Filter className="h-3.5 w-3.5" /> View:
                </span>
                {[
                  { id: 'underperformance', label: '🚨 Underperforming' },
                  { id: 'sgpa', label: '🎓 SGPA' },
                  { id: 'attendance', label: '📊 Attendance' },
                  { id: 'backlogs', label: '⚠️ Backlogs' },
                ].map((asp) => (
                  <button
                    key={asp.id}
                    onClick={() => {
                      setDrilldownAspect(asp.id as any);
                      setDrilldownStatusFilter('ALL');
                      setDrilldownPage(1);
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      drilldownAspect === asp.id
                        ? asp.id === 'underperformance'
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {asp.label}
                  </button>
                ))}

                <span className="text-slate-300 ml-2">|</span>

                {/* Status sub-filters */}
                {drilldownAspect === 'underperformance' ? (
                  <>
                    <span className="text-xs font-bold text-slate-600 ml-1">Drop Type:</span>
                    {[
                      { id: 'ALL', label: 'All Risks' },
                      { id: 'CRITICAL_SGPA', label: 'Grade Drops (≥0.5 SGPA)' },
                      { id: 'ATTENDANCE_DROP', label: 'Att Drops' },
                      { id: 'NEW_BACKLOGS', label: 'New Backlogs' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        onClick={() => {
                          setDrilldownStatusFilter(st.id);
                          setDrilldownPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          drilldownStatusFilter === st.id
                            ? 'bg-slate-800 text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </>
                ) : drilldownAspect === 'sgpa' ? (
                  <>
                    <span className="text-xs font-bold text-slate-600 ml-1">Status:</span>
                    {[
                      { id: 'ALL', label: 'All' },
                      { id: 'CRITICAL_DROP', label: 'Critical Drop (≥0.5)' },
                      { id: 'MARGINAL_DIP', label: 'Marginal Dip (OK)' },
                      { id: 'IMPROVED', label: 'Improved' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        onClick={() => {
                          setDrilldownStatusFilter(st.id);
                          setDrilldownPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          drilldownStatusFilter === st.id
                            ? 'bg-slate-800 text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    <span className="text-xs font-bold text-slate-600 ml-1">Status:</span>
                    {[
                      { id: 'ALL', label: 'All' },
                      { id: 'DECLINED', label: 'Declined' },
                      { id: 'IMPROVED', label: 'Improved' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        onClick={() => {
                          setDrilldownStatusFilter(st.id);
                          setDrilldownPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          drilldownStatusFilter === st.id
                            ? 'bg-slate-800 text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </>
                )}
              </div>

              {/* Search Bar */}
              <div className="relative min-w-[220px]">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search name, roll no..."
                  value={drilldownSearch}
                  onChange={(e) => {
                    setDrilldownSearch(e.target.value);
                    setDrilldownPage(1);
                  }}
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 w-full"
                />
              </div>
            </div>

            {/* Modal Table Content */}
            <div className="overflow-y-auto flex-1 p-4">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-[10px] font-black uppercase text-slate-600 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">Roll No</th>
                    <th className="py-2.5 px-3">Student Name</th>
                    <th className="py-2.5 px-3">Dept</th>
                    <th className="py-2.5 px-3">Year / Sec</th>
                    {drilldownAspect === 'underperformance' ? (
                      <>
                        <th className="py-2.5 px-3">SGPA Shift</th>
                        <th className="py-2.5 px-3">Att Shift</th>
                        <th className="py-2.5 px-3">Backlogs</th>
                        <th className="py-2.5 px-3">Primary Underperformance Reason</th>
                        <th className="py-2.5 px-3">Severity</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2.5 px-3">Sem {activeTransition.fromSem}</th>
                        <th className="py-2.5 px-3">Sem {activeTransition.toSem}</th>
                        <th className="py-2.5 px-3">Delta</th>
                        <th className="py-2.5 px-3">Status</th>
                      </>
                    )}
                    {onSelectStudent && <th className="py-2.5 px-3 text-center">Profile</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {paginatedStudents.length > 0 ? (
                    paginatedStudents.map((st: any, i) => (
                      <tr key={i} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{st.rollNumber}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{st.name}</td>
                        <td className="py-2.5 px-3 text-slate-500">{st.department}</td>
                        <td className="py-2.5 px-3 text-slate-500">Y{st.year} - {st.section}</td>

                        {drilldownAspect === 'underperformance' ? (
                          <>
                            <td className="py-2.5 px-3 font-mono">
                              <span className="text-slate-500">{st.sgpaFrom}</span> →{' '}
                              <span className="font-bold text-slate-900">{st.sgpaTo}</span>{' '}
                              <span
                                className={`text-[10px] font-bold ${
                                  st.sgpaDiff <= -0.5
                                    ? 'text-rose-600'
                                    : st.sgpaDiff < 0
                                    ? 'text-amber-600'
                                    : 'text-emerald-600'
                                }`}
                              >
                                ({st.sgpaDiff > 0 ? `+${st.sgpaDiff}` : st.sgpaDiff})
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              <span className="text-slate-500">{st.attFrom}%</span> →{' '}
                              <span className="font-bold text-slate-900">{st.attTo}%</span>{' '}
                              <span
                                className={`text-[10px] font-bold ${
                                  st.attDiff <= -5 || st.attTo < 75 ? 'text-rose-600' : 'text-slate-500'
                                }`}
                              >
                                ({st.attDiff > 0 ? `+${st.attDiff}%` : `${st.attDiff}%`})
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              {st.backlogsTo > st.backlogsFrom ? (
                                <span className="text-rose-600 font-bold">+{st.backlogsTo - st.backlogsFrom} Arrears</span>
                              ) : (
                                <span className="text-slate-600">{st.backlogsTo} Total</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="text-rose-700 font-bold text-[11px] block">{st.primaryReason}</span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                  st.severity === 'HIGH'
                                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {st.severity === 'HIGH' ? '🚨 HIGH RISK' : '⚠️ ATTENTION'}
                              </span>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="py-2.5 px-3 font-mono text-slate-700">{st.fromValue}</td>
                            <td className="py-2.5 px-3 font-mono text-slate-900 font-bold">{st.toValue}</td>
                            <td className="py-2.5 px-3 font-mono font-bold">
                              <span
                                className={
                                  st.diff > 0
                                    ? 'text-emerald-600'
                                    : st.diff <= -0.5
                                    ? 'text-rose-600'
                                    : st.diff < 0
                                    ? 'text-amber-600'
                                    : 'text-slate-500'
                                }
                              >
                                {st.diff > 0 ? `+${st.diff}` : st.diff}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  st.status === 'IMPROVED' || st.status === 'CLEARED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : st.status === 'CRITICAL_DROP'
                                    ? 'bg-rose-100 text-rose-800 font-black'
                                    : st.status === 'MODERATE_DECLINE' || st.status === 'INCREASED'
                                    ? 'bg-amber-100 text-amber-800'
                                    : st.status === 'MARGINAL_DIP'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {st.status === 'CRITICAL_DROP'
                                  ? 'CRITICAL DROP (≥0.5)'
                                  : st.status === 'MARGINAL_DIP'
                                  ? 'MARGINAL DIP (OK)'
                                  : st.status}
                              </span>
                            </td>
                          </>
                        )}

                        {onSelectStudent && (
                          <td className="py-2.5 px-3 text-center">
                            <button
                              onClick={() => {
                                onSelectStudent(st.studentId);
                                setDrilldownModalOpen(false);
                              }}
                              className="p-1 rounded bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition-colors cursor-pointer"
                              title="View Student Full Profile"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400 italic">
                        No student records match the selected filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Pagination Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                Showing {modalStudents.length > 0 ? (drilldownPage - 1) * pageSize + 1 : 0} to{' '}
                {Math.min(drilldownPage * pageSize, modalStudents.length)} of {modalStudents.length} students
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={drilldownPage === 1}
                  onClick={() => setDrilldownPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded bg-white border border-slate-300 disabled:opacity-40 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Prev
                </button>
                <span className="font-bold text-slate-700 font-mono">
                  {drilldownPage} / {totalPages}
                </span>
                <button
                  disabled={drilldownPage >= totalPages}
                  onClick={() => setDrilldownPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded bg-white border border-slate-300 disabled:opacity-40 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
