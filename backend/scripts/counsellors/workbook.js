'use strict';
const xlsx=require('xlsx');
const label=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'');
const code=v=>String(v??'').trim();
function employeeKey(v){const s=code(v).toUpperCase();return /^\d+$/.test(s)?s.replace(/^0+(?=\d)/,''):s;}
function nameKey(v){return String(v).toLowerCase().replace(/\b(professor|prof|dr|mrs|mr|ms)\.?\s*/g,'').replace(/[^a-z0-9]/g,'');}
function mobile(v){let s=String(v??'').trim().replace(/[\s()+.-]/g,'');if(s.length===12&&s.startsWith('91'))s=s.slice(2);return /^[6-9]\d{9}$/.test(s)?s:null;}
function parseWorkbook(workbook,{namePreference}={}){
  const groups=new Map(),assignments=new Map(),locations=new Map(),issues=[],warnings=[],sheets=[];
  const issue=(sheet,row,kind)=>issues.push({sheet,row,kind});
  for(const sheetName of workbook.SheetNames){
    if(label(sheetName)==='sheet1')continue; // Explicit operator instruction: never read the faculty roster.
    const sheet=workbook.Sheets[sheetName];
    const rows=xlsx.utils.sheet_to_json(sheet,{header:1,range:0,defval:'',raw:false,blankrows:true});
    const h=rows.slice(0,20).findIndex(r=>r.some(v=>['registerno','registernumber','rollnumber','registrationnumber'].includes(label(v)))&&r.some(v=>['counsellorname','counselorname','counsellor'].includes(label(v))));
    if(h<0){issues.push({sheet:sheetName,kind:'UNRECOGNIZED_ASSIGNMENT_SHEET'});continue;}
    const headers=rows[h].map(label),rollCol=headers.findIndex(v=>['registerno','registernumber','rollnumber','registrationnumber'].includes(v));
    const nameCol=headers.findIndex(v=>['counsellorname','counselorname','counsellor'].includes(v));
    const phoneCol=headers.findIndex(v=>['facultymobile','facultyphone','facultymobilenumber','counsellormobile'].includes(v));
    let empCol=headers.findIndex(v=>['empid','empcode','employeecode','employeeid'].includes(v));
    if(empCol<0&&phoneCol>nameCol){
      const candidates=[];
      for(let i=nameCol+1;i<phoneCol;i++){
        if(headers[i])continue;
        const values=rows.slice(h+1).map(r=>code(r[i])).filter(Boolean);
        if(values.length&&values.every(v=>/^\d{1,10}$/.test(v)))candidates.push(i);
      }
      if(candidates.length===1)empCol=candidates[0];
    }
    if(empCol<0||phoneCol<0){issue(sheetName,h+1,'MISSING_OR_AMBIGUOUS_FACULTY_COLUMNS');continue;}
    let dataRows=0;
    const value=(r,c)=>{
      const cell=sheet[xlsx.utils.encode_cell({r,c})];
      if(cell?.f){issue(sheetName,r+1,'FORMULA_IN_IMPORT_FIELD');return '';}
      // Mobile numeric cell values retain all digits even if its display is scientific notation.
      if(c===phoneCol&&typeof cell?.v==='number')return Number.isSafeInteger(cell.v)?String(cell.v):'';
      return rows[r]?.[c]??'';
    };
    for(let r=h+1;r<rows.length;r++){
      if(!rows[r].some(v=>code(v)))continue;
      const roll=code(value(r,rollCol)).toUpperCase(),emp=code(value(r,empCol)),name=code(value(r,nameCol)),rawPhone=code(value(r,phoneCol));
      if(!roll){issue(sheetName,r+1,'ROW_WITHOUT_REGISTER_NUMBER');continue;}
      dataRows++;
      if(!emp&&!name&&!rawPhone){warnings.push({sheet:sheetName,row:r+1,kind:'UNASSIGNED_ROW_PRESERVED'});continue;}
      if(!/^[A-Z0-9_-]{4,32}$/.test(roll)||! /^[A-Za-z0-9_-]{1,32}$/.test(emp)||!name){issue(sheetName,r+1,'INVALID_ASSIGNMENT_IDENTITY');continue;}
      const phone=mobile(rawPhone);
      if(!phone){issue(sheetName,r+1,'INVALID_FACULTY_MOBILE');continue;}
      const key=employeeKey(emp),previous=groups.get(key);
      const approvedName=previous&&namePreference&&previous.source.sheet===namePreference.sheet&&previous.source.row===namePreference.row;
      if(previous&&previous.phone===phone&&nameKey(previous.name)!==nameKey(name)&&approvedName){
        warnings.push({sheet:sheetName,row:r+1,kind:'NAME_VARIANT_RESOLVED_BY_APPROVED_ROW',authority:namePreference});
      }
      else if(previous&&(nameKey(previous.name)!==nameKey(name)||previous.phone!==phone)){
        issues.push({sheet:sheetName,row:r+1,kind:'CONFLICTING_FACULTY_DETAILS',first:previous.source,
          fields:[...(nameKey(previous.name)!==nameKey(name)?['name']:[]),...(previous.phone!==phone?['facultyMobile']:[])]});continue;
      }
      if(!previous)groups.set(key,{key,empCode:emp,name,phone,source:{sheet:sheetName,row:r+1}});
      else if(emp.length>previous.empCode.length)previous.empCode=emp; // Retain explicit leading zeros, never invent them.
      if(assignments.has(roll)&&assignments.get(roll)!==key){issue(sheetName,r+1,'STUDENT_ASSIGNED_TO_MULTIPLE_COUNSELLORS');continue;}
      if(assignments.has(roll))warnings.push({sheet:sheetName,row:r+1,kind:'DUPLICATE_ASSIGNMENT_DEDUPLICATED'});
      assignments.set(roll,key);
      if(!locations.has(roll))locations.set(roll,{sheet:sheetName,row:r+1});
    }
    sheets.push({sheet:sheetName,headerRow:h+1,employeeColumn:empCol+1,studentRows:dataRows});
  }
  if(namePreference&&![...groups.values()].some(g=>g.source.sheet===namePreference.sheet&&g.source.row===namePreference.row))issues.push({kind:'PREFERRED_NAME_ROW_NOT_FIRST_EMPLOYEE_OCCURRENCE'});
  if(!assignments.size)issues.push({kind:'NO_ASSIGNMENTS'});
  return {groups:[...groups.values()],assignments:[...assignments].map(([rollNumber,employeeKey])=>({rollNumber,employeeKey,source:locations.get(rollNumber)})),issues,warnings,sheets};
}
module.exports={parseWorkbook,employeeKey,mobile};
