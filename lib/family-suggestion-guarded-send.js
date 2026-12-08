'use strict';
// Unwired experiment. Not an authorization, persistence or safety guarantee.
const {captureCuratedRecommendation,recommendCuratedGame}=require('./family-curated-recommend-actions');
const {fenceSuggestionVersion}=require('./family-suggestion-version-fence');
const {usableSignal}=require('./progress-abort-wait');
const UUID_FIELDS=['userId','epoch','linkId','version','curationEpoch','reviewRevision'];
function canonical(value){const c=captureCuratedRecommendation(value),out={...c};for(const field of UUID_FIELDS)out[field]=out[field].toLowerCase();return out}
function current(get){try{const x=get();return x?.verified===true?canonical(x):null}catch{return null}}
function same(a,b){return !!a&&!!b&&Object.keys(a).every(k=>a[k]===b[k])}
/**
 * Caller must independently authenticate account, RLS link and approved page,
 * capture the review tokens before explicit confirmation, and synchronously
 * invalidate the verified snapshot and abort signal on every relevant change.
 * All cooperating operations must use the same Web Lock as recovery. Reserve
 * commits before RPC; uncertain outcomes preserve the marker and are never
 * automatically retried. Successful RPC is followed by the version fence,
 * then compare-and-delete. A successful RPC may have been a no-op. A failure
 * can leave a marker even when no RPC was sent. Never infer rollback or safety.
 * An absent/cleared journal, other devices, noncooperating code, browser crash,
 * authorization changes without hints, and durable-storage loss remain unsolved.
 * This is not wired to the existing suggestion view or production services.
 */
async function sendGuardedSuggestion({locks,journal,client,view,getVerified,confirmed,signal}={}){
 let captured;
 try{captured=canonical(view)}catch{return {status:'unavailable'}}
 if(confirmed!==true||!locks||typeof locks.request!=='function'||!journal||typeof journal.reserve!=='function'||typeof journal.release!=='function'||!client||typeof client.rpc!=='function'||typeof getVerified!=='function'||!usableSignal(signal)||!same(captured,current(getVerified)))return {status:'unavailable'};
 try{
  return await locks.request(`game9k-suggestion-v1:${captured.userId}:${captured.linkId}`,{mode:'exclusive',signal},async()=>{
   if(!usableSignal(signal)||!same(captured,current(getVerified)))return {status:'unavailable'};
   // A failed or uncertain reserve MUST NOT start a mutation.
   let record;try{record=await journal.reserve(captured)}catch{return {status:'unavailable'}}
   if(!usableSignal(signal)||!same(captured,current(getVerified)))return {status:'unknown'};
   let result;try{result=await recommendCuratedGame(client,captured,true,signal)}catch{return {status:'unknown'}}
   if(result.status!=='confirmed'||!usableSignal(signal)||!same(captured,current(getVerified)))return {status:'unknown'};
   const fenced=await fenceSuggestionVersion(client,captured,signal);
   if(fenced.status!=='fenced'||!usableSignal(signal)||!same(captured,current(getVerified)))return {status:'unknown'};
   if(await journal.release(record)!==true)return {status:'unknown'};
   if(!usableSignal(signal)||!same(captured,current(getVerified)))return {status:'unknown'};
   return {status:'confirmed',available:fenced.available};
  });
 }catch{return {status:'unknown'}}
}
module.exports={sendGuardedSuggestion};
