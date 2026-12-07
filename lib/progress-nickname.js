'use strict';
// Common client-side rule for draft consent, editing and sample UI. This does
// not verify identity or detect lookalikes; see privacy review before release.
const FORBIDDEN=/[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/u;
const UNPAIRED=/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u;
function normalizeProgressNickname(value){
 if(typeof value!=='string')return null;
 const name=value.replace(/^ +| +$/g,''); // matches PostgreSQL btrim(text)
 if(!name.trim()||Array.from(name).length>40||FORBIDDEN.test(name)||UNPAIRED.test(name))return null;
 return name;
}
module.exports={normalizeProgressNickname};
