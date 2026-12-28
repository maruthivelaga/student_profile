import React, { useState, useEffect, useRef, useMemo } from 'react';
import PageSkeleton from '../components/PageSkeleton';
import {
  FileCheck2,
  FileSpreadsheet,
  RefreshCw,
  Users,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search as SearchIcon,
  ChevronDown,
  Filter,
  ExternalLink,
  Layers,
  Eye,
  RotateCcw,
} from 'lucide-react';
import { apiFetch } from '../utils/api';

type CertKey = 'tenthMarks' | 'interMarks' | 'eamcetRank';
type CertFocus = 'ALL' | CertKey;
type OverallFilter = 'ALL' | 'ALL_UPLOADED' | 'PARTIAL' | 'NONE_UPLOADED';
type SingleCertFilter = 'ALL' | 'UPLOADED' | 'NOT_UPLOADED' | 'MARKS_ONLY';

interface CertificateDetail {
  uploaded: boolean;
  proofUrl: string;
  value: string;
  hasValueWithoutProof: boolean;
  reviewStatus: 'APPROVED' | 'REJECTED' | 'PENDING' | null;
  remarks: string;
  submittedAt: string | null;
}

interface StudentCertRow {
  id: string;
  rollNumber: string;
  name: string;
  email: string;
  year: number;
  section: string;
  department: string;
  branch: string;
  contactNumber: string;
  counselorName: string;
  certificates: Record<CertKey, CertificateDetail>;
  uploadedCount: number;
  missingCertificates: string[];
  overallStatus: 'ALL_UPLOADED' | 'PARTIAL' | 'NONE_UPLOADED';
}

interface SectionBreakdownRow {
  key: string;
  year: number;
  section: string;
  totalStudents: number;
  tenthUploaded: number;
  tenthMissing: number;
  interUploaded: number;
  interMissing: number;
  eamcetUploaded: number;
  eamcetMissing: number;
  allUploaded: number;
  partialUploaded: number;
  noneUploaded: number;
  uploadedAny: number;
  totalDocsUploaded: number;
  completionPct: number;
}

interface CertificateMonitorResponse {
  availableDepartments: string[];
  availableSections: string[];
  summary: {
    totalStudents: number;
    allUploadedCount: number;
    partialUploadedCount: number;
    noneUploadedCount: number;
    uploadedAnyCount: number;
    tenthUploadedCount: number;
    tenthMissingCount: number;
    interUploadedCount: number;
    interMissingCount: number;
    eamcetUploadedCount: number;
    eamcetMissingCount: number;
    totalCertificatesUploaded: number;
    totalCertificatesExpected: number;
    overallCompletionPct: number;
  };
  sectionBreakdown: SectionBreakdownRow[];
  students: StudentCertRow[];
}

const CERT_META: { key: CertKey; label: string; shortLabel: string; accent: string; softBg: string; border: string; bar: string }[] = [
  {
    key: 'tenthMarks',
    label: '10th Certificate',
    shortLabel: '10th',
    accent: 'text-indigo-700',
    softBg: 'from-indigo-50 to-white',
    border: 'border-indigo-200',
    bar: 'bg-indigo-600',
  },
  {
    key: 'interMarks',
    label: 'Inter Certificate',
    shortLabel: 'Inter',
    accent: 'text-blue-700',
    softBg: 'from-blue-50 to-white',
    border: 'border-blue-200',
    bar: 'bg-blue-600',
  },
  {
    key: 'eamcetRank',
    label: 'EAMCET Certificate',
    shortLabel: 'EAMCET',
    accent: 'text-emerald-700',
    softBg: 'from-emerald-50 to-white',
    border: 'border-emerald-200',
    bar: 'bg-emerald-600',
  },
];

const csvCell = (raw: unknown): string => {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

const pct = (part: number, total: number): number =>
  total > 0 ? Math.round((part / total) * 100) : 0;

export const CertificateUploadMonitor: React.FC = () => {
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL');
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [isSectionDropdownOpen, setIsSectionDropdownOpen] = useState<boolean>(false);
  const [certFocus, setCertFocus] = useState<CertFocus>('ALL');
  const [overallFilter, setOverallFilter] = useState<OverallFilter>('ALL');
  const [singleCertFilter, setSingleCertFilter] = useState<SingleCertFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showSectionTable, setShowSectionTable] = useState<boolean>(true);
  const [data, setData] = useState<CertificateMonitorResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const studentListRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef<number>(0);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsSectionDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadData = async () => {
    const requestId = ++requestIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (selectedYear !== 'ALL') params.append('year', selectedYear);
      if (selectedDepartment !== 'ALL') params.append('department', selectedDepartment);
      if (selectedSections.length > 0) params.append('section', selectedSections.join(','));

      const qs = params.toString();
      const res: CertificateMonitorResponse = await apiFetch(
        `/analytics/certificate-uploads${qs ? `?${qs}` : ''}`,
        { cache: 'no-store' }
      );
      if (requestId === requestIdRef.current) {
        setData(res);
      }
    } catch (err: any) {
      if (requestId === requestIdRef.current) {
        setError(err?.message || 'Failed to load certificate upload status.');
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedYear, selectedDepartment, selectedSections]);

  const availableSections = data?.availableSections || [];
  const availableDepartments = data?.availableDepartments || [];
  const summary = data?.summary;
  const students = data?.students || [];
  const sectionBreakdown = data?.sectionBreakdown || [];

  const handleToggleSection = (sec: string) => {
    setSelectedSections(prev =>
      prev.includes(sec) ? prev.filter(s => s !== sec) : [...prev, sec]
    );
  };

  const handleSelectAllSections = () => {
    setSelectedSections([]);
  };

  const handleInspectSection = (year: number, section: string) => {
    setSelectedYear(String(year));
    setSelectedSections([section]);
    setTimeout(() => {
      studentListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleResetFilters = () => {
    setSelectedYear('ALL');
    setSelectedDepartment('ALL');
    setSelectedSections([]);
    setCertFocus('ALL');
    setOverallFilter('ALL');
    setSingleCertFilter('ALL');
    setSearchQuery('');
  };

  const handleChangeCertFocus = (next: CertFocus) => {
    setCertFocus(next);
    setOverallFilter('ALL');
    setSingleCertFilter('ALL');
  };

  // Counts for single-certificate focus tabs
  const singleCertCounts = useMemo(() => {
    if (certFocus === 'ALL') return { all: 0, uploaded: 0, notUploaded: 0, marksOnly: 0 };
    let uploaded = 0;
    let marksOnly = 0;
    for (const st of students) {
      const c = st.certificates[certFocus];
      if (c.uploaded) uploaded++;
      else if (c.hasValueWithoutProof) marksOnly++;
    }
    return {
      all: students.length,
      uploaded,
      notUploaded: students.length - uploaded,
      marksOnly,
    };
  }, [students, certFocus]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return students.filter(st => {
      if (certFocus === 'ALL') {
        if (overallFilter !== 'ALL' && st.overallStatus !== overallFilter) return false;
      } else {
        const cert = st.certificates[certFocus];
        if (singleCertFilter === 'UPLOADED' && !cert.uploaded) return false;
        if (singleCertFilter === 'NOT_UPLOADED' && cert.uploaded) return false;
        if (singleCertFilter === 'MARKS_ONLY' && !cert.hasValueWithoutProof) return false;
      }

      if (q) {
        const matches =
          st.rollNumber.toLowerCase().includes(q) ||
          st.name.toLowerCase().includes(q) ||
          st.section.toLowerCase().includes(q) ||
          st.contactNumber.toLowerCase().includes(q) ||
          st.department.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [students, certFocus, overallFilter, singleCertFilter, searchQuery]);

  const downloadCSV = () => {
    if (filteredStudents.length === 0) return;

    const fullUrl = (path: string) => {
      if (!path) return '';
      if (/^https?:\/\//i.test(path)) return path;
      return `${window.location.origin}${path.startsWith('/') ? '' : '/'}${path}`;
    };

    const certStatusText = (c: CertificateDetail) =>
      c.uploaded ? 'Uploaded' : c.hasValueWithoutProof ? 'Marks Only (No File)' : 'Not Uploaded';

    const headers = [
      'S.No',
      'Roll Number',
      'Student Name',
      'Year',
      'Section',
      'Department',
      'Branch',
      '10th Certificate Status',
      '10th Marks',
      '10th Verification',
      '10th File Link',
      'Inter Certificate Status',
      'Inter Marks',
      'Inter Verification',
      'Inter File Link',
      'EAMCET Certificate Status',
      'EAMCET Rank',
      'EAMCET Verification',
      'EAMCET File Link',
      'Certificates Uploaded (Out of 3)',
      'Missing Certificates',
      'Contact Number',
    ];

    const rows = filteredStudents.map((st, idx) => [
      idx + 1,
      csvCell(st.rollNumber),
      csvCell(st.name),
      st.year,
      csvCell(st.section),
      csvCell(st.department),
      csvCell(st.branch),
      csvCell(certStatusText(st.certificates.tenthMarks)),
      csvCell(st.certificates.tenthMarks.value),
      csvCell(st.certificates.tenthMarks.reviewStatus || ''),
      csvCell(fullUrl(st.certificates.tenthMarks.proofUrl)),
      csvCell(certStatusText(st.certificates.interMarks)),
      csvCell(st.certificates.interMarks.value),
      csvCell(st.certificates.interMarks.reviewStatus || ''),
      csvCell(fullUrl(st.certificates.interMarks.proofUrl)),
      csvCell(certStatusText(st.certificates.eamcetRank)),
      csvCell(st.certificates.eamcetRank.value),
      csvCell(st.certificates.eamcetRank.reviewStatus || ''),
      csvCell(fullUrl(st.certificates.eamcetRank.proofUrl)),
      `${st.uploadedCount}/3`,
      csvCell(st.missingCertificates.join(', ') || 'None'),
      csvCell(st.contactNumber),
    ]);

    const secLabel = selectedSections.length > 0 ? selectedSections.join('-') : 'ALL';
    const focusLabel = certFocus === 'ALL' ? 'ALL_CERTS' : certFocus;
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Certificate_Uploads_Year_${selectedYear}_Sec_${secLabel}_${focusLabel}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderCertCell = (cert: CertificateDetail, label: string) => {
    if (cert.uploaded) {
      const reviewBadgeClass =
        cert.reviewStatus === 'APPROVED'
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : cert.reviewStatus === 'REJECTED'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-amber-50 text-amber-700 border-amber-200';
      const reviewLabel =
        cert.reviewStatus === 'APPROVED'
          ? 'Verified'
          : cert.reviewStatus === 'REJECTED'
          ? 'Rejected'
          : 'Pending Review';

      return (
        <div className="space-y-1 min-w-[125px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
              <CheckCircle2 className="h-3 w-3" /> Uploaded
            </span>
            <a
              href={cert.proofUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
              title={`View ${label} certificate`}
            >
              View <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${reviewBadgeClass}`}>
              {reviewLabel}
            </span>
            {cert.value && (
              <span className="text-[10px] text-slate-600 font-semibold truncate max-w-[90px]" title={cert.value}>
                {cert.value}
              </span>
            )}
          </div>
        </div>
      );
    }

    if (cert.hasValueWithoutProof) {
      return (
        <div className="space-y-1 min-w-[125px]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800">
            <AlertCircle className="h-3 w-3" /> No File
          </span>
          <div className="text-[10px] text-slate-500 font-medium">
            Entered: {cert.value}
          </div>
        </div>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700 whitespace-nowrap">
        <XCircle className="h-3 w-3" /> Not Uploaded
      </span>
    );
  };

  const getSectionDisplayText = () => {
    if (selectedSections.length === 0) return 'All Sections';
    if (selectedSections.length === 1) return `Section ${selectedSections[0]}`;
    return `${selectedSections.length} Sections`;
  };

  if (loading && !data) {
    return <PageSkeleton />;
  }

  const totalStudents = summary?.totalStudents || 0;
  const activeFilterActive =
    selectedYear !== 'ALL' || selectedDepartment !== 'ALL' || selectedSections.length > 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 text-white p-6 rounded-2xl shadow-xl flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="bg-amber-400 text-slate-950 font-black text-xs px-3 py-0.5 rounded-full uppercase tracking-wider inline-flex items-center gap-1">
              <FileCheck2 className="h-3.5 w-3.5" /> Admin Certificate Tracker
            </span>
          </div>
          <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
            10th, Inter &amp; EAMCET Certificate Uploads
          </h1>
          <p className="text-xs md:text-sm text-slate-300 mt-1">
            Track total uploads, section-wise completion, and exactly who has uploaded or not uploaded each certificate.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
          {/* Year Filter */}
          <div className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/20">
            <span className="text-[11px] font-bold text-slate-200 uppercase">Year:</span>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setSelectedSections([]);
              }}
              className="bg-slate-900 text-white text-xs font-bold rounded-lg px-2.5 py-1 border border-white/20 outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="ALL">All Years</option>
              <option value="1">1st Year</option>
              <option value="2">2nd Year</option>
              <option value="3">3rd Year</option>
              <option value="4">4th Year</option>
            </select>
          </div>

          {/* Department Filter (shown when multiple departments exist) */}
          {availableDepartments.length > 1 && (
            <div className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/20">
              <span className="text-[11px] font-bold text-slate-200 uppercase">Dept:</span>
              <select
                value={selectedDepartment}
                onChange={(e) => {
                  setSelectedDepartment(e.target.value);
                  setSelectedSections([]);
                }}
                className="bg-slate-900 text-white text-xs font-bold rounded-lg px-2.5 py-1 border border-white/20 outline-none focus:ring-2 focus:ring-amber-400 max-w-[140px]"
              >
                <option value="ALL">All Depts</option>
                {availableDepartments.map(dept => (
                  <option key={dept} value={dept}>{dept}</option>
                ))}
              </select>
            </div>
          )}

          {/* Section Multi-Select Dropdown */}
          <div className="relative flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/20" ref={dropdownRef}>
            <span className="text-[11px] font-bold text-slate-200 uppercase inline-flex items-center gap-1">
              <Filter className="h-3.5 w-3.5 text-amber-400" /> Section:
            </span>
            <button
              type="button"
              onClick={() => setIsSectionDropdownOpen(prev => !prev)}
              className="bg-slate-900 text-white text-xs font-bold rounded-lg px-3 py-1 border border-white/20 flex items-center gap-2 focus:ring-2 focus:ring-amber-400 hover:bg-slate-800 transition-colors"
            >
              <span>{getSectionDisplayText()}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isSectionDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {isSectionDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 p-2 text-white">
                <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-800 mb-1">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Select Sections</span>
                  {selectedSections.length > 0 && (
                    <button
                      onClick={handleSelectAllSections}
                      className="text-[10px] text-amber-400 hover:underline font-bold"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <label className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-slate-800 rounded-lg cursor-pointer text-xs font-bold text-amber-300 transition-colors">
                  <input
                    type="checkbox"
                    checked={selectedSections.length === 0}
                    onChange={handleSelectAllSections}
                    className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
                  />
                  <span>All Sections</span>
                </label>

                <div className="border-t border-slate-800 my-1" />

                <div className="max-h-52 overflow-y-auto space-y-0.5 pr-1">
                  {availableSections.length > 0 ? (
                    availableSections.map(sec => {
                      const isChecked = selectedSections.includes(sec);
                      return (
                        <label
                          key={sec}
                          className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg cursor-pointer text-xs font-semibold transition-colors ${
                            isChecked ? 'bg-indigo-950/80 text-white border border-indigo-500/30' : 'text-slate-300 hover:bg-slate-800/80'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleSection(sec)}
                            className="w-4 h-4 rounded accent-indigo-500 cursor-pointer"
                          />
                          <span>Section {sec}</span>
                        </label>
                      );
                    })
                  ) : (
                    <div className="text-center py-2 text-xs text-slate-400">No sections found</div>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={downloadCSV}
            disabled={filteredStudents.length === 0}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs px-4 py-2 rounded-xl shadow-lg transition-all active:scale-95"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export CSV
          </button>

          <button
            onClick={loadData}
            className="p-2 bg-white/10 hover:bg-white/20 rounded-xl text-white transition-all border border-white/20"
            title="Refresh latest upload data"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button onClick={loadData} className="text-rose-800 underline font-bold">Retry</button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Students */}
        <button
          type="button"
          onClick={() => handleChangeCertFocus('ALL')}
          className={`text-left bg-white p-4 rounded-xl border shadow-sm transition-all hover:shadow-md ${
            certFocus === 'ALL' ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'
          }`}
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Students</span>
              <p className="text-2xl font-black text-slate-900 mt-0.5">{totalStudents}</p>
            </div>
            <div className="bg-slate-100 text-slate-700 p-2.5 rounded-xl">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-[10px] font-bold text-slate-500">
              <span>Overall Uploads</span>
              <span>{summary?.totalCertificatesUploaded || 0}/{summary?.totalCertificatesExpected || 0} ({summary?.overallCompletionPct || 0}%)</span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-slate-800 rounded-full transition-all" style={{ width: `${summary?.overallCompletionPct || 0}%` }} />
            </div>
          </div>
        </button>

        {/* Per-Certificate Cards */}
        {CERT_META.map(meta => {
          const uploadedCount =
            meta.key === 'tenthMarks'
              ? summary?.tenthUploadedCount || 0
              : meta.key === 'interMarks'
              ? summary?.interUploadedCount || 0
              : summary?.eamcetUploadedCount || 0;
          const missingCount = Math.max(0, totalStudents - uploadedCount);
          const completion = pct(uploadedCount, totalStudents);
          const isSelected = certFocus === meta.key;

          return (
            <button
              key={meta.key}
              type="button"
              onClick={() => handleChangeCertFocus(isSelected ? 'ALL' : meta.key)}
              className={`text-left bg-gradient-to-br ${meta.softBg} p-4 rounded-xl border shadow-sm transition-all hover:shadow-md ${
                isSelected ? `${meta.border} ring-2 ring-offset-1 ring-indigo-500` : meta.border
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className={`text-[10px] font-bold uppercase tracking-wider block ${meta.accent}`}>
                    {meta.label}
                  </span>
                  <p className={`text-2xl font-black mt-0.5 ${meta.accent}`}>{uploadedCount}</p>
                </div>
                <span className={`text-[11px] font-black px-2 py-0.5 rounded-full bg-white border ${meta.border} ${meta.accent}`}>
                  {completion}%
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] font-bold">
                <span className="text-emerald-700">{uploadedCount} uploaded</span>
                <span className="text-rose-600">{missingCount} pending</span>
              </div>
              <div className="mt-1.5 w-full h-1.5 bg-white/80 rounded-full overflow-hidden border border-slate-200/60">
                <div className={`h-full rounded-full transition-all ${meta.bar}`} style={{ width: `${completion}%` }} />
              </div>
            </button>
          );
        })}

        {/* All 3 Uploaded Summary */}
        <div className="bg-gradient-to-br from-amber-50 to-white p-4 rounded-xl border border-amber-200 shadow-sm">
          <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">All 3 Uploaded</span>
          <p className="text-2xl font-black text-amber-800 mt-0.5">{summary?.allUploadedCount || 0}</p>
          <div className="mt-3 grid grid-cols-2 gap-1.5 text-[10px] font-bold">
            <span className="px-2 py-1 rounded-lg bg-amber-100/80 text-amber-900 text-center">
              {summary?.partialUploadedCount || 0} Partial
            </span>
            <span className="px-2 py-1 rounded-lg bg-rose-100 text-rose-700 text-center">
              {summary?.noneUploadedCount || 0} None
            </span>
          </div>
        </div>
      </div>

      {/* Section-wise Breakdown */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4.5 w-4.5 text-indigo-600" />
            <div>
              <h2 className="text-sm font-black text-slate-900">Section-wise Upload Breakdown</h2>
              <p className="text-[11px] text-slate-500">Click any section row to see exactly who uploaded and who did not.</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeFilterActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition-colors"
              >
                <RotateCcw className="h-3 w-3" /> Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSectionTable(prev => !prev)}
              className="text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors"
            >
              {showSectionTable ? 'Hide Table' : 'Show Table'}
            </button>
          </div>
        </div>

        {showSectionTable && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px]">
                <tr>
                  <th className="py-3 px-4">Year / Section</th>
                  <th className="py-3 px-3 text-center">Total</th>
                  <th className="py-3 px-3 text-center">10th (Up / Left)</th>
                  <th className="py-3 px-3 text-center">Inter (Up / Left)</th>
                  <th className="py-3 px-3 text-center">EAMCET (Up / Left)</th>
                  <th className="py-3 px-3 text-center">All 3</th>
                  <th className="py-3 px-3 text-center">Partial</th>
                  <th className="py-3 px-3 text-center">None</th>
                  <th className="py-3 px-3">Progress</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sectionBreakdown.length > 0 ? (
                  sectionBreakdown.map(row => {
                    const isFocusedSection =
                      selectedYear === String(row.year) &&
                      selectedSections.length === 1 &&
                      selectedSections[0] === row.section;

                    return (
                      <tr
                        key={row.key}
                        onClick={() => handleInspectSection(row.year, row.section)}
                        className={`cursor-pointer transition-colors ${
                          isFocusedSection ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4 font-extrabold text-slate-900 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                              Y{row.year}
                            </span>
                            <span>Section {row.section}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-slate-900">{row.totalStudents}</td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span className="font-extrabold text-emerald-700">{row.tenthUploaded}</span>
                          <span className="text-slate-400 mx-1">/</span>
                          <span className="font-bold text-rose-600">{row.tenthMissing}</span>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span className="font-extrabold text-emerald-700">{row.interUploaded}</span>
                          <span className="text-slate-400 mx-1">/</span>
                          <span className="font-bold text-rose-600">{row.interMissing}</span>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span className="font-extrabold text-emerald-700">{row.eamcetUploaded}</span>
                          <span className="text-slate-400 mx-1">/</span>
                          <span className="font-bold text-rose-600">{row.eamcetMissing}</span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px]">
                            {row.allUploaded}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-extrabold text-[11px]">
                            {row.partialUploaded}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-extrabold text-[11px]">
                            {row.noneUploaded}
                          </span>
                        </td>
                        <td className="py-3 px-3 min-w-[120px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  row.completionPct >= 80
                                    ? 'bg-emerald-500'
                                    : row.completionPct >= 40
                                    ? 'bg-amber-500'
                                    : 'bg-rose-500'
                                }`}
                                style={{ width: `${row.completionPct}%` }}
                              />
                            </div>
                            <span className="font-bold text-slate-700 text-[11px] w-9 text-right">{row.completionPct}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInspectSection(row.year, row.section);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] transition-colors"
                          >
                            <Eye className="h-3 w-3" /> View
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={10} className="text-center py-6 text-slate-400 font-semibold">
                      No sections match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student Details Container */}
      <div ref={studentListRef} className="bg-white p-4 md:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 scroll-mt-20">
        {/* Certificate Focus Switcher */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">Certificate:</span>
            {([
              { id: 'ALL', label: 'All 3 Certificates' },
              { id: 'tenthMarks', label: '10th Certificate' },
              { id: 'interMarks', label: 'Inter Certificate' },
              { id: 'eamcetRank', label: 'EAMCET Certificate' },
            ] as { id: CertFocus; label: string }[]).map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleChangeCertFocus(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                  certFocus === opt.id
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {selectedSections.length > 0 && (
            <div className="flex items-center gap-2 bg-indigo-50 border border-indigo-200 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-800">
              <span>
                {selectedYear !== 'ALL' ? `Year ${selectedYear} · ` : ''}
                {selectedSections.length === 1 ? `Section ${selectedSections[0]}` : `Sections: ${selectedSections.join(', ')}`}
              </span>
              <button
                type="button"
                onClick={() => setSelectedSections([])}
                className="text-indigo-600 hover:text-indigo-900 underline text-[11px]"
              >
                Show all
              </button>
            </div>
          )}
        </div>

        {/* Status Tabs + Search */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-t border-b border-slate-100 py-3">
          <div className="flex flex-wrap gap-2">
            {certFocus === 'ALL'
              ? ([
                  { id: 'ALL', label: `All Students (${totalStudents})` },
                  { id: 'ALL_UPLOADED', label: `All 3 Uploaded (${summary?.allUploadedCount || 0})` },
                  { id: 'PARTIAL', label: `Partial 1–2/3 (${summary?.partialUploadedCount || 0})` },
                  { id: 'NONE_UPLOADED', label: `None Uploaded (${summary?.noneUploadedCount || 0})` },
                ] as { id: OverallFilter; label: string }[]).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOverallFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      overallFilter === tab.id
                        ? 'bg-slate-900 text-white shadow-md'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))
              : ([
                  { id: 'ALL', label: `All (${singleCertCounts.all})` },
                  { id: 'UPLOADED', label: `Uploaded (${singleCertCounts.uploaded})` },
                  { id: 'NOT_UPLOADED', label: `Not Uploaded (${singleCertCounts.notUploaded})` },
                  { id: 'MARKS_ONLY', label: `No File / Marks Only (${singleCertCounts.marksOnly})` },
                ] as { id: SingleCertFilter; label: string }[]).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSingleCertFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      singleCertFilter === tab.id
                        ? 'bg-slate-900 text-white shadow-md'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
          </div>

          <div className="w-full md:w-72 relative">
            <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search Roll No, Name, Section..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Result Count */}
        <div className="text-[11px] font-semibold text-slate-500 flex items-center justify-between">
          <span>
            Showing <strong className="text-slate-800">{filteredStudents.length}</strong> of{' '}
            <strong className="text-slate-800">{students.length}</strong> students
          </span>
          {loading && <span className="text-indigo-600 font-bold">Refreshing...</span>}
        </div>

        {/* Student Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200 text-[10px]">
              <tr>
                <th className="py-3 px-3">S.No</th>
                <th className="py-3 px-3">Roll Number</th>
                <th className="py-3 px-3">Student Name</th>
                <th className="py-3 px-3">Year / Sec</th>
                {(certFocus === 'ALL' || certFocus === 'tenthMarks') && (
                  <th className="py-3 px-3">10th Memo</th>
                )}
                {(certFocus === 'ALL' || certFocus === 'interMarks') && (
                  <th className="py-3 px-3">Inter Memo</th>
                )}
                {(certFocus === 'ALL' || certFocus === 'eamcetRank') && (
                  <th className="py-3 px-3">EAMCET Rank Card</th>
                )}
                <th className="py-3 px-3 text-center">Uploaded</th>
                <th className="py-3 px-3">Missing</th>
                <th className="py-3 px-3">Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length > 0 ? (
                filteredStudents.map((st, idx) => (
                  <tr key={st.id} className="hover:bg-slate-50 transition-colors align-top">
                    <td className="py-3 px-3 font-mono font-semibold text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">{st.rollNumber}</td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-800">{st.name}</div>
                      {st.department && <div className="text-[10px] text-slate-400">{st.department}</div>}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="bg-slate-100 text-slate-700 font-extrabold px-2 py-0.5 rounded text-[11px]">
                        Y{st.year} | Sec {st.section}
                      </span>
                    </td>
                    {(certFocus === 'ALL' || certFocus === 'tenthMarks') && (
                      <td className="py-3 px-3">{renderCertCell(st.certificates.tenthMarks, '10th')}</td>
                    )}
                    {(certFocus === 'ALL' || certFocus === 'interMarks') && (
                      <td className="py-3 px-3">{renderCertCell(st.certificates.interMarks, 'Inter')}</td>
                    )}
                    {(certFocus === 'ALL' || certFocus === 'eamcetRank') && (
                      <td className="py-3 px-3">{renderCertCell(st.certificates.eamcetRank, 'EAMCET')}</td>
                    )}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                          st.uploadedCount === 3
                            ? 'bg-emerald-100 text-emerald-800'
                            : st.uploadedCount > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {st.uploadedCount}/3
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[11px]">
                      {st.missingCertificates.length === 0 ? (
                        <span className="text-emerald-700 font-bold">None</span>
                      ) : (
                        <span className="text-rose-600 font-semibold">{st.missingCertificates.join(', ')}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">{st.contactNumber}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={certFocus === 'ALL' ? 10 : 8} className="text-center py-8 text-slate-400 font-semibold">
                    No students match the selected filters or search query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default CertificateUploadMonitor;
