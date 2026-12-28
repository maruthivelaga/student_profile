import { Response } from 'express';
import XLSX from 'xlsx';
import Academic from '../models/Academic';
import Attendance from '../models/Attendance';
import Student from '../models/Student';
import { AuthenticatedRequest } from '../middleware/auth';

const STUDENT_HEADERS = [
  'rollNumber',
  'branch',
  'department',
  'year',
  'section',
  'contactNumber',
  'counselorName',
  'counselorEmpCode',
  'intermediatePercentage',
  'hostelerStatus',
  'gender',
  'initialConcession',
  'concessionPercentage',
  'scholarshipEligible',
];
const ATTENDANCE_HEADERS = [
  'rollNumber',
  'semester',
  'subjectCode',
  'subjectName',
  'attended',
  'total',
];
const MARKS_HEADERS = [
  'rollNumber',
  'semester',
  'sgpa',
  'activeBacklogs',
  'clearedBacklogs',
  'rGradeCount',
  'iGradeCount',
  'crtAttendance',
  'crtPerformance',
  'subjectCode',
  'subjectName',
  'internalMarks',
  'externalMarks',
  'totalMarks',
  'maxMarks',
  'grade',
];

type WorkbookRow = Record<string, unknown>;

const workbookRows = (workbook: XLSX.WorkBook, sheetName: string, expectedHeaders: string[]) => {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new Error(`Missing "${sheetName}" worksheet.`);

  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: false });
  const headers = (rows[0] || []).map(value => String(value).trim());
  const missingHeaders = expectedHeaders.filter(header => !headers.includes(header));
  const unknownHeaders = headers.filter(header => header && !expectedHeaders.includes(header));
  if (missingHeaders.length || unknownHeaders.length || new Set(headers).size !== headers.length) {
    const issues = [
      missingHeaders.length ? `missing columns: ${missingHeaders.join(', ')}` : '',
      unknownHeaders.length ? `unknown columns: ${unknownHeaders.join(', ')}` : '',
      new Set(headers).size !== headers.length ? 'duplicate columns' : '',
    ].filter(Boolean);
    throw new Error(`Invalid "${sheetName}" worksheet headers (${issues.join('; ')}). Download a fresh template.`);
  }

  return rows.slice(1).flatMap((values, index) => {
    const row = Object.fromEntries(headers.map((header, column) => [header, values[column] ?? '']));
    if (Object.values(row).every(value => String(value).trim() === '')) return [];
    if (/^EXAMPLE-\d{3}$/i.test(String(row.rollNumber ?? '').trim())) return [];
    return [{ row, rowNumber: index + 2 }];
  });
};

const text = (value: unknown, field: string, sheet: string, rowNumber: number, required = false): string => {
  const result = String(value ?? '').trim();
  if (required && !result) throw new Error(`${sheet} row ${rowNumber}: ${field} is required.`);
  return result;
};

const number = (
  value: unknown,
  field: string,
  sheet: string,
  rowNumber: number,
  options: { required?: boolean; min?: number; max?: number; integer?: boolean } = {},
): number | undefined => {
  const raw = String(value ?? '').trim();
  if (!raw && !options.required) return undefined;
  const parsed = Number(raw);
  if (
    !raw ||
    !Number.isFinite(parsed) ||
    (options.min !== undefined && parsed < options.min) ||
    (options.max !== undefined && parsed > options.max) ||
    (options.integer && !Number.isInteger(parsed))
  ) {
    const range = options.min !== undefined && options.max !== undefined
      ? `between ${options.min} and ${options.max}`
      : options.min !== undefined ? `at least ${options.min}` : 'a valid number';
    throw new Error(`${sheet} row ${rowNumber}: ${field} must be ${range}${options.integer ? ' and a whole number' : ''}.`);
  }
  return parsed;
};

const boolean = (value: unknown, field: string, rowNumber: number): boolean | undefined => {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return undefined;
  if (['true', 'yes', '1'].includes(raw)) return true;
  if (['false', 'no', '0'].includes(raw)) return false;
  throw new Error(`Students row ${rowNumber}: ${field} must be TRUE or FALSE.`);
};

const optionalTextFields = ['branch', 'department', 'section', 'contactNumber', 'counselorName', 'counselorEmpCode'] as const;
const studentNumericFields = ['intermediatePercentage', 'initialConcession', 'concessionPercentage'] as const;

export const parseDeoWorkbook = (buffer: Buffer) => {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const studentRows = workbookRows(workbook, 'Students', STUDENT_HEADERS);
  const attendanceRows = workbookRows(workbook, 'Attendance', ATTENDANCE_HEADERS);
  const marksRows = workbookRows(workbook, 'Marks', MARKS_HEADERS);

  if (studentRows.length + attendanceRows.length + marksRows.length > 20000) {
    throw new Error('Workbook contains more than 20,000 data rows.');
  }

  const students = studentRows.map(({ row, rowNumber }) => {
    const rollNumber = text(row.rollNumber, 'rollNumber', 'Students', rowNumber, true).toUpperCase();
    const updates: Record<string, unknown> = {};
    for (const field of optionalTextFields) {
      const value = text(row[field], field, 'Students', rowNumber);
      if (value) updates[field] = value;
    }
    const year = number(row.year, 'year', 'Students', rowNumber, { min: 1, max: 4, integer: true });
    if (year !== undefined) updates.year = year;
    for (const field of studentNumericFields) {
      const value = number(row[field], field, 'Students', rowNumber, { min: 0 });
      if (value !== undefined) updates[field] = value;
    }
    const hostelerStatus = text(row.hostelerStatus, 'hostelerStatus', 'Students', rowNumber).toUpperCase();
    if (hostelerStatus && !['H', 'D'].includes(hostelerStatus)) {
      throw new Error(`Students row ${rowNumber}: hostelerStatus must be H, D, or blank.`);
    }
    if (hostelerStatus) updates.hostelerStatus = hostelerStatus;
    const gender = text(row.gender, 'gender', 'Students', rowNumber).toUpperCase();
    if (gender && !['M', 'F'].includes(gender)) {
      throw new Error(`Students row ${rowNumber}: gender must be M, F, or blank.`);
    }
    if (gender) updates.gender = gender;
    const scholarshipEligible = boolean(row.scholarshipEligible, 'scholarshipEligible', rowNumber);
    if (scholarshipEligible !== undefined) updates.scholarshipEligible = scholarshipEligible;
    return { rollNumber, updates, rowNumber };
  });

  const attendance = attendanceRows.map(({ row, rowNumber }) => {
    const attended = number(row.attended, 'attended', 'Attendance', rowNumber, { required: true, min: 0, integer: true })!;
    const total = number(row.total, 'total', 'Attendance', rowNumber, { required: true, min: 1, integer: true })!;
    if (attended > total) throw new Error(`Attendance row ${rowNumber}: attended cannot exceed total.`);
    return {
      rollNumber: text(row.rollNumber, 'rollNumber', 'Attendance', rowNumber, true).toUpperCase(),
      semester: number(row.semester, 'semester', 'Attendance', rowNumber, { required: true, min: 1, max: 8, integer: true })!,
      subjectCode: text(row.subjectCode, 'subjectCode', 'Attendance', rowNumber, true).toUpperCase(),
      subjectName: text(row.subjectName, 'subjectName', 'Attendance', rowNumber, true),
      attended,
      total,
      rowNumber,
    };
  });

  const academicGroups = new Map<string, {
    rollNumber: string;
    semester: number;
    updates: Record<string, number>;
    subjects: Array<Record<string, string | number>>;
    subjectCodes: Set<string>;
    rowNumber: number;
  }>();
  const aggregateFields = ['activeBacklogs', 'clearedBacklogs', 'rGradeCount', 'iGradeCount', 'crtAttendance', 'crtPerformance'] as const;
  for (const { row, rowNumber } of marksRows) {
    const rollNumber = text(row.rollNumber, 'rollNumber', 'Marks', rowNumber, true).toUpperCase();
    const semester = number(row.semester, 'semester', 'Marks', rowNumber, { required: true, min: 1, max: 8, integer: true })!;
    const key = `${rollNumber}:${semester}`;
    const sgpa = number(row.sgpa, 'sgpa', 'Marks', rowNumber, { required: true, min: 0, max: 10 })!;
    let group = academicGroups.get(key);
    if (!group) {
      group = { rollNumber, semester, updates: { sgpa }, subjects: [], subjectCodes: new Set(), rowNumber };
      academicGroups.set(key, group);
    } else if (group.updates.sgpa !== sgpa) {
      throw new Error(`Marks row ${rowNumber}: sgpa must match other rows for ${rollNumber}, semester ${semester}.`);
    }
    for (const field of aggregateFields) {
      const max = field === 'crtAttendance' || field === 'crtPerformance' ? 100 : undefined;
      const value = number(row[field], field, 'Marks', rowNumber, { min: 0, max, integer: max === undefined });
      if (value !== undefined) {
        if (group.updates[field] !== undefined && group.updates[field] !== value) {
          throw new Error(`Marks row ${rowNumber}: ${field} must match other rows for ${rollNumber}, semester ${semester}.`);
        }
        group.updates[field] = value;
      }
    }
    const code = text(row.subjectCode, 'subjectCode', 'Marks', rowNumber, true).toUpperCase();
    if (group.subjectCodes.has(code)) throw new Error(`Marks row ${rowNumber}: duplicate subjectCode ${code} for ${rollNumber}, semester ${semester}.`);
    group.subjectCodes.add(code);
    const maxMarks = number(row.maxMarks, 'maxMarks', 'Marks', rowNumber, { required: true, min: 1 })!;
    const internalMarks = number(row.internalMarks, 'internalMarks', 'Marks', rowNumber, { required: true, min: 0 })!;
    const externalMarks = number(row.externalMarks, 'externalMarks', 'Marks', rowNumber, { required: true, min: 0 })!;
    const totalMarks = number(row.totalMarks, 'totalMarks', 'Marks', rowNumber, { required: true, min: 0 })!;
    if (internalMarks > maxMarks || externalMarks > maxMarks || totalMarks > maxMarks) {
      throw new Error(`Marks row ${rowNumber}: marks cannot exceed maxMarks.`);
    }
    group.subjects.push({
      code,
      name: text(row.subjectName, 'subjectName', 'Marks', rowNumber, true),
      internalMarks,
      externalMarks,
      totalMarks,
      maxMarks,
      grade: text(row.grade, 'grade', 'Marks', rowNumber, true),
    });
  }

  const uniqueAttendance = new Set<string>();
  for (const record of attendance) {
    const key = `${record.rollNumber}:${record.semester}:${record.subjectCode}`;
    if (uniqueAttendance.has(key)) {
      throw new Error(`Attendance contains a duplicate record for ${record.rollNumber}, semester ${record.semester}, subject ${record.subjectCode}.`);
    }
    uniqueAttendance.add(key);
  }

  return { students, attendance, academics: [...academicGroups.values()] };
};

export const createDeoTemplateBuffer = (): Buffer => {
  const workbook = XLSX.utils.book_new();
  const exampleRows = Array.from({ length: 10 }, (_, index) => {
    const number = index + 1;
    const rollNumber = `EXAMPLE-${String(number).padStart(3, '0')}`;
    return { number, rollNumber };
  });
  const addSheet = (name: string, headers: string[], examples: unknown[][]) => {
    const sheet = XLSX.utils.aoa_to_sheet([headers, ...examples]);
    sheet['!cols'] = headers.map(header => ({ wch: Math.max(header.length + 3, 18) }));
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  };
  const instructions = XLSX.utils.aoa_to_sheet([
    ['DEO Student Data Upload Template'],
    ['Keep the worksheet names and column headers unchanged. Replace the 10 EXAMPLE rows with your data or delete unused rows.'],
    ['Rows whose rollNumber remains EXAMPLE-001 through EXAMPLE-010 are ignored during upload.'],
    ['Students: rollNumber must match an existing student. Blank optional fields are left unchanged.'],
    ['Attendance: one row per rollNumber, semester, and subjectCode; attended/total must be whole numbers.'],
    ['Marks: one row per subject. Repeat semester-level fields consistently on all rows for the same student and semester.'],
    ['A Marks upload replaces the listed subject marks for that student and semester.'],
    ['Only existing students can be updated. Any validation error rejects the full workbook without applying changes.'],
    ['Allowed values: hostelerStatus = H or D; gender = M or F; scholarshipEligible = TRUE or FALSE.'],
  ]);
  instructions['!cols'] = [{ wch: 118 }];
  XLSX.utils.book_append_sheet(workbook, instructions, 'Instructions');
  addSheet('Students', STUDENT_HEADERS, exampleRows.map(({ number, rollNumber }) => [
    rollNumber, 'CSE', 'Computer Science and Engineering', 2, 'A', '9000000000',
    `Example Counselor ${number}`, `EX${String(number).padStart(3, '0')}`,
    85 + (number % 10), number % 2 ? 'D' : 'H', number % 2 ? 'M' : 'F',
    0, 0, 'TRUE',
  ]));
  addSheet('Attendance', ATTENDANCE_HEADERS, exampleRows.map(({ number, rollNumber }) => [
    rollNumber, 3, `CS${String(number).padStart(3, '0')}`, `Example Subject ${number}`,
    30 + number, 40,
  ]));
  addSheet('Marks', MARKS_HEADERS, exampleRows.map(({ number, rollNumber }) => [
    rollNumber, 3, 7 + (number % 30) / 10, 0, 0, 0, 0, 85, 80,
    `CS${String(number).padStart(3, '0')}`, `Example Subject ${number}`,
    25 + number, 55 + number, 80 + (2 * number), 100, 'A',
  ]));

  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

export const downloadDeoTemplate = (_req: AuthenticatedRequest, res: Response): void => {
  const output = createDeoTemplateBuffer();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="deo-student-data-template.xlsx"');
  res.status(200).send(output);
};

export const uploadDeoWorkbook = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.file) {
    res.status(400).json({ message: 'Select an Excel workbook to upload.' });
    return;
  }

  try {
    const parsed = parseDeoWorkbook(req.file.buffer);
    const rollNumbers = [...new Set([
      ...parsed.students.map(record => record.rollNumber),
      ...parsed.attendance.map(record => record.rollNumber),
      ...parsed.academics.map(record => record.rollNumber),
    ])];
    const students = await Student.find({ rollNumber: { $in: rollNumbers } });
    const studentsByRoll = new Map(students.map(student => [student.rollNumber.toUpperCase(), student]));
    const missingRollNumbers = rollNumbers.filter(rollNumber => !studentsByRoll.has(rollNumber));
    if (missingRollNumbers.length) {
      res.status(400).json({
        message: `No existing student found for roll number(s): ${missingRollNumbers.slice(0, 20).join(', ')}${missingRollNumbers.length > 20 ? ', …' : ''}. No data was changed.`,
      });
      return;
    }

    for (const record of parsed.students) {
      if (Object.keys(record.updates).length) {
        const student = studentsByRoll.get(record.rollNumber)!;
        await Student.findOneAndUpdate({ _id: student._id }, { $set: record.updates }, { new: true, runValidators: true });
      }
    }
    for (const record of parsed.attendance) {
      const student = studentsByRoll.get(record.rollNumber)!;
      await Attendance.findOneAndUpdate(
        { studentId: student._id, semester: record.semester, subjectCode: record.subjectCode },
        { $set: { subjectName: record.subjectName, attended: record.attended, total: record.total } },
        { upsert: true, new: true, runValidators: true },
      );
    }
    for (const record of parsed.academics) {
      const student = studentsByRoll.get(record.rollNumber)!;
      await Academic.findOneAndUpdate(
        { studentId: student._id, semester: record.semester },
        { $set: { ...record.updates, subjects: record.subjects } },
        { upsert: true, new: true, runValidators: true },
      );
    }

    res.status(200).json({
      message: 'Workbook data uploaded successfully.',
      counts: {
        students: parsed.students.length,
        attendance: parsed.attendance.length,
        academicSemesters: parsed.academics.length,
      },
    });
  } catch (error) {
    res.status(400).json({
      message: error instanceof Error ? error.message : 'Unable to process the workbook.',
    });
  }
};
