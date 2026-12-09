const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {captureRemoval,removeRecommendation}=require('../lib/family-remove-actions');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',rec='44444444-4444-4444-8444-444444444444',version='55555555-5555-4555-8555-555555555555';
const view={userId:parent,epoch,recommendationId:rec,version},signal=()=>new AbortController().signal;
test('removal requires captured account, recommendation and explicit confirmation',async()=>{
 assert.ok(Object.isFrozen(captureRemoval(view)));assert.throws(()=>captureRemoval({...view,version:'bad'}));const calls=[];const client={rpc:(name,args)=>({abortSignal:async signal=>{calls.push({name,args,signal});return {data:null}}})};
 await assert.rejects(removeRecommendation(client,view,false,signal()));assert.equal(calls.length,0);assert.deepEqual(await removeRecommendation(client,view,true,signal()),{status:'confirmed',userId:parent,recommendationId:rec});
 assert.deepEqual(calls[0].args,{p_id:rec,p_expected_user_id:parent,p_progress_epoch:epoch,p_removal_version:version});
});
test('unknown results never silently retry; fencing is exclusive and validates results',async()=>{
 let finish,n=0;const wait=new Promise(r=>finish=r),calls=[];const client={rpc:(name,args)=>({abortSignal:async()=>{calls.push({name,args});return ++n===1?{error:'timeout'}:n===2?{data:null}:wait}})};
 const result=await removeRecommendation(client,view,true,signal());assert.equal(result.status,'unknown');assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});const pending=result.reconcile(signal());assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});finish({data:false});
 assert.deepEqual(await pending,{status:'observed',userId:parent,recommendationId:rec,available:false});assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});assert.deepEqual(calls.map(x=>x.name),['game9k_remove_recommendation','game9k_fence_remove_recommendation','game9k_fence_remove_recommendation']);
});
test('aborts and caller mutation do not change captured identity',async()=>{
 let resolve;const client={rpc:()=>({abortSignal:()=>new Promise(r=>resolve=r)})};const controller=new AbortController(),v={...view};const pending=removeRecommendation(client,v,true,controller.signal);v.userId=player;controller.abort();resolve({data:null});const result=await pending;assert.equal(result.status,'unknown');assert.equal(result.userId,parent);
 const c=new AbortController(),check=result.reconcile(c.signal);c.abort();resolve({data:true});assert.deepEqual(await check,{status:'unknown'});
});
test('isolated RLS fences stale removals, including other games, and observes lost responses',async()=>{
 const db=new PGlite(),as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[player,parent]);await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1'),('game2');set role authenticated");
  for(const id of [player,parent]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(player);const playerEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) v",[playerEpoch])).rows[0].v;
  await as(parent);const l=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) v",[code])).rows[0].v;
  for(const game of ['game1','game2'])await db.query("select public.game9k_recommend_game($1,$2,'gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[l,game]);
  const id=(await db.query("select id from public.game9k_family_recommendations where game_id='game1'")).rows[0].id,other=(await db.query("select id from public.game9k_family_recommendations where game_id='game2'")).rows[0].id;
  const profile=(await db.query('select progress_epoch,removal_version from public.game9k_progress_profiles')).rows[0];
  await as(player);assert.equal((await db.query('select * from public.game9k_progress_profiles where user_id=$1',[parent])).rows.length,0);assert.equal((await db.query('select public.game9k_fence_remove_recommendation($1,auth.uid(),$2) v',[id,playerEpoch])).rows[0].v,false);
  await as(parent);assert.equal((await db.query('select public.game9k_fence_remove_recommendation($1,auth.uid(),$2) v',[id,profile.progress_epoch])).rows[0].v,true);
  for(const rid of [id,other])await assert.rejects(db.query('select public.game9k_remove_recommendation($1,auth.uid(),$2,$3)',[rid,profile.progress_epoch,profile.removal_version]),/Recommendation unavailable/);
  const v=(await db.query('select removal_version from public.game9k_progress_profiles')).rows[0].removal_version;
  const client={rpc:(name,p)=>({abortSignal:async()=>{try{if(name==='game9k_remove_recommendation'){await db.query('select public.game9k_remove_recommendation($1,$2,$3,$4)',[p.p_id,p.p_expected_user_id,p.p_progress_epoch,p.p_removal_version]);return {error:'lost'}}return {data:(await db.query('select public.game9k_fence_remove_recommendation($1,$2,$3) v',[p.p_id,p.p_expected_user_id,p.p_progress_epoch])).rows[0].v}}catch(error){return {error}}}})};
  const r=await removeRecommendation(client,{userId:parent,epoch:profile.progress_epoch,recommendationId:id,version:v},true,signal());assert.equal(r.status,'unknown');assert.deepEqual(await r.reconcile(signal()),{status:'observed',userId:parent,recommendationId:id,available:false});
  assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,1);await assert.rejects(db.query('select public.game9k_fence_remove_recommendation($1,$2,$3)',[other,player,profile.progress_epoch]),/Invalid request/);
  await assert.rejects(db.query('select public.game9k_fence_remove_recommendation($1,auth.uid(),$2)',[other,playerEpoch]),/Recommendation unavailable/);
  await db.exec('set role anon');await assert.rejects(db.query('select public.game9k_fence_remove_recommendation($1,$2,$3)',[other,parent,profile.progress_epoch]),/permission denied/);
 }finally{await db.close()}
});
test('installed Supabase builder sends captured removal with mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js'),calls=[];const client=createClient('https://project.invalid','public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-jwt',global:{fetch:async(url,opts)=>{calls.push({url:String(url),body:JSON.parse(opts.body)});return new Response('null',{headers:{'Content-Type':'application/json'}})}}});
 assert.equal((await removeRecommendation(client,view,true,signal())).status,'confirmed');assert.equal(calls[0].url,'https://project.invalid/rest/v1/rpc/game9k_remove_recommendation');assert.equal(calls[0].body.p_removal_version,version);
});
