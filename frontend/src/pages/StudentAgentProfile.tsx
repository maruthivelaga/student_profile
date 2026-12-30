// A selected student's own dashboard and profile pages, opened read-only from the Agent.
import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { loadAgent } from '../components/AgentReport';
import AgentSectionSummary from '../components/AgentSectionSummary';
import { STUDENT_SECTIONS, sectionTarget, type StudentSection } from '../components/studentSections';
import StudentDashboard from './StudentDashboard';
import StudentProfile from './StudentProfile';

interface Header { id: string; name: string; rollNumber: string; year: number }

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

  // Each page places this inside the section that is open.
  const summary = <AgentSectionSummary key={section} studentId={studentId} section={section} />;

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
      {header && section === 'placements' && (
        <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          This application does not store placement records, so there is no placement section to open. The student’s dashboard is shown below.
        </p>
      )}
      {header && sectionTarget(section).page === 'dashboard' && <StudentDashboard viewedStudent={header} section={section} agentSummary={summary} />}
      {header && sectionTarget(section).page === 'profile' && <StudentProfile viewedStudentId={studentId} focusId={sectionTarget(section).anchor} agentSummary={summary} />}
    </div>
  );
};

// Keyed by student, so one student's data can never be shown under another's name.
export const StudentAgentProfile: React.FC = () => {
  const { studentId = '' } = useParams();
  return <StudentView key={studentId} studentId={encodeURIComponent(studentId)} />;
};

export default StudentAgentProfile;
