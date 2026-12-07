'use strict';
// Unwired adapter for the OPTIONAL curation draft, not the base SQL API.
// A review is not a safety guarantee; never use a service-role browser client.
const {captureRecommendation}=require('./family-recommend-actions');
const {ready,recommendationRpc}=require('./family-recommendation-rpc');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function captureCuratedRecommendation(view){
 const base=captureRecommendation(view);
 if(typeof view?.curationEpoch!=='string'||!UUID.test(view.curationEpoch)||typeof view?.reviewRevision!=='string'||!UUID.test(view.reviewRevision))throw Error('Suggestion unavailable');
 return Object.freeze({...base,curationEpoch:view.curationEpoch,reviewRevision:view.reviewRevision});
}
// A host verifies the account and reads both link and review tokens before the
// parent confirms; it must invalidate on any auth, link or review change. It
// must not silently refresh tokens, retry unknown outcomes or claim safety.
async function recommendCuratedGame(client,view,confirmed,signal){
 const {userId,epoch,linkId,version,gameId,presentation,curationEpoch,reviewRevision}=captureCuratedRecommendation(view);
 if(confirmed!==true||!ready(signal))throw Error('Suggestion unavailable');
 const base={p_link_id:linkId,p_expected_user_id:userId,p_progress_epoch:epoch};
 try{
  const result=await recommendationRpc(client,'game9k_recommend_game',{...base,p_game_id:gameId,p_presentation:presentation,p_suggestion_version:version,p_curation_epoch:curationEpoch,p_review_revision:reviewRevision},signal);
  if(result!==null)throw Error('Suggestion unavailable');
  return {status:'confirmed',userId,linkId}; // Existing current row may be a no-op.
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,linkId,async reconcile(s){
   if(settled||busy||!ready(s))return {status:'unknown'};busy=true;
   try{const result=await recommendationRpc(client,'game9k_fence_family_suggestions',base,s);if(typeof result!=='boolean')throw Error('Suggestion unavailable');settled=true;return {status:'fenced',userId,linkId,available:result};}
   catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={captureCuratedRecommendation,recommendCuratedGame};
