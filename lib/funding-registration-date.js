'use strict';
// PostgreSQL timestamptz arrives with an offset. Render a fixed UTC zone so
// an admin can compare records without guessing the viewer's local timezone.
function formatFundingRegistrationDate(value,lang){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d(?::?\d\d)?)$/i.test(value))return null;
 const time=Date.parse(value);if(!Number.isFinite(time))return null;
 try{return new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(time))}catch{return null}
}
module.exports={formatFundingRegistrationDate};
