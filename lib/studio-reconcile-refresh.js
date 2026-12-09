'use strict';
// Client-side visibility hint, not server authorization or deployment proof.
function hasMatchingSubmission(rows,id,status){
 if(!Array.isArray(rows))return false;
 const matches=rows.filter(row=>row?.id===id);
 return matches.length===1&&matches[0].status===status;
}
function retainUnconfirmed(warnings,rows){
 if(!Array.isArray(rows))return warnings;
 return warnings.filter(entry=>!hasMatchingSubmission(rows,entry.id,entry.status));
}
function recordUnconfirmed(warnings,id,status){
 return [...warnings.filter(entry=>entry.id!==id),{id,status}];
}
module.exports={hasMatchingSubmission,retainUnconfirmed,recordUnconfirmed};
