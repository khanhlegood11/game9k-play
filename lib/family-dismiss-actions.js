'use strict';
// Experimental player-scoped adapter, not wired to a UI or production.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const ready=s=>s&&typeof s.aborted==='boolean'&&!s.aborted;
function captureDismissal({userId,epoch,recommendationId,version}={}){
 if(!uuid(userId)||!uuid(epoch)||!uuid(recommendationId)||!uuid(version))throw Error('Dismissal unavailable');
 return Object.freeze({userId,epoch,recommendationId,version});
}
async function rpc(client,name,args,signal){
 if(!client||typeof client.rpc!=='function'||!ready(signal))throw Error('Dismissal unavailable');
 const req=client.rpc(name,args);if(!req||typeof req.abortSignal!=='function')throw Error('Dismissal unavailable');
 const result=await req.abortSignal(signal);if(signal.aborted||result?.error)throw Error('Dismissal unavailable');return result?.data;
}
// Capture the verified player, own profile's dismiss_version and the exact RLS
// recommendation before the user acts. Stop on any session/context change.
// A failed result is ambiguous: never retry without successfully fencing and
// obtaining a fresh user action. A fence affects all old dismissal confirmations.
async function dismissRecommendation(client,view,confirmed,signal){
 const {userId,epoch,recommendationId,version}=captureDismissal(view);
 if(confirmed!==true||!ready(signal))throw Error('Dismissal unavailable');
 const base={p_id:recommendationId,p_expected_user_id:userId,p_progress_epoch:epoch};
 try{
  const result=await rpc(client,'game9k_dismiss_recommendation',{...base,p_dismiss_version:version},signal);
  if(result!==null)throw Error('Dismissal unavailable');
  return {status:'confirmed',userId,recommendationId};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,recommendationId,async reconcile(s){
   if(settled||busy||!ready(s))return {status:'unknown'};
   busy=true;
   try{
    const result=await rpc(client,'game9k_fence_dismiss_recommendation',base,s);
    if(typeof result!=='boolean')throw Error('Dismissal unavailable');
    settled=true;return {status:'observed',userId,recommendationId,available:result};
   }catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={captureDismissal,dismissRecommendation};
