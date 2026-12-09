const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {captureSharingState,changeActivitySharing}=require('../lib/family-activity-sharing-actions');
const player='11111111-1111-4111-8111-111111111111',parent='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',link='44444444-4444-4444-8444-444444444444',version='55555555-5555-4555-8555-555555555555';
const signal=()=>new AbortController().signal;
function mock(results,calls=[]){return {rpc:(name,args)=>({abortSignal:async signal=>{calls.push({name,args,signal});return results.shift()}})}}

test('sharing changes capture account and link state and require confirmation',async()=>{
 const state=captureSharingState({userId:player,epoch,linkId:link,version,enabled:true});assert.ok(Object.isFrozen(state));
 assert.throws(()=>captureSharingState({userId:player,epoch,linkId:link,version:'invalid',enabled:true}));
 const calls=[],client=mock([{data:null,error:null}],calls);
 await assert.rejects(changeActivitySharing(client,state,false,false,signal()));assert.equal(calls.length,0);
 assert.deepEqual(await changeActivitySharing(client,state,false,true,signal()),{status:'applied',userId:player,linkId:link,enabled:false});
 assert.equal(calls[0].name,'game9k_set_family_activity_sharing');assert.deepEqual(calls[0].args,{p_link_id:link,p_expected_user_id:player,p_progress_epoch:epoch,p_sharing_version:version,p_enabled:false});
});
test('uncertain result does not claim pause or retry; fence must succeed',async()=>{
 const calls=[],client=mock([{data:null,error:{message:'private'}},{data:null,error:{message:'offline'}},{data:false,error:null}],calls);
 const result=await changeActivitySharing(client,{userId:player,epoch,linkId:link,version,enabled:true},false,true,signal());
 assert.equal(result.status,'unknown');assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 assert.deepEqual(await result.reconcile(signal()),{status:'observed',userId:player,linkId:link,enabled:false});assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 assert.deepEqual(calls.map(x=>x.name),['game9k_set_family_activity_sharing','game9k_fence_family_activity_sharing','game9k_fence_family_activity_sharing']);
});
test('aborts and overlapping reconciliations fail closed and keep captured account',async()=>{
 let done;const wait=new Promise(r=>{done=r});const controller=new AbortController();const view={userId:player,epoch,linkId:link,version,enabled:true};
 const pending=changeActivitySharing({rpc:()=>({abortSignal:()=>wait})},view,false,true,controller.signal);view.userId=parent;controller.abort();done({data:null,error:null});
 const result=await pending;assert.equal(result.status,'unknown');assert.equal(result.userId,player);
 let finish,count=0;const next=new Promise(r=>{finish=r});const client={rpc:name=>({abortSignal:async()=>{count++;return name==='game9k_set_family_activity_sharing'?{data:null,error:{message:'timeout'}}:next}})};
 const uncertain=await changeActivitySharing(client,{userId:player,epoch,linkId:link,version,enabled:true},false,true,signal());const first=uncertain.reconcile(signal());assert.deepEqual(await uncertain.reconcile(signal()),{status:'unknown'});await new Promise(r=>setImmediate(r));assert.equal(count,2);
 finish({data:true,error:null});assert.deepEqual(await first,{status:'observed',userId:player,linkId:link,enabled:true});
});
test('lost pause response is fenced against isolated SQL and hides parent activity',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[player,parent]);await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1');set role authenticated");
  for(const id of [player,parent]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(player);const playerEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await db.query("select public.game9k_record_play_start('game1',$1,auth.uid())",[playerEpoch]);
  const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) code",[playerEpoch])).rows[0].code;
  await as(parent);await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[code]);
  await as(player);const row=(await db.query('select id,activity_sharing_enabled,activity_sharing_version from public.game9k_family_links')).rows[0];
  const client={rpc:(name,p)=>({abortSignal:async()=>{try{
   if(name==='game9k_set_family_activity_sharing'){await db.query('select public.game9k_set_family_activity_sharing($1,$2,$3,$4,$5)',[p.p_link_id,p.p_expected_user_id,p.p_progress_epoch,p.p_sharing_version,p.p_enabled]);return {data:null,error:{message:'lost'}}}
   if(name==='game9k_fence_family_activity_sharing')return {data:(await db.query('select public.game9k_fence_family_activity_sharing($1,$2,$3) value',[p.p_link_id,p.p_expected_user_id,p.p_progress_epoch])).rows[0].value,error:null};
   throw Error('unexpected RPC');
  }catch(error){return {data:null,error}}}})};
  const state=captureSharingState({userId:player,epoch:playerEpoch,linkId:row.id,version:row.activity_sharing_version,enabled:row.activity_sharing_enabled});
  const result=await changeActivitySharing(client,state,false,true,signal());assert.equal(result.status,'unknown');assert.deepEqual(await result.reconcile(signal()),{status:'observed',userId:player,linkId:row.id,enabled:false});
  await as(parent);assert.equal((await db.query('select * from public.game9k_play_starts')).rows.length,0);await assert.rejects(db.query('select public.game9k_family_score($1)',[row.id]));
 }finally{await db.close()}
});
test('Supabase RPC builder sends captured state over mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js');const seen=[];
 const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-user-jwt',global:{fetch:async(url,opts)=>{seen.push({url:String(url),body:JSON.parse(opts.body)});return new Response('null',{headers:{'Content-Type':'application/json'}})}}});
 assert.equal((await changeActivitySharing(client,{userId:player,epoch,linkId:link,version,enabled:true},false,true,signal())).status,'applied');
 assert.equal(seen[0].url,'https://project.invalid/rest/v1/rpc/game9k_set_family_activity_sharing');assert.deepEqual(seen[0].body,{p_link_id:link,p_expected_user_id:player,p_progress_epoch:epoch,p_sharing_version:version,p_enabled:false});
});

test('aborting non-cooperative sharing and fence calls settles locally as unknown',async()=>{
 let start,late,started=new Promise(r=>start=r),calls=[];
 const client={rpc:(name,args)=>({abortSignal:signal=>{calls.push({name,args,signal});if(name==='game9k_set_family_activity_sharing'){start();return new Promise((_,reject)=>late=reject)}return Promise.resolve({data:false})}})};
 const view={userId:player,epoch,linkId:link,version,enabled:true},ctrl=new AbortController();
 const pending=changeActivitySharing(client,view,false,true,ctrl.signal);await started;ctrl.abort();const uncertain=await pending;assert.equal(uncertain.status,'unknown');assert.equal(calls.length,1);assert.equal(calls[0].signal.aborted,true);
 late(Error('late fictional failure'));await new Promise(r=>setImmediate(r));assert.equal(calls.length,1);
 assert.deepEqual(await uncertain.reconcile(signal()),{status:'observed',userId:player,linkId:link,enabled:false});assert.deepEqual(calls.map(x=>x.name),['game9k_set_family_activity_sharing','game9k_fence_family_activity_sharing']);
 let fenceStarted,finishFence;const fenceBegan=new Promise(r=>fenceStarted=r);let fenceCalls=0;
 const next={rpc:name=>({abortSignal:()=>{if(name==='game9k_set_family_activity_sharing')return Promise.resolve({error:{message:'lost'}});fenceCalls++;if(fenceCalls===1){fenceStarted();return new Promise(r=>finishFence=r)}return Promise.resolve({data:true})}})};
 const unknown=await changeActivitySharing(next,view,false,true,signal()),fenceCtrl=new AbortController();const fence=unknown.reconcile(fenceCtrl.signal);await fenceBegan;fenceCtrl.abort();assert.deepEqual(await fence,{status:'unknown'});finishFence({data:false});await new Promise(r=>setImmediate(r));
 assert.deepEqual(await unknown.reconcile(signal()),{status:'observed',userId:player,linkId:link,enabled:true});assert.equal(fenceCalls,2);
});
test('invalid cancellation signal is rejected without any RPC',async()=>{
 let calls=0;const client={rpc:()=>{calls++;throw Error('should not dispatch')}};
 await assert.rejects(changeActivitySharing(client,{userId:player,epoch,linkId:link,version,enabled:true},false,true,{aborted:false}),/Sharing unavailable/);assert.equal(calls,0);
});
