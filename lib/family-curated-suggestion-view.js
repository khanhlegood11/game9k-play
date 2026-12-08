'use strict';
// Unwired parent interaction coordinator; not authentication or a safety gate.
const {captureCuratedRecommendation,recommendCuratedGame}=require('./family-curated-recommend-actions');
const {sendGuardedSuggestion}=require('./family-suggestion-guarded-send');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId=x=>typeof x==='string'&&UUID.test(x);
const IDLE=Object.freeze({status:'idle'}),PENDING=Object.freeze({status:'pending'}),HIDDEN=Object.freeze({status:'hidden'}),UNKNOWN=Object.freeze({status:'unknown'}),CONFIRMED=Object.freeze({status:'confirmed'});
function context(get){try{const x=get();if(x?.enabled!==true||!validId(x.userId)||!validId(x.epoch)||!Number.isSafeInteger(x.revision)||x.revision<0)return null;return {userId:x.userId,epoch:x.epoch,revision:x.revision}}catch{return null}}
function link(get){try{const x=get();if(!validId(x?.id)||!validId(x.parentId)||!validId(x.version))return null;return {id:x.id,parentId:x.parentId,version:x.version}}catch{return null}}
const sameContext=(a,b)=>!!a&&!!b&&a.userId===b.userId&&a.epoch===b.epoch&&a.revision===b.revision;
const sameLink=(a,b)=>!!a&&!!b&&a.id===b.id&&a.parentId===b.parentId&&a.version===b.version;
/**
 * Host verifies current user, the parent-owned link and its suggestion version
 * under user RLS, and constructs an independently verified labeled catalog view.
 * Subscriptions must synchronously invalidate on relevant account, link,
 * catalog, review, selection and lifecycle changes; they are only hints.
 * UI renders only getSnapshot() as text and clears its own copies. A confirmed
 * result may be a no-op; unknown is not failure/rollback and MUST NOT be retried.
 * On unknown, this coordinator permanently closes; caller must retain the
 * returned reconcile method, reverify identity and explicitly fence before a
 * new attempt. Late fences invalidate other confirmations for the link too.
 * It never schedules a fence, caches a result, or establishes real authority.
 */
function createSuggestionView({client,page,getContext,subscribe, getLink,subscribeLink}={},guarded=null){
 if(guarded&&(!guarded.locks||typeof guarded.locks.request!=='function'||!guarded.journal||typeof guarded.journal.reserve!=='function'||typeof guarded.journal.release!=='function'))throw Error('Suggestion view unavailable');
 if(!client||typeof client.rpc!=='function'||!page||typeof page.getSnapshot!=='function'||typeof page.subscribe!=='function'||[getContext,subscribe,getLink,subscribeLink].some(x=>typeof x!=='function'))throw Error('Suggestion view unavailable');
 let closed=false,generation=0,snapshot=IDLE,captured=null,pending=null,stops=[];const listeners=new Set();
 function notify(){for(const fn of [...listeners])try{fn()}catch{}}
 function clear(){if(closed)return;generation++;captured=null;if(pending)pending.abort();snapshot=IDLE;notify()}
 function close(){if(closed)return;closed=true;generation++;captured=null;if(pending)pending.abort();snapshot=HIDDEN;for(const stop of stops.splice(0).reverse())try{stop()}catch{}notify()}
 const readPage=()=>{try{return page.getSnapshot()}catch{return null}};
 function current(value){return !!value&&sameContext(value.context,context(getContext))&&sameLink(value.link,link(getLink))&&readPage()===value.page}
 function getSnapshot(){if(closed)return HIDDEN;if(captured&&!current(captured))clear();return snapshot}
 function onChange(fn){if(closed||typeof fn!=='function')throw Error('Suggestion view unavailable');listeners.add(fn);return ()=>listeners.delete(fn)}
 try{for(const source of [subscribe,subscribeLink,fn=>page.subscribe(fn)]){const stop=source(clear);if(typeof stop!=='function')throw Error('Invalid subscription');if(closed){try{stop()}catch{}throw Error('Unavailable')}stops.push(stop)}}catch{close();throw Error('Suggestion view unavailable')}
 function preview(gameId,presentation){
  if(closed||pending)return false;
  const observed=generation;
  const ctx=context(getContext),linked=link(getLink),shown=readPage();
  if(!ctx||!linked||linked.parentId!==ctx.userId||shown?.status!=='ready'||!Array.isArray(shown.items)||!['direct','gentle'].includes(presentation))return false;
  const matches=shown.items.filter(item=>item?.gameId===gameId);if(matches.length!==1)return false;
  const item=matches[0];if(typeof item.title!=='string'||!item.title.trim()||item.title.length>200)return false;
  let request;try{request=captureCuratedRecommendation({userId:ctx.userId,epoch:ctx.epoch,linkId:linked.id,version:linked.version,gameId,presentation,curationEpoch:item.curationEpoch,reviewRevision:item.reviewRevision})}catch{return false}
  const selected={context:ctx,link:linked,page:shown,request};if(!current(selected)||closed||generation!==observed)return false;
  const id=++generation;captured=selected;snapshot=Object.freeze({status:'preview',gameId,title:item.title,presentation});notify();
  return !closed&&generation===id&&captured===selected&&current(selected);
 }
 function cancel(){if(closed||pending)return false;clear();return true}
 async function confirm(){
  if(closed||pending||snapshot.status!=='preview'||!captured)return {status:'unavailable'};
  const selected=captured,observed=generation;if(!current(selected)||closed||generation!==observed){if(!closed)clear();return {status:'cancelled'}}
  const id=++generation,controller=new AbortController();pending=controller;snapshot=PENDING;notify();
  if(closed||generation!==id||controller.signal.aborted||!current(selected)||generation!==id){if(pending===controller)pending=null;return {status:'cancelled'}}
  try{
   const result=guarded?await sendGuardedSuggestion({locks:guarded.locks,journal:guarded.journal,client,view:selected.request,confirmed:true,signal:controller.signal,getVerified:()=>{
    if(closed||generation!==id||controller.signal.aborted||!current(selected)||generation!==id)return null;
    return {verified:true,...selected.request};
   }}):await recommendCuratedGame(client,selected.request,true,controller.signal);
   // Guarded dispatch fences the selected version. Close on *all* outcomes:
   // even unavailable can mean an existing or uncertain journal reservation.
   // A new view requires fresh account/link/review reads and explicit recovery.
   if(guarded){close();return result}

   if(result.status==='unknown'){
    // Outcome is retained only by the caller, including the explicit fence.
    if(!closed){generation++;captured=null;snapshot=UNKNOWN;notify();close()}
    return result;
   }
   if(!closed&&generation===id&&current(selected)&&generation===id){captured=null;snapshot=CONFIRMED;notify()}
   return result;
  }catch{if(!closed&&generation===id)clear();return {status:'unavailable'}}
  finally{if(pending===controller)pending=null}
 }
 return {preview,cancel,confirm,getSnapshot,subscribe:onChange,invalidate:clear,dispose:close};
}
// Legacy experimental view is preserved for tests; it bypasses journaling.
function createCuratedSuggestionView(options){return createSuggestionView(options)}
// Separate opt-in composition; never silently falls back to the legacy path.
function createGuardedCuratedSuggestionView(options={}){
 const {locks,journal,...viewOptions}=options;return createSuggestionView(viewOptions,{locks,journal});
}
module.exports={createCuratedSuggestionView,createGuardedCuratedSuggestionView};
