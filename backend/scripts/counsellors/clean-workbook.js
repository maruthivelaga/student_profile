'use strict';
const xlsx=require('xlsx');
function cleanWorkbook(workbook,locations){
  const copy=structuredClone(workbook),bySheet=new Map();
  for(const {sheet,row} of locations){
    if(!workbook.Sheets[sheet]||!Number.isSafeInteger(row)||row<1)throw Error('Invalid removal row');
    if(!bySheet.has(sheet))bySheet.set(sheet,new Set());bySheet.get(sheet).add(row-1);
  }
  for(const [name,removed] of bySheet){
    const original=workbook.Sheets[name],range=xlsx.utils.decode_range(original['!ref']);
    if([...removed].some(r=>r<range.s.r||r>range.e.r))throw Error('Removal row is outside the worksheet');
    const shift=r=>r-[...removed].filter(i=>i<r).length;
    const remapRange=value=>{
      const r=typeof value==='string'?xlsx.utils.decode_range(value):value;
      let start=r.s.r,end=r.e.r;while(start<=end&&removed.has(start))start++;while(end>=start&&removed.has(end))end--;
      if(start>end)return null;
      return {s:{...r.s,r:shift(start)},e:{...r.e,r:shift(end)}};
    };
    const result={};
    for(const [address,cell] of Object.entries(copy.Sheets[name])){
      if(address.startsWith('!')){result[address]=cell;continue;}
      if(cell.f)throw Error('Affected worksheet has formulas; row deletion requires a reviewed formula-aware tool');
      const position=xlsx.utils.decode_cell(address);if(!removed.has(position.r))result[xlsx.utils.encode_cell({...position,r:shift(position.r)})]=cell;
    }
    const ref=remapRange(original['!ref']);if(!ref)throw Error('Cannot remove an entire worksheet');result['!ref']=xlsx.utils.encode_range(ref);
    if(original['!rows'])result['!rows']=Array.from({length:original['!rows'].length},(_,i)=>original['!rows'][i]).filter((_,i)=>!removed.has(i));
    if(original['!merges'])result['!merges']=original['!merges'].map(remapRange).filter(Boolean);
    if(original['!autofilter']?.ref){const filter=remapRange(original['!autofilter'].ref);if(filter)result['!autofilter']={...original['!autofilter'],ref:xlsx.utils.encode_range(filter)};else delete result['!autofilter'];}
    copy.Sheets[name]=result;
  }
  return copy;
}
module.exports={cleanWorkbook};
