const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {captureRecommendation,recommendGame}=require('../lib/family-recommend-actions');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',link='44444444-4444-4444-8444-444444444444',version='55555555-5555-4555-8555-555555555555';
const view={userId:parent,epoch,linkId:link,version,gameId:'game1',presentation:'gentle'};
const signal=()=>new AbortController().signal;
function mock(results,calls){return {rpc:(name,args)=>({abortSignal:async s=>{calls.push({name,args,signal:s});return results.shift()}})}}
test('captures confirmed parent suggestion exactly once without exposing a false creation claim',async()=>{
 assert.ok(Object.isFrozen(captureRecommendation(view)));assert.throws(()=>captureRecommendation({...view,gameId:'bad game'}));assert.throws(()=>captureRecommendation({...view,presentation:'hidden'}));
 const calls=[],client=mock([{data:null,error:null}],calls);await assert.rejects(recommendGame(client,view,false,signal()));assert.equal(calls.length,0);
 assert.deepEqual(await recommendGame(client,view,true,signal()),{status:'confirmed',userId:parent,linkId:link});
 assert.deepEqual(calls[0].args,{p_link_id:link,p_expected_user_id:parent,p_progress_epoch:epoch,p_game_id:'game1',p_presentation:'gentle',p_suggestion_version:version});
});
test('unknown outcome never retries, fencing is one at a time and requires a valid response',async()=>{
 let resolve;const wait=new Promise(r=>resolve=r),calls=[];let i=0;
 const client={rpc:(name,args)=>({abortSignal:async()=>{calls.push({name,args});return ++i===1?{error:{message:'lost'}}:i===2?{data:null,error:null}:wait}})};
 const result=await recommendGame(client,view,true,signal());assert.equal(result.status,'unknown');assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
 const pending=result.reconcile(signal());assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});resolve({data:true,error:null});assert.deepEqual(await pending,{status:'fenced',userId:parent,linkId:link,available:true});
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});assert.deepEqual(calls.map(x=>x.name),['game9k_recommend_game','game9k_fence_family_suggestions','game9k_fence_family_suggestions']);
});
test('abort or malformed results remain unknown and retain original account and arguments',async()=>{
 const calls=[],controller=new AbortController();let resolve;const client={rpc:(name,args)=>({abortSignal:()=>{calls.push({name,args});return new Promise(r=>resolve=r)}})};
 const captured={...view};const pending=recommendGame(client,captured,true,controller.signal);captured.userId=player;controller.abort();resolve({data:null,error:null});const result=await pending;assert.equal(result.status,'unknown');assert.equal(result.userId,parent);
 const reconcile=result.reconcile(signal());assert.equal(calls[1].args.p_expected_user_id,parent);resolve({data:false,error:null});assert.deepEqual(await reconcile,{status:'fenced',userId:parent,linkId:link,available:false});
});
test('lost response is fenced against draft SQL with user RLS and stale tokens rejected',async()=>{
 const db=new PGlite(),as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1),($2)',[parent,player]);await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1'),('game2');set role authenticated");
  for(const id of [parent,player]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(player);const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles)) value")).rows[0].value;
  await as(parent);const id=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) value",[code])).rows[0].value;
  const e=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;const v=(await db.query('select suggestion_version from public.game9k_family_links where id=$1',[id])).rows[0].suggestion_version;
  const client={rpc:(name,p)=>({abortSignal:async()=>{try{if(name==='game9k_recommend_game'){await db.query('select public.game9k_recommend_game($1,$2,$3,$4,$5,$6)',[p.p_link_id,p.p_game_id,p.p_presentation,p.p_expected_user_id,p.p_progress_epoch,p.p_suggestion_version]);return {data:null,error:{message:'lost'}}}return {data:(await db.query('select public.game9k_fence_family_suggestions($1,$2,$3) value',[p.p_link_id,p.p_expected_user_id,p.p_progress_epoch])).rows[0].value,error:null}}catch(error){return {error}}}})};
  const r=await recommendGame(client,{userId:parent,epoch:e,linkId:id,version:v,gameId:'game1',presentation:'direct'},true,signal());assert.equal(r.status,'unknown');assert.deepEqual(await r.reconcile(signal()),{status:'fenced',userId:parent,linkId:id,available:true});
  assert.equal((await db.query('select * from public.game9k_family_recommendations')).rows.length,1);
  await assert.rejects(db.query("select public.game9k_recommend_game($1,'game2','gentle',auth.uid(),$2,$3)",[id,e,v]),/Suggestion unavailable/);
  await assert.rejects(db.query('select public.game9k_fence_family_suggestions($1,$2,$3)',[id,player,e]),/Invalid request/);
  await as(player);const pe=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;assert.equal((await db.query('select public.game9k_fence_family_suggestions($1,auth.uid(),$2) v',[id,pe])).rows[0].v,false);
  await db.exec('set role anon');await assert.rejects(db.query('select public.game9k_fence_family_suggestions($1,$2,$3)',[id,parent,e]),/permission denied/);
 }finally{await db.close()}
});
test('real Supabase RPC builder sends only captured fields over mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js');const calls=[];const client=createClient('https://project.invalid','public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-jwt',global:{fetch:async(url,opts)=>{calls.push({url:String(url),body:JSON.parse(opts.body)});return new Response('null',{headers:{'Content-Type':'application/json'}})}}});
 assert.equal((await recommendGame(client,view,true,signal())).status,'confirmed');assert.equal(calls[0].url,'https://project.invalid/rest/v1/rpc/game9k_recommend_game');assert.equal(calls[0].body.p_suggestion_version,version);
});
