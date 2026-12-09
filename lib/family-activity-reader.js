'use strict';
// Unwired prototype, user-scoped Supabase client only. Never use service role.
const {waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GAME=/^[a-zA-Z0-9_-]{1,80}$/;
const POINTS=/^(?:0|[1-9][0-9]{0,18})$/;
const validId=x=>typeof x==='string' && UUID.test(x);
function current(getContext){
 try{const c=getContext();if(!c)return null;const {enabled,userId,epoch,revision}=c;if(enabled!==true||!validId(userId)||!validId(epoch)||!Number.isSafeInteger(revision)||revision<0)return null;return {userId,epoch,revision}}catch{return null}
}
function same(a,b){return !!a&&!!b&&a.userId===b.userId&&a.epoch===b.epoch&&a.revision===b.revision}
function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const time=Date.parse(value+'T00:00:00Z');return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}
function parse(data){
 if(!data||Array.isArray(data)||typeof data!=='object'||Object.keys(data).sort().join(',')!=='participation_points,starts'||typeof data.participation_points!=='string'||!POINTS.test(data.participation_points)||BigInt(data.participation_points)>9223372036854775807n||!Array.isArray(data.starts)||data.starts.length>8)throw Error('Invalid activity');
 const starts=data.starts.map(row=>{if(!row||Array.isArray(row)||typeof row!=='object'||Object.keys(row).sort().join(',')!=='game_id,play_date'||typeof row.game_id!=='string'||!GAME.test(row.game_id)||!validDate(row.play_date))throw Error('Invalid activity');return Object.freeze({gameId:row.game_id,playDate:row.play_date})});
 return {points:data.participation_points,starts:Object.freeze(starts)};
}
/**
 * The caller supplies a verified progress context and a link snapshot obtained
 * under user RLS. Both subscriptions must synchronously notify on any auth,
 * consent, link, sharing, selection or lifecycle invalidation; abort is only
 * best effort. The SQL rechecks account, epoch and sharing version. The caller
 * must also recheck these after the promise resolves and clear rendered data on
 * later invalidation. No cross-device subscription, cache or UI is provided.
 */
async function readFamilyActivity({client,linkId,sharingVersion,getContext,subscribe,subscribeLink}={}){
 if(!client||typeof client.rpc!=='function'||!validId(linkId)||!validId(sharingVersion)||typeof getContext!=='function'||typeof subscribe!=='function'||typeof subscribeLink!=='function')return {status:'unavailable'};
 const initial=current(getContext);if(!initial)return {status:'unavailable'};
 const controller=new AbortController();let unAuth,unLink;
 try{
  unAuth=subscribe(()=>controller.abort());if(typeof unAuth!=='function')return {status:'unavailable'};
  unLink=subscribeLink(()=>controller.abort());if(typeof unLink!=='function')return {status:'unavailable'};
  if(controller.signal.aborted||!same(initial,current(getContext)))return {status:'cancelled'};
  const result=await waitForAbortable(controller.signal,()=>{
   if(!same(initial,current(getContext)))throw Error('Context changed');
   const req=client.rpc('game9k_read_family_activity',{p_link_id:linkId,p_expected_user_id:initial.userId,p_progress_epoch:initial.epoch,p_sharing_version:sharingVersion});
   if(!req||typeof req.abortSignal!=='function'||controller.signal.aborted)throw Error('Unsupported client');
   return req.abortSignal(controller.signal);
  });
  if(controller.signal.aborted||!same(initial,current(getContext)))return {status:'cancelled'};
  if(result?.error)throw Error('Activity unavailable');
  const data=parse(result?.data);
  return Object.freeze({status:'ok',userId:initial.userId,epoch:initial.epoch,revision:initial.revision,linkId,sharingVersion,...data});
 }catch{return {status:controller.signal.aborted||!same(initial,current(getContext))?'cancelled':'unavailable'}}
 finally{if(typeof unLink==='function')try{unLink()}catch{}if(typeof unAuth==='function')try{unAuth()}catch{}}
}
module.exports={readFamilyActivity};
