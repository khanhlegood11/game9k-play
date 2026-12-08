'use strict';
// Fictional in-memory state ONLY. No network, storage, auth or game URLs.
const {createGuardedCuratedSuggestionView}=require('./family-curated-suggestion-view');
const {recoverSuggestion}=require('./family-suggestion-recovery');
const userId='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',linkId='33333333-3333-4333-8333-333333333333',curationEpoch='55555555-5555-4555-8555-555555555555',reviewRevision='66666666-6666-4666-8666-666666666666',gameId='fictional-game';
function createGuardedDemo(locks){
 if(!locks||typeof locks.request!=='function')throw Error('Demo unavailable');
 const demoLocks={request:(name,options,callback)=>locks.request(`game9k-demo:${name}`,options,callback)};
 let seq=0,version='44444444-4444-4444-8444-444444444444',stored=null,sent=false,lose=false,calls=0,closed=false,activeView=null;
 const journal={async reserve(c){if(stored)throw Error('Pending');stored=Object.freeze({userId:c.userId,epoch:c.epoch,linkId:c.linkId,version:c.version,operationId:'77777777-7777-4777-8777-777777777777'});return stored},async read(u,l){return stored&&u===userId&&l===linkId?stored:null},async release(record){if(record!==stored)return false;stored=null;return true}};
 const client={rpc(name,args){return {abortSignal:async signal=>{
  calls++;if(closed||signal.aborted)return {error:{message:'unavailable'}};
  if(name==='game9k_recommend_game'){
   if(args.p_expected_user_id!==userId||args.p_link_id!==linkId||args.p_progress_epoch!==epoch||args.p_suggestion_version!==version||args.p_curation_epoch!==curationEpoch||args.p_review_revision!==reviewRevision||args.p_game_id!==gameId)return {error:{message:'stale'}};
   sent=true;if(lose)return {error:{message:'simulated lost response'}};return {data:null};
  }
  if(name==='game9k_fence_family_suggestion_version'){
   if(args.p_expected_user_id!==userId||args.p_link_id!==linkId||args.p_progress_epoch!==epoch)return {error:{message:'unavailable'}};
   if(args.p_suggestion_version===version){seq++;version=`44444444-4444-4444-8444-${String(seq).padStart(12,'0')}`}
   return {data:true};
  }
  return {error:{message:'unavailable'}};
 }}}};
 const subscribe=()=>()=>{};
 function makeView(title){
  if(closed||typeof title!=='string'||!title.trim())throw Error('Demo unavailable');
  activeView?.dispose();
  const captured=version,shown=Object.freeze({status:'ready',items:Object.freeze([Object.freeze({gameId,title,curationEpoch,reviewRevision})])});
  const view=createGuardedCuratedSuggestionView({locks:demoLocks,journal,client,page:{getSnapshot:()=>shown,subscribe},getContext:()=>closed?null:{enabled:true,userId,epoch,revision:0},subscribe,getLink:()=>closed?null:{id:linkId,parentId:userId,version:captured},subscribeLink:subscribe});activeView=view;return view;
 }
 return {gameId,makeView,setLose(value){lose=value===true},getState(){return {sent,pending:stored!==null,calls}},async recover(signal){if(closed)return {status:'unavailable'};const snapshot=version;return recoverSuggestion({locks:demoLocks,journal,client,getVerified:()=>closed?null:{verified:true,userId,epoch,linkId,version:snapshot},signal})},dispose(){if(closed)return;closed=true;activeView?.dispose();activeView=null}};
}
module.exports={createGuardedDemo};
