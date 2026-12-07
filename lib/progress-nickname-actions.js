'use strict';
// Experimental user-scoped adapter; no account UI or production wiring.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid=x=>typeof x==='string'&&UUID.test(x);
const ready=s=>s&&typeof s.aborted==='boolean'&&!s.aborted;
// PostgreSQL btrim(text) removes ASCII spaces, not every Unicode whitespace.
function nickname(value){
 if(typeof value!=='string')throw Error('Nickname unavailable');
 const trimmed=value.replace(/^ +| +$/g,'');
 if(!trimmed.trim()||Array.from(trimmed).length>40||/[\x00-\x1f\x7f-\x9f]/.test(trimmed)||/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(trimmed))throw Error('Nickname unavailable');
 return trimmed;
}
function captureNicknameEdit({userId,epoch,version}={}){
 if(!isUuid(userId)||!isUuid(epoch)||!isUuid(version))throw Error('Nickname unavailable');
 return Object.freeze({userId,epoch,version});
}
async function rpc(client,name,args,signal){
 if(!client||typeof client.rpc!=='function'||!ready(signal))throw Error('Nickname unavailable');
 try{
  const request=client.rpc(name,args);if(!request||typeof request.abortSignal!=='function')throw Error('Nickname unavailable');
  const result=await request.abortSignal(signal);
  if(signal.aborted||result?.error)throw Error('Nickname unavailable');
  return result?.data;
 }catch{throw Error('Nickname unavailable')}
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
