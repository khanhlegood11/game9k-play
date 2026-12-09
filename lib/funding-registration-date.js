'use strict';
// PostgreSQL timestamptz arrives with an offset. Render a fixed UTC zone so
// an admin can compare records without guessing the viewer's local timezone.
// Date.parse normalises impossible dates, so validate the calendar first.
function formatFundingRegistrationDate(value,lang){
 if(typeof value!=='string')return null;
 const m=/^(\d{4})-(\d{2})-(\d{2})[T ]([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(\.\d{1,6})?(Z|[+-](?:[01]\d|2[0-3])(?::?[0-5]\d)?)$/i.exec(value);
 if(!m)return null;
 const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
 if(year===0||month<1||month>12)return null;
 const leap=year%4===0&&(year%100!==0||year%400===0);
 const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 if(day<1||day>days[month-1])return null;
 let zone=m[8].toUpperCase();
 if(zone==='-00'||zone==='-0000'||zone==='-00:00')return null; // Unknown offset, not UTC.
 if(/^[+-]\d{2}$/.test(zone))zone+=':00';
 else if(/^[+-]\d{4}$/.test(zone))zone=zone.slice(0,3)+':'+zone.slice(3);
 const time=Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7]||''}${zone}`);
 if(!Number.isFinite(time))return null;
 try{return new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(time))}catch{return null}
}
module.exports={formatFundingRegistrationDate};
