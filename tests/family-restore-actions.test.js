const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {captureSuppressedGame,restoreSuppressedGame}=require('../lib/family-restore-actions');
const player='11111111-1111-4111-8111-111111111111',parent='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',version='44444444-4444-4444-8444-444444444444';
const view={userId:player,epoch,gameId:'game1',version},signal=()=>new AbortController().signal;
function mock(results,calls){return {rpc:(name,args)=>({abortSignal:async s=>{calls.push({name,args,signal:s});return results.shift()}})}}
test('restore requires explicit confirmation and captured player/game state',async()=>{
 assert.ok(Object.isFrozen(captureSuppressedGame(view)));assert.throws(()=>captureSuppressedGame({...view,gameId:'bad game'}));assert.throws(()=>captureSuppressedGame({...view,version:'bad'}));
 const calls=[],client=mock([{data:null,error:null}],calls);await assert.rejects(restoreSuppressedGame(client,view,false,signal()));assert.equal(calls.length,0);
 assert.deepEqual(await restoreSuppressedGame(client,view,true,signal()),{status:'confirmed',userId:player,gameId:'game1'});
 assert.deepEqual(calls[0].args,{p_game_id:'game1',p_expected_user_id:player,p_progress_epoch:epoch,p_suppression_version:version});
});
test('uncertain restore never retries, and overlapping or invalid fences stay unknown',async()=>{
 let finish;const wait=new Promise(r=>finish=r),calls=[];let n=0;const client={rpc:(name,args)=>({abortSignal:async()=>{calls.push({name,args});return ++n===1?{error:'timeout'}:n===2?{data:null}:wait}})};
 const result=await restoreSuppressedGame(client,view,true,signal());assert.equal(result.status,'unknown');assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 const pending=result.reconcile(signal());assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});finish({data:false});assert.deepEqual(await pending,{status:'observed',userId:player,gameId:'game1',suppressed:false});
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});assert.deepEqual(calls.map(c=>c.name),['game9k_restore_suppressed_game','game9k_fence_suppressed_game','game9k_fence_suppressed_game']);
});
test('aborted request and aborted fence remain unknown',async()=>{
 let resolve;const client={rpc:()=>({abortSignal:()=>new Promise(r=>resolve=r)})};const controller=new AbortController(),captured={...view};const pending=restoreSuppressedGame(client,captured,true,controller.signal);captured.userId=parent;controller.abort();resolve({data:null});
 const result=await pending;assert.equal(result.userId,player);assert.equal(result.status,'unknown');const c=new AbortController();const reconcile=result.reconcile(c.signal);c.abort();resolve({data:true});assert.deepEqual(await reconcile,{status:'unknown'});
});
test('isolated SQL fences stale restore and reports a lost committed restore without leaking to others',async()=>{
 const db=new PGlite(),as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[player,parent]);await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1');set role authenticated");
  for(const id of [player,parent]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(player);const e=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) v",[e])).rows[0].v;
  await as(parent);const l=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) v",[code])).rows[0].v;
  const recommend=()=>db.query("select public.game9k_recommend_game($1,'game1','gentle',auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select suggestion_version from public.game9k_family_links where id=$1))",[l]);
  await recommend();await as(player);const rec=(await db.query('select id from public.game9k_family_recommendations')).rows[0].id;await db.query('select public.game9k_dismiss_recommendation($1,auth.uid(),$2,(select dismiss_version from public.game9k_progress_profiles))',[rec,e]);
  await as(parent);const otherEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  assert.equal((await db.query("select public.game9k_fence_suppressed_game('game1',auth.uid(),$1) v",[otherEpoch])).rows[0].v,false);
  assert.equal((await db.query('select * from public.game9k_family_suppressed_games')).rows.length,0);await as(player);
  await assert.rejects(db.query("select public.game9k_fence_suppressed_game('game1',auth.uid(),$1)",[otherEpoch]),/Progress not enabled or changed/);
  const v=(await db.query("select suppression_version from public.game9k_family_suppressed_games where game_id='game1'")).rows[0].suppression_version;
  assert.equal((await db.query("select public.game9k_fence_suppressed_game('game1',auth.uid(),$1) v",[e])).rows[0].v,true);
  await assert.rejects(db.query("select public.game9k_restore_suppressed_game('game1',auth.uid(),$1,$2)",[e,v]),/Game unavailable/);
  const v2=(await db.query('select suppression_version from public.game9k_family_suppressed_games')).rows[0].suppression_version;assert.notEqual(v,v2);
  const client={rpc:(name,p)=>({abortSignal:async()=>{try{if(name==='game9k_restore_suppressed_game'){await db.query('select public.game9k_restore_suppressed_game($1,$2,$3,$4)',[p.p_game_id,p.p_expected_user_id,p.p_progress_epoch,p.p_suppression_version]);return {error:'lost'}}return {data:(await db.query('select public.game9k_fence_suppressed_game($1,$2,$3) v',[p.p_game_id,p.p_expected_user_id,p.p_progress_epoch])).rows[0].v}}catch(error){return {error}}}})};
  const r=await restoreSuppressedGame(client,{userId:player,epoch:e,gameId:'game1',version:v2},true,signal());assert.equal(r.status,'unknown');assert.deepEqual(await r.reconcile(signal()),{status:'observed',userId:player,gameId:'game1',suppressed:false});
  await assert.rejects(db.query("select public.game9k_fence_suppressed_game('game1',$1,$2)",[parent,e]),/Invalid request/);
  await as(parent);const parentEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;assert.equal((await db.query("select public.game9k_fence_suppressed_game('game1',auth.uid(),$1) v",[parentEpoch])).rows[0].v,false);
  await db.exec('set role anon');await assert.rejects(db.query("select public.game9k_fence_suppressed_game('game1',$1,$2)",[player,e]),/permission denied/);
 }finally{await db.close()}
});
test('installed Supabase builder uses only captured arguments with mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js'),calls=[];const client=createClient('https://project.invalid','public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-jwt',global:{fetch:async(url,opts)=>{calls.push({url:String(url),body:JSON.parse(opts.body)});return new Response('null',{headers:{'Content-Type':'application/json'}})}}});
 assert.equal((await restoreSuppressedGame(client,view,true,signal())).status,'confirmed');assert.equal(calls[0].url,'https://project.invalid/rest/v1/rpc/game9k_restore_suppressed_game');assert.equal(calls[0].body.p_suppression_version,version);
});
