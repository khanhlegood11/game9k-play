'use strict';
// Experimental user-scoped adapter. No live UI or production connection.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const codePattern=/^[a-f0-9]{64}$/;
const isUuid=x=>typeof x==='string' && uuid.test(x);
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
// Caller obtains this state from the verified user's own RLS-protected profile,
// captures it before confirmation, and cancels on session or consent changes.
function captureInvitationState({userId,epoch,version}){
 if(!isUuid(userId)||!isUuid(epoch)||!isUuid(version)) throw new Error('Invitation unavailable');
 return Object.freeze({userId,epoch,version});
}
async function changeInvitations(client,view,action,confirmed,signal,role){
 if(!view || !isUuid(view.userId)||!isUuid(view.epoch)||!isUuid(view.version)|| !['create','cancel'].includes(action) || confirmed!==true || !ready(signal) || (action==='create' && !['parent','player'].includes(role))) throw new Error('Invitation unavailable');
 const {userId,epoch,version}=view;
 const base={p_expected_user_id:userId,p_progress_epoch:epoch};
 const args=action==='create'?{p_role:role,p_confirm_sharing:true,...base,p_invitation_version:version}:{...base,p_invitation_version:version};
 try{
  const data=await rpc(client,action==='create'?'game9k_create_family_invite':'game9k_cancel_family_invites',args,signal);
  if(action==='create' ? typeof data!=='string' || !codePattern.test(data) : data!==null) throw new Error('Unconfirmed response');
  // Code is a bearer secret. Caller must not log, persist, or expose it in URLs.
  return action==='create'?{status:'created',userId,code:data}:{status:'cancelled',userId};
 }catch{
  let busy=false,settled=false;
  return {status:'unknown',userId,async reconcile(reconcileSignal){
   if(settled || busy || !ready(reconcileSignal)) return {status:'unknown'};
   busy=true;
   try{
    const data=await rpc(client,'game9k_fence_family_invites',base,reconcileSignal);
    if(!Number.isInteger(data)||data<0||data>5) throw new Error('Unconfirmed response');
    settled=true;return {status:'observed',userId,pendingCount:data};
   }catch{return {status:'unknown'}}finally{busy=false}
  }};
 }
}
module.exports={captureInvitationState,changeInvitations};
