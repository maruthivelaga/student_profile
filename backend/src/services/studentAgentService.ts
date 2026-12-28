// Read-only queries behind the guided Student Information Agent (/mad/agent).
// Every lookup is restricted to the students the signed-in staff member may see.
import Student from '../models/Student';
import User from '../models/User';
import Counsellor from '../models/Counsellor';
import Academic from '../models/Academic';
import Attendance from '../models/Attendance';
import Profile from '../models/Profile';
import Achievement from '../models/Achievement';
import Certification from '../models/Certification';
import CambridgeCertification from '../models/CambridgeCertification';
import ActivityCertification from '../models/ActivityCertification';
import Project from '../models/Project';
import CodingChallenge from '../models/CodingChallenge';
import LeadershipActivity from '../models/LeadershipActivity';
import CoCurricularActivity from '../models/CoCurricularActivity';
import ExtraCurricularActivity from '../models/ExtraCurricularActivity';
import PhysicalFitnessActivity from '../models/PhysicalFitnessActivity';
import { getProfileDocuments } from './profileDocumentService';

export const CATEGORIES = ['details', 'attendance', 'marks', 'performance'] as const;
export type Category = (typeof CATEGORIES)[number];

const ATTENDANCE_MINIMUM = 75;

export class AgentError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface Column { key: string; label: string }
export interface Table { title: string; columns: Column[]; rows: Record<string, any>[] }
export interface Report {
  title: string;
  note?: string;
  summary: { label: string; value: string | number }[];
  highlights: string[];
  tables: Table[];
}

export interface Scope { filter: Record<string, any>; label: string }

/** Which students this staff member is allowed to query. */
export const resolveScope = async (userId: string): Promise<Scope> => {
  const user: any = await User.findById(userId).lean();
  if (!user) throw new AgentError(401, 'User no longer exists.');

  if (user.role === 'ADMIN' || user.role === 'PLACEMENT_OFFICER') {
    return { filter: {}, label: 'All departments' };
  }
  if (user.role === 'HOD') {
    if (!user.department) throw new AgentError(403, 'No department is assigned to your HOD account.');
    return { filter: { department: user.department }, label: `${user.department} department` };
  }
  if (user.role !== 'FACULTY' && user.role !== 'COUNSELLOR') {
    throw new AgentError(403, 'The Student Information Agent is for staff accounts only.');
  }

  // Faculty and counsellors: their counselling students, plus their year if they coordinate one.
  let counsellor: any = await Counsellor.findOne({ userId }).lean();
  if (!counsellor && user.empCode) counsellor = await Counsellor.findOne({ empCode: user.empCode }).lean();

  const allowed: any[] = [];
  const labels: string[] = [];
  if (user.assignedYear) {
    allowed.push({ year: Number(user.assignedYear) });
    labels.push(`Year ${user.assignedYear} students`);
  }
  const empCode = counsellor?.empCode || user.empCode;
  if (empCode) allowed.push({ counselorEmpCode: empCode });
  if (counsellor?.assignedStudentIds?.length) allowed.push({ _id: { $in: counsellor.assignedStudentIds } });
  if (counsellor?.assignedRollNumbers?.length) allowed.push({ rollNumber: { $in: counsellor.assignedRollNumbers } });
  labels.push('your counselling students');

  // An account with no assignment must match nothing, never everything.
  return { filter: allowed.length ? { $or: allowed } : { _id: { $in: [] } }, label: labels.join(' and ') };
};

const scoped = (scope: Scope, extra: Record<string, any>) => ({ $and: [scope.filter, extra] });

// The database holds only each student's current study year, so a calendar academic
// year is derived: the current one starts in June (override with CURRENT_ACADEMIC_YEAR).
export const currentAcademicYear = (now = new Date()): number => {
  const configured = Number(process.env.CURRENT_ACADEMIC_YEAR);
  if (Number.isInteger(configured) && configured > 2000) return configured;
  return now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
};

export const academicYearLabel = (start: number) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`;

export interface Selection {
  academicYear: number;
  year: number;
  semester: number | null; // null means both semesters of the year
  department: string | null;
  section: string | null;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export const parseCohort = (query: Record<string, unknown>) => {
  const current = currentAcademicYear();
  const academicYear = Number(text(query.academicYear));
  const year = Number(text(query.year));
  const offset = current - academicYear;
  if (!Number.isInteger(academicYear) || offset < 0 || offset > 3) throw new AgentError(400, 'Choose a valid academic year.');
  if (![1, 2, 3, 4].includes(year) || year + offset > 4) throw new AgentError(400, 'Choose a valid year of study.');
  return { academicYear, year, currentYear: year + offset };
};

export const parseSelection = (query: Record<string, unknown>): Selection & { currentYear: number } => {
  const cohort = parseCohort(query);
  const semesterText = text(query.semester);
  const semester = semesterText === 'ALL' ? null : Number(semesterText);
  if (semester !== null && semester !== cohort.year * 2 - 1 && semester !== cohort.year * 2) {
    throw new AgentError(400, 'Choose a semester that belongs to the selected year.');
  }
  const pick = (value: unknown, name: string) => {
    const chosen = text(value);
    if (!chosen) throw new AgentError(400, `Choose a ${name}.`);
    return chosen === 'ALL' ? null : chosen;
  };
  return { ...cohort, semester, department: pick(query.department, 'department'), section: pick(query.section, 'section') };
};

const countBy = (values: string[]) => {
  const counts = new Map<string, number>();
  for (const value of values) if (value) counts.set(value, (counts.get(value) || 0) + 1);
  return [...counts]
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
    .map(([value, count]) => ({ value, count }));
};

export const getContext = async (scope: Scope) => {
  const current = currentAcademicYear();
  const students: any[] = await Student.find(scope.filter).select('department').lean();
  return {
    scopeLabel: scope.label,
    studentCount: students.length,
    departments: countBy(students.map((s) => s.department)).map((d) => d.value),
    academicYears: [0, 1, 2, 3].map((offset) => ({
      value: current - offset,
      label: academicYearLabel(current - offset),
      // A cohort further back can only have been in a year that leaves it enrolled today.
      years: [1, 2, 3, 4].filter((year) => year + offset <= 4),
    })),
  };
};

export const getCohortOptions = async (scope: Scope, query: Record<string, unknown>) => {
  const { currentYear } = parseCohort(query);
  const department = text(query.department);
  const students: any[] = await Student.find(scoped(scope, { year: currentYear })).select('department section').lean();
  const inDepartment = department && department !== 'ALL' ? students.filter((s) => s.department === department) : students;
  return {
    departments: countBy(students.map((s) => s.department)),
    sections: countBy(inDepartment.map((s) => s.section)),
  };
};

const round = (value: number, digits = 2) => Number(value.toFixed(digits));
const average = (values: number[]) => (values.length ? round(values.reduce((a, b) => a + b, 0) / values.length) : null);
const percent = (attended: number, total: number) => (total > 0 ? round((attended / total) * 100, 1) : null);
const show = (value: number | string | null | undefined) => (value === null || value === undefined || value === '' ? '-' : value);

const groupByStudent = (records: any[]) => {
  const map = new Map<string, any[]>();
  for (const record of records) {
    const id = String(record.studentId);
    if (!map.has(id)) map.set(id, []);
    map.get(id)!.push(record);
  }
  return map;
};

const attendanceTotals = (records: any[]) => {
  const attended = records.reduce((sum, r) => sum + (Number(r.attended) || 0), 0);
  const total = records.reduce((sum, r) => sum + (Number(r.total) || 0), 0);
  return { attended, total, pct: percent(attended, total) };
};

const gradePointAverage = (records: any[]) => average(records.map((r) => Number(r.sgpa)).filter((v) => v > 0));
const backlogs = (records: any[]) => records.reduce((sum, r) => sum + (Number(r.activeBacklogs) || 0), 0);

const identityColumns: Column[] = [
  { key: 'rollNumber', label: 'Reg. No.' },
  { key: 'name', label: 'Name' },
  { key: 'department', label: 'Dept.' },
  { key: 'section', label: 'Section' },
];

const identity = (student: any) => ({
  id: String(student._id),
  rollNumber: student.rollNumber,
  name: student.userId?.name || 'Unknown',
  department: student.department,
  section: student.section,
});

export const buildReport = async (scope: Scope, category: Category, query: Record<string, unknown>): Promise<Report> => {
  const selection = parseSelection(query);
  const { year, semester, department, section } = selection;
  const semesters = semester ? [semester] : [year * 2 - 1, year * 2];

  const cohort: Record<string, any> = { year: selection.currentYear };
  if (department) cohort.department = department;
  if (section) cohort.section = section;
  const students: any[] = await Student.find(scoped(scope, cohort)).populate('userId', 'name email').lean();
  students.sort((a, b) => String(a.rollNumber).localeCompare(String(b.rollNumber)));
  const ids = students.map((s) => s._id);

  const heading = { details: 'Student Details', attendance: 'Attendance', marks: 'Marks', performance: 'Academic Performance' }[category];
  const report: Report = {
    title: [
      heading,
      academicYearLabel(selection.academicYear),
      `Year ${year}`,
      semester ? `Semester ${semester}` : 'Both semesters',
      department || 'All departments',
      section ? `Section ${section}` : 'All sections',
    ].join(' | '),
    summary: [{ label: 'Students', value: students.length }],
    highlights: [],
    tables: [],
  };
  if (selection.currentYear !== year) {
    report.note = `These students are currently in Year ${selection.currentYear}; the figures are from their Year ${year} records.`;
  }
  if (!students.length) {
    report.highlights.push('No students match this selection. Try another section or academic year.');
    return report;
  }

  if (category === 'details') {
    report.note = [report.note, 'Student details are current and do not vary by semester.'].filter(Boolean).join(' ');
    report.summary.push(
      { label: 'Male', value: students.filter((s) => s.gender === 'M').length },
      { label: 'Female', value: students.filter((s) => s.gender === 'F').length },
      { label: 'Hostellers', value: students.filter((s) => s.hostelerStatus === 'H').length },
      { label: 'Day scholars', value: students.filter((s) => s.hostelerStatus === 'D').length },
    );
    report.tables.push({
      title: 'Students',
      columns: [
        ...identityColumns,
        { key: 'email', label: 'Email' },
        { key: 'contact', label: 'Contact' },
        { key: 'counsellor', label: 'Counsellor' },
      ],
      rows: students.map((s) => ({
        ...identity(s),
        email: show(s.userId?.email),
        contact: show(s.contactNumber),
        counsellor: show(s.counselorName),
      })),
    });
    return report;
  }

  if (category === 'attendance') {
    const records: any[] = await Attendance.find({ studentId: { $in: ids }, semester: { $in: semesters } }).lean();
    const byStudent = groupByStudent(records);
    const rows = students.map((s) => {
      const totals = attendanceTotals(byStudent.get(String(s._id)) || []);
      return {
        ...identity(s),
        attended: totals.total ? totals.attended : '-',
        total: totals.total || '-',
        pct: show(totals.pct),
        status: totals.pct === null ? 'No data' : totals.pct >= ATTENDANCE_MINIMUM ? 'OK' : 'Low',
      };
    });
    const low = rows.filter((r) => r.status === 'Low');
    const withData = rows.filter((r) => r.status !== 'No data').length;
    const overall = attendanceTotals(records).pct;
    report.summary.push(
      { label: 'With attendance data', value: withData },
      { label: 'Overall attendance', value: overall === null ? '-' : `${overall}%` },
      { label: `Below ${ATTENDANCE_MINIMUM}%`, value: low.length },
    );
    if (!withData) report.highlights.push('No attendance has been recorded for this selection.');
    else if (!low.length) report.highlights.push(`Every student with data is at or above ${ATTENDANCE_MINIMUM}%.`);
    else report.highlights.push(`${low.length} of ${withData} students are below ${ATTENDANCE_MINIMUM}%.`);

    const columns = [...identityColumns, { key: 'attended', label: 'Attended' }, { key: 'total', label: 'Held' }, { key: 'pct', label: '%' }, { key: 'status', label: 'Status' }];
    if (low.length) report.tables.push({ title: `Below ${ATTENDANCE_MINIMUM}%`, columns, rows: [...low].sort((a, b) => Number(a.pct) - Number(b.pct)) });
    report.tables.push({ title: 'All students', columns, rows });

    const subjects = new Map<string, any[]>();
    for (const r of records) {
      const key = `${r.semester}|${r.subjectCode}`;
      if (!subjects.has(key)) subjects.set(key, []);
      subjects.get(key)!.push(r);
    }
    if (subjects.size) {
      report.tables.push({
        title: 'Subject-wise attendance',
        columns: [{ key: 'semester', label: 'Sem' }, { key: 'code', label: 'Code' }, { key: 'subject', label: 'Subject' }, { key: 'students', label: 'Students' }, { key: 'pct', label: 'Average %' }],
        rows: [...subjects.values()]
          .map((list) => ({ semester: list[0].semester, code: list[0].subjectCode, subject: list[0].subjectName, students: list.length, pct: show(attendanceTotals(list).pct) }))
          .sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code)),
      });
    }
    return report;
  }

  // Marks and performance both need every semester up to the selection (for CGPA).
  const academics: any[] = await Academic.find({ studentId: { $in: ids }, semester: { $lte: Math.max(...semesters) } }).lean();
  const byStudent = groupByStudent(academics);
  const selected = academics.filter((a) => semesters.includes(Number(a.semester)));

  if (category === 'marks') {
    const rows = students.map((s) => {
      const own = (byStudent.get(String(s._id)) || []).filter((a) => semesters.includes(Number(a.semester)));
      const row: Record<string, any> = { ...identity(s), backlogs: own.length ? backlogs(own) : '-' };
      for (const sem of semesters) row[`sgpa${sem}`] = show(own.find((a) => Number(a.semester) === sem)?.sgpa || null);
      return row;
    });
    const sgpas = selected.map((a) => Number(a.sgpa)).filter((v) => v > 0);
    report.summary.push(
      { label: 'With marks data', value: new Set(selected.map((a) => String(a.studentId))).size },
      { label: 'Average SGPA', value: show(average(sgpas)) },
      { label: 'Highest SGPA', value: sgpas.length ? Math.max(...sgpas) : '-' },
      { label: 'Active backlogs', value: backlogs(selected) },
    );
    report.tables.push({
      title: 'Semester results',
      columns: [...identityColumns, ...semesters.map((sem) => ({ key: `sgpa${sem}`, label: `SGPA (Sem ${sem})` })), { key: 'backlogs', label: 'Backlogs' }],
      rows,
    });

    const subjects = new Map<string, { semester: number; code: string; subject: string; totals: number[]; grades: string[] }>();
    for (const record of selected) {
      for (const sub of record.subjects || []) {
        const key = `${record.semester}|${sub.code}`;
        if (!subjects.has(key)) subjects.set(key, { semester: record.semester, code: sub.code, subject: sub.name, totals: [], grades: [] });
        const entry = subjects.get(key)!;
        if (Number(sub.totalMarks) > 0) entry.totals.push(Number(sub.totalMarks));
        entry.grades.push(sub.grade);
      }
    }
    if (subjects.size) {
      report.tables.push({
        title: 'Subject-wise results',
        columns: [{ key: 'semester', label: 'Sem' }, { key: 'code', label: 'Code' }, { key: 'subject', label: 'Subject' }, { key: 'students', label: 'Students' }, { key: 'average', label: 'Average marks' }, { key: 'grades', label: 'Grades' }],
        rows: [...subjects.values()]
          .sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code))
          .map((e) => ({
            semester: e.semester,
            code: e.code,
            subject: e.subject,
            students: e.grades.length,
            average: show(average(e.totals)),
            grades: countBy(e.grades).map((g) => `${g.value}: ${g.count}`).join(', '),
          })),
      });
    } else {
      report.highlights.push('No subject-wise marks are recorded for this selection; only semester results are shown.');
    }
    return report;
  }

  const attendance: any[] = await Attendance.find({ studentId: { $in: ids }, semester: { $in: semesters } }).lean();
  const attendanceByStudent = groupByStudent(attendance);
  const rows = students.map((s) => {
    const history = byStudent.get(String(s._id)) || [];
    const own = history.filter((a) => semesters.includes(Number(a.semester)));
    const cgpa = gradePointAverage(history);
    const pct = attendanceTotals(attendanceByStudent.get(String(s._id)) || []).pct;
    const due = backlogs(history);
    const concerns = [
      pct !== null && pct < ATTENDANCE_MINIMUM ? 'Low attendance' : '',
      due > 0 ? 'Backlogs' : '',
      cgpa !== null && cgpa < 6 ? 'CGPA below 6' : '',
    ].filter(Boolean);
    return {
      ...identity(s),
      sgpa: show(gradePointAverage(own)),
      cgpa: show(cgpa),
      pct: show(pct),
      backlogs: history.length ? due : '-',
      remarks: concerns.join(', ') || (cgpa === null && pct === null ? 'No data' : 'On track'),
    };
  });
  const cgpas = rows.map((r) => Number(r.cgpa)).filter((v) => !Number.isNaN(v));
  const attention = rows.filter((r) => r.remarks !== 'On track' && r.remarks !== 'No data');
  report.summary.push(
    { label: 'Average CGPA', value: show(average(cgpas)) },
    { label: 'CGPA 8 and above', value: cgpas.filter((v) => v >= 8).length },
    { label: 'With backlogs', value: rows.filter((r) => Number(r.backlogs) > 0).length },
    { label: 'Need attention', value: attention.length },
  );
  const top = rows.filter((r) => r.cgpa !== '-').sort((a, b) => Number(b.cgpa) - Number(a.cgpa)).slice(0, 5);
  if (top.length) report.highlights.push(`Highest CGPA: ${top[0].name} (${top[0].rollNumber}) with ${top[0].cgpa}.`);
  report.highlights.push(`${attention.length} of ${rows.length} students have low attendance, backlogs or a CGPA below 6.`);

  const columns = [...identityColumns, { key: 'sgpa', label: 'SGPA' }, { key: 'cgpa', label: 'CGPA' }, { key: 'pct', label: 'Attendance %' }, { key: 'backlogs', label: 'Backlogs' }, { key: 'remarks', label: 'Remarks' }];
  if (top.length) report.tables.push({ title: 'Top performers', columns, rows: top });
  if (attention.length) report.tables.push({ title: 'Need attention', columns, rows: attention });
  report.tables.push({ title: 'All students', columns, rows });
  return report;
};

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const searchStudents = async (scope: Scope, query: unknown) => {
  const term = text(query);
  if (term.length < 2 || term.length > 60) throw new AgentError(400, 'Enter between 2 and 60 characters of a registration number or name.');
  const pattern = escapeRegex(term);
  const users = await User.find({ role: 'STUDENT', name: { $regex: pattern, $options: 'i' } }).select('_id').lean();
  const students: any[] = await Student.find(
    scoped(scope, { $or: [{ rollNumber: { $regex: pattern, $options: 'i' } }, { userId: { $in: users.map((u) => u._id) } }] })
  )
    .populate('userId', 'name')
    .limit(21)
    .lean();
  return {
    truncated: students.length > 20,
    matches: students.slice(0, 20).map((s) => ({ ...identity(s), year: s.year })),
  };
};

const fieldTable = (title: string, entries: [string, unknown][]): Table => ({
  title,
  columns: [{ key: 'field', label: 'Field' }, { key: 'value', label: 'Value' }],
  rows: entries
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([field, value]) => ({ field, value })),
});

const activitySources: [string, any, string][] = [
  ['Achievement', Achievement, 'title'],
  ['Certification', Certification, 'certificateName'],
  ['Cambridge certification', CambridgeCertification, 'certificateName'],
  ['Activity certification', ActivityCertification, 'activityName'],
  ['Project', Project, 'projectTitle'],
  ['Coding challenge', CodingChallenge, 'eventName'],
  ['Leadership', LeadershipActivity, 'leadershipRole'],
  ['Co-curricular', CoCurricularActivity, 'activityName'],
  ['Extra-curricular', ExtraCurricularActivity, 'activityName'],
  ['Sports and fitness', PhysicalFitnessActivity, 'activityName'],
];

/** A student the caller may see. Out-of-scope students look exactly like missing ones. */
export const findStudent = async (scope: Scope, studentId: string): Promise<any> => {
  if (!/^[a-f\d]{24}$/i.test(studentId)) throw new AgentError(400, 'Invalid student.');
  const student = await Student.findOne(scoped(scope, { _id: studentId })).populate('userId', 'name email').lean();
  if (!student) throw new AgentError(404, 'Student not found among the students you can access.');
  return student;
};

/** What the student's own profile page loads, without creating a profile when none exists. */
export const getStudentProfilePage = async (scope: Scope, studentId: string) => {
  const { userId, ...student } = await findStudent(scope, studentId);
  const profile: any = await Profile.findOne({ studentId: student._id }).lean();
  return {
    student,
    profile: profile || {},
    profileDocuments: profile ? getProfileDocuments(profile) : [],
    user: { id: String(userId?._id || ''), name: userId?.name || 'Unknown', email: userId?.email || '' },
  };
};

export const getStudentProfile = async (scope: Scope, studentId: string): Promise<Report> => {
  const student = await findStudent(scope, studentId);

  const [academics, attendance, profile, ...activities]: any[] = await Promise.all([
    Academic.find({ studentId: student._id }).sort({ semester: 1 }).lean(),
    Attendance.find({ studentId: student._id }).lean(),
    Profile.findOne({ studentId: student._id }).lean(),
    ...activitySources.map(([, source]) => source.find({ studentId: student._id }).lean()),
  ]);

  const cgpa = gradePointAverage(academics);
  const overall = attendanceTotals(attendance).pct;
  const semesters = [...new Set<number>([...academics, ...attendance].map((r: any) => Number(r.semester)))].sort((a, b) => a - b);
  const activityRows = activitySources.flatMap(([type, , titleField], index) =>
    activities[index].map((item: any) => ({ type, title: show(item[titleField]), status: show(item.status) }))
  );

  const report: Report = {
    title: `${student.userId?.name || 'Unknown'} (${student.rollNumber})`,
    summary: [
      { label: 'CGPA', value: show(cgpa) },
      { label: 'Attendance (all semesters)', value: overall === null ? '-' : `${overall}%` },
      { label: 'Active backlogs', value: academics.length ? backlogs(academics) : '-' },
      { label: 'Profile score', value: round(Number(student.overallScore) || 0) },
      { label: 'Activities', value: activityRows.length },
    ],
    highlights: [],
    tables: [
      fieldTable('Personal and academic details', [
        ['Registration number', student.rollNumber],
        ['Name', student.userId?.name],
        ['Email', student.userId?.email],
        ['Contact number', student.contactNumber],
        ['Date of birth', profile?.dateOfBirth],
        ['Gender', student.gender === 'M' ? 'Male' : student.gender === 'F' ? 'Female' : ''],
        ['Department', student.department],
        ['Branch', student.branch],
        ['Year', student.year],
        ['Section', student.section],
        ['Counsellor', student.counselorName],
        ['Residence', student.hostelerStatus === 'H' ? 'Hostel' : student.hostelerStatus === 'D' ? 'Day scholar' : ''],
        ['10th marks', profile?.tenthMarks],
        ['Intermediate marks', profile?.interMarks || student.intermediatePercentage || ''],
        ['EAMCET rank', profile?.eamcetRank],
        ['VSAT rank', profile?.vsatRank],
        ['Technical skills', profile?.skills?.technical?.join(', ')],
        ['Soft skills', profile?.skills?.soft?.join(', ')],
        ['GitHub', profile?.profiles?.github],
        ['LinkedIn', profile?.profiles?.linkedin],
      ]),
    ],
  };

  if (overall !== null && overall < ATTENDANCE_MINIMUM) report.highlights.push(`Attendance is below ${ATTENDANCE_MINIMUM}%.`);
  if (backlogs(academics) > 0) report.highlights.push(`Has ${backlogs(academics)} active backlog(s).`);

  if (semesters.length) {
    report.tables.push({
      title: 'Semester performance',
      columns: [{ key: 'semester', label: 'Sem' }, { key: 'sgpa', label: 'SGPA' }, { key: 'pct', label: 'Attendance %' }, { key: 'backlogs', label: 'Backlogs' }],
      rows: semesters.map((sem) => {
        const record = academics.find((a: any) => Number(a.semester) === sem);
        return {
          semester: sem,
          sgpa: show(record?.sgpa || null),
          pct: show(attendanceTotals(attendance.filter((a: any) => Number(a.semester) === sem)).pct),
          backlogs: record ? Number(record.activeBacklogs) || 0 : '-',
        };
      }),
    });
  }
  const marks = academics.flatMap((record: any) =>
    (record.subjects || []).map((s: any) => ({
      semester: record.semester, code: s.code, subject: s.name,
      internal: s.internalMarks, external: s.externalMarks, total: s.totalMarks, grade: s.grade,
    }))
  );
  if (marks.length) {
    report.tables.push({
      title: 'Subject marks',
      columns: [{ key: 'semester', label: 'Sem' }, { key: 'code', label: 'Code' }, { key: 'subject', label: 'Subject' }, { key: 'internal', label: 'Internal' }, { key: 'external', label: 'External' }, { key: 'total', label: 'Total' }, { key: 'grade', label: 'Grade' }],
      rows: marks,
    });
  }
  if (attendance.length) {
    report.tables.push({
      title: 'Subject attendance',
      columns: [{ key: 'semester', label: 'Sem' }, { key: 'code', label: 'Code' }, { key: 'subject', label: 'Subject' }, { key: 'attended', label: 'Attended' }, { key: 'total', label: 'Held' }, { key: 'pct', label: '%' }],
      rows: [...attendance]
        .sort((a: any, b: any) => a.semester - b.semester || String(a.subjectCode).localeCompare(String(b.subjectCode)))
        .map((a: any) => ({ semester: a.semester, code: a.subjectCode, subject: a.subjectName, attended: a.attended, total: a.total, pct: show(percent(a.attended, a.total)) })),
    });
  }
  if (activityRows.length) {
    report.tables.push({
      title: 'Achievements and activities',
      columns: [{ key: 'type', label: 'Type' }, { key: 'title', label: 'Title' }, { key: 'status', label: 'Status' }],
      rows: activityRows,
    });
  }
  if (!semesters.length) report.highlights.push('No marks or attendance are recorded for this student yet.');
  return report;
};
