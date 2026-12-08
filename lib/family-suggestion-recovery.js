'use strict';
// Unwired explicit recovery prototype. All cooperating writers must hold the
// same exclusive Web Lock through reserve, dispatch, fence and release.
const {captureSuggestionFence,fenceSuggestionVersion}=require('./family-suggestion-version-fence');
const {usableSignal}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function normalize(value){const c=captureSuggestionFence(value);return {userId:c.userId.toLowerCase(),epoch:c.epoch.toLowerCase(),linkId:c.linkId.toLowerCase(),version:c.version.toLowerCase()}}
function same(a,b){return !!a&&!!b&&Object.keys(a).every(k=>a[k]===b[k])}
function current(get){try{const x=get();if(x?.verified!==true)return null;return normalize(x)}catch{return null}}
/**
 * Caller explicitly requests recovery after server-verifying the parent and
 * RLS link/version. Never use journal fields as identity. No game is resent.
 * On successful fence, the captured version is no longer usable, even when
 * the link is absent. Follow with fresh server reads and explicit confirmation.
 * Unknown outcomes and local failures retain the record. Every cooperating
 * operation for this link must use this exact Web Lock name and hold it until
 * all server work settles; a browser crash can release locks before server work
 * finishes. Uncooperative tabs/devices, eviction, tampering, lost events, a
 * missing journal and reused versions are outside this prototype's guarantees.
 */
async function recoverSuggestion({locks,journal,client,getVerified,signal}={}){
 try{
  if(!locks||typeof locks.request!=='function'||!journal||typeof journal.read!=='function'||typeof journal.release!=='function'||!client||typeof client.rpc!=='function'||typeof getVerified!=='function'||!usableSignal(signal))return {status:'unavailable'};
  const initial=current(getVerified);if(!initial||!UUID.test(initial.userId)||!UUID.test(initial.linkId))return {status:'unavailable'};
  return await locks.request(`game9k-suggestion-v1:${initial.userId}:${initial.linkId}`,{mode:'exclusive',signal},async()=>{
   if(!usableSignal(signal)||!same(initial,current(getVerified)))return {status:'unavailable'};
   const record=await journal.read(initial.userId,initial.linkId);
   if(!usableSignal(signal)||!same(initial,current(getVerified)))return {status:'unavailable'};
   if(record===null)return {status:'missing'}; // No proof that no request was sent.
   const captured=normalize(record);
   if(captured.userId!==initial.userId||captured.epoch!==initial.epoch||captured.linkId!==initial.linkId)return {status:'unavailable'};
   const result=await fenceSuggestionVersion(client,captured,signal);
   if(result.status!=='fenced'||!usableSignal(signal)||!same(initial,current(getVerified)))return {status:'unknown'};
   // Do not remove a replacement or malformed entry, and do not infer commit.
   if(await journal.release(record)!==true)return {status:'unknown'};
   if(!usableSignal(signal)||!same(initial,current(getVerified)))return {status:'unknown'};
   return {status:'fenced',available:result.available};
  });
 }catch{return {status:'unknown'}}
}
module.exports={recoverSuggestion};
