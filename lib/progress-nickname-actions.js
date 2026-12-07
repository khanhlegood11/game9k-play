'use strict';
// Experimental user-scoped adapter; no account UI or production wiring.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid=x=>typeof x==='string'&&UUID.test(x);
const ready=s=>s&&typeof s.aborted==='boolean'&&!s.aborted&&typeof s.addEventListener==='function'&&typeof s.removeEventListener==='function';
const {normalizeProgressNickname}=require('./progress-nickname');
function nickname(value){const result=normalizeProgressNickname(value);if(result===null)throw Error('Nickname unavailable');return result;}
function captureNicknameEdit({userId,epoch,version}={}){
 if(!isUuid(userId)||!isUuid(epoch)||!isUuid(version))throw Error('Nickname unavailable');
 return Object.freeze({userId,epoch,version});
}
async function rpc(client,name,args,signal){
 if(!client||typeof client.rpc!=='function'||!ready(signal))throw Error('Nickname unavailable');
 let onAbort;
 try{
  // Stop waiting when the caller aborts, even if the transport ignores it.
  // This cannot stop or undo a request that has reached the database.
  const aborted=new Promise((_,reject)=>{onAbort=()=>reject(Error('Aborted'));signal.addEventListener('abort',onAbort,{once:true})});
  aborted.catch(()=>{}); // A synchronous client error may bypass Promise.race.
  if(signal.aborted)throw Error('Nickname unavailable');
  const request=client.rpc(name,args);if(!request||typeof request.abortSignal!=='function'||signal.aborted)throw Error('Nickname unavailable');
  const result=await Promise.race([request.abortSignal(signal),aborted]);
  if(signal.aborted||result?.error)throw Error('Nickname unavailable');
  return result?.data;
 }catch{throw Error('Nickname unavailable')}finally{if(onAbort)signal.removeEventListener('abort',onAbort)}
}
// The caller independently verifies the account, captures its own RLS-scoped
// epoch/revision before confirmation, and hides results on auth/consent changes.
// This function doesn't subscribe to auth or guarantee cancellation at server.
async function changeProgressNickname(client,view,value,confirmed,signal){
 const {userId,epoch,version}=captureNicknameEdit(view);const proposed=nickname(value);
 if(confirmed!==true||!ready(signal))throw Error('Nickname unavailable');
 const base={p_expected_user_id:userId,p_progress_epoch:epoch};
 try{
  const data=await rpc(client,'game9k_set_progress_nickname',{p_nickname:proposed,...base,p_nickname_revision:version},signal);
  if(data!==null)throw Error('Nickname unavailable');
  return {status:'confirmed',userId};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,async reconcile(s){
   if(settled||busy||!ready(s))return {status:'unknown'};
   busy=true;
   try{
    const rows=await rpc(client,'game9k_fence_progress_nickname',base,s);
    if(!Array.isArray(rows)||rows.length!==1||!isUuid(rows[0]?.nickname_revision)||typeof rows[0]?.nickname!=='string'||nickname(rows[0].nickname)!==rows[0].nickname)throw Error('Nickname unavailable');
    settled=true;
    // Fence invalidates all previously captured edits for this account/epoch.
    // This is an observation, not evidence which operation set the nickname.
    return {status:'observed',userId,nickname:rows[0].nickname,version:rows[0].nickname_revision};
   }catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={captureNicknameEdit,changeProgressNickname};
