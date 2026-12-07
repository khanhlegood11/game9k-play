'use strict';
// Experimental player-scoped adapter; no UI or production connection.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GAME=/^[a-zA-Z0-9_-]{1,80}$/;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const ready=s=>s&&typeof s.aborted==='boolean'&&!s.aborted;
function captureSuppressedGame({userId,epoch,gameId,version}={}){
 if(!uuid(userId)||!uuid(epoch)||!uuid(version)||typeof gameId!=='string'||!GAME.test(gameId))throw Error('Restore unavailable');
 return Object.freeze({userId,epoch,gameId,version});
}
async function rpc(client,name,args,signal){
 if(!client||typeof client.rpc!=='function'||!ready(signal))throw Error('Restore unavailable');
 const request=client.rpc(name,args);if(!request||typeof request.abortSignal!=='function')throw Error('Restore unavailable');
 const result=await request.abortSignal(signal);if(signal.aborted||result?.error)throw Error('Restore unavailable');return result?.data;
}
// Capture the player's own RLS-protected suppression and verified account before
// confirmation. Cancel on auth/consent changes; never automatically retry.
async function restoreSuppressedGame(client,view,confirmed,signal){
 const {userId,epoch,gameId,version}=captureSuppressedGame(view);
 if(confirmed!==true||!ready(signal))throw Error('Restore unavailable');
 const base={p_game_id:gameId,p_expected_user_id:userId,p_progress_epoch:epoch};
 try{
  const result=await rpc(client,'game9k_restore_suppressed_game',{...base,p_suppression_version:version},signal);
  if(result!==null)throw Error('Restore unavailable');
  return {status:'confirmed',userId,gameId};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,gameId,async reconcile(s){
   if(settled||busy||!ready(s))return {status:'unknown'};
   busy=true;
   try{
    const result=await rpc(client,'game9k_fence_suppressed_game',base,s);
    if(typeof result!=='boolean')throw Error('Restore unavailable');
    settled=true;return {status:'observed',userId,gameId,suppressed:result};
   }catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={captureSuppressedGame,restoreSuppressedGame};
