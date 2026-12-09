'use strict';
// Experimental account-scoped adapter. No production or UI connection.
const {normalizeProgressNickname}=require('./progress-nickname');
const validNickname=value=>typeof value==='string'&&normalizeProgressNickname(value)===value;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const codePattern=/^[a-f0-9]{64}$/;
const isUuid=x=>typeof x==='string' && uuid.test(x);
const isCode=x=>typeof x==='string' && codePattern.test(x);
// Require a fully qualified timestamp with a real calendar date. Date.parse
// alone accepts ambiguous dates and can normalize impossible ones.
function validExpiry(value){
 if(typeof value!=='string')return false;
 const m=/^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.\d{1,6})?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
 if(!m||m[7]==='-00:00')return false;
 const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
 if(year===0||month<1||month>12)return false;
 const leap=year%4===0&&(year%100!==0||year%400===0);
 const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 return day>=1&&day<=days[month-1]&&Number.isFinite(Date.parse(value));
}
const {ready,invitationRpc:rpc}=require('./family-invitation-rpc');
// The caller independently verifies user and reads their own RLS profile.
// Capture all fields before displaying the preview and obtaining confirmation.
// The bearer code must not be logged or put in URLs.
async function previewInvitation(client,{userId,epoch,version,code},signal){
 if(!isUuid(userId)||!isUuid(epoch)||!isUuid(version)||!isCode(code)) throw new Error('Invitation unavailable');
 const data=await rpc(client,'game9k_preview_family_invite',{p_code:code,p_expected_user_id:userId,p_progress_epoch:epoch,p_invitation_version:version},signal);
 if(!Array.isArray(data)||data.length!==1) throw new Error('Invitation unavailable');
 const row=data[0];
 if(!row || !['parent','player'].includes(row.creator_role) || !validNickname(row.creator_nickname) || !isUuid(row.creator_nickname_version) || !validExpiry(row.expires_at)) throw new Error('Invitation unavailable');
 return Object.freeze({userId,epoch,version,code,role:row.creator_role,nickname:row.creator_nickname,nicknameVersion:row.creator_nickname_version,expiresAt:row.expires_at});
}
async function acceptInvitation(client,view,confirmed,signal){
 if(!view || !isUuid(view.userId)||!isUuid(view.epoch)||!isUuid(view.version)||!isUuid(view.nicknameVersion)||!isCode(view.code)||!['parent','player'].includes(view.role)||!validNickname(view.nickname)||confirmed!==true||!ready(signal)) throw new Error('Invitation unavailable');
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
