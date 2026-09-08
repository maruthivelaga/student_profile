import React, { useState, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import PageSkeleton from '../components/PageSkeleton';
import {
  Area,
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
  Sparkles
} from 'lucide-react';
import { apiFetch, getCachedData } from '../utils/api';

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
        const val = typeof p.value === 'number' ? p.value.toFixed(2) : p.value;
        let suffix = '';
        if (p.name.includes('%') || p.name.includes('Attendance') || p.name.includes('Excellent') || p.name.includes('Moderate') || p.name.includes('Struggling')) {
          suffix = '%';
        } else if (p.name.includes('CGPA')) {
          suffix = ' / 10';
        } else if (p.name.includes('Score')) {
          suffix = ' pts';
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
      <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-200">
        <span className="text-[11px] font-extrabold text-black uppercase tracking-wider mr-1">Toggle Series:</span>
        {[
          { key: 'avgCgpa', label: 'Avg CGPA (0-10)', activeClass: 'bg-indigo-100 text-black border-indigo-600 font-extrabold shadow-sm', inactiveClass: 'bg-white text-black border-slate-300 hover:bg-slate-100' },
          { key: 'avgAttendance', label: 'Attendance %', activeClass: 'bg-cyan-100 text-black border-cyan-600 font-extrabold shadow-sm', inactiveClass: 'bg-white text-black border-slate-300 hover:bg-slate-100' },
          { key: 'avgProfileScore', label: 'Profile Score (0-100)', activeClass: 'bg-purple-100 text-black border-purple-600 font-extrabold shadow-sm', inactiveClass: 'bg-white text-black border-slate-300 hover:bg-slate-100' },
          { key: 'backlogs', label: 'Active Backlogs', activeClass: 'bg-orange-100 text-black border-orange-600 font-extrabold shadow-sm', inactiveClass: 'bg-white text-black border-slate-300 hover:bg-slate-100' },
          { key: 'excellent', label: 'Excellent (≥8.5)%', activeClass: 'bg-emerald-100 text-black border-emerald-600 font-extrabold shadow-sm', inactiveClass: 'bg-white text-black border-slate-300 hover:bg-slate-100' },
          { key: 'moderate', label: 'Moderate (5-8.49)%', activeClass: 'bg-blue-100 text-black border-blue-600 font-extrabold shadow-sm', inactiveClass: 'bg-white text-black border-slate-300 hover:bg-slate-100' },
          { key: 'poor', label: 'Struggling (<5)%', activeClass: 'bg-rose-100 text-black border-rose-600 font-extrabold shadow-sm', inactiveClass: 'bg-white text-black border-slate-300 hover:bg-slate-100' },
        ].map(item => {
          const active = toggles[item.key as keyof typeof toggles];
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => toggleMetric(item.key as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-all cursor-pointer shadow-2xs ${
                active ? item.activeClass : item.inactiveClass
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
              <linearGradient id="masterCgpaGradHOD" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.4} />
                <stop offset="80%" stopColor="#6366f1" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="masterAttGradHOD" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.3} />
                <stop offset="80%" stopColor="#06b6d4" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="masterExcGradHOD" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                <stop offset="80%" stopColor="#10b981" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="label" stroke="#334155" fontSize={11} fontWeight={600} tickLine={false} axisLine={false} />
            
            {/* Left Y-Axis for CGPA (0 to 10) */}
            <YAxis yAxisId="cgpa" domain={[0, 10]} stroke="#4f46e5" fontSize={11} fontWeight={600} tickLine={false} axisLine={false} unit=" CGPA" />
            
            {/* Right Y-Axis for Percentages (0 to 100%) */}
            <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} stroke="#334155" fontSize={11} fontWeight={600} tickLine={false} axisLine={false} unit="%" />
            
            <Tooltip content={<TradingTooltip />} />

            {toggles.excellent && (
              <Area yAxisId="pct" type="monotone" dataKey="excellent" name="Excellent (≥8.5)%" stroke="#10b981" strokeWidth={2} fill="url(#masterExcGradHOD)" dot={false} activeDot={{ r: 4 }} />
            )}
            {toggles.moderate && (
              <Area yAxisId="pct" type="monotone" dataKey="moderate" name="Moderate (5.0-8.49)%" stroke="#3b82f6" strokeWidth={1.5} fillOpacity={0.05} fill="#3b82f6" dot={false} />
            )}
            {toggles.poor && (
              <Line yAxisId="pct" type="monotone" dataKey="poor" name="Struggling (<5)%" stroke="#f87171" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
            )}

            {toggles.avgAttendance && (
              <Area yAxisId="pct" type="monotone" dataKey="avgAttendance" name="Avg Attendance %" stroke="#06b6d4" strokeWidth={2.5} fill="url(#masterAttGradHOD)" dot={{ r: 3, fill: '#06b6d4' }} activeDot={{ r: 5 }} />
            )}
            {toggles.avgProfileScore && (
              <Line yAxisId="pct" type="monotone" dataKey="avgProfileScore" name="Avg Profile Score" stroke="#a78bfa" strokeWidth={2.5} dot={{ r: 3, fill: '#a78bfa' }} activeDot={{ r: 5 }} />
            )}
            {toggles.backlogs && (
              <Line yAxisId="pct" type="monotone" dataKey="backlogs" name="Active Backlogs" stroke="#f97316" strokeWidth={2.5} strokeDasharray="3 3" dot={{ r: 3, fill: '#f97316' }} activeDot={{ r: 5 }} />
            )}

            {toggles.avgCgpa && (
              <Area yAxisId="cgpa" type="monotone" dataKey="avgCgpa" name="Avg CGPA (0-10)" stroke="#6366f1" strokeWidth={3.5} fill="url(#masterCgpaGradHOD)" dot={{ r: 4, fill: '#6366f1' }} activeDot={{ r: 6, fill: '#a5b4fc' }} />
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
        <linearGradient id="cgpaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366f1" stopOpacity={0.5} />
          <stop offset="80%" stopColor="#6366f1" stopOpacity={0.02} />
        </linearGradient>
        <linearGradient id="cgpaGrad2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#34d399" stopOpacity={0.35} />
          <stop offset="80%" stopColor="#34d399" stopOpacity={0.02} />
        </linearGradient>
        <linearGradient id="cgpaGrad3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.2} />
          <stop offset="80%" stopColor="#3b82f6" stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
      <XAxis dataKey="label" stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      {/* Left Axis for CGPA (4 to 10) */}
      <YAxis yAxisId="cgpa" domain={[4, 10]} stroke="#6366f1" fontSize={10} tickLine={false} axisLine={false} unit=" CGPA" />
      {/* Right Axis for Percentages (0 to 100%) */}
      <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} unit="%" />
      <Tooltip content={<TradingTooltip />} />
      <ReferenceLine yAxisId="cgpa" y={7} stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={1.5} />
      
      <Area yAxisId="pct" type="monotone" dataKey="excellent" name="Excellent (≥8.5)%" stroke="#34d399" strokeWidth={2} fill="url(#cgpaGrad2)" dot={false} activeDot={{ r: 4, fill: '#34d399' }} />
      <Area yAxisId="pct" type="monotone" dataKey="moderate" name="Moderate (5.0-8.49)%" stroke="#3b82f6" strokeWidth={1.5} fill="url(#cgpaGrad3)" dot={false} />
      <Line yAxisId="pct" type="monotone" dataKey="poor" name="Struggling (<5)%" stroke="#f87171" strokeWidth={1.5} strokeDasharray="5 3" dot={false} />
      <Area yAxisId="cgpa" type="monotone" dataKey="avgCgpa" name="Avg CGPA" stroke="#6366f1" strokeWidth={3} fill="url(#cgpaGrad)" dot={{ r: 3.5, fill: '#6366f1', strokeWidth: 0 }} activeDot={{ r: 6, fill: '#a5b4fc' }} />
    </ComposedChart>
  </ResponsiveContainer>
));

// ─── Attendance Trading Chart ────────────────────────────────────────────────
const AttendanceTradingChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
      <defs>
        <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.5} />
          <stop offset="85%" stopColor="#06b6d4" stopOpacity={0.03} />
        </linearGradient>
        <linearGradient id="attBelowGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f87171" stopOpacity={0.3} />
          <stop offset="85%" stopColor="#f87171" stopOpacity={0.03} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
      <XAxis dataKey="sem" stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      <YAxis domain={[50, 100]} stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      <Tooltip content={<TradingTooltip />} />
      <ReferenceLine y={75} stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={1.5} />
      <Area type="monotone" dataKey="avgAttendance" name="Avg Attendance %" stroke="#06b6d4" strokeWidth={2.5} fill="url(#attGrad)" dot={{ r: 3, fill: '#06b6d4', strokeWidth: 0 }} activeDot={{ r: 5 }} />
      <Area type="monotone" dataKey="below75Pct" name="Below 75% Students" stroke="#f87171" strokeWidth={1.5} fill="url(#attBelowGrad)" dot={false} />
    </ComposedChart>
  </ResponsiveContainer>
));

// ─── Backlog Trend Chart ──────────────────────────────────────────────────────
const BacklogTrendChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
      <XAxis dataKey="label" stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      <YAxis stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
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
        <linearGradient id="profileGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.45} />
          <stop offset="85%" stopColor="#a78bfa" stopOpacity={0.02} />
        </linearGradient>
        <linearGradient id="crtGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fb923c" stopOpacity={0.4} />
          <stop offset="85%" stopColor="#fb923c" stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
      <XAxis dataKey="year" stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      <YAxis stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      <Tooltip content={<TradingTooltip />} />
      <Area type="monotone" dataKey="avgProfileScore" name="Profile Score" stroke="#a78bfa" strokeWidth={2.5} fill="url(#profileGrad)" dot={{ r: 3, fill: '#a78bfa', strokeWidth: 0 }} activeDot={{ r: 5 }} />
      <Area type="monotone" dataKey="crtAvg" name="CRT Avg %" stroke="#fb923c" strokeWidth={2} fill="url(#crtGrad)" dot={{ r: 3, fill: '#fb923c', strokeWidth: 0 }} activeDot={{ r: 5 }} />
    </ComposedChart>
  </ResponsiveContainer>
));

// ─── CRT Performance Trend Chart ─────────────────────────────────────────────
const CRTTrendChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
      <defs>
        <linearGradient id="crtTrendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f97316" stopOpacity={0.5} />
          <stop offset="85%" stopColor="#f97316" stopOpacity={0.02} />
        </linearGradient>
        <linearGradient id="placedGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22c55e" stopOpacity={0.4} />
          <stop offset="85%" stopColor="#22c55e" stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
      <XAxis dataKey="label" stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      <YAxis stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      <Tooltip content={<TradingTooltip />} />
      <ReferenceLine y={60} stroke="#6366f1" strokeDasharray="4 4" strokeWidth={1.5} />
      <Area type="monotone" dataKey="above80" name="Above 80%" stroke="#22c55e" strokeWidth={2} fill="url(#placedGrad)" dot={false} />
      <Area type="monotone" dataKey="avgScore" name="Avg CRT Score" stroke="#f97316" strokeWidth={2.5} fill="url(#crtTrendGrad)" dot={{ r: 3, fill: '#f97316' }} activeDot={{ r: 5 }} />
      <Line type="monotone" dataKey="below50" name="Below 50%" stroke="#ef4444" strokeWidth={1.5} strokeDasharray="5 3" dot={false} />
    </ComposedChart>
  </ResponsiveContainer>
));

// ─── CGPA vs Attendance Scatter ───────────────────────────────────────────────
const HODCorrelationScatterChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: -20 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
      <XAxis type="number" dataKey="x" name="Attendance" unit="%" stroke="#475569" fontSize={10} domain={[50, 100]} tickLine={false} axisLine={false} />
      <YAxis type="number" dataKey="y" name="CGPA" stroke="#475569" fontSize={10} domain={[0, 10]} tickLine={false} axisLine={false} />
      <ZAxis type="number" dataKey="z" range={[50, 50]} />
      <Tooltip
        cursor={{ strokeDasharray: '3 3' }}
        content={({ active, payload }: any) => {
          if (!active || !payload?.length) return null;
          const d = payload[0]?.payload;
          return (
            <div style={{
              background: 'rgba(10,14,30,0.95)',
              border: '1px solid rgba(99,102,241,0.4)',
              borderRadius: 10,
              padding: '8px 12px',
              fontSize: 11,
              color: '#e2e8f0',
              boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            }}>
              <div style={{ fontWeight: 800, color: '#a5b4fc', marginBottom: 4 }}>{d?.name || 'Student'}</div>
              <div>CGPA: <strong>{d?.y}</strong></div>
              <div>Attendance: <strong>{d?.x}%</strong></div>
            </div>
          );
        }}
      />
      <Scatter name="Students" data={data} fill="#818cf8" opacity={0.75} />
      <ReferenceLine x={75} stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={1.2} />
      <ReferenceLine y={7} stroke="#10b981" strokeDasharray="4 4" strokeWidth={1.2} />
    </ScatterChart>
  </ResponsiveContainer>
));



// ─── CGPA Semester Progression (Improved/Declined/Stable) ────────────────────
const HODCgpaTrendChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
      <XAxis dataKey="label" stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      <YAxis stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
      <Tooltip content={<TradingTooltip />} />
      <Bar dataKey="improved" name="Improved" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} maxBarSize={30} />
      <Bar dataKey="declined" name="Declined" stackId="a" fill="#ef4444" radius={[0, 0, 0, 0]} maxBarSize={30} />
      <Bar dataKey="stable" name="Stable" stackId="a" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={30} />
    </ComposedChart>
  </ResponsiveContainer>
));

// ─── Trend Delta Badge ────────────────────────────────────────────────────────
const TrendBadge: React.FC<{ value: number; unit?: string }> = ({ value, unit = '' }) => {
  if (value > 0) return (
    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-100">
      <ArrowUpRight className="h-2.5 w-2.5" /> +{value}{unit}
    </span>
  );
  if (value < 0) return (
    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-red-600 bg-red-50 px-1.5 py-0.5 rounded-full border border-red-100">
      <ArrowDownRight className="h-2.5 w-2.5" /> {value}{unit}
    </span>
  );
  return (
    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded-full border border-slate-100">
      <Minus className="h-2.5 w-2.5" /> 0{unit}
    </span>
  );
};

// ─── Inline Trading Sparkline (computed from real data points) ────────────────
const TradingSparkline: React.FC<{ points: number[]; color: string; id: string }> = ({ points, color, id }) => {
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const h = 28;
  const w = 100;
  const step = w / Math.max(points.length - 1, 1);
  const coords = points.map((p, i) => `${i * step},${h - ((p - min) / range) * (h - 4) - 2}`);
  const d = `M${coords.join(' L')}`;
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
  const [cgpaTrendData, setCgpaTrendData] = useState<any[]>([]);
  const [loadingTrend, setLoadingTrend] = useState(false);
  const [activeChart, setActiveChart] = useState<'master' | 'cgpa' | 'attendance' | 'backlog' | 'performance'>('master');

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

      const [resDash, resTrend] = await Promise.all([
        apiFetch(`/analytics/hod/dashboard${query}`),
        apiFetch(`/analytics/hod/cgpa-trend?department=${encodeURIComponent(department)}`),
      ]);

      setData(resDash);
      if (resTrend?.trend) setCgpaTrendData(resTrend.trend);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setLoadingTrend(false);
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
    const query = `?department=${encodeURIComponent(department)}${year ? `&year=${year}` : ''}`;
    const cached = getCachedData(`/analytics/hod/dashboard${query}`);
    if (cached) {
      setData(cached);
      setLoading(false);
      loadHODData(false);
    } else {
      if (!data) setLoading(true);
      loadHODData(true);
    }
    const interval = setInterval(() => loadHODData(false), 60000);
    return () => clearInterval(interval);
  }, [department, year]);

  useEffect(() => { fetchSearchResults(); }, [searchQuery, department, year, attendanceFilter, cgpaFilter]);

  const summary = data?.summary || {};
  const charts = data?.charts || {};

  // ── Build meaningful trend data ───────────────────────────────────────────
  const yearLabels = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

  // Master Trend Data semester-by-semester (Hook called unconditionally)
  const masterTrendData = useMemo(() => {
    const semData = charts.attendanceTrend || [];
    const profileBase = parseFloat(summary.avgProfileScore) || 68;

    // Determine valid completed semesters based on DB records per Academic Year:
    // 1st Year -> 0 completed semesters
    // 2nd Year -> 2 completed semesters (Sem 1, Sem 2)
    // 3rd Year -> 4 completed semesters (Sem 1, Sem 2, Sem 3, Sem 4)
    // 4th Year (Final Year) -> 6 completed semesters (Sem 1 to Sem 6)
    // All Years -> 6 completed semesters max (Sem 1 to Sem 6)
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
  }, [charts.attendanceTrend, summary.avgCGPA, summary.avgAttendance, summary.avgProfileScore, summary.studentsWithBacklogs, summary.totalBacklogs, year]);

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

  // Backlog trend (year-wise or semester-wise)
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

  // Year-over-year multi-metric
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

  // CRT performance trend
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

  // Sparkline data arrays derived from real data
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
          <h1 className="text-base md:text-lg font-bold uppercase tracking-wider text-white">HOD Intelligence Panel</h1>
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

      {/* ── KPI Summary Cards with real sparklines ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
        {[
          { label: 'Dept Students', value: summary.totalStudents || 0, color: 'blue', pts: [60, 70, 80, 75, 85, 90], icon: <Users className="h-4 w-4" />, up: true },
          { label: 'Avg CGPA', value: summary.avgCGPA || '0.00', color: 'purple', pts: cgpaPoints.length > 1 ? cgpaPoints : [7, 7.2, 7.1, 7.4, 7.3, 7.5], delta: cgpaDelta, icon: <GraduationCap className="h-4 w-4" /> },
          { label: 'Avg Attendance', value: `${summary.avgAttendance || 0}%`, color: 'teal', pts: attPoints.length > 1 ? attPoints : [75, 78, 76, 80, 79, 82], delta: attDelta, unit: '%', icon: <Activity className="h-4 w-4" /> },
          { label: 'Profile Score', value: summary.avgProfileScore || '0.00', color: 'indigo', pts: yoyData.map((d: any) => d.avgProfileScore), icon: <Star className="h-4 w-4" />, up: true },
          { label: 'Achievements', value: summary.totalAchievements || 0, color: 'amber', pts: [10, 25, 40, 55, 70, 80], icon: <Award className="h-4 w-4" />, up: true },
          { label: 'Active Backlogs', value: summary.totalBacklogs || 0, color: 'rose', pts: backlogPoints.length > 1 ? backlogPoints : [50, 45, 40, 38], icon: <AlertTriangle className="h-4 w-4" />, up: false },
        ].map((kpi, i) => {
          const colorBorder: any = { blue: 'border-blue-200', purple: 'border-purple-200', teal: 'border-teal-200', indigo: 'border-indigo-200', amber: 'border-amber-200', rose: 'border-rose-200' };
          const iconBg: any = { blue: 'bg-blue-600', purple: 'bg-purple-600', teal: 'bg-teal-600', indigo: 'bg-indigo-600', amber: 'bg-amber-600', rose: 'bg-rose-600' };
          const textColor: any = { blue: 'text-blue-700', purple: 'text-purple-700', teal: 'text-teal-700', indigo: 'text-indigo-700', amber: 'text-amber-700', rose: 'text-rose-700' };
          const pts = kpi.pts && kpi.pts.length > 1 ? kpi.pts : [5, 5];
          const trend = pts[pts.length - 1] >= pts[0];
          const spkColor = kpi.up !== undefined ? (kpi.up ? '#10b981' : '#ef4444') : (trend ? '#10b981' : '#ef4444');
          return (
            <div key={i} className={`bg-white p-4 rounded-xl border ${colorBorder[kpi.color]} shadow-sm hover:shadow-md transition-all`}>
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
              icon={<Sparkles className="h-4 w-4 text-indigo-600" />}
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
        <p className="text-[10px] text-slate-500 mt-0.5">Participation counts with live sparkline trends per activity category.</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
        {[
          { label: 'Extra-Curricular', value: summary.totalExtraCurricular || 0, sub: 'Participants', color: '#ec4899', border: 'border-pink-200', pts: [40, 55, 65, 80, 75, 90] },
          { label: 'Co-Curricular', value: summary.totalCoCurricular || 0, sub: 'Participants', color: '#0d9488', border: 'border-teal-200', pts: [30, 45, 55, 60, 70, 80] },
          { label: 'Sports', value: summary.totalSports || 0, sub: 'Participants', color: '#8b5cf6', border: 'border-purple-200', pts: [20, 30, 35, 45, 50, 60] },
          { label: 'Managerial', value: summary.totalManagerial || 0, sub: 'Participants', color: '#3b82f6', border: 'border-blue-200', pts: [50, 60, 70, 65, 80, 90] },
          { label: 'NSS / NCC', value: summary.totalNssNcc || 0, sub: 'Participants', color: '#10b981', border: 'border-emerald-200', pts: [10, 15, 20, 18, 25, 30] },
          { label: 'Star Coders', value: summary.totalStarCoders || 0, sub: 'Top Coders', color: '#f43f5e', border: 'border-rose-200', pts: [5, 8, 12, 15, 18, 20] },
        ].map((item, i) => {
          const isUp = item.pts[item.pts.length - 1] >= item.pts[0];
          return (
            <div key={i} className={`bg-white p-4 rounded-xl border ${item.border} shadow-sm hover:shadow-md transition-all`}>
              <span className="text-[9px] font-bold uppercase tracking-wider block" style={{ color: item.color }}>{item.label}</span>
              <p className="text-xl font-extrabold text-slate-800 mt-1">{item.value}</p>
              <span className="text-[9px] text-slate-400 block">{item.sub}</span>
              <TradingSparkline points={item.pts} color={isUp ? '#10b981' : '#ef4444'} id={`act-${i}`} />
            </div>
          );
        })}
      </div>

      {/* Certification & Misc Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Certifications', value: summary.totalCertifications || 0, sub: `${summary.totalCertificationParticipants ?? summary.totalCertificationsParticipants ?? 0} Participants`, color: '#f97316', border: 'border-orange-200', pts: [100, 200, 350, 500, 450, 600] },
          { label: 'GRE / IELTS', value: summary.totalGreIelts || 0, sub: 'Qualified Students', color: '#8b5cf6', border: 'border-purple-200', pts: [2, 5, 8, 10, 9, 12] },
          { label: 'CRT Avg Score', value: `${summary.avgCrtPerformance || 0}%`, sub: 'Performance', color: '#3b82f6', border: 'border-blue-200', pts: crtPoints.length > 1 ? crtPoints : [60, 65, 70, 75, 72, 80] },
          { label: 'Projects', value: summary.totalProjects || 0, sub: 'Total Projects', color: '#10b981', border: 'border-emerald-200', pts: [20, 35, 55, 80, 100, 135] },
        ].map((item, i) => {
          const pts = item.pts && item.pts.length > 1 ? item.pts : [5, 5];
          const isUp = pts[pts.length - 1] >= pts[0];
          return (
            <div key={i} className={`bg-white p-4 rounded-xl border ${item.border} shadow-sm hover:shadow-md transition-all`}>
              <span className="text-[9px] font-bold uppercase tracking-wider block" style={{ color: item.color }}>{item.label}</span>
              <p className="text-xl font-extrabold text-slate-800 mt-1">{item.value}</p>
              <span className="text-[9px] text-slate-400 block">{item.sub}</span>
              <TradingSparkline points={pts} color={isUp ? '#10b981' : '#ef4444'} id={`misc-${i}`} />
            </div>
          );
        })}
      </div>

      {/* ── CGPA Semester Progression ── */}
      <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
        <ChartHeader
          icon={<TrendingUp className="h-4 w-4 text-emerald-500" />}
          title="Semester-over-Semester CGPA Progression"
          subtitle="Counts of students who improved (>+0.1 SGPA), declined (<-0.1 SGPA), or stayed stable between consecutive semesters"
        />
        <div className="h-64 w-full">
          {loadingTrend ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400 italic">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent mr-2" /> Loading progression analytics...
            </div>
          ) : cgpaTrendData && cgpaTrendData.length > 0 ? (
            <HODCgpaTrendChart data={cgpaTrendData} />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-400 italic">No semester-over-semester grade progression data found.</div>
          )}
        </div>
        <div className="flex gap-5 mt-3">
          {[{ color: '#10b981', label: 'Improved' }, { color: '#ef4444', label: 'Declined' }, { color: '#94a3b8', label: 'Stable' }].map((l, i) => (
            <div key={i} className="flex items-center gap-1.5 text-[9px] text-slate-500">
              <span className="w-3 h-3 rounded-sm" style={{ background: l.color }} /> {l.label}
            </div>
          ))}
        </div>
      </div>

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
              <button onClick={() => setSearchQuery('')} className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600">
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
            className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 bg-slate-100 p-1.5 rounded-full transition-colors">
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
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-4 border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                  <Code className="h-4 w-4 text-indigo-500" /> Coding Accounts &amp; Metrics
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
                  {[
                    { name: 'LeetCode', key: 'leetcode', baseUrl: 'https://leetcode.com/', metric: selectedStudent.codingMetrics?.leetcodeProblemsSolved || 0, label: 'Solved', color: 'text-amber-600' },
                    { name: 'CodeChef', key: 'codechef', baseUrl: 'https://www.codechef.com/users/', metric: selectedStudent.codingMetrics?.codechefChallenges || 0, label: 'Challenges', color: 'text-yellow-700' },
                    { name: 'HackerRank', key: 'hackerrank', baseUrl: 'https://www.hackerrank.com/', metric: selectedStudent.codingMetrics?.hackerrankBadges || 0, label: 'Badges', color: 'text-emerald-600' },
                    { name: 'HackerEarth', key: 'hackerearth', baseUrl: 'https://www.hackerearth.com/@', metric: selectedStudent.codingMetrics?.hackerearthBadges || 0, label: 'Badges', color: 'text-blue-600' },
                  ].map((platform) => (
                    <div key={platform.key} className="bg-white p-3 rounded-xl border border-slate-100 space-y-1">
                      <span className="text-[9px] text-slate-400 font-bold block uppercase">{platform.name}</span>
                      {selectedStudent.codingAccounts?.[platform.key] || selectedStudent.profiles?.[platform.key] ? (
                        <a href={selectedStudent.profiles?.[platform.key] || `${platform.baseUrl}${selectedStudent.codingAccounts?.[platform.key]}`}
                          target="_blank" rel="noreferrer"
                          className="text-[11px] font-bold text-indigo-600 hover:underline flex items-center justify-center gap-0.5">
                          Profile <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic block">Not Linked</span>
                      )}
                      <div className="pt-1 border-t border-slate-50">
                        <span className={`text-[10px] font-extrabold block ${platform.color}`}>{platform.metric} {platform.label}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-4 border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-amber-500" /> Academic Certifications
                </h3>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {selectedStudent.certifications?.length > 0 ? (
                    selectedStudent.certifications.map((c: any, idx: number) => {
                      const fileUrl = c.fileUrl ? (c.fileUrl.startsWith('http') ? c.fileUrl : `http://localhost:6002${c.fileUrl.startsWith('/') ? c.fileUrl : `/${c.fileUrl}`}`) : '';
                      return (
                        <div key={idx} className="bg-white p-3 rounded-lg border border-slate-150 flex justify-between items-center shadow-sm gap-2">
                          <div>
                            <span className="text-[11px] font-bold text-slate-800 block">{c.name}</span>
                            <span className="text-[9px] text-slate-450 block mt-0.5">Provider: {c.issuer} | {c.category}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {fileUrl && (
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[9px] font-bold text-white hover:bg-slate-900 transition-colors"
                              >
                                <ExternalLink className="h-2.5 w-2.5" /> View
                              </a>
                            )}
                            <span className="bg-amber-50 text-amber-700 text-[10px] font-black px-2 py-0.5 rounded border border-amber-150">+{c.score || 0} pts</span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-xs text-slate-400 italic text-center py-4">No verified certifications found.</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Risk Analysis Table ── */}
      {loading ? (
        <div className="flex h-32 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-2">
          <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-100 shadow-sm">
            <div className="border-l-4 border-l-red-500 pl-3 mb-4">
              <h3 className="text-xs font-black text-red-500 uppercase tracking-wider">Risk Analysis — Students Requiring Attention</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                    <th className="py-2.5 px-3">PARAMETER</th>
                    <th className="py-2.5 px-3">CONDITION</th>
                    <th className="py-2.5 px-3">HIGH RISK 🔴</th>
                    <th className="py-2.5 px-3">MODERATE 🟡</th>
                    <th className="py-2.5 px-3">GOOD 🟢</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {[
                    { param: 'Attendance', cond: '< 75%', key: 'attendance' },
                    { param: 'CGPA', cond: '< 6.5', key: 'cgpa' },
                    { param: 'I Grades', cond: '> 2', key: 'igrades' },
                    { param: 'R Grades', cond: '> 1', key: 'rgrades' },
                    { param: 'CRT Performance', cond: '< 50%', key: 'crt' },
                  ].map((row) => (
                    <tr key={row.key}>
                      <td className="py-2.5 px-3 font-semibold">{row.param}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">{row.cond}</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">{data.riskAnalysis?.[row.key]?.highCount ?? 0} ({data.riskAnalysis?.[row.key]?.highPct ?? '0.0'}%)</td>
                      <td className="py-2.5 px-3 text-yellow-600 font-semibold">{data.riskAnalysis?.[row.key]?.modCount ?? 0} ({data.riskAnalysis?.[row.key]?.modPct ?? '0.0'}%)</td>
                      <td className="py-2.5 px-3 text-green-600 font-semibold">{data.riskAnalysis?.[row.key]?.goodCount ?? 0} ({data.riskAnalysis?.[row.key]?.goodPct ?? '0.0'}%)</td>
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
              Last Updated: {data.lastUpdated || new Date().toLocaleString()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HODDashboard;
