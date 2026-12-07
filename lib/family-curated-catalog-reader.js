'use strict';
// Optional curation draft only, not wired to a UI or production. Use a
// user-scoped client, never service role. A review does not guarantee safety.
const {waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA=/^[0-9a-f]{40}$/;
const GAME=/^[a-zA-Z0-9_-]{1,80}$/;
const uuid=x=>typeof x==='string'&&UUID.test(x),game=x=>typeof x==='string'&&GAME.test(x);
function context(get){try{const c=get();return c?.enabled===true&&uuid(c.userId)&&uuid(c.epoch)&&Number.isSafeInteger(c.revision)&&c.revision>=0?{userId:c.userId,epoch:c.epoch,revision:c.revision}:null}catch{return null}}
const same=(a,b)=>!!a&&!!b&&a.userId===b.userId&&a.epoch===b.epoch&&a.revision===b.revision;
function parse(rows,after,expectedEpoch){
 if(!Array.isArray(rows)||rows.length>8)throw Error('Invalid page');
 let previous=after,epoch=null,sha=null;
 const items=rows.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='catalog_sha,curation_epoch,game_id,review_revision'||!game(row.game_id)||!uuid(row.curation_epoch)||!uuid(row.review_revision)||typeof row.catalog_sha!=='string'||!SHA.test(row.catalog_sha)||(sha!==null&&row.catalog_sha!==sha)||(previous!==null&&row.game_id<=previous)||(epoch!==null&&row.curation_epoch!==epoch)||(expectedEpoch!==null&&row.curation_epoch!==expectedEpoch))throw Error('Invalid page');
  previous=row.game_id;epoch=row.curation_epoch;sha=row.catalog_sha;
  return Object.freeze({gameId:row.game_id,curationEpoch:row.curation_epoch,reviewRevision:row.review_revision,catalogSha:row.catalog_sha});
 });
 return {items:Object.freeze(items),catalogEpoch:epoch??expectedEpoch,nextCursor:items.length===8?Object.freeze({afterGameId:previous,curationEpoch:epoch}):null};
}
/**
 * Host verifies account, selects a link under user RLS, and provides synchronous
 * invalidation subscriptions for account/consent, link/selection and catalog/
 * review/lifecycle changes. These are hints, not proof of remote freshness.
 * Recheck context before displaying and clear on later changes; do not persist
 * tokens or silently retry. No live subscriptions or independent deadline.
 */
async function readCuratedFamilyCatalog({client,linkId,cursor=null,getContext,subscribe,subscribeLink,subscribeCatalog}={}){
 if(!client||typeof client.rpc!=='function'||!uuid(linkId)||(cursor!==null&&(!cursor||typeof cursor!=='object'||Array.isArray(cursor)||Object.keys(cursor).sort().join(',')!=='afterGameId,curationEpoch'||!game(cursor.afterGameId)||!uuid(cursor.curationEpoch)))||typeof getContext!=='function'||typeof subscribe!=='function'||typeof subscribeLink!=='function'||typeof subscribeCatalog!=='function')return {status:'unavailable'};
 const initial=context(getContext);if(!initial)return {status:'unavailable'};
 const after=cursor===null?null:cursor.afterGameId,expectedEpoch=cursor===null?null:cursor.curationEpoch;
 const controller=new AbortController();let unAuth,unLink,unCatalog;
 try{
  unAuth=subscribe(()=>controller.abort());if(typeof unAuth!=='function')return {status:'unavailable'};
  unLink=subscribeLink(()=>controller.abort());if(typeof unLink!=='function')return {status:'unavailable'};
  unCatalog=subscribeCatalog(()=>controller.abort());if(typeof unCatalog!=='function')return {status:'unavailable'};
  if(controller.signal.aborted||!same(initial,context(getContext)))return {status:'cancelled'};
  const result=await waitForAbortable(controller.signal,()=>{
   if(!same(initial,context(getContext)))throw Error('Context changed');
   const req=client.rpc('game9k_family_curated_catalog',{p_link_id:linkId,p_expected_user_id:initial.userId,p_progress_epoch:initial.epoch,p_after_game_id:after,p_expected_catalog_epoch:expectedEpoch});
   if(!req||typeof req.abortSignal!=='function'||controller.signal.aborted)throw Error('Unsupported client');
   return req.abortSignal(controller.signal);
  });
  if(controller.signal.aborted||!same(initial,context(getContext)))return {status:'cancelled'};
  if(result?.error)throw Error('Unavailable');const data=parse(result?.data,after,expectedEpoch);
  if(controller.signal.aborted||!same(initial,context(getContext)))return {status:'cancelled'};
  return Object.freeze({status:'ok',userId:initial.userId,epoch:initial.epoch,revision:initial.revision,linkId,...data});
 }catch{return {status:controller.signal.aborted||!same(initial,context(getContext))?'cancelled':'unavailable'}}
 finally{for(const stop of [unCatalog,unLink,unAuth])if(typeof stop==='function')try{stop()}catch{}}
}
module.exports={readCuratedFamilyCatalog};
