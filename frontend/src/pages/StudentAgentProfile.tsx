// A selected student's own dashboard and profile pages, opened read-only from the Agent.
import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { DataTable, loadAgent, type Report, type TableData } from '../components/AgentReport';
import { STUDENT_SECTIONS, type StudentSection } from '../components/studentSections';
import StudentDashboard from './StudentDashboard';
import StudentProfile from './StudentProfile';

interface Header { id: string; name: string; rollNumber: string; year: number }

const CERTIFICATIONS = ['Certification', 'Cambridge certification', 'Activity certification'];

/** The tables of the student's record that belong to a section without a page of its own. */
const recordsFor = (report: Report, section: StudentSection): TableData[] => {
  const named = (...titles: string[]) => report.tables.filter((table) => titles.includes(table.title));
  if (section === 'marks') return named('Semester performance', 'Subject marks').map((table) => ({ ...table, columns: table.columns.filter((c) => c.key !== 'pct') }));
  if (section === 'attendance') return named('Subject attendance');
  const belongs: Partial<Record<StudentSection, (type: string) => boolean>> = {
    achievements: (type) => type === 'Achievement',
    projects: (type) => type === 'Project',
    certifications: (type) => CERTIFICATIONS.includes(type),
    activities: (type) => !['Achievement', 'Project', ...CERTIFICATIONS].includes(type),
  };
  const match = belongs[section];
  if (!match) return [];
  const title = STUDENT_SECTIONS.find((s) => s.key === section)!.label;
  return named('Achievements and activities')
    .map((table) => ({ ...table, title, rows: table.rows.filter((row) => match(row.type)) }))
    .filter((table) => table.rows.length);
};

const Records: React.FC<{ studentId: string; section: StudentSection }> = ({ studentId, section }) => {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    loadAgent(`/students/${studentId}`)
      .then((result: Report) => current && setReport(result))
      .catch((failure: Error) => current && setError(failure.message || 'Something went wrong.'));
    return () => {
      current = false;
    };
  }, [studentId]);

  if (error) return <p role="alert" className="text-sm text-rose-700">{error}</p>;
  if (!report) return <p className="animate-pulse text-sm text-slate-500">Loading records…</p>;
  const tables = recordsFor(report, section);
  const label = STUDENT_SECTIONS.find((s) => s.key === section)!.label;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-bold">{label}</h2>
      {!tables.length && <p className="mt-2 text-sm text-slate-500">No {label.toLowerCase()} records are stored for this student.</p>}
      {tables.map((table) => <DataTable key={`${section}-${table.title}`} table={table} onStudent={() => {}} />)}
    </div>
  );
};

const StudentView: React.FC<{ studentId: string }> = ({ studentId }) => {
  const [params, setParams] = useSearchParams();
  const section: StudentSection = STUDENT_SECTIONS.find((s) => s.key === params.get('section'))?.key || 'dashboard';
  const [header, setHeader] = useState<Header | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    loadAgent(`/students/${studentId}/profile`)
      .then(({ student, user }) => current && setHeader({ id: studentId, name: user.name, rollNumber: student.rollNumber, year: Number(student.year) || 1 }))
      .catch((failure: Error) => current && setError(failure.message || 'Something went wrong.'));
    return () => {
      current = false;
    };
  }, [studentId]);

  return (
    <div className="space-y-4 text-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <Link to="/agent" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:underline">
            <ArrowLeft size={16} /> Agent
          </Link>
          {header && <span className="text-sm font-bold">{header.name} ({header.rollNumber})</span>}
          {header && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">Read-only</span>}
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          Section
          <select
            value={section}
            onChange={(event) => setParams({ section: event.target.value }, { replace: true })}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-indigo-400 focus:outline-none"
          >
            {STUDENT_SECTIONS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
      </div>

      {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
      {!error && !header && <p className="animate-pulse text-sm text-slate-500">Loading the student…</p>}
      {header && section === 'dashboard' && <StudentDashboard viewedStudent={header} />}
      {header && (section === 'personal' || section === 'skills') && <StudentProfile viewedStudentId={studentId} focusId={`profile-${section}`} />}
      {header && section === 'placements' && (
        <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">This application does not store placement records for students.</p>
      )}
      {header && !['dashboard', 'personal', 'skills', 'placements'].includes(section) && <Records studentId={studentId} section={section} />}
    </div>
  );
};

// Keyed by student, so one student's data can never be shown under another's name.
export const StudentAgentProfile: React.FC = () => {
  const { studentId = '' } = useParams();
  return <StudentView key={studentId} studentId={encodeURIComponent(studentId)} />;
};

export default StudentAgentProfile;
