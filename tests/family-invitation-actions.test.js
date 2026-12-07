const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {captureInvitationState,changeInvitations}=require('../lib/family-invitation-actions');
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',version='44444444-4444-4444-8444-444444444444',code='a'.repeat(64);
const signal=()=>new AbortController().signal;
function mock(results,calls=[]){return {rpc:(name,args)=>({abortSignal:async signal=>{calls.push({name,args,signal});return results.shift()}})}}

test('invitation actions require a captured account and explicit confirmation',async()=>{
 const view=captureInvitationState({userId:user,epoch,version});assert.ok(Object.isFrozen(view));
 assert.throws(()=>captureInvitationState({userId:user,epoch,version:'bad'}));
 const calls=[],client=mock([{data:code,error:null},{data:null,error:null}],calls);
 await assert.rejects(changeInvitations(client,view,'create',false,signal(),'parent'));assert.equal(calls.length,0);
 assert.deepEqual(await changeInvitations(client,view,'create',true,signal(),'parent'),{status:'created',userId:user,code});
 assert.deepEqual(calls[0].args,{p_role:'parent',p_confirm_sharing:true,p_expected_user_id:user,p_progress_epoch:epoch,p_invitation_version:version});
 assert.deepEqual(await changeInvitations(client,view,'cancel',true,signal()),{status:'cancelled',userId:user});
 assert.deepEqual(calls[1].args,{p_expected_user_id:user,p_progress_epoch:epoch,p_invitation_version:version});
});
test('unknown result never retries, leaks no code, and accepts only bounded observed counts',async()=>{
 const calls=[],client=mock([{data:null,error:{message:'secret'}},{data:6,error:null},{data:1,error:null}],calls);
 const result=await changeInvitations(client,{userId:user,epoch,version},'create',true,signal(),'player');
 assert.equal(result.status,'unknown');assert.equal(result.userId,user);assert.equal('code' in result,false);
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 assert.deepEqual(await result.reconcile(signal()),{status:'observed',userId:user,pendingCount:1});
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 assert.deepEqual(calls.map(x=>x.name),['game9k_create_family_invite','game9k_fence_family_invites','game9k_fence_family_invites']);
});
test('an aborted late response and parallel fence requests remain conservative',async()=>{
 let finish,count=0;const wait=new Promise(r=>{finish=r});const controller=new AbortController();
 const client={rpc:()=>({abortSignal:()=>{count++;return wait}})};const view={userId:user,epoch,version};
 const pending=changeInvitations(client,view,'cancel',true,controller.signal);view.userId=other;controller.abort();finish({data:null,error:null});
 const result=await pending;assert.equal(result.status,'unknown');assert.equal(result.userId,user);
 let resolve;const waiting=new Promise(r=>{resolve=r});const client2={rpc:name=>({abortSignal:()=>{count++;return name==='game9k_cancel_family_invites'?Promise.resolve({data:null,error:{message:'timeout'}}):waiting}})};
 const result2=await changeInvitations(client2,{userId:user,epoch,version},'cancel',true,signal());const first=result2.reconcile(signal());assert.deepEqual(await result2.reconcile(signal()),{status:'unknown'});
 resolve({data:0,error:null});assert.deepEqual(await first,{status:'observed',userId:user,pendingCount:0});
});
test('lost create and cancel responses are fenced against isolated SQL without recovering the code',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1)',[user]);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const state=async()=>{const row=(await db.query('select progress_epoch,invitation_version from public.game9k_progress_profiles')).rows[0];return captureInvitationState({userId:user,epoch:row.progress_epoch,version:row.invitation_version})};
  const client={rpc:(name,p)=>({abortSignal:async()=>{try{
   if(name==='game9k_create_family_invite'){await db.query('select public.game9k_create_family_invite($1,$2,$3,$4,$5)',[p.p_role,p.p_confirm_sharing,p.p_expected_user_id,p.p_progress_epoch,p.p_invitation_version]);return {data:null,error:{message:'response lost'}}}
   if(name==='game9k_cancel_family_invites'){await db.query('select public.game9k_cancel_family_invites($1,$2,$3)',[p.p_expected_user_id,p.p_progress_epoch,p.p_invitation_version]);return {data:null,error:{message:'response lost'}}}
   if(name==='game9k_fence_family_invites')return {data:(await db.query('select public.game9k_fence_family_invites($1,$2) value',[p.p_expected_user_id,p.p_progress_epoch])).rows[0].value,error:null};
   throw Error('unexpected RPC');
  }catch(error){return {data:null,error}}}})};
  const create=await changeInvitations(client,await state(),'create',true,signal(),'parent');assert.equal(create.status,'unknown');assert.equal('code' in create,false);
  assert.deepEqual(await create.reconcile(signal()),{status:'observed',userId:user,pendingCount:1});
  const cancel=await changeInvitations(client,await state(),'cancel',true,signal());assert.equal(cancel.status,'unknown');
  assert.deepEqual(await cancel.reconcile(signal()),{status:'observed',userId:user,pendingCount:0});
 }finally{await db.close()}
});
test('Supabase RPC builder sends the captured version with mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js');const seen=[];
 const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-user-jwt',global:{fetch:async(url,opts)=>{seen.push({url:String(url),body:JSON.parse(opts.body)});return Response.json(code)}}});
 assert.equal((await changeInvitations(client,{userId:user,epoch,version},'create',true,signal(),'parent')).code,code);
 assert.equal(seen[0].url,'https://project.invalid/rest/v1/rpc/game9k_create_family_invite');assert.deepEqual(seen[0].body,{p_role:'parent',p_confirm_sharing:true,p_expected_user_id:user,p_progress_epoch:epoch,p_invitation_version:version});
});
