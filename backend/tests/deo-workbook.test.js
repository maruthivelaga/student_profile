const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');
const { createDeoTemplateBuffer, parseDeoWorkbook } = require('../dist/controllers/deoController');

const headers = {
  Students: [
    'rollNumber', 'branch', 'department', 'year', 'section', 'contactNumber',
    'counselorName', 'counselorEmpCode', 'intermediatePercentage',
    'hostelerStatus', 'gender', 'initialConcession', 'concessionPercentage',
    'scholarshipEligible',
  ],
  Attendance: ['rollNumber', 'semester', 'subjectCode', 'subjectName', 'attended', 'total'],
  Marks: [
    'rollNumber', 'semester', 'sgpa', 'activeBacklogs', 'clearedBacklogs',
    'rGradeCount', 'iGradeCount', 'crtAttendance', 'crtPerformance',
    'subjectCode', 'subjectName', 'internalMarks', 'externalMarks', 'totalMarks',
    'maxMarks', 'grade',
  ],
};

const workbookBuffer = (rows = {}) => {
  const workbook = XLSX.utils.book_new();
  for (const [sheetName, columns] of Object.entries(headers)) {
    const sheetRows = [columns, ...(rows[sheetName] || [])];
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(sheetRows), sheetName);
  }
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

test('parses valid data sheets and normalizes student and subject identifiers', () => {
  const parsed = parseDeoWorkbook(workbookBuffer({
    Students: [['s123', '', '', 2, '', '', '', '', '', '', '', '', '', true]],
    Attendance: [['s123', 3, 'cse101', 'Programming', 30, 40]],
    Marks: [['s123', 3, 8.5, 0, 0, 0, 0, 90, 85, 'cse101', 'Programming', 25, 65, 90, 100, 'A']],
  }));

  assert.equal(parsed.students[0].rollNumber, 'S123');
  assert.equal(parsed.students[0].updates.year, 2);
  assert.equal(parsed.students[0].updates.scholarshipEligible, true);
  assert.equal(parsed.attendance[0].subjectCode, 'CSE101');
  assert.equal(parsed.academics[0].subjects[0].code, 'CSE101');
  assert.equal(parsed.academics[0].updates.sgpa, 8.5);
});

test('template includes ten mock rows per data sheet and ignores unchanged example IDs', () => {
  const buffer = createDeoTemplateBuffer();
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  for (const sheetName of Object.keys(headers)) {
    const sheetRows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1 });
    assert.equal(sheetRows.length, 11);
    assert.equal(sheetRows[1][0], 'EXAMPLE-001');
    assert.equal(sheetRows[10][0], 'EXAMPLE-010');
  }
  assert.deepEqual(parseDeoWorkbook(buffer), { students: [], attendance: [], academics: [] });
});

test('rejects attendance totals that are inconsistent', () => {
  assert.throws(
    () => parseDeoWorkbook(workbookBuffer({
      Attendance: [['S123', 1, 'CSE101', 'Programming', 41, 40]],
    })),
    /attended cannot exceed total/,
  );
});

test('rejects altered worksheet headers instead of accepting ambiguous data', () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['rollNumber', 'rollNo']]), 'Students');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers.Attendance]), 'Attendance');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers.Marks]), 'Marks');

  assert.throws(
    () => parseDeoWorkbook(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })),
    /unknown columns: rollNo/,
  );
});
