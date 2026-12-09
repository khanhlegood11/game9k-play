'use strict';
// Entirely fictional and in memory; never talks to Supabase or stores a code.
const {createFamilyInvitationPreviewBrowserView}=require('./family-invitation-preview-browser-view');
const USER='11111111-1111-4111-8111-111111111111',OTHER='22222222-2222-4222-8222-222222222222',EPOCH='33333333-3333-4333-8333-333333333333',VERSION='44444444-4444-4444-8444-444444444444',NICK='55555555-5555-4555-8555-555555555555',CODE='a'.repeat(64);
function createInvitationDemo({window,document,navigator}){
 let user=USER,creatorRole='parent',revision=0,held=null,disposed=false;const listeners=new Set();
 const context={getContext:()=>disposed?null:{enabled:true,userId:user,epoch:EPOCH,revision},subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}};
 const client={from:()=>({select:()=>({eq:()=>({maybeSingle:()=>({abortSignal:async()=>({data:{user_id:user,progress_epoch:EPOCH,invitation_version:VERSION}})})})})}),rpc:(name)=>({abortSignal:()=>{const data=name==='game9k_preview_family_invite'?{data:[{creator_role:creatorRole,creator_nickname:'Sample',creator_nickname_version:NICK,expires_at:'2030-01-01T00:00:00Z'}]}:name==='game9k_accept_family_invite'?{data:'66666666-6666-4666-8666-666666666666'}:name==='game9k_fence_family_invites'?{data:0}:{data:null,error:{message:'Unsupported'}};if(!delay)return Promise.resolve(data);return new Promise(resolve=>{held=()=>resolve(data)})}})};
 let delay=false;
 const view=createFamilyInvitationPreviewBrowserView({window,document,navigator,client,context});
 return {
  preview:()=>view.preview(CODE),dismiss:()=>view.invalidate(),confirm:confirmed=>view.confirm(confirmed),hasUnknown:()=>view.hasUnknown(),reconcile:confirmed=>view.reconcile(confirmed),getSnapshot:()=>view.getSnapshot(),subscribe:fn=>view.subscribe(fn),
  setDelay:value=>{delay=value===true},release:()=>{const fn=held;held=null;fn?.()},
  setCreatorRole:role=>{if(disposed||!['parent','player'].includes(role)||role===creatorRole)return;creatorRole=role;revision++;for(const fn of [...listeners])fn()},
  switchAccount:()=>{user=user===USER?OTHER:USER;revision++;for(const fn of [...listeners])fn()},
  dispose:()=>{if(disposed)return;disposed=true;view.dispose();const fn=held;held=null;fn?.();listeners.clear()}
 };
}
module.exports={createInvitationDemo};
