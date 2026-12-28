// The dropdown questions the Student Information Agent asks inside the chat.
import React, { useEffect, useState } from 'react';
import { loadAgent } from './AgentReport';
import { STUDENT_SECTIONS, type StudentSection } from './studentSections';

export interface Context {
  scopeLabel: string;
  studentCount: number;
  departments: string[];
  academicYears: { value: number; label: string; years: number[] }[];
}
export type Grouping = 'department' | 'section';
export type Filters = Partial<Record<'category' | 'department' | 'academicYear' | 'year' | 'semester' | 'section', string>>;

export const CATEGORIES = [
  { value: 'details', label: 'Student Details' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'marks', label: 'Marks' },
  { value: 'performance', label: 'Academic Performance' },
];

const CARD = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm';
const SELECT = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 focus:border-indigo-400 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400';
const BUTTON = 'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-40';

const Field: React.FC<{ label: string; value: string; disabled?: boolean; options: { value: string; label: string }[]; onChange: (value: string) => void }> = ({ label, value, disabled, options, onChange }) => (
  <label className="space-y-1 text-xs font-semibold text-slate-600">
    <span className="block">{label}</span>
    <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className={SELECT}>
      <option value="" disabled>Select…</option>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>
);

/** Each dropdown opens once the ones before it are answered; changing one clears those that depend on it. */
export const GroupFilters: React.FC<{ context: Context; grouping: Grouping; initial: Filters; onSubmit: (filters: Filters, labels: string) => void }> = ({ context, grouping, initial, onSubmit }) => {
  const [filters, setFilters] = useState<Filters>(initial);
  const [sections, setSections] = useState<{ key: string; items: { value: string; count: number }[]; error?: string }>({ key: '', items: [] });
  const { category = '', department = '', academicYear = '', year = '', semester = '', section = '' } = filters;

  const sectionQuery = department && academicYear && year ? new URLSearchParams({ academicYear, year, department }).toString() : '';
  useEffect(() => {
    if (!sectionQuery) return;
    let current = true;
    loadAgent(`/options?${sectionQuery}`)
      .then((result) => current && setSections({ key: sectionQuery, items: result.sections }))
      .catch((error: Error) => current && setSections({ key: sectionQuery, items: [], error: error.message }));
    return () => {
      current = false;
    };
  }, [sectionQuery]);

  // Ignore sections that were loaded for an earlier combination.
  const loaded = !!sectionQuery && sections.key === sectionQuery;
  const chosenYear = context.academicYears.find((y) => String(y.value) === academicYear);
  const semesters = year ? [Number(year) * 2 - 1, Number(year) * 2] : [];
  const sectionOptions = loaded
    ? [
        ...(grouping === 'department' && sections.items.length ? [{ value: 'ALL', label: 'All sections' }] : []),
        ...sections.items.map((item) => ({ value: item.value, label: `Section ${item.value} (${item.count})` })),
      ]
    : [];
  const departmentOptions = [
    ...(grouping === 'department' && context.departments.length > 1 ? [{ value: 'ALL', label: 'All departments' }] : []),
    ...context.departments.map((name) => ({ value: name, label: name })),
  ];
  const complete = category && department && academicYear && year && semester && section && sectionOptions.some((o) => o.value === section);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!complete) return;
    onSubmit(filters, [
      CATEGORIES.find((c) => c.value === category)!.label,
      department === 'ALL' ? 'All departments' : department,
      chosenYear!.label,
      `Year ${year}`,
      semester === 'ALL' ? 'Both semesters' : `Semester ${semester}`,
      section === 'ALL' ? 'All sections' : `Section ${section}`,
    ].join(', '));
  };

  return (
    <form onSubmit={submit} className={CARD}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Information" value={category} options={CATEGORIES} onChange={(v) => setFilters({ ...filters, category: v })} />
        <Field label="Department" value={department} disabled={!category} options={departmentOptions} onChange={(v) => setFilters({ ...filters, department: v, section: '' })} />
        <Field label="Academic Year" value={academicYear} disabled={!department} options={context.academicYears.map((y) => ({ value: String(y.value), label: y.label }))} onChange={(v) => setFilters({ ...filters, academicYear: v, year: '', semester: '', section: '' })} />
        <Field label="Year" value={year} disabled={!academicYear} options={(chosenYear?.years || []).map((y) => ({ value: String(y), label: `Year ${y}` }))} onChange={(v) => setFilters({ ...filters, year: v, semester: '', section: '' })} />
        <Field label="Semester" value={semester} disabled={!year} options={[...semesters.map((s) => ({ value: String(s), label: `Semester ${s}` })), ...(year ? [{ value: 'ALL', label: 'Both semesters' }] : [])]} onChange={(v) => setFilters({ ...filters, semester: v })} />
        <Field label="Section" value={section} disabled={!semester || !loaded} options={sectionOptions} onChange={(v) => setFilters({ ...filters, section: v })} />
      </div>
      {loaded && !sections.items.length && (
        <p role="status" className="mt-3 text-sm text-amber-700">{sections.error || 'No students match this department, academic year and year.'}</p>
      )}
      <button type="submit" disabled={!complete} className={`mt-3 ${BUTTON}`}>Show results</button>
    </form>
  );
};

export const SectionPicker: React.FC<{ onOpen: (section: StudentSection, label: string) => void }> = ({ onOpen }) => {
  const [section, setSection] = useState('');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const chosen = STUDENT_SECTIONS.find((s) => s.key === section);
        if (chosen) onOpen(chosen.key, chosen.label);
      }}
      className={`flex flex-wrap items-end gap-3 ${CARD}`}
    >
      <div className="min-w-56 flex-1">
        <Field label="Profile section" value={section} options={STUDENT_SECTIONS.map((s) => ({ value: s.key, label: s.label }))} onChange={setSection} />
      </div>
      <button type="submit" disabled={!section} className={BUTTON}>Open</button>
    </form>
  );
};
