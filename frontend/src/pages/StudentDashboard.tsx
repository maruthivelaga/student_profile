import React, { useState, useEffect, useRef } from 'react';
import PageSkeleton from '../components/PageSkeleton';
import { motion } from 'framer-motion';
import { useSelector, useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { setCurrentAcademicYear } from '../store/authSlice';
import type { RootState } from '../store';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  ReferenceLine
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
  TrendingUp,
  AlertTriangle
} from 'lucide-react';
import { apiFetch, getCachedData, clearApiCache } from '../utils/api';
import StudentAchievementCenter from '../components/StudentAchievementCenter';
import SubmittedAchievementsModal from '../components/SubmittedAchievementsModal';

const SGPAProgressionChart: React.FC<{ data: any[] }> = React.memo(({ data }) => {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 20, left: -25, bottom: 5 }}>
        <defs>
          <linearGradient id="colorSgpa" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
            <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2ff" vertical={false} />
        <XAxis dataKey="semester" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `Sem ${v}`} />
        <YAxis domain={[0, 10]} stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '12px', fontSize: '11px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
        <Area
          type="monotone"
          dataKey="sgpa"
          name="SGPA"
          stroke="#6366f1"
          strokeWidth={3}
          fillOpacity={1}
          fill="url(#colorSgpa)"
          dot={{ r: 5, fill: '#4f46e5', strokeWidth: 2, stroke: '#ffffff' }}
          activeDot={{ r: 7 }}
          isAnimationActive={true}
          animationDuration={1500}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
});

const SubjectAttendanceChart: React.FC<{ data: any[] }> = React.memo(({ data }) => {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 10, left: -25, bottom: 35 }}>
        <defs>
          <linearGradient id="colorAttd" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#6366f1" stopOpacity={1} />
            <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.75} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2ff" vertical={false} />
        <XAxis dataKey="name" padding={{ left: 24 }} stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} interval={0} angle={-25} textAnchor="end" height={50} />
        <YAxis domain={[0, 100]} stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '12px', fontSize: '11px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
        <ReferenceLine y={75} stroke="#f59e0b" strokeDasharray="4 4" />
        <Bar
          dataKey="attendancePct"
          name="Attendance %"
          fill="url(#colorAttd)"
          radius={[6, 6, 0, 0]}
          isAnimationActive={true}
          animationDuration={1500}
        />
      </BarChart>
    </ResponsiveContainer>
  );
});

const CARD = 'rounded-2xl border border-slate-200/70 bg-white shadow-sm shadow-indigo-950/5 transition hover:shadow-lg hover:shadow-indigo-500/10';

const SectionHeading: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <div>
    <h2 className="text-base font-extrabold tracking-tight text-slate-900">{title}</h2>
    <p className="text-xs text-slate-500">{subtitle}</p>
  </div>
);

const CardTitle: React.FC<{ icon: React.ElementType; title: string; children?: React.ReactNode }> = ({ icon: Icon, title, children }) => (
  <h3 className="mb-4 flex items-center gap-2.5 text-sm font-extrabold text-slate-900">
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
      <Icon className="h-4 w-4" />
    </span>
    {title}
    {children}
  </h3>
);

const EmptyState: React.FC<{ icon: React.ElementType; message: string; className?: string }> = ({ icon: Icon, message, className = 'h-full' }) => (
  <div className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center ${className}`}>
    <Icon className="h-6 w-6 text-slate-300" />
    <p className="text-xs text-slate-500">{message}</p>
  </div>
);

export const StudentDashboard: React.FC = () => {
  const dispatch = useDispatch();
  const currentAcademicYear = useSelector((state: RootState) => state.auth.currentAcademicYear);

  const cachedData = getCachedData('/analytics/student/dashboard');
  const cachedScore = getCachedData('/scoring/my-score');

  const [data, setData] = useState<any>(cachedData || null);
  const [scoreData, setScoreData] = useState<any>(cachedScore || null);
  const [loading, setLoading] = useState(!cachedData);
  const [showAchievementCenter, setShowAchievementCenter] = useState(false);
  const [showSubmittedModal, setShowSubmittedModal] = useState(false);
  const userName = useSelector((state: RootState) => state.auth.user?.name);
  const achievementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showAchievementCenter) {
      achievementRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [showAchievementCenter]);

  const fetchDashboardData = async (isInitial = false) => {
    try {
      const cached = getCachedData('/analytics/student/dashboard');
      if (isInitial && !cached) {
        setLoading(true);
      }
      const res = await apiFetch('/analytics/student/dashboard');
      setData(res);
      try {
        const scoreRes = await apiFetch('/scoring/my-score');
        setScoreData(scoreRes);
      } catch (scoreErr) {
        console.error('Failed to fetch profile scoring:', scoreErr);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    clearApiCache();
    fetchDashboardData(true);
    const interval = setInterval(() => fetchDashboardData(false), 60000);

    const handleDashboardRefresh = () => {
      fetchDashboardData(false);
    };
    window.addEventListener('dashboard-refresh', handleDashboardRefresh);

    return () => {
      clearInterval(interval);
      window.removeEventListener('dashboard-refresh', handleDashboardRefresh);
    };
  }, [currentAcademicYear]);

  if (loading && !data) {
    return <PageSkeleton />;
  }

  const summary = data?.summary || {};
  const recentAchievements = data?.recentAchievements || [];
  const rejectedSubmissions = data?.rejectedSubmissions || [];
  const isEligible = (Number(summary.cgpa) || 0) >= 7.0 && (summary.activeBacklogs || 0) === 0 && (Number(summary.attendancePct) || 0) >= 75;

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

  const overallScore = Number(scoreData?.overallScore) || 0;
  const activeYearScore = scoreData?.yearScores?.find((y: any) => y.year === currentAcademicYear)?.score ?? 0;
  const ringLength = 2 * Math.PI * 52;
  const ringOffset = ringLength * (1 - Math.min(Math.max(overallScore, 0), 100) / 100);
  const completion = summary.profileCompletion || 0;
  const backlogs = summary.activeBacklogs ?? 0;

  const kpis = [
    {
      label: 'CGPA',
      value: summary.cgpa || 'N/A',
      icon: GraduationCap,
      tone: 'from-indigo-600 to-blue-500',
      note: summary.activeBacklogs === 0 ? 'Good Standing' : 'Active Backlogs',
      good: summary.activeBacklogs === 0,
    },
    {
      label: 'Attendance',
      value: summary.attendancePct !== undefined ? `${summary.attendancePct}%` : 'N/A',
      icon: Users,
      tone: 'from-blue-600 to-cyan-500',
      note: summary.attendancePct >= 75 ? 'Compliance Safe' : 'Attendance Shortage',
      good: summary.attendancePct >= 75,
    },
    {
      label: 'Active Backlogs',
      value: backlogs,
      icon: AlertTriangle,
      tone: 'from-rose-600 to-orange-400',
      note: backlogs === 0 ? 'Clear History' : 'Action Required',
      good: backlogs === 0,
    },
  ];

  return (
    <div className="w-full space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-indigo-700 to-violet-600 p-6 text-white shadow-xl shadow-indigo-900/20 md:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-fuchsia-400/25 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />

        <div className="relative flex flex-col items-center justify-between gap-8 md:flex-row">
          <div className="w-full min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 ring-1 ring-inset ring-white/20">
                <Calendar className="h-3.5 w-3.5" /> Active Academic Year: {currentAcademicYear}
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ring-1 ring-inset ${isEligible ? 'bg-emerald-400/15 text-emerald-200 ring-emerald-300/40' : 'bg-amber-400/15 text-amber-200 ring-amber-300/40'}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" /> {isEligible ? 'Eligible' : 'Ineligible'}
              </span>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-200">Student Performance Dashboard</p>
              <h1 className="mt-2 break-words text-2xl font-extrabold tracking-tight md:text-3xl">
                Welcome back{userName ? `, ${userName}` : ''}
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-indigo-100/90">
                Track your grades, attendance and verified achievements in one place.
              </p>
            </div>
            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={() => setShowAchievementCenter((value) => !value)}
                aria-expanded={showAchievementCenter}
                className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-indigo-700 shadow-lg shadow-indigo-950/30 transition hover:-translate-y-0.5 hover:bg-indigo-50 active:translate-y-0"
              >
                <Plus className={`h-4 w-4 transition-transform ${showAchievementCenter ? 'rotate-45' : ''}`} />
                {showAchievementCenter ? 'Close Submission Form' : 'Submit Achievement'}
              </button>
              <button
                type="button"
                onClick={() => setShowSubmittedModal(true)}
                className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white/10 px-5 py-2.5 text-sm font-bold text-white ring-1 ring-inset ring-white/30 transition hover:bg-white/20"
              >
                <Award className="h-4 w-4" /> Submitted Achievements
              </button>
            </div>
          </div>

          {scoreData && (
            <div className="flex shrink-0 flex-col items-center gap-3 rounded-2xl bg-white/10 px-8 py-5 ring-1 ring-inset ring-white/20 backdrop-blur-md">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-100">Overall Profile Score</span>
              <div className="relative h-36 w-36">
                <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
                  <defs>
                    <linearGradient id="scoreRing" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#67e8f9" />
                      <stop offset="100%" stopColor="#f0abfc" />
                    </linearGradient>
                  </defs>
                  <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="10" />
                  <motion.circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="url(#scoreRing)"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={ringLength}
                    initial={{ strokeDashoffset: ringLength }}
                    animate={{ strokeDashoffset: ringOffset }}
                    transition={{ duration: 1.2, ease: 'easeOut' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-extrabold">{scoreData.overallScore}</span>
                  <span className="text-[11px] font-semibold text-indigo-200">out of 100</span>
                </div>
              </div>
              <span className="rounded-full bg-indigo-950/40 px-3 py-1 text-xs font-semibold">
                Year {currentAcademicYear}: <strong>{activeYearScore}</strong> / 100
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Rejection feedback */}
      {rejectedSubmissions.length > 0 && (
        <motion.section
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4 rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 to-orange-50 p-5 shadow-sm"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="shrink-0 rounded-xl bg-rose-600 p-2.5 text-white">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-rose-900">Action required: rejection feedback ({rejectedSubmissions.length})</h2>
                <p className="text-xs text-rose-800/80">Your counsellor or reviewer left a note requiring updates for your submission(s).</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSubmittedModal(true)}
              className="shrink-0 cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700"
            >
              View & Re-upload Proof
            </button>
          </div>
          <ul className="space-y-2">
            {rejectedSubmissions.map((item: any) => (
              <li key={item._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-100 bg-white p-3">
                <div className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{item.title}</span>
                  <span className="text-xs italic text-rose-700">Counsellor Note: "{item.remarks}"</span>
                </div>
                <span className="rounded-full bg-rose-100 px-2.5 py-1 text-[10px] font-extrabold uppercase text-rose-700">Rejected</span>
              </li>
            ))}
          </ul>
        </motion.section>
      )}

      {showAchievementCenter && (
        <div ref={achievementRef} id="submit-achievement" className="w-full scroll-mt-36 [&>div]:mx-auto">
          <StudentAchievementCenter />
        </div>
      )}

      {/* Year-wise score */}
      {scoreData && (
        <section className="space-y-3">
          <SectionHeading title="Year-wise Profile Score" subtitle="Based on CGPA, attendance and verified achievements. Select a year to set it as active." />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((yr) => {
              const yrScoreObj = scoreData.yearScores?.find((y: any) => y.year === yr);
              const scoreVal = yrScoreObj ? yrScoreObj.score : null;
              const isActive = currentAcademicYear === yr;
              const parts = Object.entries(yrScoreObj?.breakdown || {}).filter(([, val]) => (val as number) > 0);

              return (
                <button
                  type="button"
                  key={yr}
                  onClick={() => dispatch(setCurrentAcademicYear(yr))}
                  aria-pressed={isActive}
                  className={`flex cursor-pointer flex-col items-stretch justify-start rounded-2xl p-[2px] text-left transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-indigo-500/10 ${isActive
                    ? 'bg-gradient-to-br from-indigo-600 via-blue-500 to-violet-500 shadow-lg shadow-indigo-500/20'
                    : 'bg-slate-200/70'
                    }`}
                >
                  <span className="block h-full rounded-[14px] bg-white p-4">
                    <span className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Year {yr}</span>
                      {isActive && <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">Active</span>}
                    </span>
                    {scoreVal !== null ? (
                      <>
                        <span className="mt-2 block text-2xl font-extrabold text-slate-900">
                          {scoreVal}<span className="text-xs font-semibold text-slate-400"> / 100</span>
                        </span>
                        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <span className="block h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500" style={{ width: `${Math.min(scoreVal, 100)}%` }} />
                        </span>
                        <span className="mt-3 block space-y-1">
                          {parts.map(([cat, val]) => (
                            <span key={cat} className="flex justify-between gap-2 text-[11px] text-slate-500">
                              <span className="capitalize">{cat.replace(/([A-Z])/g, ' $1')}</span>
                              <span className="font-bold text-slate-800">+{val as number}</span>
                            </span>
                          ))}
                        </span>
                      </>
                    ) : (
                      <span className="mt-4 block text-xs italic text-slate-400">Academic Year Pending</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Summary */}
      <section className="space-y-3">
        <SectionHeading title="My Academic & Profile Summary" subtitle="Your grade averages, attendance compliance and verification stats." />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {kpis.map(({ label, value, icon: Icon, tone, note, good }) => (
            <div key={label} className={`${CARD} flex flex-col gap-3 p-4`}>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${tone}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-extrabold text-slate-900">{value}</p>
                <p className="text-xs font-semibold text-slate-500">{label}</p>
              </div>
              <span className={`mt-auto w-fit rounded-full px-2 py-0.5 text-[11px] font-bold ${good ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{note}</span>
            </div>
          ))}

          <button
            type="button"
            onClick={() => setShowSubmittedModal(true)}
            className={`${CARD} flex cursor-pointer flex-col items-start gap-3 p-4 text-left`}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white shadow-sm">
              <Award className="h-5 w-5" />
            </span>
            <span className="block">
              <span className="block text-2xl font-extrabold text-slate-900">{summary.achievementsCount || 0}</span>
              <span className="block text-xs font-semibold text-slate-500">Achievements Logged</span>
            </span>
            <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-1 text-[11px] font-bold">
              <span className="text-emerald-700">{summary.verifiedAchievementsCount || 0} verified</span>
              <span className="text-violet-600">View all →</span>
            </span>
          </button>

          <div className={`${CARD} col-span-2 flex flex-col gap-3 p-4 lg:col-span-1`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-400 text-white shadow-sm">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-slate-900">{completion}%</p>
              <p className="text-xs font-semibold text-slate-500">Profile Completion</p>
            </div>
            <div className="mt-auto h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400" style={{ width: `${Math.min(completion, 100)}%` }} />
            </div>
          </div>
        </div>
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className={`${CARD} min-w-0 p-5`}>
          <CardTitle icon={TrendingUp} title="My SGPA Progression" />
          <div className="h-64 w-full">
            {data?.charts?.gpaProgression?.length > 0 ? (
              <SGPAProgressionChart data={data.charts.gpaProgression} />
            ) : (
              <EmptyState icon={TrendingUp} message="No semester records uploaded." />
            )}
          </div>
        </div>
        <div className={`${CARD} min-w-0 p-5`}>
          <CardTitle icon={Calendar} title="My Subject-Wise Attendance %">
            <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <span className="w-4 border-t-2 border-dashed border-amber-500" /> 75% required
            </span>
          </CardTitle>
          <div className="h-64 w-full">
            {data?.charts?.subjectAttendance?.length > 0 ? (
              <SubjectAttendanceChart data={data.charts.subjectAttendance} />
            ) : (
              <EmptyState icon={Calendar} message="No attendance data found." />
            )}
          </div>
        </div>
      </section>

      {/* Timeline & readiness */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={`${CARD} p-5 lg:col-span-2`}>
          <CardTitle icon={Clock} title="Submission Timeline" />
          {recentAchievements.length === 0 ? (
            <EmptyState icon={Award} message="No achievements logged. Upload a certificate to get started!" className="min-h-40" />
          ) : (
            <ol className="ml-2 space-y-4 border-l-2 border-indigo-100 pt-1">
              {recentAchievements.map((ach: any) => (
                <li key={ach._id} className="relative pl-6">
                  <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full bg-gradient-to-br from-indigo-600 to-violet-500 ring-4 ring-white" />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900">{ach.title}</h4>
                      <p className="text-xs text-slate-500">{ach.issuer}</p>
                      <span className="text-[11px] text-slate-400">{new Date(ach.date).toLocaleDateString()}</span>
                      {ach.remarks && (
                        <p className="mt-1 rounded-lg bg-slate-50 p-2 text-xs italic text-slate-500">Remarks: "{ach.remarks}"</p>
                      )}
                    </div>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${getStatusClass(ach.status)}`}>
                      {getStatusIcon(ach.status)} {ach.status}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className={`${CARD} p-5`}>
          <CardTitle icon={CheckCircle2} title="Profile Readiness" />
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500">Profile Completion</span>
            <span className="font-extrabold text-indigo-700">{completion}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500" style={{ width: `${Math.min(completion, 100)}%` }} />
          </div>
          <dl className="mt-4 divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Resume Uploaded</dt>
              <dd className={`font-bold ${summary.hasResume ? 'text-emerald-600' : 'text-rose-600'}`}>{summary.hasResume ? 'Yes' : 'No'}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Active Backlogs</dt>
              <dd className={`font-bold ${backlogs > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{backlogs}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Eligibility Status</dt>
              <dd className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${isEligible ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                {isEligible ? 'Eligible' : 'Ineligible'}
              </dd>
            </div>
          </dl>
          <Link to="/student/profile" className="mt-2 flex items-center justify-center rounded-xl border border-indigo-200 py-2.5 text-sm font-bold text-indigo-700 transition hover:bg-indigo-50">
            Update Profile Details
          </Link>
        </div>
      </section>

      <SubmittedAchievementsModal
        isOpen={showSubmittedModal}
        onClose={() => setShowSubmittedModal(false)}
      />
    </div>
  );
};

export default StudentDashboard;
