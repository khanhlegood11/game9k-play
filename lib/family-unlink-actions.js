'use strict';
// Experimental user-scoped adapter; not connected to production or a UI.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid=x=>typeof x==='string' && uuid.test(x);
const {usableSignal:ready,waitForAbortable}=require('./progress-abort-wait');
async function rpc(client,name,args,signal){
 if(!client || typeof client.rpc!=='function' || !ready(signal)) throw new Error('Unlink unavailable');
 try {
  const result=await waitForAbortable(signal,()=>{
   const request=client.rpc(name,args);
   if(!request || typeof request.abortSignal!=='function' || signal.aborted) throw new Error('Unsupported client');
   return request.abortSignal(signal);
  });
  if(signal.aborted || result?.error) throw new Error('Unconfirmed response');
  return result?.data;
 } catch {throw new Error('Unlink unavailable')}
}
// Capture before showing the confirmation. Caller verifies user via getUser,
// displays the scope and cancels on auth/consent/session revision changes.
// Preparation writes a challenge: an aborted response may still rotate it.
async function prepareUnlink(client,{userId,epoch,linkId},signal){
 if(!isUuid(userId)||!isUuid(epoch)||!isUuid(linkId)) throw new Error('Unlink unavailable');
 const challenge=await rpc(client,'game9k_prepare_unlink_family',{p_link_id:linkId,p_expected_user_id:userId,p_progress_epoch:epoch},signal);
 if(!isUuid(challenge)) throw new Error('Unlink unavailable');
 return Object.freeze({userId,epoch,linkId,challenge});
}
async function unlinkFamily(client,view,confirmed,signal){
 if(!view || !isUuid(view.userId)||!isUuid(view.epoch)||!isUuid(view.linkId)||!isUuid(view.challenge)||confirmed!==true||!ready(signal)) throw new Error('Unlink unavailable');
 const {userId,epoch,linkId,challenge}=view;
 const base={p_link_id:linkId,p_expected_user_id:userId,p_progress_epoch:epoch};
 try {
  const data=await rpc(client,'game9k_unlink_family',{...base,p_challenge:challenge},signal);
  if(data!==null) throw new Error('Unconfirmed response');
  return {status:'applied',userId,linkId};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,linkId,async reconcile(reconcileSignal){
   if(settled || busy || !ready(reconcileSignal)) return {status:'unknown'};
   busy=true;
   try {
    const data=await rpc(client,'game9k_fence_unlink_family',base,reconcileSignal);
    if(typeof data!=='boolean') throw new Error('Unconfirmed response');
    settled=true;
    return {status:'observed',userId,linkId,linked:data};
   }catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={prepareUnlink,unlinkFamily};
