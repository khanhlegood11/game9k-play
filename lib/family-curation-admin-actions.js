'use strict';
// Experimental user-scoped adapter for the optional admin draft. Not wired to a
// browser or production. An approval is never a content safety guarantee.
const {ready,recommendationRpc}=require('./family-recommendation-rpc');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GAME=/^[a-zA-Z0-9_-]{1,80}$/,SHA=/^[0-9a-f]{40}$/;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const key=x=>typeof x==='string'&&GAME.test(x);
function captureAdminReview({userId,gameId,catalogSha,catalogEpoch,reviewRevision,intentVersion}={}){
 if(!uuid(userId)||!key(gameId)||typeof catalogSha!=='string'||!SHA.test(catalogSha)||!uuid(catalogEpoch)||(reviewRevision!==null&&!uuid(reviewRevision))||!uuid(intentVersion))throw Error('Review unavailable');
 return Object.freeze({userId,gameId,catalogSha,catalogEpoch,reviewRevision,intentVersion});
}
// Host verifies the active session independently, hides stale results on session
// changes, and captures this snapshot before showing the confirmation.
async function prepareAdminGameReview(client,{userId,gameId}={},signal){
 if(!uuid(userId)||!key(gameId)||!ready(signal))throw Error('Review unavailable');
 try{
  const rows=await recommendationRpc(client,'game9k_admin_prepare_family_review',{p_game_id:gameId,p_expected_user_id:userId},signal);
  if(!Array.isArray(rows)||rows.length!==1||!(rows[0].approved===null||typeof rows[0].approved==='boolean'))throw Error('Invalid result');
  const row=rows[0],view=captureAdminReview({userId,gameId,catalogSha:row.catalog_sha,catalogEpoch:row.catalog_epoch,reviewRevision:row.review_revision,intentVersion:row.intent_version});
  return Object.freeze({...view,approved:row.approved});
 }catch{throw Error('Review unavailable')}
}
function validNote(note){
 if(typeof note!=='string')return false;
 const trimmed=note.replace(/^ +| +$/g,'');return [...trimmed].length>=1&&[...trimmed].length<=500&&!/[\u0000-\u001f\u007f-\u009f]/u.test(note);
}
// No automatic retry or identity inference. An abort after dispatch remains
// unknown, and even a successful fence says nothing about the decision outcome.
async function decideAdminGameReview(client,view,approved,note,confirmed,signal){
 const {userId,gameId,catalogSha,catalogEpoch,reviewRevision,intentVersion}=captureAdminReview(view);
 if(typeof approved!=='boolean'||!validNote(note)||confirmed!==true||!ready(signal))throw Error('Review unavailable');
 const base={p_game_id:gameId,p_expected_user_id:userId};
 try{
  const result=await recommendationRpc(client,'game9k_admin_decide_family_review',{...base,p_catalog_sha:catalogSha,p_catalog_epoch:catalogEpoch,p_previous_revision:reviewRevision,p_intent_version:intentVersion,p_approved:approved,p_note:note},signal);
  if(!uuid(result))throw Error('Invalid result');
  return {status:'confirmed',userId,gameId,revision:result};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,gameId,async reconcile(s){
   if(settled||busy||!ready(s))return {status:'unknown'};busy=true;
   try{const result=await recommendationRpc(client,'game9k_admin_fence_family_review',base,s);if(typeof result!=='boolean')throw Error('Invalid result');settled=true;return {status:'fenced',userId,gameId,exists:result};}
   catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={captureAdminReview,prepareAdminGameReview,decideAdminGameReview};
