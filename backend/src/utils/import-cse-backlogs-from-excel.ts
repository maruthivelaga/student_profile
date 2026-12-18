if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import XLSX from 'xlsx';
import dotenv from 'dotenv';

dotenv.config();

const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/student_profile';

const COURSE_NAME_MAP: Record<string, string> = {
  'DBMS': 'Database Management Systems',
  'OS': 'Operating Systems',
  'CN': 'Computer Networks',
  'CNS': 'Cryptography & Network Security',
  'CO': 'Computer Organization',
  'COA': 'Computer Organization & Architecture',
  'DAA': 'Design & Analysis of Algorithms',
  'DMS': 'Discrete Mathematical Structures',
  'DS': 'Data Structures',
  'ADS': 'Advanced Data Structures',
  'WT': 'Web Technologies',
  'SE': 'Software Engineering',
  'P&S': 'Probability & Statistics',
  'LA': 'Linear Algebra',
  'LAODE': 'Linear Algebra & ODE',
  'CAL': 'Calculus',
  'DLD': 'Digital Logic Design',
  'OOP': 'Object Oriented Programming',
  'OOPTJAVA': 'Object Oriented Programming through Java',
  'TOC': 'Theory of Computation',
  'CD': 'Compiler Design',
  'CDL': 'Compiler Design Lab',
  'ML': 'Machine Learning',
  'AI': 'Artificial Intelligence',
  'IAI': 'Introduction to Artificial Intelligence',
  'IIOT': 'Industrial Internet of Things',
  'FEAD': 'Front End Web Development',
  'FEADVP': 'Front End Web Development',
  'FSDVP': 'Full Stack Web Development',
  'FSTACK': 'Full Stack Development',
  'EP': 'Engineering Physics',
  'EC': 'Engineering Chemistry',
  'EG': 'Engineering Graphics',
  'EGD': 'Engineering Graphics & Design',
  'BEEE': 'Basic Electrical & Electronics Engineering',
  'ES': 'Environmental Studies',
  'ENV': 'Environmental Sciences',
  'UHV': 'Universal Human Values',
  'QALR': 'Quantitative Aptitude & Logical Reasoning',
  'AJP': 'Advanced Java Programming',
  'MAD': 'Mobile Application Development',
  'UIUXDSG': 'UI/UX Design',
  'PC': 'Professional Communication',
  'SS-L': 'Soft Skills Lab',
  'DT&EO': 'Design Thinking & Engineering Optimization',
  'DT': 'Design Thinking',
  'IIC': 'Indian History & Culture',
  'IKS': 'Indian Knowledge Systems',
  'QT-PSAC': 'Quantitative Techniques & Problem Solving',
  'PFS&G-II': 'Professional Skills & Grooming II',
  'LS-SDT': 'Life Skills - Software Tools',
  'LS-I': 'Life Skills I',
  'LS-GERM': 'Life Skills - German',
  'LS-FREN': 'Life Skills - French',
  'LS-DANCE': 'Life Skills - Dance',
  'LS-YOGA': 'Life Skills - Yoga',
  'LS-PSPEAK': 'Life Skills - Public Speaking',
  'LS-HELEC': 'Life Skills - Home Electronics',
  'LS-HETRON': 'Life Skills - Electronics',
  'LS-CRAFTS': 'Life Skills - Crafts & Design',
  'LS-VIDEO': 'Life Skills - Video Editing',
  'IDP-II': 'Interdisciplinary Project II',
  'FPORJ': 'Faculty Project',
  'AHR': 'Advanced Human Relations',
  'APC': 'Advanced Professional Communication',
  'BRTEP': 'Basic Robotics Engineering',
  'CLSA': 'Cloud Security & Architecture',
  'CODE': 'Coding Practice',
  'CS': 'Cyber Security',
  'DW': 'Data Warehousing',
  'EIA': 'Environmental Impact Assessment',
  'EMP': 'Employability Skills',
  'EPACS': 'Engineering Physics & Applied Sciences',
  'EPCS': 'Electrical Power & Control Systems',
  'EPP': 'Engineering Practice & Principles',
  'FR': 'Financial Reasoning',
  'FVP': 'Faculty Visiting Program',
  'ICH': 'Indian Cultural Heritage',
  'IEP': 'Industrial Engineering & Production',
  'IPR': 'Intellectual Property Rights',
  'MIH&IC': 'Modern Indian History',
  'MGS': 'Management Sciences',
  'MS': 'Management Science',
  'PADCOM': 'Parallel & Distributed Computing',
  'PFIT': 'Programming Foundations IT',
  'PFPP': 'Programming Practice',
  'PIC': 'Programming in C',
  'PSUP': 'Problem Solving & Unix Programming',
  'SEAGS': 'Software Engineering Practice',
  'SP&EM': 'Software Project Management',
  'SUAGS': 'Sustainable Engineering',
  'TEC': 'Technical English Communication',
  'TTXT': 'Technical Text Processing',
};

const findExcelPath = (): string | null => {
  const possiblePaths = [
    path.resolve(process.cwd(), 'CSE students data.xls'),
    path.resolve(process.cwd(), '../CSE students data.xls'),
    path.resolve(process.cwd(), 'backend/CSE students data.xls'),
    'c:/Users/banda/Desktop/student_profile/CSE students data.xls',
    '/root/student_profile/CSE students data.xls',
    '/data/projects/student_profile/CSE students data.xls',
  ];

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
};

export async function importCseBacklogs() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB successfully.');

  const excelPath = findExcelPath();
  if (!excelPath) {
    console.error('ERROR: CSE students data.xls file not found!');
    await mongoose.disconnect();
    return;
  }

  console.log(`Reading Excel file from: ${excelPath}`);
  const workbook = XLSX.readFile(excelPath);

  const Student = mongoose.model('Student', new mongoose.Schema({}, { strict: false }));
  const Academic = mongoose.model('Academic', new mongoose.Schema({}, { strict: false }));

  let updatedStudentsCount = 0;
  let totalBacklogSubjectsCount = 0;

  for (const sheetName of workbook.SheetNames) {
    console.log(`\nProcessing Sheet: "${sheetName}"...`);
    const sheet = workbook.Sheets[sheetName];
    const data: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    let headerRowIndex = -1;
    data.forEach((row, idx) => {
      if (Array.isArray(row) && row.some(cell => String(cell).includes('REGD.'))) {
        headerRowIndex = idx;
      }
    });

    if (headerRowIndex === -1) {
      console.warn(`Could not find header row in sheet "${sheetName}". Skipping.`);
      continue;
    }

    const headers = data[headerRowIndex].map((h) => String(h || '').trim());
    const regdCol = headers.findIndex((h) => h.includes('REGD.'));
    const nameCol = headers.findIndex((h) => h.includes('NAME'));
    const yearCol = headers.findIndex((h) => h.toLowerCase() === 'year');
    const cgpaCol = headers.findIndex((h) => h.includes('CGPA'));
    const rCol = headers.findIndex((h) => h.includes('R-grade') || h.includes('R-Grade'));
    const rCountCol = headers.findIndex((h) => h.includes('No.of R') || h.includes('No.of R-Grade'));
    const iCol = headers.findIndex((h) => h.includes('I-grade') || h.includes('I Grade') || h.includes('I-Grade'));
    const iCountCol = headers.findIndex((h) => h.includes('No.of I') || h.includes('No.of I-Grade'));
    const totalBacklogsCol = headers.findIndex((h) => h.toLowerCase().includes('backlog'));

    if (regdCol === -1) {
      console.warn(`REGD. column missing in sheet "${sheetName}". Skipping.`);
      continue;
    }

    for (let i = headerRowIndex + 1; i < data.length; i++) {
      const row = data[i];
      if (!row || !row[regdCol]) continue;

      const rollNumber = String(row[regdCol]).trim().toUpperCase();
      if (!rollNumber || rollNumber === 'REGD.' || rollNumber.length < 5) continue;

      const name = nameCol !== -1 && row[nameCol] ? String(row[nameCol]).trim() : '';
      const year = yearCol !== -1 && Number(row[yearCol]) ? Number(row[yearCol]) : (sheetName.includes('II') ? 2 : sheetName.includes('III') ? 3 : 4);
      const cgpa = cgpaCol !== -1 && !isNaN(Number(row[cgpaCol])) ? Number(row[cgpaCol]) : undefined;

      const rCoursesStr = rCol !== -1 && row[rCol] && row[rCol] !== '-' ? String(row[rCol]).trim() : '';
      const iCoursesStr = iCol !== -1 && row[iCol] && row[iCol] !== '-' ? String(row[iCol]).trim() : '';

      const rSubjects = rCoursesStr.split(',').map((s) => s.trim()).filter((s) => s && s !== '-');
      const iSubjects = iCoursesStr.split(',').map((s) => s.trim()).filter((s) => s && s !== '-');

      const rGradeCount = rCountCol !== -1 && !isNaN(Number(row[rCountCol])) ? Number(row[rCountCol]) : rSubjects.length;
      const iGradeCount = iCountCol !== -1 && !isNaN(Number(row[iCountCol])) ? Number(row[iCountCol]) : iSubjects.length;
      const totalBacklogs = totalBacklogsCol !== -1 && !isNaN(Number(row[totalBacklogsCol])) ? Number(row[totalBacklogsCol]) : (rGradeCount + iGradeCount);

      const subjectsList: Array<{
        code: string;
        name: string;
        grade: string;
        internalMarks: number;
        externalMarks: number;
        totalMarks: number;
        maxMarks: number;
      }> = [];

      const seenSubjects = new Set<string>();
      rSubjects.forEach((code) => {
        const key = `${code}_R`;
        if (!seenSubjects.has(key)) {
          seenSubjects.add(key);
          subjectsList.push({
            code,
            name: COURSE_NAME_MAP[code] || code,
            grade: 'R',
            internalMarks: 0,
            externalMarks: 0,
            totalMarks: 0,
            maxMarks: 100,
          });
        }
      });

      iSubjects.forEach((code) => {
        const key = `${code}_I`;
        if (!seenSubjects.has(key)) {
          seenSubjects.add(key);
          subjectsList.push({
            code,
            name: COURSE_NAME_MAP[code] || code,
            grade: 'I',
            internalMarks: 0,
            externalMarks: 0,
            totalMarks: 0,
            maxMarks: 100,
          });
        }
      });

      let student = await Student.findOne({ rollNumber }).exec();
      if (!student) {
        student = await Student.create({
          rollNumber,
          branch: 'CSE',
          department: 'CSE',
          year,
        });
      }

      const sem = year > 1 ? (year - 1) * 2 : 1;
      const allAcademics = await Academic.find({ studentId: student._id }).exec();

      if (allAcademics.length > 0) {
        let masterRecordFound = false;
        for (const acItem of allAcademics) {
          const ac = acItem as any;
          if (ac.semester === sem || (!masterRecordFound && ac.semester === Math.max(...allAcademics.map(a => (a as any).semester || 0)))) {
            masterRecordFound = true;
            await Academic.updateOne(
              { _id: ac._id },
              {
                $set: {
                  activeBacklogs: totalBacklogs,
                  rGradeCount,
                  iGradeCount,
                  subjects: subjectsList,
                  ...(cgpa !== undefined && cgpa > 0 ? { sgpa: cgpa } : {}),
                },
              }
            );
          } else {
            const cleanSubjects = (ac.subjects || []).filter((sub: any) => {
              const g = String(sub.grade || '').trim().toUpperCase();
              return g !== 'F' && g !== 'R' && g !== 'I' && g !== 'FAIL';
            });
            await Academic.updateOne(
              { _id: ac._id },
              { $set: { activeBacklogs: 0, rGradeCount: 0, iGradeCount: 0, subjects: cleanSubjects } }
            );
          }
        }
      } else {
        await Academic.create({
          studentId: student._id,
          semester: sem,
          sgpa: cgpa || 6.0,
          subjects: subjectsList,
          activeBacklogs: totalBacklogs,
          rGradeCount,
          iGradeCount,
        });
      }

      updatedStudentsCount++;
      totalBacklogSubjectsCount += subjectsList.length;
    }
  }

  console.log(`\n✅ Successfully imported/updated ${updatedStudentsCount} students with ${totalBacklogSubjectsCount} R/I backlog subjects!`);
  await mongoose.disconnect();
}

if (require.main === module) {
  importCseBacklogs()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Import error:', err);
      process.exit(1);
    });
}
