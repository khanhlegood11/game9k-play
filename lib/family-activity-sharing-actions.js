'use strict';
// Experimental player-scoped adapter; not wired to a UI or production.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid=x=>typeof x==='string' && uuid.test(x);
const {usableSignal:ready,waitForAbortable}=require('./progress-abort-wait');
async function rpc(client,name,args,signal){
 if(!client || typeof client.rpc!=='function' || !ready(signal)) throw new Error('Sharing unavailable');
 try{
  const result=await waitForAbortable(signal,()=>{
   const request=client.rpc(name,args);
   if(!request || typeof request.abortSignal!=='function' || signal.aborted) throw new Error('Unsupported client');
   return request.abortSignal(signal);
  });
  if(signal.aborted || result?.error) throw new Error('Unconfirmed response');
  return result?.data;
 }catch{throw new Error('Sharing unavailable')}
}
// Caller verifies user and obtains their own profile and link via RLS. Capture
// before displaying explicit confirmation, invalidate on every session change.
function captureSharingState({userId,epoch,linkId,version,enabled}){
 if(!isUuid(userId)||!isUuid(epoch)||!isUuid(linkId)||!isUuid(version)||typeof enabled!=='boolean') throw new Error('Sharing unavailable');
 return Object.freeze({userId,epoch,linkId,version,enabled});
}
async function changeActivitySharing(client,view,enabled,confirmed,signal){
 if(!view || !isUuid(view.userId)||!isUuid(view.epoch)||!isUuid(view.linkId)||!isUuid(view.version)||typeof view.enabled!=='boolean'||typeof enabled!=='boolean'||confirmed!==true||!ready(signal)) throw new Error('Sharing unavailable');
 const {userId,epoch,linkId,version}=view;
 const base={p_link_id:linkId,p_expected_user_id:userId,p_progress_epoch:epoch};
 try{
  const data=await rpc(client,'game9k_set_family_activity_sharing',{...base,p_sharing_version:version,p_enabled:enabled},signal);
  if(data!==null) throw new Error('Unconfirmed response');
  return {status:'applied',userId,linkId,enabled};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,linkId,async reconcile(reconcileSignal){
   if(settled||busy||!ready(reconcileSignal)) return {status:'unknown'};
   busy=true;
   try{
    const data=await rpc(client,'game9k_fence_family_activity_sharing',base,reconcileSignal);
    if(typeof data!=='boolean') throw new Error('Unconfirmed response');
    settled=true;return {status:'observed',userId,linkId,enabled:data};
   }catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={captureSharingState,changeActivitySharing};
