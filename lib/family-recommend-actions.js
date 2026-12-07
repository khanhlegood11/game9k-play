'use strict';
// Unwired, experimental parent-scoped suggestion adapter. Never service role.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GAME=/^[a-zA-Z0-9_-]{1,80}$/;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const ready=s=>s&&typeof s.aborted==='boolean'&&!s.aborted;
function captureRecommendation({userId,epoch,linkId,version,gameId,presentation}={}){
 if(!uuid(userId)||!uuid(epoch)||!uuid(linkId)||!uuid(version)||typeof gameId!=='string'||!GAME.test(gameId)||!['direct','gentle'].includes(presentation))throw Error('Suggestion unavailable');
 return Object.freeze({userId,epoch,linkId,version,gameId,presentation});
}
async function rpc(client,name,args,signal){
 if(!client||typeof client.rpc!=='function'||!ready(signal))throw Error('Suggestion unavailable');
 const request=client.rpc(name,args);if(!request||typeof request.abortSignal!=='function')throw Error('Suggestion unavailable');
 const result=await request.abortSignal(signal);if(signal.aborted||result?.error)throw Error('Suggestion unavailable');return result?.data;
}
// Caller captures RLS-protected state before confirmation, verifies the session
// and invalidates on auth changes. Unknown outcomes MUST NOT be retried. A
// successful fence invalidates ALL old suggestion confirmations for this link.
async function recommendGame(client,view,confirmed,signal){
 const captured=captureRecommendation(view);
 if(confirmed!==true||!ready(signal))throw Error('Suggestion unavailable');
 const {userId,epoch,linkId,version,gameId,presentation}=captured;
 const base={p_link_id:linkId,p_expected_user_id:userId,p_progress_epoch:epoch};
 try{
  const result=await rpc(client,'game9k_recommend_game',{...base,p_game_id:gameId,p_presentation:presentation,p_suggestion_version:version},signal);
  if(result!==null)throw Error('Suggestion unavailable');
  // SQL may have found an existing pending suggestion and made no change.
  return {status:'confirmed',userId,linkId};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,linkId,async reconcile(reconcileSignal){
   if(settled||busy||!ready(reconcileSignal))return {status:'unknown'};
   busy=true;
   try{
    const result=await rpc(client,'game9k_fence_family_suggestions',base,reconcileSignal);
    if(typeof result!=='boolean')throw Error('Suggestion unavailable');
    settled=true;return {status:'fenced',userId,linkId,available:result};
   }catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={captureRecommendation,recommendGame};
