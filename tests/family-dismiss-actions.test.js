const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {captureDismissal,dismissRecommendation}=require('../lib/family-dismiss-actions');
const player='11111111-1111-4111-8111-111111111111',parent='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',rec='44444444-4444-4444-8444-444444444444',version='55555555-5555-4555-8555-555555555555';
const view={userId:player,epoch,recommendationId:rec,version},signal=()=>new AbortController().signal;
test('requires an explicit player action and sends captured arguments',async()=>{
 assert.ok(Object.isFrozen(captureDismissal(view)));assert.throws(()=>captureDismissal({...view,version:'bad'}));let calls=[];
 const client={rpc:(name,args)=>({abortSignal:async s=>{calls.push({name,args,signal:s});return {data:null}}})};
 await assert.rejects(dismissRecommendation(client,view,false,signal()));assert.equal(calls.length,0);
 assert.deepEqual(await dismissRecommendation(client,view,true,signal()),{status:'confirmed',userId:player,recommendationId:rec});
 assert.deepEqual(calls[0].args,{p_id:rec,p_expected_user_id:player,p_progress_epoch:epoch,p_dismiss_version:version});
});
test('unknown outcome requires a successful fence, never a blind retry',async()=>{
 let finish,n=0;const wait=new Promise(r=>finish=r),calls=[];const client={rpc:(name,args)=>({abortSignal:async()=>{calls.push({name,args});return ++n===1?{error:'timeout'}:n===2?{data:null}:wait}})};
 const result=await dismissRecommendation(client,view,true,signal());assert.equal(result.status,'unknown');assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 const pending=result.reconcile(signal());assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});finish({data:false});assert.deepEqual(await pending,{status:'observed',userId:player,recommendationId:rec,available:false});
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});assert.deepEqual(calls.map(x=>x.name),['game9k_dismiss_recommendation','game9k_fence_dismiss_recommendation','game9k_fence_dismiss_recommendation']);
});
test('abort and mutable caller input cannot alter the captured account',async()=>{
 let resolve;const client={rpc:()=>({abortSignal:()=>new Promise(r=>resolve=r)})};const controller=new AbortController(),v={...view};const pending=dismissRecommendation(client,v,true,controller.signal);v.userId=parent;controller.abort();resolve({data:null});
 const result=await pending;assert.equal(result.status,'unknown');assert.equal(result.userId,player);const c=new AbortController();const check=result.reconcile(c.signal);c.abort();resolve({data:true});assert.deepEqual(await check,{status:'unknown'});
});
test('isolated SQL fences old player intents and resolves a lost committed response without revealing cause',async()=>{
 const db=new PGlite(),as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[player,parent]);await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1'),('game2');set role authenticated");
  for(const id of [player,parent]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(player);const profile=(await db.query('select progress_epoch,dismiss_version from public.game9k_progress_profiles')).rows[0];
  const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) v",[profile.progress_epoch])).rows[0].v;
  await as(parent);const l=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) v",[code])).rows[0].v;
  await db.query("select public.game9k_recommend_game($1,'game1','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[l]);
  await db.query("select public.game9k_recommend_game($1,'game2','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[l]);
  const id=(await db.query("select id from public.game9k_family_recommendations where game_id='game1'")).rows[0].id;const otherRec=(await db.query("select id from public.game9k_family_recommendations where game_id='game2'")).rows[0].id;assert.equal((await db.query('select * from public.game9k_progress_profiles where user_id=$1',[player])).rows.length,0);
  const pe=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  assert.equal((await db.query('select public.game9k_fence_dismiss_recommendation($1,auth.uid(),$2) v',[id,pe])).rows[0].v,false);
  await as(player);assert.equal((await db.query('select public.game9k_fence_dismiss_recommendation($1,auth.uid(),$2) v',[id,profile.progress_epoch])).rows[0].v,true);
  await assert.rejects(db.query('select public.game9k_dismiss_recommendation($1,auth.uid(),$2,$3)',[id,profile.progress_epoch,profile.dismiss_version]),/Recommendation unavailable/);
  await assert.rejects(db.query('select public.game9k_dismiss_recommendation($1,auth.uid(),$2,$3)',[otherRec,profile.progress_epoch,profile.dismiss_version]),/Recommendation unavailable/);
  const v=(await db.query('select dismiss_version from public.game9k_progress_profiles')).rows[0].dismiss_version;
  const client={rpc:(name,p)=>({abortSignal:async()=>{try{if(name==='game9k_dismiss_recommendation'){await db.query('select public.game9k_dismiss_recommendation($1,$2,$3,$4)',[p.p_id,p.p_expected_user_id,p.p_progress_epoch,p.p_dismiss_version]);return {error:'lost'}}return {data:(await db.query('select public.game9k_fence_dismiss_recommendation($1,$2,$3) v',[p.p_id,p.p_expected_user_id,p.p_progress_epoch])).rows[0].v}}catch(error){return {error}}}})};
  const r=await dismissRecommendation(client,{userId:player,epoch:profile.progress_epoch,recommendationId:id,version:v},true,signal());assert.equal(r.status,'unknown');assert.deepEqual(await r.reconcile(signal()),{status:'observed',userId:player,recommendationId:id,available:false});
  assert.equal((await db.query('select * from public.game9k_family_suppressed_games')).rows.length,1);
  await assert.rejects(db.query('select public.game9k_fence_dismiss_recommendation($1,$2,$3)',[id,parent,profile.progress_epoch]),/Invalid request/);
  await assert.rejects(db.query('select public.game9k_fence_dismiss_recommendation($1,auth.uid(),$2)',[id,pe]),/Recommendation unavailable/);
  await db.exec('set role anon');await assert.rejects(db.query('select public.game9k_fence_dismiss_recommendation($1,$2,$3)',[id,player,profile.progress_epoch]),/permission denied/);
 }finally{await db.close()}
});
test('installed Supabase builder sends captured dismissal over mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js'),calls=[];const client=createClient('https://project.invalid','public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-jwt',global:{fetch:async(url,opts)=>{calls.push({url:String(url),body:JSON.parse(opts.body)});return new Response('null',{headers:{'Content-Type':'application/json'}})}}});
 assert.equal((await dismissRecommendation(client,view,true,signal())).status,'confirmed');assert.equal(calls[0].url,'https://project.invalid/rest/v1/rpc/game9k_dismiss_recommendation');assert.equal(calls[0].body.p_dismiss_version,version);
});
