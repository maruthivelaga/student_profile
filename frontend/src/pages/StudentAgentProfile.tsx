// One student's record, opened from the Student Information Agent.
import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { DataTable, loadAgent, type Report, type TableData } from '../components/AgentReport';

const VIEWS = [
  { key: 'profile', label: 'Complete profile' },
  { key: 'marks', label: 'Marks' },
  { key: 'attendance', label: 'Attendance' },
] as const;
type View = (typeof VIEWS)[number]['key'];

const without = (table: TableData, keys: string[]): TableData => ({ ...table, columns: table.columns.filter((c) => !keys.includes(c.key)) });

/** The parts of the full record that belong to one tab. */
const forView = (report: Report, view: View) => {
  if (view === 'profile') return { summary: report.summary, highlights: report.highlights, tables: report.tables };
  const marks = view === 'marks';
  const tables = report.tables.flatMap((table) => {
    if (table.title === 'Semester performance') return [without(table, marks ? ['pct'] : ['sgpa', 'backlogs'])];
    return table.title === (marks ? 'Subject marks' : 'Subject attendance') ? [table] : [];
  });
  return {
    summary: report.summary.filter((item) => (marks ? ['CGPA', 'Active backlogs'] : ['Attendance (all semesters)']).includes(item.label)),
    highlights: report.highlights.filter((line) => line.toLowerCase().includes(marks ? 'backlog' : 'attendance is')),
    tables,
  };
};

export const StudentAgentProfile: React.FC = () => {
  const { studentId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const view: View = VIEWS.find((v) => v.key === params.get('view'))?.key || 'profile';
  const [result, setResult] = useState<{ id: string; report?: Report; error?: string }>({ id: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setResult({ id: '' });
    loadAgent(`/students/${encodeURIComponent(studentId)}`)
      .then((report: Report) => current && setResult({ id: studentId, report }))
      .catch((error: Error) => current && setResult({ id: studentId, error: error.message || 'Something went wrong.' }));
    return () => {
      current = false;
    };
  }, [studentId, attempt]);

  // Never show the previous student's record while the next one is loading.
  const loaded = result.id === studentId ? result : null;
  const shown = loaded?.report ? forView(loaded.report, view) : null;
  const detail = view === 'marks' ? 'Subject marks' : 'Subject attendance';

  return (
    <div className="mx-auto max-w-5xl space-y-4 text-slate-800">
      <Link to="/agent" className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:underline">
        <ArrowLeft size={16} /> Back to Agent
      </Link>

      {!loaded && <div className="animate-pulse text-sm text-slate-500">Loading the student record…</div>}
      {loaded?.error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {loaded.error}{' '}
          <button type="button" onClick={() => setAttempt(attempt + 1)} className="font-semibold underline">Try again</button>
        </div>
      )}

      {loaded?.report && shown && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h1 className="text-lg font-bold">{loaded.report.title}</h1>
          <div className="mt-3 flex gap-1 overflow-x-auto border-b border-slate-200">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={view === v.key}
                onClick={() => setParams({ view: v.key }, { replace: true })}
                className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium ${view === v.key ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {shown.summary.map((item) => (
              <div key={item.label} className="min-w-28 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-[11px] text-slate-500">{item.label}</div>
                <div className="text-lg font-bold">{item.value}</div>
              </div>
            ))}
          </div>
          {shown.highlights.length > 0 && (
            <ul className="mt-3 list-disc pl-5 text-sm">
              {shown.highlights.map((line) => <li key={line}>{line}</li>)}
            </ul>
          )}
          {view !== 'profile' && !shown.tables.some((table) => table.title === detail) && (
            <p className="mt-4 text-sm text-slate-500">No {detail.toLowerCase()} records are stored for this student.</p>
          )}
          {shown.tables.map((table) => <DataTable key={`${view}-${table.title}`} table={table} onStudent={() => {}} />)}
        </div>
      )}
    </div>
  );
};

export default StudentAgentProfile;
