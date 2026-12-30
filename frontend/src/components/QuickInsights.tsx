import { loadXlsx } from '../utils/exportLibs';
import React, { useState, useMemo, useEffect } from "react";
import {
  Trophy, AlertTriangle, TrendingUp, TrendingDown,
  FolderX, Layers, BookOpen, X, Download, User,
  Search, ChevronUp, ChevronDown, ChevronsUpDown,
  ShieldCheck, Mail, Eye, FileText, ExternalLink,
  GraduationCap, Code, Award, Activity, Dumbbell,
  CheckCircle2, Shield
} from "lucide-react";
import { apiFetch } from "../utils/api";

interface QuickInsightStudent {
  id: string;
  name: string;
  email?: string;
  rollNumber: string;
  department?: string;
  section?: string;
  year?: number;
  cgpa?: number;
  attendancePct?: number;
  missedClasses?: number;
  projectCount?: number;
  certCount?: number;
  codingScore?: number;
  codingChallengeCount?: number;
  improvementJump?: number;
  cgpaDrop?: number;
  overallScore?: number;
  rank?: number;
  activeBacklogs?: number;
  fromScore?: number | null;
  toScore?: number | null;
  fromSem?: number | null;
  toSem?: number | null;
  scoreTransition?: string;
  lastSemester?: number;
  sgpa?: number;
  initialConcession?: number;
  currentConcession?: number;
  reason?: string;
  scholarshipEligible?: boolean;
  counselorName?: string;
  counselorEmpCode?: string;
  counselorPhone?: string;
  counselorEmail?: string;
}

export interface QuickInsightsData {
  topExcellent?: QuickInsightStudent[];
  lowestPerformers?: QuickInsightStudent[];
  improvedExceptionally?: QuickInsightStudent[];
  deteriorated?: QuickInsightStudent[];
  topCertified?: QuickInsightStudent[];
  noProjects?: QuickInsightStudent[];
  multiProjectStars?: QuickInsightStudent[];
  scholarshipSummary?: {
    totalRecipients: number;
    currentlyEligibleCount: number;
    currentlyLostCount: number;
    eligiblePct: number;
    lostPct: number;
    lostInLastUpdatedSemByYear: { year2: number; year3: number; year4: number };
    lostStudentsList: any[];
  };
}

export interface QuickInsightsProps {
  data: QuickInsightsData;
  readOnly?: boolean;
}

const CARDS = [
  {
    key: "scholarshipConcession" as const,
    icon: GraduationCap,
    label: "Fee Concession & Scholarship",
    desc: "Track maintainers, suspended recipients & last sem drops",
    gradient: "from-rose-50 via-pink-50 to-amber-50",
    iconBg: "bg-rose-100",
    iconColor: "text-rose-600",
    border: "border-rose-200",
    badge: "bg-rose-100 text-rose-800",
    btnColor: "text-rose-700",
    extraCol: { label: "Loss Reason", key: "reason", unit: "" },
  },
  {
    key: "topExcellent" as const,
    icon: Trophy,
    label: "Top 10% Excellent Students",
    desc: "Highest profile score — top 10% ranked",
    gradient: "from-amber-50 to-yellow-50",
    iconBg: "bg-amber-100",
    iconColor: "text-amber-600",
    border: "border-amber-200",
    badge: "bg-amber-100 text-amber-800",
    btnColor: "text-amber-700",
    extraCol: { label: "Profile Score", key: "overallScore", unit: " pts" },
  },
  {
    key: "lowestPerformers" as const,
    icon: AlertTriangle,
    label: "Top 10% Lowest Performance Students",
    desc: "Lowest profile score — top 10% ranked",
    gradient: "from-red-50 to-rose-50",
    iconBg: "bg-red-100",
    iconColor: "text-red-600",
    border: "border-red-200",
    badge: "bg-red-100 text-red-800",
    btnColor: "text-red-700",
    extraCol: { label: "Profile Score", key: "overallScore", unit: " pts" },
  },
  {
    key: "improvedExceptionally" as const,
    icon: TrendingUp,
    label: "Improved Exceptionally",
    desc: "CGPA jumped 1.0+ points semester-over-semester",
    gradient: "from-emerald-50 to-green-50",
    iconBg: "bg-emerald-100",
    iconColor: "text-emerald-600",
    border: "border-emerald-200",
    badge: "bg-emerald-100 text-emerald-800",
    btnColor: "text-emerald-700",
    extraCol: { label: "CGPA Hike", key: "improvementJump", unit: " pts" },
  },
  {
    key: "deteriorated" as const,
    icon: TrendingDown,
    label: "Deteriorated Students",
    desc: "Significant CGPA drop or critical attendance decline",
    gradient: "from-orange-50 to-amber-50",
    iconBg: "bg-orange-100",
    iconColor: "text-orange-600",
    border: "border-orange-200",
    badge: "bg-orange-100 text-orange-800",
    btnColor: "text-orange-700",
    extraCol: { label: "CGPA Drop", key: "cgpaDrop", unit: " pts" },
  },
  {
    key: "topCertified" as const,
    icon: BookOpen,
    label: "Top 20–30 Certified Students",
    desc: "20–30 students with highest courses & certifications",
    gradient: "from-blue-50 to-cyan-50",
    iconBg: "bg-blue-100",
    iconColor: "text-blue-600",
    border: "border-blue-200",
    badge: "bg-blue-100 text-blue-800",
    btnColor: "text-blue-700",
    extraCol: { label: "Certifications", key: "certCount", unit: " certs" },
  },
  {
    key: "noProjects" as const,
    icon: FolderX,
    label: "No Projects",
    desc: "Students with 0 approved project submissions",
    gradient: "from-slate-50 to-gray-50",
    iconBg: "bg-slate-100",
    iconColor: "text-slate-600",
    border: "border-slate-200",
    badge: "bg-slate-100 text-slate-800",
    btnColor: "text-slate-700",
    extraCol: { label: "Projects", key: "projectCount", unit: "" },
  },
  {
    key: "multiProjectStars" as const,
    icon: Layers,
    label: "Project Stars",
    desc: "Filter students with 1, 2, or 3+ approved projects",
    gradient: "from-indigo-50 to-blue-50",
    iconBg: "bg-indigo-100",
    iconColor: "text-indigo-600",
    border: "border-indigo-200",
    badge: "bg-indigo-100 text-indigo-800",
    btnColor: "text-indigo-700",
    extraCol: { label: "Projects", key: "projectCount", unit: "" },
  },
];

type SortDir = "asc" | "desc";
const SortIco: React.FC<{ f: string; sf: string; sd: SortDir }> = ({ f, sf, sd }) =>
  sf !== f ? <ChevronsUpDown className="h-3 w-3 text-slate-300 inline ml-0.5" /> :
  sd === "asc" ? <ChevronUp className="h-3 w-3 text-indigo-500 inline ml-0.5" /> :
  <ChevronDown className="h-3 w-3 text-indigo-500 inline ml-0.5" />;

// ─── Student Profile Detail View Modal ──────────────────────────────────────────
const StudentProfileModal: React.FC<{ student: QuickInsightStudent; onClose: () => void; readOnly?: boolean }> = ({ student, onClose }) => {
  const [profileData, setProfileData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [docPreview, setDocPreview] = useState<{ url: string; title: string } | null>(null);
  const [activeTab, setActiveTab] = useState<string>('ALL');

  useEffect(() => {
    const fetchDetail = async () => {
      try {
        setLoading(true);
        const res = await apiFetch(`/analytics/institution/kpi-student-profile?studentId=${encodeURIComponent(student.id)}`);
        setProfileData(res);
      } catch (err) {
        console.error("Failed to load student detailed profile", err);
      } finally {
        setLoading(false);
      }
    };
    if (student?.id) {
      fetchDetail();
    }
  }, [student.id]);

  const academics = profileData?.academics || profileData?.analytics?.academicTrend || [];
  const certs = profileData?.certifications || profileData?.analytics?.certifications || [];
  const projects = profileData?.projects || profileData?.analytics?.projects || [];
  const coding = profileData?.codingChallenges || profileData?.analytics?.codingChallenges || [];
  const coCurricular = profileData?.coCurriculars || profileData?.analytics?.coCurriculars || [];
  const extraCurricular = profileData?.extraCurriculars || profileData?.analytics?.extraCurriculars || [];
  const leadership = profileData?.leadershipActivities || profileData?.analytics?.leadershipActivities || [];
  const sports = profileData?.sportsActivities || profileData?.analytics?.sportsActivities || [];
  const cambridge = profileData?.cambridgeCertifications || profileData?.analytics?.cambridgeCertifications || [];
  const achievements = profileData?.achievements || profileData?.analytics?.achievements || [];
  const yearScores = profileData?.student?.yearScores || [];

  const totalAchievements = certs.length + projects.length + coding.length + coCurricular.length + extraCurricular.length + leadership.length + sports.length + cambridge.length + achievements.length;

  const cgpa = profileData?.student?.cgpa ?? profileData?.cgpa ?? student.cgpa ?? 0;
  const attendancePct = profileData?.student?.attendancePct ?? profileData?.attendancePct ?? student.attendancePct ?? 0;
  const overallScore = profileData?.student?.overallScore ?? profileData?.student?.profileScore ?? student.overallScore ?? 0;

  const resolveFileUrl = (item: any): string => {
    const raw = item?.fileUrl || item?.certificateFile || item?.proofDocument || item?.certificateUrl || item?.documentUrl || item?.appointmentLetter || '';
    if (!raw) return '';
    const str = String(raw).trim();
    if (str.startsWith('http://') || str.startsWith('https://')) return str;
    const cleanPath = str.startsWith('/') ? str : `/${str}`;
    const apiPrefix = (import.meta as any).env?.VITE_API_URL ? String((import.meta as any).env.VITE_API_URL).replace(/\/mad$/, '').replace(/\/api$/, '') : '';
    if (apiPrefix && !cleanPath.startsWith(apiPrefix)) {
      return `${apiPrefix}${cleanPath}`;
    }
    return cleanPath;
  };

  const tabs = [
    { key: 'ALL', label: 'All Records', count: totalAchievements, icon: Layers },
    { key: 'CERTS', label: 'Certifications', count: certs.length, icon: BookOpen },
    { key: 'PROJECTS', label: 'Projects', count: projects.length, icon: Layers },
    { key: 'CODING', label: 'Coding Challenges', count: coding.length, icon: Code },
    { key: 'CO_CURRICULAR', label: 'Co-Curricular', count: coCurricular.length, icon: Award },
    { key: 'EXTRA_CURRICULAR', label: 'Extra-Curricular', count: extraCurricular.length, icon: Activity },
    { key: 'LEADERSHIP', label: 'Leadership', count: leadership.length, icon: User },
    { key: 'SPORTS', label: 'Sports & Fitness', count: sports.length, icon: Dumbbell },
    { key: 'CAMBRIDGE', label: 'Cambridge', count: cambridge.length, icon: Shield },
  ];

  const renderItemCard = (item: any, defaultTitle: string, defaultIssuer: string, defaultCat: string) => {
    const fileUrl = resolveFileUrl(item);
    const title = item.title || item.name || item.certificateName || item.activityName || item.contestName || item.role || defaultTitle;
    const issuer = item.issuer || item.provider || item.organization || item.platform || item.organizationName || defaultIssuer;
    const category = item.category || item.certificateCategory || item.level || item.certificateLevel || defaultCat;
    const scoreVal = item.score !== undefined && item.score !== null ? Number(item.score) : 0;
    const yr = item.academicYear ? `Year ${item.academicYear}` : null;

    return (
      <div key={item._id || Math.random()} className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-xs flex items-start justify-between gap-3 hover:border-indigo-300 hover:shadow-sm transition-all">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-xs font-bold text-slate-900 truncate max-w-[280px]" title={title}>{title}</p>
            {yr && (
              <span className="px-1.5 py-0.2 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[9px] font-extrabold uppercase">
                {yr}
              </span>
            )}
            {scoreVal > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-black">
                +{scoreVal} pts
              </span>
            )}
          </div>
          <p className="text-[10px] text-slate-500 font-medium">
            <span className="font-semibold text-slate-700">{issuer}</span> &bull; {category}
            {item.rank && item.rank !== '—' && <span> &bull; Rank: {item.rank}</span>}
            {item.award && <span> &bull; Award: {item.award}</span>}
          </p>
          {item.description && (
            <p className="text-[10px] text-slate-400 line-clamp-1 italic">{item.description}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3" /> Approved
          </span>
          {fileUrl ? (
            <>
              <button
                onClick={() => setDocPreview({ url: fileUrl, title })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold shadow-xs transition-colors cursor-pointer"
                title="Preview Document"
              >
                <Eye className="h-3 w-3" /> Preview
              </button>
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[10px] font-bold shadow-xs transition-colors"
                title="Open Document in New Tab"
              >
                <ExternalLink className="h-3 w-3" />
              </a>
            </>
          ) : (
            <span className="text-[10px] text-slate-400 italic">No Proof</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6" style={{ background: "rgba(15,23,42,0.8)", backdropFilter: "blur(10px)" }}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden" style={{ animation: "qi-in 0.2s ease" }}>
        
        {/* Header banner */}
        <div className="bg-gradient-to-r from-[#0b1a50] to-[#1e3a8a] text-white p-5 flex items-start justify-between border-b border-blue-900/50">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-xl font-black text-amber-400 shadow-inner">
              {student.name?.charAt(0) || "S"}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-white">{student.name}</h2>
                <span className="px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-extrabold uppercase">
                  {student.rollNumber}
                </span>
              </div>
              <p className="text-xs text-blue-200 mt-0.5 flex flex-wrap items-center gap-2">
                <span>{student.department}</span>
                <span>&bull;</span>
                <span>Year {student.year || "—"}</span>
                <span>&bull;</span>
                <span>Sec {student.section || "—"}</span>
                {student.email && (
                  <>
                    <span>&bull;</span>
                    <span className="flex items-center gap-1 text-slate-300">
                      <Mail className="h-3 w-3" /> {student.email}
                    </span>
                  </>
                )}
              </p>
              
              {/* Counsellor Details Tag */}
              <div className="mt-2.5 inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-blue-950/60 border border-blue-400/30 text-xs">
                <span className="text-[10px] uppercase font-extrabold text-amber-300 flex items-center gap-1">
                  <User className="h-3 w-3" /> Counsellor:
                </span>
                <span className="font-bold text-white">
                  {profileData?.student?.counselorName || student.counselorName || "Not Assigned"}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 border-b border-slate-200">
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-100 text-purple-700"><Trophy className="h-5 w-5" /></div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Profile Score</span>
              <span className="text-base font-black text-purple-700">{overallScore} pts</span>
            </div>
          </div>
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-700"><GraduationCap className="h-5 w-5" /></div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">CGPA</span>
              <span className="text-base font-black text-emerald-700">{cgpa ? Number(cgpa).toFixed(2) : "—"}</span>
            </div>
          </div>
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-100 text-blue-700"><ShieldCheck className="h-5 w-5" /></div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Attendance (Y{student.year || 4})</span>
              <span className="text-base font-black text-blue-700">{attendancePct}%</span>
            </div>
          </div>
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700"><Award className="h-5 w-5" /></div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Verified Records</span>
              <span className="text-base font-black text-amber-700">{totalAchievements}</span>
            </div>
          </div>
        </div>

        {/* Quantified Year Scores Breakdown Banner */}
        {yearScores.length > 0 && (
          <div className="bg-slate-900 text-white px-5 py-3 border-b border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-black uppercase tracking-wider text-slate-200">Year Score Breakdown</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full md:w-auto">
              {[1, 2, 3, 4].map((yr) => {
                const yrObj = yearScores.find((y: any) => y.year === yr);
                const score = yrObj ? yrObj.score : 0;
                const isCurrent = student.year === yr;
                return (
                  <div key={yr} className={`px-3 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${isCurrent ? 'bg-indigo-900/80 border-indigo-400/60 ring-1 ring-indigo-400' : 'bg-slate-800/80 border-slate-700'}`}>
                    <span className="text-[10px] text-slate-400 font-bold uppercase">Year {yr}</span>
                    <span className="font-black text-white">{score} <span className="text-[9px] text-slate-400 font-normal">/ 100</span></span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Category Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 bg-slate-100/80 border-b border-slate-200 overflow-x-auto no-scrollbar">
          {tabs.filter(t => t.key === 'ALL' || t.count > 0).map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-200/80 border border-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black ${isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Scrollable details */}
        <div className="overflow-y-auto p-5 space-y-6 flex-1">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 space-y-3">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
              <span className="text-xs font-semibold">Loading full student profile & verified records...</span>
            </div>
          ) : (
            <>
              {/* Semester SGPAs */}
              {(activeTab === 'ALL') && academics.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <TrendingUp className="h-4 w-4 text-emerald-600" /> Semester Academics & SGPA Progression
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
                    {academics.map((ac: any) => (
                      <div key={ac._id || ac.semester} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-center">
                        <span className="text-[10px] font-bold text-slate-400 uppercase block">Sem {ac.semester}</span>
                        <span className="text-xs font-black text-slate-800">{ac.sgpa ? Number(ac.sgpa).toFixed(2) : (ac.avgCgpa ? Number(ac.avgCgpa).toFixed(2) : "—")}</span>
                        {(ac.activeBacklogs || ac.backlogs || 0) > 0 && (
                          <span className="text-[9px] text-red-600 font-bold block mt-0.5">{ac.activeBacklogs || ac.backlogs} backlogs</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Certifications & Online Courses */}
              {(activeTab === 'ALL' || activeTab === 'CERTS') && certs.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <BookOpen className="h-4 w-4 text-blue-600" /> Approved Courses & Certifications ({certs.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {certs.map((c: any) => renderItemCard(c, "Certification", "VFSTR", "Technical"))}
                  </div>
                </div>
              )}

              {/* Projects */}
              {(activeTab === 'ALL' || activeTab === 'PROJECTS') && projects.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-indigo-600" /> Approved Projects ({projects.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {projects.map((p: any) => renderItemCard(p, "Project", "Academic / Industry", "Project Submission"))}
                  </div>
                </div>
              )}

              {/* Coding Challenges */}
              {(activeTab === 'ALL' || activeTab === 'CODING') && coding.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Code className="h-4 w-4 text-amber-600" /> Coding Competitions & Challenges ({coding.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {coding.map((c: any) => renderItemCard(c, "Coding Challenge", "Competitive Programming", "Challenge"))}
                  </div>
                </div>
              )}

              {/* Co-Curricular */}
              {(activeTab === 'ALL' || activeTab === 'CO_CURRICULAR') && coCurricular.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-emerald-600" /> Co-Curricular Activities & Workshops ({coCurricular.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {coCurricular.map((c: any) => renderItemCard(c, "Co-Curricular Activity", "Technical Event", "Co-Curricular"))}
                  </div>
                </div>
              )}

              {/* Extra-Curricular */}
              {(activeTab === 'ALL' || activeTab === 'EXTRA_CURRICULAR') && extraCurricular.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Activity className="h-4 w-4 text-rose-600" /> Extra-Curricular & Cultural Activities ({extraCurricular.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {extraCurricular.map((e: any) => renderItemCard(e, "Extra-Curricular Activity", "Cultural / Arts / NSS", "Extra-Curricular"))}
                  </div>
                </div>
              )}

              {/* Leadership */}
              {(activeTab === 'ALL' || activeTab === 'LEADERSHIP') && leadership.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <User className="h-4 w-4 text-purple-600" /> Leadership & Responsibilities ({leadership.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {leadership.map((l: any) => renderItemCard(l, "Leadership Role", "Student Club / Association", "Leadership"))}
                  </div>
                </div>
              )}

              {/* Sports */}
              {(activeTab === 'ALL' || activeTab === 'SPORTS') && sports.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Dumbbell className="h-4 w-4 text-teal-600" /> Physical Fitness & Sports Records ({sports.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {sports.map((s: any) => renderItemCard(s, "Sports Activity", "Sports Tournament", "Sports / Fitness"))}
                  </div>
                </div>
              )}

              {/* Cambridge */}
              {(activeTab === 'ALL' || activeTab === 'CAMBRIDGE') && cambridge.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Shield className="h-4 w-4 text-cyan-600" /> Cambridge English Assessments ({cambridge.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {cambridge.map((c: any) => renderItemCard(c, "Cambridge Certificate", "Cambridge Assessment", "English Proficiency"))}
                  </div>
                </div>
              )}

              {/* General Achievements */}
              {(activeTab === 'ALL') && achievements.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Trophy className="h-4 w-4 text-amber-500" /> Other Awards & Achievements ({achievements.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {achievements.map((a: any) => renderItemCard(a, "Achievement", "VFSTR / External", "Award"))}
                  </div>
                </div>
              )}

              {totalAchievements === 0 && (
                <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-400 font-medium">
                  No approved student achievement or certification records uploaded yet.
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <span className="text-[10px] text-slate-400 font-medium">Viewing {totalAchievements} verified record(s) for {student.rollNumber}</span>
          <button onClick={onClose} className="px-4 py-1.5 text-xs font-bold text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-lg transition-colors cursor-pointer">
            Close
          </button>
        </div>
      </div>

      {/* Document Preview Lightbox */}
      {docPreview && (
        <div className="fixed inset-0 z-[20000] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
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

// ─── Modal Table Component ─────────────────────────────────────────────────────
const Modal: React.FC<{
  card: typeof CARDS[0];
  students: QuickInsightStudent[];
  scholarshipSummary?: any;
  onClose: () => void;
  readOnly?: boolean;
}> = ({ card, students, scholarshipSummary, onClose, readOnly = false }) => {
  const [search, setSearch] = useState("");
  const [sf, setSf] = useState("rank");
  const [sd, setSd] = useState<SortDir>("asc");
  const [projectFilter, setProjectFilter] = useState<"all" | "1" | "2" | "3+">("all");
  const [selectedStudentForProfile, setSelectedStudentForProfile] = useState<QuickInsightStudent | null>(null);

  const sort = (f: string) => {
    if (sf === f) setSd(p => p === "asc" ? "desc" : "asc");
    else { setSf(f); setSd("asc"); }
  };

  // Pre-filter by project count if on Project Stars card
  const projectScopedStudents = useMemo(() => {
    if (card.key !== "multiProjectStars") return students;
    if (projectFilter === "1") return students.filter(s => (s.projectCount || 0) === 1);
    if (projectFilter === "2") return students.filter(s => (s.projectCount || 0) === 2);
    if (projectFilter === "3+") return students.filter(s => (s.projectCount || 0) >= 3);
    return students;
  }, [students, card.key, projectFilter]);

  const count1 = useMemo(() => students.filter(s => (s.projectCount || 0) === 1).length, [students]);
  const count2 = useMemo(() => students.filter(s => (s.projectCount || 0) === 2).length, [students]);
  const count3Plus = useMemo(() => students.filter(s => (s.projectCount || 0) >= 3).length, [students]);

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    const r = projectScopedStudents.filter((s: any) =>
      !q ||
      s.name?.toLowerCase().includes(q) ||
      s.rollNumber?.toLowerCase().includes(q) ||
      s.section?.toLowerCase().includes(q) ||
      s.department?.toLowerCase().includes(q) ||
      s.counselorName?.toLowerCase().includes(q) ||
      s.counselorEmpCode?.toLowerCase().includes(q) ||
      s.reason?.toLowerCase().includes(q)
    );
    r.sort((a: any, b: any) => {
      const av = a[sf] ?? "";
      const bv = b[sf] ?? "";
      if (typeof av === "string") return sd === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      return sd === "asc" ? av - bv : bv - av;
    });
    return r;
  }, [projectScopedStudents, search, sf, sd]);

  const exportXlsx = async () => {
    const d = rows.map((s: any, i) => {
      const base: any = {
        "#": s.rank ?? i + 1,
        "Roll No": s.rollNumber,
        "Name": s.name,
        "Department": s.department || "",
        "Section": s.section || "",
        "Year": s.year ? "Year " + s.year : "",
        "Counsellor": s.counselorName || "Not Assigned",
      };

      if (card.key === "scholarshipConcession") {
        base["Last Evaluated Sem"] = s.lastSemester ? `Sem ${s.lastSemester}` : "";
        base["SGPA"] = s.sgpa ?? "";
        base["Active Backlogs"] = s.activeBacklogs ?? 0;
        base["Initial Concession"] = s.initialConcession ? `${s.initialConcession}%` : "";
        base["Current Concession"] = `${s.currentConcession || 0}%`;
        base["Status"] = s.scholarshipEligible ? "Eligible" : "Suspended";
        base["Loss Reason"] = s.reason || "";
      } else {
        base["CGPA"] = s.cgpa ?? "";
        base["Attendance %"] = s.attendancePct !== undefined ? s.attendancePct + "%" : "";
        if (card.key === "improvedExceptionally") {
          base["From CGPA"] = s.fromScore ?? "";
          base["To CGPA"] = s.toScore ?? "";
          base["Semester Hike"] = s.fromSem && s.toSem ? `Sem ${s.fromSem} → Sem ${s.toSem}` : "";
          base["CGPA Hike"] = s.improvementJump !== undefined ? `+${s.improvementJump} pts` : "";
        } else if (card.key === "deteriorated") {
          base["From CGPA"] = s.fromScore ?? "";
          base["To CGPA"] = s.toScore ?? "";
          base["Semester Drop"] = s.fromSem && s.toSem ? `Sem ${s.fromSem} → Sem ${s.toSem}` : "";
          base["CGPA Drop"] = s.cgpaDrop !== undefined ? `-${s.cgpaDrop} pts` : "";
        } else {
          base[card.extraCol.label] = (s as any)[card.extraCol.key] ?? "";
        }
      }

      return base;
    });

    const XLSX = await loadXlsx();
    const ws = XLSX.utils.json_to_sheet(d);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, card.key.slice(0, 31));
    const filterSuffix = card.key === "multiProjectStars" && projectFilter !== "all" ? `_${projectFilter}_projects` : "";
    XLSX.writeFile(wb, `${card.key}${filterSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const Th = ({ f, label }: { f: string; label: string }) => (
    <th onClick={() => sort(f)} className="px-3 py-2.5 text-left text-[10px] font-extrabold uppercase tracking-wider text-slate-500 cursor-pointer select-none hover:text-indigo-600 whitespace-nowrap">
      {label}<SortIco f={f} sf={sf} sd={sd} />
    </th>
  );

  const cc = (v?: number) => !v ? "" : v >= 8.5 ? "text-emerald-700 font-black" : v < 6 ? "text-red-600 font-bold" : "font-semibold";
  const ac = (v?: number) => !v ? "" : v < 75 ? "text-red-600 font-bold" : v >= 90 ? "text-emerald-700 font-bold" : "";

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6" style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(8px)" }}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden" style={{ animation: "qi-in 0.2s ease" }}>
        
        {/* Header */}
        <div className={"flex items-center justify-between px-5 py-4 bg-gradient-to-r " + card.gradient + " border-b border-slate-100"}>
          <div className="flex items-center gap-3">
            <div className={"p-2 rounded-xl " + card.iconBg + " " + card.iconColor}><card.icon className="h-5 w-5" /></div>
            <div>
              <h2 className="text-sm font-black text-slate-800">{card.label}</h2>
              <p className="text-[10px] text-slate-500">{card.desc} &middot; <strong>{rows.length}</strong> of {projectScopedStudents.length}</p>
            </div>
          </div>
          <div className="flex gap-2">
            {!readOnly && (
              <button onClick={exportXlsx} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition-all shadow cursor-pointer">
                <Download className="h-3 w-3" /> Export Excel
              </button>
            )}
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar & Project Filter Tabs */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="relative max-w-md w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name, roll no, section, dept, reason..."
              className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-indigo-400 shadow-sm"
            />
          </div>

          {/* Project count filter pills for Project Stars */}
          {card.key === "multiProjectStars" && (
            <div className="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl">
              <button
                onClick={() => setProjectFilter("all")}
                className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                  projectFilter === "all"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All (1+) ({students.length})
              </button>
              <button
                onClick={() => setProjectFilter("1")}
                className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                  projectFilter === "1"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                1 Project ({count1})
              </button>
              <button
                onClick={() => setProjectFilter("2")}
                className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                  projectFilter === "2"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                2 Projects ({count2})
              </button>
              <button
                onClick={() => setProjectFilter("3+")}
                className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                  projectFilter === "3+"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                3+ Projects ({count3Plus})
              </button>
            </div>
          )}
        </div>

        {/* Scholarship Insights Summary Banner */}
        {card.key === "scholarshipConcession" && scholarshipSummary && (
          <div className="bg-slate-50 p-4 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Recipients</span>
              <span className="text-base font-black text-slate-800">{scholarshipSummary.totalRecipients?.toLocaleString()}</span>
            </div>
            <div className="bg-white p-3 rounded-xl border border-emerald-200 shadow-2xs">
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">Maintaining Concession</span>
              <span className="text-base font-black text-emerald-700">{scholarshipSummary.currentlyEligibleCount?.toLocaleString()} ({scholarshipSummary.eligiblePct}%)</span>
            </div>
            <div className="bg-white p-3 rounded-xl border border-rose-200 shadow-2xs">
              <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider block">Suspended Concession</span>
              <span className="text-base font-black text-rose-700">{scholarshipSummary.currentlyLostCount?.toLocaleString()} ({scholarshipSummary.lostPct}%)</span>
            </div>
            <div className="bg-white p-3 rounded-xl border border-amber-200 shadow-2xs space-y-1">
              <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">Last Sem Drops (by Year)</span>
              <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-700">
                <span>Y2: <strong className="text-rose-600">{scholarshipSummary.lostInLastUpdatedSemByYear?.year2 ?? 0}</strong></span>
                <span>Y3: <strong className="text-rose-600">{scholarshipSummary.lostInLastUpdatedSemByYear?.year3 ?? 0}</strong></span>
                <span>Y4: <strong className="text-rose-600">{scholarshipSummary.lostInLastUpdatedSemByYear?.year4 ?? 0}</strong></span>
              </div>
            </div>
          </div>
        )}

        {/* Table Content */}
        <div className="overflow-auto flex-1">
          <table className="w-full text-xs border-separate border-spacing-0">
            <thead className="sticky top-0 bg-slate-50 z-10">
              <tr className="border-b border-slate-200">
                <Th f="rank" label="#" />
                <Th f="rollNumber" label="Roll No" />
                <Th f="name" label="Name" />
                <Th f="department" label="Dept" />
                <Th f="section" label="Sec" />
                <Th f="year" label="Yr" />
                <Th f="counselorName" label="Counsellor" />
                {card.key === "scholarshipConcession" ? (
                  <>
                    <Th f="lastSemester" label="Evaluated Sem" />
                    <Th f="sgpa" label="SGPA" />
                    <Th f="activeBacklogs" label="Backlogs" />
                    <Th f="initialConcession" label="Initial %" />
                    <Th f="reason" label="Loss Criteria & Reason" />
                  </>
                ) : (
                  <>
                    <Th f="cgpa" label="CGPA" />
                    <Th f="attendancePct" label="Att %" />
                    <Th f={card.extraCol.key} label={card.extraCol.label} />
                  </>
                )}
                <th className="px-4 py-2.5 text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Student Profile</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center py-14 text-slate-400 text-xs font-medium">
                    No students found matching current filters
                  </td>
                </tr>
              ) : (
                rows.map((s, i) => {
                  const ev = (s as any)[card.extraCol.key];

                  return (
                    <tr key={String(s.id) + i} className="border-b border-slate-100 hover:bg-indigo-50/40 transition-colors group">
                      <td className="px-3 py-2.5 text-slate-400 font-bold text-center w-10">{s.rank ?? i + 1}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-700 font-semibold">
                        <button
                          onClick={() => setSelectedStudentForProfile(s)}
                          className="hover:text-indigo-600 hover:underline font-bold text-left cursor-pointer"
                        >
                          {s.rollNumber}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-slate-800 font-semibold max-w-[150px] truncate">
                        <button
                          onClick={() => setSelectedStudentForProfile(s)}
                          className="hover:text-indigo-600 hover:underline text-left cursor-pointer truncate block w-full"
                        >
                          {s.name}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-slate-500 text-[10px] max-w-[90px] truncate">{s.department || "—"}</td>
                      <td className="px-3 py-2.5 text-slate-600 font-medium">{s.section || "—"}</td>
                      <td className="px-3 py-2.5 text-slate-500">{s.year ? "Y" + s.year : "—"}</td>
                      <td className="px-3 py-2.5 text-slate-700 max-w-[140px]">
                        {s.counselorName ? (
                          <span className="font-semibold text-slate-800 text-[11px] truncate block" title={s.counselorName}>
                            {s.counselorName}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[10px] italic">Not Assigned</span>
                        )}
                      </td>

                      {card.key === "scholarshipConcession" ? (
                        <>
                          <td className="px-3 py-2.5 font-bold text-slate-800 font-mono">Sem {s.lastSemester || "—"}</td>
                          <td className={"px-3 py-2.5 " + cc(s.sgpa)}>{s.sgpa ?? "—"}</td>
                          <td className="px-3 py-2.5">
                            {Number(s.activeBacklogs || 0) > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold text-[10px]">
                                {s.activeBacklogs} backlogs
                              </span>
                            ) : (
                              <span className="text-slate-400 font-semibold">0</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-bold text-slate-800">{s.initialConcession}%</td>
                          <td className="px-3 py-2.5 max-w-[240px]">
                            <div className="flex flex-col">
                              <span className="text-[11px] font-bold text-rose-700 flex items-center gap-1 truncate" title={s.reason}>
                                ⚠️ {s.reason || 'SGPA < 7.0 or Active Backlogs'}
                              </span>
                              <span className="text-[9px] text-slate-400 font-medium">Concession reduced from {s.initialConcession}% → 0%</span>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className={"px-3 py-2.5 " + cc(s.cgpa)}>{s.cgpa ?? "—"}</td>
                          <td className={"px-3 py-2.5 " + ac(s.attendancePct)}>{s.attendancePct !== undefined ? s.attendancePct + "%" : "—"}</td>

                          {/* Specialized Extra Column Display */}
                          <td className="px-3 py-2.5 font-bold">
                            {card.key === "improvedExceptionally" ? (
                              s.fromScore !== undefined && s.toScore !== undefined && s.fromScore !== null && s.toScore !== null ? (
                                <div className="flex flex-col">
                                  <span className="font-bold text-emerald-700 flex items-center gap-1">
                                    {s.fromScore.toFixed(2)} → {s.toScore.toFixed(2)}
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-extrabold">
                                      +{s.improvementJump?.toFixed(2)}
                                    </span>
                                  </span>
                                  {s.fromSem && s.toSem && (
                                    <span className="text-[9px] text-slate-400 font-semibold">
                                      Sem {s.fromSem} to Sem {s.toSem}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-emerald-700 font-bold">+{ev} pts</span>
                              )
                            ) : card.key === "deteriorated" ? (
                              s.fromScore !== undefined && s.toScore !== undefined && s.fromScore !== null && s.toScore !== null ? (
                                <div className="flex flex-col">
                                  <span className="font-bold text-red-600 flex items-center gap-1">
                                    {s.fromScore.toFixed(2)} → {s.toScore.toFixed(2)}
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-extrabold">
                                      -{s.cgpaDrop?.toFixed(2)}
                                    </span>
                                  </span>
                                  {s.fromSem && s.toSem && (
                                    <span className="text-[9px] text-slate-400 font-semibold">
                                      Sem {s.fromSem} to Sem {s.toSem}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-red-600 font-bold">-{ev} pts</span>
                              )
                            ) : card.key === "multiProjectStars" ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black bg-indigo-100 text-indigo-800">
                                {ev} {Number(ev) === 1 ? "project" : "projects"}
                              </span>
                            ) : card.key === "topCertified" ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black bg-blue-100 text-blue-800">
                                {ev} {Number(ev) === 1 ? "cert" : "certs"}
                              </span>
                            ) : (
                              <span className="text-indigo-700 font-bold">
                                {ev !== undefined ? ev + card.extraCol.unit : "—"}
                              </span>
                            )}
                          </td>
                        </>
                      )}

                      {/* Action Button: View Profile */}
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => setSelectedStudentForProfile(s)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white font-bold text-[11px] transition-all border border-indigo-200 hover:border-indigo-600 shadow-sm cursor-pointer whitespace-nowrap"
                        >
                          <User className="h-3 w-3" />
                          <span>View Profile</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <span className="text-[10px] text-slate-400">
            {rows.length} of {projectScopedStudents.length} shown
          </span>
          <button onClick={onClose} className="px-4 py-1.5 text-xs font-semibold text-slate-600 bg-slate-200 hover:bg-slate-300 rounded-lg transition-colors cursor-pointer">
            Close
          </button>
        </div>
      </div>

      {/* Render detailed student profile modal when a student is clicked */}
      {selectedStudentForProfile && (
        <StudentProfileModal
          student={selectedStudentForProfile}
          onClose={() => setSelectedStudentForProfile(null)}
          readOnly={readOnly}
        />
      )}

      <style>{`@keyframes qi-in{from{opacity:0;transform:translateY(18px) scale(0.97)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
};

const InsightCard: React.FC<{ cfg: typeof CARDS[0]; count: number; onClick: () => void }> = ({ cfg, count, onClick }) => {
  const Icon = cfg.icon;
  return (
    <button onClick={onClick} className={"w-full text-left rounded-2xl border " + cfg.border + " bg-gradient-to-br " + cfg.gradient + " p-4 hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 group cursor-pointer"}>
      <div className="flex items-start justify-between mb-3">
        <div className={"p-2 rounded-xl " + cfg.iconBg + " " + cfg.iconColor + " group-hover:scale-110 transition-transform duration-200"}>
          <Icon className="h-4 w-4" />
        </div>
        <span className={"text-[11px] font-black px-2 py-0.5 rounded-full " + cfg.badge}>
          {count.toLocaleString()}
        </span>
      </div>
      <p className="text-[11px] font-black text-slate-800 leading-tight mb-1">{cfg.label}</p>
      <p className="text-[10px] text-slate-500 leading-snug">{cfg.desc}</p>
      <p className={"mt-2.5 text-[10px] font-bold " + cfg.btnColor + " group-hover:underline"}>
        View Students {String.fromCharCode(8594)}
      </p>
    </button>
  );
};

export const QuickInsights: React.FC<QuickInsightsProps> = ({ data, readOnly = false }) => {
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return null;
  const activeCfg = CARDS.find(c => c.key === open);
  const activeStudents: QuickInsightStudent[] = open === "scholarshipConcession"
    ? (data.scholarshipSummary?.lostStudentsList || [])
    : open
    ? ((data as any)[open] || [])
    : [];

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="h-4 w-1 rounded-full bg-gradient-to-b from-indigo-500 to-purple-500" />
        <span className="text-[11px] font-black text-slate-700 uppercase tracking-widest">Quick Insights</span>
        <span className="text-[10px] text-slate-400">one-click student analytics</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8 gap-3">
        {CARDS.map(cfg => {
          const count = cfg.key === "scholarshipConcession"
            ? (data.scholarshipSummary?.currentlyLostCount || 0)
            : ((data as any)[cfg.key] || []).length;
          return (
            <InsightCard
              key={cfg.key}
              cfg={cfg}
              count={count}
              onClick={() => setOpen(cfg.key)}
            />
          );
        })}
      </div>
      {open && activeCfg && (
        <Modal
          card={activeCfg}
          students={activeStudents}
          scholarshipSummary={data.scholarshipSummary}
          onClose={() => setOpen(null)}
          readOnly={readOnly}
        />
      )}
    </section>
  );
};

const RADIAL_INSIGHT_POSITIONS = [
  { key: "topCertified", x: 50, y: 10 },
  { key: "scholarshipConcession", x: 75, y: 23 },
  { key: "multiProjectStars", x: 81, y: 50 },
  { key: "lowestPerformers", x: 75, y: 77 },
  { key: "improvedExceptionally", x: 25, y: 77 },
  { key: "noProjects", x: 50, y: 90 },
  { key: "deteriorated", x: 25, y: 23 },
  { key: "topExcellent", x: 19, y: 50 },
] as const;

export const QuickInsightsRadial: React.FC<QuickInsightsProps> = ({ data, readOnly = false }) => {
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return null;

  const activeCfg = CARDS.find(card => card.key === open);
  const activeStudents: QuickInsightStudent[] = open === "scholarshipConcession"
    ? (data.scholarshipSummary?.lostStudentsList || [])
    : open
      ? ((data as any)[open] || [])
      : [];

  return (
    <>
      <div className="relative isolate flex min-h-[34rem] flex-1 items-center justify-center overflow-hidden rounded-3xl border border-indigo-100 bg-[radial-gradient(ellipse_at_center,_rgba(224,231,255,0.7),_rgba(255,255,255,0.98)_62%)] p-3 sm:p-5">
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-60" aria-hidden="true">
          <div className="h-[78%] aspect-square rounded-full border border-dashed border-indigo-200" />
          <div className="absolute h-[58%] aspect-square rounded-full border border-dotted border-violet-200" />
        </div>
        <div className="relative min-h-[31rem] w-full max-w-[42rem] self-stretch">
          {RADIAL_INSIGHT_POSITIONS.map(({ key, x, y }) => {
            const cfg = CARDS.find(card => card.key === key);
            if (!cfg) return null;
            const Icon = cfg.icon;
            const count = key === "scholarshipConcession"
              ? (data.scholarshipSummary?.currentlyLostCount || 0)
              : ((data as any)[key] || []).length;

            return (
              <button
                key={key}
                type="button"
                onClick={() => setOpen(key)}
                aria-label={`${cfg.label}, ${count} students`}
                style={{ left: `${x}%`, top: `${y}%`, transform: "translate(-50%, -50%)" }}
                className="group absolute z-10 flex w-28 flex-col items-center gap-2 rounded-2xl px-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 sm:w-36"
              >
                <span className={`relative flex h-[4.25rem] w-[4.25rem] shrink-0 items-center justify-center rounded-full border-2 border-dotted ${cfg.border} bg-white/95 shadow-sm transition-all group-hover:scale-105 group-hover:shadow-lg sm:h-[5.25rem] sm:w-[5.25rem]`}>
                  <span className={`flex h-12 w-12 items-center justify-center rounded-full ${cfg.iconBg} ${cfg.iconColor} sm:h-14 sm:w-14`}>
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.8} />
                  </span>
                  <span className={`absolute -right-1 -top-1 min-w-6 rounded-full px-1 py-0.5 text-[9px] font-black shadow-sm ${cfg.badge}`}>
                    {count.toLocaleString()}
                  </span>
                </span>
                <span className="max-w-36 text-[10px] font-bold leading-tight text-slate-700 group-hover:text-indigo-700 sm:text-xs">
                  {cfg.label}
                </span>
              </button>
            );
          })}
          <div className="absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center">
            <div className="flex h-[4.25rem] w-[4.25rem] items-center justify-center rounded-full border-2 border-dotted border-indigo-400 bg-white shadow-[0_8px_24px_rgba(79,70,229,0.16)] sm:h-[5.25rem] sm:w-[5.25rem]">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-500 text-white shadow-inner sm:h-14 sm:w-14">
                <GraduationCap className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={1.8} />
              </div>
            </div>
            <span className="mt-2 text-sm font-black tracking-wide text-indigo-950 sm:text-base">AEPS</span>
            <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-500 sm:text-[10px]">Quick Insights</span>
          </div>
        </div>
      </div>
      {open && activeCfg && (
        <Modal
          card={activeCfg}
          students={activeStudents}
          scholarshipSummary={data.scholarshipSummary}
          onClose={() => setOpen(null)}
          readOnly={readOnly}
        />
      )}
    </>
  );
};

export default QuickInsights;