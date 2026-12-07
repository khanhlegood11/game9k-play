'use strict';
// Unwired adapter for the optional version-fence SQL draft, user-scoped only.
const {ready,recommendationRpc}=require('./family-recommendation-rpc');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id=x=>typeof x==='string'&&UUID.test(x);
function captureSuggestionFence({userId,epoch,linkId,version}={}){
 if(!id(userId)||!id(epoch)||!id(linkId)||!id(version))throw Error('Suggestion fence unavailable');
 return Object.freeze({userId,epoch,linkId,version});
}
// Host must verify current account/link and persist the original capture BEFORE
// dispatch if it needs reload recovery. Never infer no prior commit from fence.
// Retry ONLY the same captured tuple, never a newly read version. A version
// fence does not prevent other tabs from using a newer version or coordinate
// the timing of new attempts; the host must explicitly refresh and confirm.
async function fenceSuggestionVersion(client,capture,signal){
 let c;try{c=captureSuggestionFence(capture);if(!ready(signal))throw Error('Unavailable')}catch{return {status:'unavailable'}}
 try{
  const result=await recommendationRpc(client,'game9k_fence_family_suggestion_version',{p_link_id:c.linkId,p_expected_user_id:c.userId,p_progress_epoch:c.epoch,p_suggestion_version:c.version},signal);
  if(typeof result!=='boolean')throw Error('Unavailable');
  return {status:'fenced',available:result};
 }catch{return {status:'unknown'}}
}
module.exports={captureSuggestionFence,fenceSuggestionVersion};
