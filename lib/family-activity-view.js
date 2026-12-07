'use strict';
// Experimental, user-scoped in-memory view. Not wired to UI or production.
const {readFamilyActivity}=require('./family-activity-reader');
const {waitForAbortable}=require('./progress-abort-wait');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid=x=>typeof x==='string'&&UUID.test(x);
const HIDDEN=Object.freeze({status:'hidden'});
function contextSnapshot(context){
 try{const c=context.getContext();if(!c||c.enabled!==true||!isUuid(c.userId)||!isUuid(c.epoch)||!Number.isSafeInteger(c.revision)||c.revision<0)return null;return {userId:c.userId,epoch:c.epoch,revision:c.revision}}catch{return null}
}
const same=(a,b)=>!!a&&!!b&&a.userId===b.userId&&a.epoch===b.epoch&&a.revision===b.revision;
/**
 * subscribeLink(linkId, callback) must register synchronously and return an
 * unsubscribe. It is an invalidation hint, not a guarantee of delivery.
 * A host must invalidate on hidden/pagehide, disconnect, selection/auth change,
 * and on lifecycle resume before any fresh verified read. It must render from
 * getSnapshot() and subscribe to changes, not keep its own copy of the data.
 * A short lease bounds normal foreground display, not screenshots, browser
 * sleep/throttling, already-delivered data or a silent server-side revocation.
 */
function createFamilyActivityView({client,context,subscribeLink,leaseMs=10000,now=()=>performance.now(),setTimer=setTimeout,clearTimer=clearTimeout}={}){
 if(!client||typeof client.from!=='function'||typeof client.rpc!=='function'||!context||typeof context.getContext!=='function'||typeof context.subscribe!=='function'||typeof subscribeLink!=='function'||!Number.isSafeInteger(leaseMs)||leaseMs<1000||leaseMs>30000||typeof now!=='function'||typeof setTimer!=='function'||typeof clearTimer!=='function')throw Error('Activity view unavailable');
 let disposed=false,linkId=null,stopLink=null,stopAuth=null,generation=0,selection=0,visible=null,timer=null,controller=null;
 const listeners=new Set(), pending=new Set();let notifying=false;
 function notify(){if(notifying)return;notifying=true;try{for(const fn of [...listeners])try{fn()}catch{}}finally{notifying=false}}
 function clearVisible(){visible=null;if(timer!==null){try{clearTimer(timer)}catch{}timer=null}}
 function invalidate(){
  if(disposed)return;
  const invalidatedGeneration=++generation;clearVisible();if(controller){controller.abort();controller=null}
  for(const fn of [...pending])try{fn()}catch{}
  notify();
  return invalidatedGeneration;
 }
 function validVisible(){
  if(!visible||disposed||linkId!==visible.result.linkId||!same(visible.context,contextSnapshot(context)))return false;
  try{const value=now();return Number.isFinite(value)&&value>=visible.started&&value<visible.expires}catch{return false}
 }
 function getSnapshot(){if(validVisible())return visible.result;if(visible)visible=null;return HIDDEN}
 function subscribe(fn){if(disposed||typeof fn!=='function')throw Error('Activity view unavailable');listeners.add(fn);return ()=>listeners.delete(fn)}
 function clearSelection(){
  selection++;const previousStop=stopLink;stopLink=null;linkId=null;invalidate();
  if(previousStop)try{previousStop()}catch{}
 }
 function selectLink(id){
  if(disposed)return false;
  const expected=selection+1;clearSelection();
  if(selection!==expected||!isUuid(id)||!contextSnapshot(context))return false;
  const observed=selection;linkId=id;
  try{
   const stop=subscribeLink(id,()=>{if(!disposed&&selection===observed)clearSelection()});
   if(typeof stop!=='function')throw Error('Missing unsubscribe');
   if(disposed||selection!==observed||linkId!==id){try{stop()}catch{}return false}
   stopLink=stop;return true;
  }catch{selection++;linkId=null;invalidate();return false}
 }
 function localSubscribe(fn){pending.add(fn);return ()=>pending.delete(fn)}
 async function refresh(){
  if(disposed||!linkId||!stopLink)return false;
  const observed=invalidate();
  if(disposed||generation!==observed||!linkId||!stopLink)return false;
  const id=linkId,captured=contextSnapshot(context);
  let started;try{started=now()}catch{return false}
  if(!captured||!Number.isFinite(started)||started<0)return false;
  const requestController=new AbortController();controller=requestController;
  const isCurrent=()=>!disposed&&!requestController.signal.aborted&&generation===observed&&linkId===id&&same(captured,contextSnapshot(context));
  try{
   const row=await waitForAbortable(requestController.signal,()=>{
    if(!isCurrent())throw Error('Context changed');
    const req=client.from('game9k_family_links').select('id,parent_id,activity_sharing_enabled,activity_sharing_version').eq('id',id).maybeSingle();
    if(!req||typeof req.abortSignal!=='function'||requestController.signal.aborted)throw Error('Unsupported client');
    return req.abortSignal(requestController.signal);
   });
   if(!isCurrent()||row?.error||!row?.data||row.data.id!==id||row.data.parent_id!==captured.userId||row.data.activity_sharing_enabled!==true||!isUuid(row.data.activity_sharing_version))return false;
   const result=await readFamilyActivity({client,linkId:id,sharingVersion:row.data.activity_sharing_version,getContext:()=>{const c=contextSnapshot(context);return c?{enabled:true,...c}:null},subscribe:fn=>context.subscribe(fn),subscribeLink:localSubscribe});
   const finished=now();
   if(!isCurrent()||result.status!=='ok'||!Number.isFinite(finished)||finished<started||finished>=started+leaseMs)return false;
   visible={result,context:captured,started,expires:started+leaseMs};
   timer=setTimer(()=>{if(!disposed&&generation===observed)clearSelection()},Math.max(0,visible.expires-finished));
   if(timer===undefined||timer===null||!isCurrent()||!validVisible()){invalidate();return false;}
   notify();return isCurrent()&&validVisible();
  }catch{if(generation===observed)invalidate();return false}
  finally{if(controller===requestController)controller=null}
 }
 function dispose(){
  if(disposed)return;
  selection++;invalidate();disposed=true;
  if(stopLink)try{stopLink()}catch{}if(stopAuth)try{stopAuth()}catch{}
  stopLink=null;stopAuth=null;linkId=null;listeners.clear();pending.clear();
 }
 try{stopAuth=context.subscribe(()=>clearSelection());if(typeof stopAuth!=='function')throw Error('Missing unsubscribe')}
 catch{disposed=true;throw Error('Activity view unavailable')}
 return {selectLink,refresh,invalidate:clearSelection,getSnapshot,subscribe,dispose};
}
module.exports={createFamilyActivityView};
