if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import XLSX from 'xlsx';
import Student from '../models/Student';
import Academic from '../models/Academic';
import { calculateOverallScore, clearAllScoreCache } from '../services/scoringEngine';
import { clearInstitutionKpiCache } from '../controllers/analyticsController';

dotenv.config({ path: path.join(__dirname, '../../.env') });
const MONGODB_URI = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/vfstr_aeps';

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
  'LS-KUCHI': 'Life Skills - Kuchipudi',
  'IDP-II': 'Interdisciplinary Project II',
  'FPORJ': 'Faculty Project',
  'AHR': 'Advanced Human Relations',
  'APC': 'Advanced Professional Communication',
  'BDA': 'Big Data Analytics',
  'BRTEP': 'Basic Robotics Engineering',
  'CC': 'Cloud Computing',
  'CETH': 'Cyber Ethics & Human Values',
  'CLSA': 'Cloud Security & Architecture',
  'CODE': 'Coding Practice',
  'COI': 'Constitution of India',
  'CS': 'Cyber Security',
  'DIP': 'Digital Image Processing',
  'DL': 'Deep Learning',
  'DMT': 'Discrete Mathematics Techniques',
  'DW': 'Data Warehousing',
  'EIA': 'Environmental Impact Assessment',
  'EMP': 'Employability Skills',
  'EPACS': 'Engineering Physics & Applied Sciences',
  'EPCS': 'Electrical Power & Control Systems',
  'EPP': 'Engineering Practice & Principles',
  'FLCR': 'Foreign Language & Cultural Relations',
  'FR': 'Financial Reasoning',
  'FVP': 'Faculty Visiting Program',
  'ICH': 'Indian Cultural Heritage',
  'IEP': 'Industrial Engineering & Production',
  'IPR': 'Intellectual Property Rights',
  'MIH&IC': 'Modern Indian History',
  'MGS': 'Management Sciences',
  'MS': 'Management Science',
  'PADCOM': 'Parallel & Distributed Computing',
  'PAID': 'Probability, AI & Data Science',
  'PFIT': 'Programming Foundations IT',
  'PFPP': 'Programming Practice',
  'PIC': 'Programming in C',
  'PROJ': 'Project Work',
  'PSP': 'Problem Solving & Programming',
  'PSUP': 'Problem Solving & Unix Programming',
  'SEAGS': 'Software Engineering Practice',
  'SP&EM': 'Software Project Management',
  'SUAGS': 'Sustainable Engineering',
  'TEC': 'Technical English Communication',
  'TTXT': 'Technical Text Processing',
};

function findExcelPath(filename: string): string {
  const candidates = [
    path.join(__dirname, '../../../../', filename),
    path.join(__dirname, '../../../', filename),
    path.join(__dirname, '../../', filename),
    path.join(process.cwd(), filename),
    path.join(process.cwd(), '..', filename),
    path.join('/root/student_profile', filename),
    path.join('/data/projects/docker-apps/student_profile', filename),
    path.join('C:\\Users\\banda\\Desktop\\student_profile', filename)
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return path.join(process.cwd(), '..', filename);
}

const excelFiles = [
  { path: findExcelPath('B_TECH_COMPUTER_SCIENCE_ENGINEERING_IIYear_GradeReport.xlsx'), targetYear: 2 },
  { path: findExcelPath('B_TECH_COMPUTER_SCIENCE_ENGINEERING_IIIYear_GradeReport(1).xlsx'), targetYear: 3 },
  { path: findExcelPath('B_TECH_COMPUTER_SCIENCE_ENGINEERING_IVYear_GradeReport.xlsx'), targetYear: 4 }
];

const cleanNum = (val: any, defaultVal = 0): number => {
  if (val === null || val === undefined || val === '-' || val === '') return defaultVal;
  const num = Number(val);
  return isNaN(num) ? defaultVal : num;
};

const cleanStr = (val: any): string => {
  if (val === null || val === undefined || val === '-') return '';
  return String(val).trim();
};

interface SemColConfig {
  semester: number;
  sgpaIdx: number;
  rCoursesIdx: number;
  rGradeIdx: number;
  rCreditsIdx: number;
  iCoursesIdx: number;
  iGradeIdx: number;
  iCreditsIdx: number;
}

interface ParsedStudentRecord {
  rollNumber: string;
  name: string;
  year: number;
  section: string;
  counselorName: string;
  intermediatePercentage: number;
  hostelerStatus: string;
  gender: string;
  totalCgpa: number;
  semData: Array<{
    semester: number;
    sgpa: number;
    rCount: number;
    iCount: number;
    rSubjects: string[];
    iSubjects: string[];
  }>;
}

export async function runBulkCgpaAndBacklogUpdate() {
  console.log(`\n==================================================`);
  console.log(`🚀 Accurate Bulk CGPA & Course Backlogs Update Engine`);
  console.log(`==================================================`);

  await mongoose.connect(MONGODB_URI);
  console.log(`✅ Connected to MongoDB.`);

  const allParsedRecords: ParsedStudentRecord[] = [];

  for (const item of excelFiles) {
    if (!fs.existsSync(item.path)) {
      console.warn(`⚠️ File not found: ${item.path}. Skipping.`);
      continue;
    }

    console.log(`\n🔍 Processing File: ${path.basename(item.path)} (Year ${item.targetYear})...`);
    const wb = XLSX.readFile(item.path);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    if (rawRows.length < 3) continue;

    const row0 = rawRows[0].map(c => cleanStr(c).toUpperCase());
    const row1 = rawRows[1].map(c => cleanStr(c).toUpperCase().replace(/\n/g, ' '));

    const semPatterns = [
      { header: 'I YEAR - I SEM', sem: 1 },
      { header: 'I YEAR - II SEM', sem: 2 },
      { header: 'II YEAR - I SEM', sem: 3 },
      { header: 'II YEAR - II SEM', sem: 4 },
      { header: 'III YEAR - I SEM', sem: 5 },
      { header: 'III YEAR - II SEM', sem: 6 },
      { header: 'IV YEAR - I SEM', sem: 7 },
      { header: 'IV YEAR - II SEM', sem: 8 },
    ];

    const semColConfigs: SemColConfig[] = [];

    semPatterns.forEach(pat => {
      const startIdx = row0.findIndex(h => h.includes(pat.header));
      if (startIdx !== -1) {
        let sgpaIdx = -1, rCoursesIdx = -1, rGradeIdx = -1, rCreditsIdx = -1;
        let iCoursesIdx = -1, iGradeIdx = -1, iCreditsIdx = -1;

        for (let j = startIdx; j < Math.min(startIdx + 8, row1.length); j++) {
          const h1 = row1[j];
          if (h1.includes('SGPA')) sgpaIdx = j;
          else if (h1 === 'R-GRADE COURSES') rCoursesIdx = j;
          else if (h1 === 'NO.OF R-GRADE COURSES') rGradeIdx = j;
          else if (h1 === 'NO.OF CREDITS IN R-GRADE') rCreditsIdx = j;
          else if (h1 === 'I-GRADE COURSES') iCoursesIdx = j;
          else if (h1 === 'NO.OF I-GRADE COURSES') iGradeIdx = j;
          else if (h1 === 'NO.OF CREDITS IN I-GRADE') iCreditsIdx = j;
        }

        semColConfigs.push({
          semester: pat.sem,
          sgpaIdx,
          rCoursesIdx,
          rGradeIdx,
          rCreditsIdx,
          iCoursesIdx,
          iGradeIdx,
          iCreditsIdx,
        });
      }
    });

    semColConfigs.sort((a, b) => a.semester - b.semester);
    console.log(`   └─ Semesters mapped: ${semColConfigs.map(s => `Sem ${s.semester} (R:${s.rGradeIdx}, I:${s.iGradeIdx})`).join(', ')}`);

    const regdCol = row0.findIndex(h => h.includes('REGD'));
    const nameCol = row0.findIndex(h => h.includes('NAME'));
    const yearCol = row0.findIndex(h => h.includes('YEAR') && !h.includes('SEM'));
    const secCol = row0.findIndex(h => h.includes('SECTION'));
    const counselorCol = row0.findIndex(h => h.includes('CURRENT SEM COUNSELOR') || h.includes('COUNSELOR'));
    const interCol = row0.findIndex(h => h.includes('INTER'));
    const hostelerCol = row0.findIndex(h => h.includes('HOSTELER'));
    const genderCol = row0.findIndex(h => h.includes('GENDER'));

    const totalStartIdx = row0.findIndex(h => h.includes('TOTAL'));
    let totalCgpaIdx = -1;
    if (totalStartIdx !== -1) {
      for (let j = totalStartIdx; j < Math.min(totalStartIdx + 8, row1.length); j++) {
        if (row1[j].includes('CGPA')) totalCgpaIdx = j;
      }
    }

    let parsedCount = 0;
    for (let i = 2; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (!row) continue;

      const rollNumber = regdCol !== -1 ? cleanStr(row[regdCol]).toUpperCase() : '';
      if (!rollNumber || rollNumber.length < 8) continue;

      const name = nameCol !== -1 ? cleanStr(row[nameCol]) : '';
      const year = yearCol !== -1 ? cleanNum(row[yearCol], item.targetYear) : item.targetYear;
      const section = secCol !== -1 ? cleanStr(row[secCol]).toUpperCase() : '';
      const counselorName = counselorCol !== -1 ? cleanStr(row[counselorCol]) : '';
      const intermediatePercentage = interCol !== -1 ? cleanNum(row[interCol], 0) : 0;
      const hostelerStatus = hostelerCol !== -1 ? cleanStr(row[hostelerCol]).toUpperCase() : '';
      const gender = genderCol !== -1 ? cleanStr(row[genderCol]).toUpperCase() : '';
      const totalCgpa = totalCgpaIdx !== -1 ? cleanNum(row[totalCgpaIdx], 0) : 0;

      const semData: ParsedStudentRecord['semData'] = [];
      semColConfigs.forEach(cfg => {
        const sgpa = cfg.sgpaIdx !== -1 ? cleanNum(row[cfg.sgpaIdx], 0) : 0;
        const rCount = cfg.rGradeIdx !== -1 ? cleanNum(row[cfg.rGradeIdx], 0) : 0;
        const iCount = cfg.iGradeIdx !== -1 ? cleanNum(row[cfg.iGradeIdx], 0) : 0;

        const rCoursesStr = cfg.rCoursesIdx !== -1 ? cleanStr(row[cfg.rCoursesIdx]) : '';
        const iCoursesStr = cfg.iCoursesIdx !== -1 ? cleanStr(row[cfg.iCoursesIdx]) : '';

        const rSubjects = rCoursesStr.split(',').map(s => s.trim()).filter(s => s && s !== '-');
        const iSubjects = iCoursesStr.split(',').map(s => s.trim()).filter(s => s && s !== '-');

        semData.push({
          semester: cfg.semester,
          sgpa,
          rCount,
          iCount,
          rSubjects,
          iSubjects
        });
      });

      allParsedRecords.push({
        rollNumber,
        name,
        year,
        section,
        counselorName,
        intermediatePercentage,
        hostelerStatus,
        gender,
        totalCgpa,
        semData
      });

      parsedCount++;
    }

    console.log(`   └─ Parsed ${parsedCount} student records.`);
  }

  console.log(`\n==================================================`);
  console.log(`📊 TOTAL RECORDS TO PROCESS: ${allParsedRecords.length}`);
  console.log(`==================================================`);

  // Load existing Students & Academics from DB
  console.log(`🔄 Pre-loading Students and Academic records from MongoDB...`);
  const dbStudents = await Student.find({}).lean();
  const dbStudentMap = new Map<string, any>();
  dbStudents.forEach(s => dbStudentMap.set(s.rollNumber.toUpperCase().trim(), s));

  const dbAcademics = await Academic.find({}).lean();
  const dbAcademicMap = new Map<string, Map<number, any>>();
  dbAcademics.forEach(a => {
    const sid = a.studentId.toString();
    if (!dbAcademicMap.has(sid)) dbAcademicMap.set(sid, new Map());
    dbAcademicMap.get(sid)!.set(a.semester, a);
  });

  const studentBulkOps: any[] = [];
  const academicBulkOps: any[] = [];
  const updatedStudentIdsSet = new Set<string>();
  let notFoundCount = 0;

  for (const record of allParsedRecords) {
    const student = dbStudentMap.get(record.rollNumber);
    if (!student) {
      notFoundCount++;
      continue;
    }

    const sIdStr = student._id.toString();
    updatedStudentIdsSet.add(sIdStr);

    // Prepare Student updates
    const studentUpdate: any = {};
    if (record.counselorName) studentUpdate.counselorName = record.counselorName;
    if (record.intermediatePercentage > 0) studentUpdate.intermediatePercentage = record.intermediatePercentage;
    if (['H', 'D'].includes(record.hostelerStatus)) studentUpdate.hostelerStatus = record.hostelerStatus;
    if (['M', 'F'].includes(record.gender)) studentUpdate.gender = record.gender;
    if (record.section) studentUpdate.section = record.section;
    if (record.year > 0) studentUpdate.year = record.year;

    if (Object.keys(studentUpdate).length > 0) {
      studentBulkOps.push({
        updateOne: {
          filter: { _id: student._id },
          update: { $set: studentUpdate }
        }
      });
    }

    // Prepare Academic updates for each semester in semData
    const studentSemMap = dbAcademicMap.get(sIdStr) || new Map();
    for (const semItem of record.semData) {
      const activeBacklogs = semItem.rCount + semItem.iCount;
      const existingAc = studentSemMap.get(semItem.semester);

      // Build subject list for backlog subjects if available
      const subjectsList: any[] = [];
      const seenSubjects = new Set<string>();

      semItem.rSubjects.forEach(code => {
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

      semItem.iSubjects.forEach(code => {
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

      if (existingAc) {
        // Merge with existing non-backlog subjects if present
        let mergedSubjects = existingAc.subjects || [];
        if (subjectsList.length > 0) {
          const cleanExisting = mergedSubjects.filter((sub: any) => {
            const g = String(sub.grade || '').trim().toUpperCase();
            return g !== 'F' && g !== 'R' && g !== 'I' && g !== 'FAIL';
          });
          mergedSubjects = [...cleanExisting, ...subjectsList];
        } else if (activeBacklogs === 0) {
          mergedSubjects = mergedSubjects.filter((sub: any) => {
            const g = String(sub.grade || '').trim().toUpperCase();
            return g !== 'F' && g !== 'R' && g !== 'I' && g !== 'FAIL';
          });
        }

        academicBulkOps.push({
          updateOne: {
            filter: { _id: existingAc._id },
            update: {
              $set: {
                sgpa: semItem.sgpa,
                rGradeCount: semItem.rCount,
                iGradeCount: semItem.iCount,
                activeBacklogs: activeBacklogs,
                subjects: mergedSubjects
              }
            }
          }
        });
      } else {
        academicBulkOps.push({
          insertOne: {
            document: {
              studentId: student._id,
              semester: semItem.semester,
              sgpa: semItem.sgpa,
              rGradeCount: semItem.rCount,
              iGradeCount: semItem.iCount,
              activeBacklogs: activeBacklogs,
              subjects: subjectsList
            }
          }
        });
      }
    }
  }

  console.log(`\n💾 Executing Student bulkWrite (${studentBulkOps.length} operations)...`);
  if (studentBulkOps.length > 0) {
    const res = await Student.bulkWrite(studentBulkOps);
    console.log(`   └─ Student updates: matched=${res.matchedCount}, modified=${res.modifiedCount}`);
  }

  console.log(`💾 Executing Academic bulkWrite (${academicBulkOps.length} operations in chunks of 1000)...`);
  const AC_CHUNK = 1000;
  let totalMatched = 0, totalModified = 0, totalInserted = 0;
  for (let i = 0; i < academicBulkOps.length; i += AC_CHUNK) {
    const chunk = academicBulkOps.slice(i, i + AC_CHUNK);
    const res = await Academic.bulkWrite(chunk);
    totalMatched += res.matchedCount || 0;
    totalModified += res.modifiedCount || 0;
    totalInserted += res.insertedCount || 0;
    console.log(`   └─ Batch ${Math.floor(i / AC_CHUNK) + 1}/${Math.ceil(academicBulkOps.length / AC_CHUNK)} done (${Math.min(i + AC_CHUNK, academicBulkOps.length)}/${academicBulkOps.length})`);
  }
  console.log(`   └─ Academic totals: matched=${totalMatched}, modified=${totalModified}, inserted=${totalInserted}`);

  const updatedStudentIds = Array.from(updatedStudentIdsSet);
  console.log(`\n⚡ Recalculating overall scores for ${updatedStudentIds.length} matched students...`);
  let scoreCalcCount = 0;
  const CHUNK_SIZE = 50;
  for (let i = 0; i < updatedStudentIds.length; i += CHUNK_SIZE) {
    const chunk = updatedStudentIds.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map(id => calculateOverallScore(id).catch(() => null))
    );
    scoreCalcCount += chunk.length;
  }
  console.log(`   └─ Overall scores updated and persisted: ${scoreCalcCount}/${updatedStudentIds.length}`);

  // Clear in-memory caches
  clearAllScoreCache();
  clearInstitutionKpiCache();

  console.log(`\n==================================================`);
  console.log(`🎉 ACCURATE CGPA & BACKLOGS UPDATE COMPLETE!`);
  console.log(`==================================================`);
  console.log(`Total Excel Student Rows Processed : ${allParsedRecords.length}`);
  console.log(`Matched Students Updated           : ${updatedStudentIds.length}`);
  console.log(`Academic Docs Updated/Inserted     : ${academicBulkOps.length}`);
  console.log(`Unmatched Student Rows             : ${notFoundCount}`);
  console.log(`==================================================\n`);

  await mongoose.disconnect();
}

if (require.main === module) {
  runBulkCgpaAndBacklogUpdate().catch(err => {
    console.error('❌ Script failed:', err);
    process.exit(1);
  });
}
