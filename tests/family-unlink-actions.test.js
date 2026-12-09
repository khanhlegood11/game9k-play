const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {prepareUnlink,unlinkFamily}=require('../lib/family-unlink-actions');
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',linkId='44444444-4444-4444-8444-444444444444',challenge='55555555-5555-4555-8555-555555555555';
const signal=()=>new AbortController().signal;
function mock(results,calls=[]){return {rpc:(name,args)=>({abortSignal:async signal=>{calls.push({name,args,signal});return results.shift()}})}}

test('unlink preparation captures a valid account, epoch and link before confirmation',async()=>{
 const calls=[],client=mock([{data:challenge,error:null}],calls);
 const view=await prepareUnlink(client,{userId:user,epoch,linkId},signal());assert.deepEqual(view,{userId:user,epoch,linkId,challenge});assert.ok(Object.isFrozen(view));
 assert.deepEqual(calls[0].args,{p_link_id:linkId,p_expected_user_id:user,p_progress_epoch:epoch});
 for(const data of [null,{},'not-a-uuid']) await assert.rejects(prepareUnlink(mock([{data,error:null}]),{userId:user,epoch,linkId},signal()),/Unlink unavailable/);
});
test('unlink requires explicit confirmation and never retries on ambiguous results',async()=>{
 const calls=[],view={userId:user,epoch,linkId,challenge},client=mock([{data:null,error:{message:'private'}},{data:null,error:{message:'offline'}},{data:true,error:null}],calls);
 await assert.rejects(unlinkFamily(client,view,false,signal()));assert.equal(calls.length,0);
 const result=await unlinkFamily(client,view,true,signal());assert.equal(result.status,'unknown');assert.equal(result.userId,user);assert.equal(result.linkId,linkId);
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 assert.deepEqual(await result.reconcile(signal()),{status:'observed',userId:user,linkId,linked:true});
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 assert.deepEqual(calls.map(x=>x.name),['game9k_unlink_family','game9k_fence_unlink_family','game9k_fence_unlink_family']);
 assert.deepEqual(calls[0].args,{p_link_id:linkId,p_expected_user_id:user,p_progress_epoch:epoch,p_challenge:challenge});
 assert.deepEqual(calls[1].args,{p_link_id:linkId,p_expected_user_id:user,p_progress_epoch:epoch});
});
test('successful unlink and concurrent or aborted reconciliation fail closed',async()=>{
 const view={userId:user,epoch,linkId,challenge};
 assert.deepEqual(await unlinkFamily(mock([{data:null,error:null}]),view,true,signal()),{status:'applied',userId:user,linkId});
 let resolve,count=0;const wait=new Promise(r=>{resolve=r});
 const client={rpc:name=>({abortSignal:async()=>{count++;return name==='game9k_unlink_family'?{data:null,error:{message:'timeout'}}:wait}})};
 const result=await unlinkFamily(client,view,true,signal());const aborted=new AbortController();aborted.abort();
 assert.deepEqual(await result.reconcile(aborted.signal),{status:'unknown'});assert.equal(count,1);
 const first=result.reconcile(signal());assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});assert.equal(count,2);
 resolve({data:false,error:null});assert.deepEqual(await first,{status:'observed',userId:user,linkId,linked:false});
});
test('lost unlink response after commit is reconciled with isolated draft SQL',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[user,other]);await db.exec('set role authenticated');
  for(const id of [user,other]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(user);const userEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const code=(await db.query("select public.game9k_create_family_invite('parent',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) code",[userEpoch])).rows[0].code;
  await as(other);await db.query("select public.game9k_accept_family_invite($1,'parent','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles))",[code]);
  await as(user);const realLink=(await db.query('select id from public.game9k_family_links')).rows[0].id;
  const client={rpc:(name,p)=>({abortSignal:async()=>{try{
   if(name==='game9k_prepare_unlink_family') return {data:(await db.query('select public.game9k_prepare_unlink_family($1,$2,$3) value',[p.p_link_id,p.p_expected_user_id,p.p_progress_epoch])).rows[0].value,error:null};
   if(name==='game9k_unlink_family'){await db.query('select public.game9k_unlink_family($1,$2,$3,$4)',[p.p_link_id,p.p_expected_user_id,p.p_progress_epoch,p.p_challenge]);return {data:null,error:{message:'response lost after commit'}}}
   if(name==='game9k_fence_unlink_family') return {data:(await db.query('select public.game9k_fence_unlink_family($1,$2,$3) value',[p.p_link_id,p.p_expected_user_id,p.p_progress_epoch])).rows[0].value,error:null};
   throw Error('unexpected RPC');
  }catch(error){return {data:null,error}}}})};
  const view=await prepareUnlink(client,{userId:user,epoch:userEpoch,linkId:realLink},signal());
  const result=await unlinkFamily(client,view,true,signal());assert.equal(result.status,'unknown');
  assert.deepEqual(await result.reconcile(signal()),{status:'observed',userId:user,linkId:realLink,linked:false});
 }finally{await db.close()}
});
test('Supabase RPC builder sends the prepared owner and link over mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js');const seen=[];
 const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-user-jwt',global:{fetch:async(url,opts)=>{seen.push({url:String(url),body:JSON.parse(opts.body)});return Response.json(challenge)}}});
 assert.equal((await prepareUnlink(client,{userId:user,epoch,linkId},signal())).challenge,challenge);
 assert.equal(seen[0].url,'https://project.invalid/rest/v1/rpc/game9k_prepare_unlink_family');assert.deepEqual(seen[0].body,{p_link_id:linkId,p_expected_user_id:user,p_progress_epoch:epoch});
});

test('late aborted responses stay unknown and snapshots cannot switch accounts',async()=>{
 let finish;const waiting=new Promise(r=>{finish=r});const controller=new AbortController();
 const client={rpc:()=>({abortSignal:()=>waiting})};const view={userId:user,epoch,linkId,challenge};
 const pending=unlinkFamily(client,view,true,controller.signal);view.userId=other;view.linkId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';controller.abort();finish({data:null,error:null});
 const result=await pending;assert.equal(result.status,'unknown');assert.equal(result.userId,user);assert.equal(result.linkId,linkId);
});
