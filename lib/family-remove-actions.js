'use strict';
// Experimental parent-scoped adapter, not wired to a UI or production.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const ready=s=>s&&typeof s.aborted==='boolean'&&!s.aborted;
function captureRemoval({userId,epoch,recommendationId,version}={}){
 if(!uuid(userId)||!uuid(epoch)||!uuid(recommendationId)||!uuid(version))throw Error('Removal unavailable');
 return Object.freeze({userId,epoch,recommendationId,version});
}
async function rpc(client,name,args,signal){
 if(!client||typeof client.rpc!=='function'||!ready(signal))throw Error('Removal unavailable');
 const req=client.rpc(name,args);if(!req||typeof req.abortSignal!=='function')throw Error('Removal unavailable');
 const result=await req.abortSignal(signal);if(signal.aborted||result?.error)throw Error('Removal unavailable');return result?.data;
}
// Capture the verified parent, own profile's removal_version and the exact RLS
// recommendation before the user acts. Stop on any session/context change.
// A failed result is ambiguous: never retry without successfully fencing and
// obtaining a fresh user action. A fence affects all old removal confirmations.
async function removeRecommendation(client,view,confirmed,signal){
 const {userId,epoch,recommendationId,version}=captureRemoval(view);
 if(confirmed!==true||!ready(signal))throw Error('Removal unavailable');
 const base={p_id:recommendationId,p_expected_user_id:userId,p_progress_epoch:epoch};
 try{
  const result=await rpc(client,'game9k_remove_recommendation',{...base,p_removal_version:version},signal);
  if(result!==null)throw Error('Removal unavailable');
  return {status:'confirmed',userId,recommendationId};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,recommendationId,async reconcile(s){
   if(settled||busy||!ready(s))return {status:'unknown'};
   busy=true;
   try{
    const result=await rpc(client,'game9k_fence_remove_recommendation',base,s);
    if(typeof result!=='boolean')throw Error('Removal unavailable');
    settled=true;return {status:'observed',userId,recommendationId,available:result};
   }catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={captureRemoval,removeRecommendation};
