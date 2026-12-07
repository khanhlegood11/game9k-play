'use strict';
// Experimental account-scoped adapter. No production or UI connection.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const codePattern=/^[a-f0-9]{64}$/;
const isUuid=x=>typeof x==='string' && uuid.test(x);
const isCode=x=>typeof x==='string' && codePattern.test(x);
const ready=s=>s && typeof s.aborted==='boolean' && !s.aborted;
async function rpc(client,name,args,signal){
 if(!client || typeof client.rpc!=='function' || !ready(signal)) throw new Error('Invitation unavailable');
 try{
  const request=client.rpc(name,args);
  if(!request || typeof request.abortSignal!=='function') throw new Error('Unsupported client');
  const result=await request.abortSignal(signal);
  if(signal.aborted || result?.error) throw new Error('Unconfirmed response');
  return result?.data;
 }catch{throw new Error('Invitation unavailable')}
}
// The caller independently verifies user and reads their own RLS profile.
// Capture all fields before displaying the preview and obtaining confirmation.
// The bearer code must not be logged or put in URLs.
async function previewInvitation(client,{userId,epoch,version,code},signal){
 if(!isUuid(userId)||!isUuid(epoch)||!isUuid(version)||!isCode(code)) throw new Error('Invitation unavailable');
 const data=await rpc(client,'game9k_preview_family_invite',{p_code:code},signal);
 if(!Array.isArray(data)||data.length!==1) throw new Error('Invitation unavailable');
 const row=data[0];
 if(!row || !['parent','player'].includes(row.creator_role) || typeof row.creator_nickname!=='string' || !row.creator_nickname.trim() || Array.from(row.creator_nickname).length>40 || /[\x00-\x1f\x7f]/.test(row.creator_nickname) || !isUuid(row.creator_nickname_version) || typeof row.expires_at!=='string' || !Number.isFinite(Date.parse(row.expires_at))) throw new Error('Invitation unavailable');
 return Object.freeze({userId,epoch,version,code,role:row.creator_role,nickname:row.creator_nickname,nicknameVersion:row.creator_nickname_version,expiresAt:row.expires_at});
}
async function acceptInvitation(client,view,confirmed,signal){
 if(!view || !isUuid(view.userId)||!isUuid(view.epoch)||!isUuid(view.version)||!isUuid(view.nicknameVersion)||!isCode(view.code)||!['parent','player'].includes(view.role)||typeof view.nickname!=='string'||!view.nickname.trim()||Array.from(view.nickname).length>40||/[\x00-\x1f\x7f]/.test(view.nickname)||confirmed!==true||!ready(signal)) throw new Error('Invitation unavailable');
 const {userId,epoch,version,code,role,nickname,nicknameVersion}=view;
 const base={p_expected_user_id:userId,p_progress_epoch:epoch};
 try{
  const data=await rpc(client,'game9k_accept_family_invite',{p_code:code,p_expected_role:role,p_expected_nickname:nickname,p_confirm_sharing:true,...base,p_expected_nickname_version:nicknameVersion,p_recipient_invitation_version:version},signal);
  if(!isUuid(data)) throw new Error('Unconfirmed response');
  return {status:'accepted',userId,linkId:data};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,async reconcile(reconcileSignal){
   if(settled||busy||!ready(reconcileSignal)) return {status:'unknown'};
   busy=true;
   try{
    const data=await rpc(client,'game9k_fence_family_invites',base,reconcileSignal);
    if(!Number.isInteger(data)||data<0||data>5) throw new Error('Unconfirmed response');
    settled=true;
    // Does not prove acceptance or identify a counterpart. Refresh own links;
    // a further account/session check is required before showing any result.
    return {status:'fenced',userId};
   }catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={previewInvitation,acceptInvitation};
