if (require.main === module) { throw new Error('Legacy native MongoDB utility is disabled. Use the reviewed read-only migration tools; original MongoDB must remain untouched.'); }
const mongoose = require('mongoose');
const path = require('path');
const dns = require('dns');

require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/student_profile';
if (uri.startsWith('mongodb+srv://')) {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

async function run() {
  await mongoose.connect(uri);
  const Student = mongoose.model('Student', new mongoose.Schema({}, { strict: false }));
  const Academic = mongoose.model('Academic', new mongoose.Schema({}, { strict: false }));
  const Attendance = mongoose.model('Attendance', new mongoose.Schema({}, { strict: false }));
  
  const allStudents = await Student.find({}).lean();
  const allAc = await Academic.find({}).lean();
  const allAtt = await Attendance.find({}).lean();
  
  const acMap = new Map();
  for (const a of allAc) {
    const sId = a.studentId.toString();
    if (!acMap.has(sId)) acMap.set(sId, []);
    acMap.get(sId).push(a);
  }
  
  const attMap = new Map();
  for (const a of allAtt) {
    const sId = a.studentId.toString();
    if (!attMap.has(sId)) attMap.set(sId, []);
    attMap.get(sId).push(a);
  }
  
  const weights = {
    1: { cgpa: 50, attendance: 15, crtAttendance: 0, crtPerformance: 0 },
    2: { cgpa: 40, attendance: 10, crtAttendance: 5, crtPerformance: 0 },
    3: { cgpa: 30, attendance: 10, crtAttendance: 5, crtPerformance: 5 },
    4: { cgpa: 30, attendance: 0, crtAttendance: 0, crtPerformance: 0 }
  };
  
  const getCgpaLookupPct = (cgpa) => {
    if (!cgpa || cgpa <= 0) return 0;
    if (cgpa >= 8.5) return 100;
    if (cgpa >= 7.5) return 90;
    if (cgpa >= 7.0) return 80;
    return 70;
  };
  
  const getAttendanceLookupPct = (pct) => {
    if (!pct || pct <= 0) return 0;
    if (pct > 90) return 100;
    if (pct >= 80) return 90;
    if (pct >= 75) return 80;
    if (pct >= 70) return 70;
    if (pct >= 65) return 60;
    return 50;
  };

  const getCrtAttendanceMult = (pct) => {
    if (pct > 90) return 1.0;
    if (pct >= 80) return 0.8;
    if (pct >= 70) return 0.6;
    return 0.5;
  };

  let totalNormScore72 = 0;
  let count = 0;
  
  for (const s of allStudents) {
    const sId = s._id.toString();
    const acs = acMap.get(sId) || [];
    const atts = attMap.get(sId) || [];
    
    const validSems = acs.filter(a => (a.sgpa && a.sgpa > 0) || (Array.isArray(a.subjects) && a.subjects.length > 0)).map(a => a.semester);
    if (validSems.length === 0) continue;
    
    const completedYears = [];
    if (validSems.some(s => s === 1 || s === 2)) completedYears.push(1);
    if (validSems.some(s => s === 3 || s === 4)) completedYears.push(2);
    if (validSems.some(s => s === 5 || s === 6)) completedYears.push(3);
    if (validSems.some(s => s === 7 || s === 8)) completedYears.push(4);
    
    const yrScores = [];
    for (const yr of completedYears) {
      const sems = [2 * yr - 1, 2 * yr];
      const yrAc = acs.filter(a => sems.includes(a.semester));
      const yrAtt = atts.filter(a => sems.includes(a.semester));
      const yrWeights = weights[yr];
      
      let rawAcadPoints = 0;
      const maxAcadWeight = (yrWeights.cgpa || 0) + (yrWeights.attendance || 0) + (yrWeights.crtAttendance || 0) + (yrWeights.crtPerformance || 0);
      
      if (yrWeights.cgpa > 0) {
        const sgpas = yrAc.map(a => a.sgpa).filter(Boolean);
        const avgCgpa = sgpas.length > 0 ? sgpas.reduce((a,b)=>a+b,0)/sgpas.length : 0;
        const cgpaPct = getCgpaLookupPct(avgCgpa);
        rawAcadPoints += (cgpaPct / 100) * yrWeights.cgpa;
      }
      
      if (yrWeights.attendance > 0) {
        const totalCls = yrAtt.reduce((a,b)=>a+(b.total||0), 0);
        const totalAttd = yrAtt.reduce((a,b)=>a+(b.attended||0), 0);
        const attPct = totalCls > 0 ? (totalAttd/totalCls)*100 : 0;
        const attLookup = getAttendanceLookupPct(attPct);
        rawAcadPoints += (attLookup / 100) * yrWeights.attendance;
      }

      if (yrWeights.crtAttendance > 0) {
        const crtAttends = yrAc.map(r => r.crtAttendance).filter(v => v !== undefined && v !== null);
        const avgCrtAtt = crtAttends.length > 0 ? crtAttends.reduce((a, b) => a + b, 0) / crtAttends.length : 0;
        rawAcadPoints += getCrtAttendanceMult(avgCrtAtt) * yrWeights.crtAttendance;
      }
      
      // Normalized Year Score to 72.5-point scale
      const normalizedScore = maxAcadWeight > 0 ? (rawAcadPoints / maxAcadWeight) * 72.5 : 0;
      if (normalizedScore > 0) yrScores.push(normalizedScore);
    }
    
    if (yrScores.length > 0) {
      const avg = yrScores.reduce((a,b)=>a+b,0) / yrScores.length;
      totalNormScore72 += avg;
      count++;
    }
  }
  
  console.log('Total students evaluated:', count);
  console.log('Normalized (72.5 base) Multi-Year Average Score across all students:', (totalNormScore72 / count).toFixed(2));
  process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
