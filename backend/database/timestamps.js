'use strict';

// PostgreSQL's earliest finite timestamp, expressed on JavaScript's astronomical
// year/proleptic Gregorian calendar. The JS Date maximum is below PostgreSQL's.
const MIN_TIMESTAMP_MS=Date.parse('-004713-11-24T00:00:00.000Z');
function dateError(code,field) {
  const error=new Error(`Date mapping rejected${field?' for field '+field:''}: ${code}`);
  error.name='DateMappingError';error.code=code;
  if(field)error.field=field;
  return error; // Never include the original value or document identifier.
}
function isoYear(year) {
  return year>=0&&year<=9999?String(year).padStart(4,'0'):(year<0?'-':'+')+String(Math.abs(year)).padStart(6,'0');
}
function parseTimestamp(text) {
  // Native PostgreSQL offsets can include historical seconds (for example LMT).
  // Compute UTC milliseconds before applying JS Date's range limit, so an offset
  // near that limit cannot overflow an intermediate Date. No local timezone use.
  const m=text.match(/^([+-]?\d{4,6})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|([+-])(\d{2}):?(\d{2})(?::?(\d{2}))?)$/i);
  if(!m)return new Date(text);
  let year=Number(m[1]);const month=Number(m[2]),day=Number(m[3]);
  const hour=Number(m[4]),minute=Number(m[5]),second=Number(m[6]),ms=Number((m[7]||'').padEnd(3,'0').slice(0,3));
  const oh=Number(m[10]||0),om=Number(m[11]||0),os=Number(m[12]||0);
  const leap=year%4===0&&(year%100!==0||year%400===0);
  const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  if(month<1||month>12||day<1||day>days[month-1]||hour>24||minute>59||second>59||
    (hour===24&&(minute||second||ms))||oh>23||om>59||os>59)return new Date(NaN);
  // Proleptic Gregorian civil date to Unix days; Math.floor handles BC eras.
  year-=month<=2?1:0;
  const era=Math.floor(year/400),yoe=year-era*400;
  const doy=Math.floor((153*(month+(month>2?-3:9))+2)/5)+day-1;
  const epochDays=era*146097+yoe*365+Math.floor(yoe/4)-Math.floor(yoe/100)+doy-719468;
  const offset=(m[9]==='-'?-1:1)*(oh*3600+om*60+os);
  return new Date(epochDays*86400000+(hour*3600+minute*60+second-offset)*1000+ms);
}
function fromPgTimestamp(value,{field}={}) {
  if(value==null)return value;
  let date;
  if(value instanceof Date)date=new Date(value.getTime());
  else if(typeof value==='string') {
    // MongoDB Date has millisecond precision: reject, rather than truncate,
    // timestamp values containing additional significant fractional digits.
    const fraction=value.match(/\.(\d+)/)?.[1];
    if(fraction&&/[1-9]/.test(fraction.slice(3)))throw dateError('DATE_PRECISION_LOSS',field);
    const bc=value.endsWith(' BC');
    const text=bc?value.slice(0,-3):value;
    const match=text.match(/^([+-]?\d{4,6})-(.*)$/);
    let normalized=text;
    if(match) {
      const year=Number(match[1]);
      if(bc&&(year<1||/^[+-]/.test(match[1])))throw dateError('DATE_INVALID',field);
      normalized=isoYear(bc?1-year:year)+'-'+match[2];
    } else if(bc)throw dateError('DATE_INVALID',field);
    date=parseTimestamp(normalized);
  } else throw dateError('DATE_INVALID',field);
  if(!Number.isFinite(date.getTime()))throw dateError('DATE_INVALID',field);
  if(date.getTime()<MIN_TIMESTAMP_MS)throw dateError('DATE_OUT_OF_RANGE',field);
  return date;
}
function toPgTimestamp(value,options={}) {
  const date=fromPgTimestamp(value,options);
  if(date==null)return date;
  const iso=date.toISOString(),year=date.getUTCFullYear();
  const rest=iso.replace(/^[+-]?\d{4,6}-/,'');
  if(year<=0)return String(1-year).padStart(4,'0')+'-'+rest+' BC';
  return year>9999?String(year)+'-'+rest:iso;
}
module.exports={MIN_TIMESTAMP_MS,dateError,fromPgTimestamp,toPgTimestamp};
