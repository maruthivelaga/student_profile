// "My Students": details, statistics and reports for the signed-in counsellor's own students.
// Everything comes from /counsellor/dashboard, which returns only the students assigned to them.
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { fetchCounsellorDashboard, lastCounsellorDashboard } from '../utils/counsellorDashboard';
import { DataTable, type TableData } from './AgentReport';

const ATTENDANCE_MINIMUM = 75;
const CGPA_MINIMUM = 6;

const CARD = 'rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-sm';

const identity = [
  { key: 'rollNumber', label: 'Reg. No.' },
  { key: 'name', label: 'Name' },
  { key: 'department', label: 'Dept.' },
  { key: 'year', label: 'Year' },
  { key: 'section', label: 'Section' },
];
const academics = [{ key: 'cgpa', label: 'CGPA' }, { key: 'attendancePct', label: 'Attendance %' }];

const average = (values: number[], digits: number) =>
  values.length ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(digits)) : '-';

const concerns = (s: any) => [
  s.attendancePct < ATTENDANCE_MINIMUM ? 'Low attendance' : '',
  s.cgpa > 0 && s.cgpa < CGPA_MINIMUM ? `CGPA below ${CGPA_MINIMUM}` : '',
].filter(Boolean).join(', ');

export const MyStudentsView: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<any>(lastCounsellorDashboard);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let current = true;
    fetchCounsellorDashboard()
      .then((result) => current && setData(result))
      .catch((failure: Error) => current && setError(failure.message || 'Your students could not be loaded.'));
    return () => {
      current = false;
    };
  }, []);

  if (error && !data) return <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</p>;
  if (!data) return <p className="animate-pulse text-sm text-slate-500">Loading your students…</p>;

  const students: any[] = [...data.students].sort((a, b) => String(a.rollNumber).localeCompare(String(b.rollNumber)));
  const term = search.trim().toLowerCase();
  const matches = students.filter((s) => `${s.rollNumber} ${s.name}`.toLowerCase().includes(term));
  const attention = students.filter(concerns).map((s) => ({ ...s, remarks: concerns(s) }));

  const groups = new Map<string, any[]>();
  for (const s of students) {
    const key = `${s.department} | Year ${s.year} | Section ${s.section}`;
    groups.set(key, [...(groups.get(key) || []), s]);
  }

  const stats = [
    { label: 'My students', value: students.length, tone: 'bg-indigo-50 border-indigo-200 border-t-indigo-600 text-indigo-800' },
    { label: 'Average CGPA', value: average(students.map((s) => s.cgpa).filter((v) => v > 0), 2), tone: 'bg-sky-50 border-sky-200 border-t-sky-600 text-sky-800' },
    { label: 'Average attendance %', value: average(students.map((s) => s.attendancePct), 1), tone: 'bg-teal-50 border-teal-200 border-t-teal-600 text-teal-800' },
    { label: `Attendance below ${ATTENDANCE_MINIMUM}%`, value: students.filter((s) => s.attendancePct < ATTENDANCE_MINIMUM).length, tone: 'bg-rose-50 border-rose-200 border-t-rose-600 text-rose-800' },
    { label: `CGPA below ${CGPA_MINIMUM}`, value: students.filter((s) => s.cgpa > 0 && s.cgpa < CGPA_MINIMUM).length, tone: 'bg-amber-50 border-amber-200 border-t-amber-600 text-amber-800' },
    { label: 'Submissions to review', value: data.stats.pendingVerificationsCount, tone: 'bg-violet-50 border-violet-200 border-t-violet-600 text-violet-800' },
  ];

  const reports: TableData[] = [
    { title: 'Students needing attention', columns: [...identity, ...academics, { key: 'remarks', label: 'Remarks' }], rows: attention },
    {
      title: 'Section-wise summary',
      columns: [{ key: 'group', label: 'Group' }, { key: 'students', label: 'Students' }, ...academics, { key: 'attention', label: 'Need attention' }],
      rows: [...groups].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([group, list]) => ({
        group,
        students: list.length,
        cgpa: average(list.map((s) => s.cgpa).filter((v) => v > 0), 2),
        attendancePct: average(list.map((s) => s.attendancePct), 1),
        attention: list.filter(concerns).length,
      })),
    },
    {
      title: 'Submissions report',
      columns: [...identity, { key: 'totalUploads', label: 'Total' }, { key: 'verifiedUploads', label: 'Verified' }, { key: 'pendingUploads', label: 'Pending' }, { key: 'rejectedUploads', label: 'Rejected' }],
      rows: students,
    },
  ];

  const openStudent = (row: Record<string, any>) => navigate(`/agent/students/${encodeURIComponent(row.id)}?section=dashboard`);

  return (
    <div className="space-y-4">
      <div className={CARD}>
        <h1 className="text-lg font-bold">My Students</h1>
        <p className="text-xs text-slate-500">
          Only the students assigned to {data.counsellor.name} ({data.counsellor.empCode}). Select a registration number to open that student.
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map((item) => (
            <div key={item.label} className={`rounded-xl border border-t-4 px-3 py-2 ${item.tone}`}>
              <dt className="text-[11px] font-bold">{item.label}</dt>
              <dd className="text-xl font-black">{item.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={CARD}>
        <label className="flex items-center gap-2">
          <Search size={16} className="text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search registration number or name"
            aria-label="Search my students"
            className="w-full max-w-sm rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none"
          />
        </label>
        {/* Keyed by the search so that a new one starts from the first page. */}
        <DataTable
          key={term}
          onStudent={openStudent}
          table={{
            title: 'Student details',
            columns: [...identity, { key: 'email', label: 'Email' }, { key: 'contactNumber', label: 'Contact' }, ...academics],
            rows: matches,
          }}
        />
      </div>

      {reports.map((table) => (
        <div key={table.title} className={CARD}>
          <DataTable table={table} onStudent={openStudent} />
        </div>
      ))}
    </div>
  );
};

export default MyStudentsView;
