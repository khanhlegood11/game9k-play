const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {webcrypto}=require('node:crypto');
const {sendProgressStart}=require('../lib/progress-start-sender');
const {startGameAndTrack}=require('../lib/progress-play-dispatch');
const {progressGameKey}=require('../lib/progress-game-key');
const player='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const epoch='33333333-3333-4333-8333-333333333333', key='a'.repeat(64);
const request=()=>({gameKey:key,expectedUserId:player,epoch,signal:new AbortController().signal});

test('sender calls only the scoped RPC and returns a validated boolean',async()=>{
 const r=request();let sent;
 const client={rpc:(name,args)=>{sent={name,args};return {abortSignal:async signal=>{assert.equal(signal,r.signal);return {data:true,error:null}}}}};
 assert.equal(await sendProgressStart(client,r),true);
 assert.deepEqual(sent,{name:'game9k_record_play_start',args:{p_game_id:key,p_progress_epoch:epoch,p_expected_user_id:player}});
});
test('sender fails closed for malformed requests, provider errors and cancellation',async()=>{
 let calls=0;const client={rpc:()=>{calls++;return {abortSignal:async()=>({data:true,error:null})}}};
 for(const patch of [{gameKey:'bad'},{expectedUserId:'bad'},{epoch:'bad'},{signal:null}]) await assert.rejects(sendProgressStart(client,{...request(),...patch}),/Participation unavailable/);
 const controller=new AbortController();controller.abort();await assert.rejects(sendProgressStart(client,{...request(),signal:controller.signal}));assert.equal(calls,0);
 for(const result of [{data:null,error:{message:'private'}},{data:'true',error:null},{data:true,error:{message:'private'}}]) {
  await assert.rejects(sendProgressStart({rpc:()=>({abortSignal:async()=>result})},request()),e=>e.message==='Participation unavailable' && !e.stack.includes('private'));
 }
 await assert.rejects(sendProgressStart({rpc:()=>{throw Error('private')}},request()),e=>e.message==='Participation unavailable');
 await assert.rejects(sendProgressStart({rpc:()=>Promise.resolve({data:true})},request()),/Participation unavailable/);
});
test('coordinator and sender use the isolated database RPC without crossing accounts',async()=>{
 const db=new PGlite();
 const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.query('insert into auth.users(id) values ($1),($2)',[player,other]);
  const url='https://example.invalid/game';const gameKey=await progressGameKey(url,webcrypto);
  await db.query('insert into public.game9k_progress_catalog(game_id) values ($1)',[gameKey]);
  await db.exec('set role authenticated');await as(player);await db.query("select public.game9k_enable_progress(true,'Player',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const ownEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await as(other);await db.query("select public.game9k_enable_progress(true,'Other',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const otherEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await as(player);let launched=0;
  const context={enabled:true,userId:player,epoch:ownEpoch,revision:1};
  // Fake PostgREST transport executes the real isolated SQL function.
  const client={rpc:(name,p)=>{assert.equal(name,'game9k_record_play_start');return {abortSignal:async signal=>{
   assert.equal(signal.aborted,false);try {const result=await db.query('select public.game9k_record_play_start($1,$2,$3) data',[p.p_game_id,p.p_progress_epoch,p.p_expected_user_id]);return {data:result.rows[0].data,error:null}} catch(error){return {data:null,error}};
  }}}};
  const start=()=>startGameAndTrack({launch:()=>{launched++;return true},gameUrl:url,cryptoApi:webcrypto,getContext:()=>context,subscribe:()=>()=>{},send:args=>sendProgressStart(client,args)});
  const noStart=startGameAndTrack({launch:()=>false,gameUrl:url,cryptoApi:webcrypto,getContext:()=>context,subscribe:()=>()=>{},send:args=>sendProgressStart(client,args)});assert.equal(await noStart.tracking,'skipped');assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,0);
  assert.equal(await start().tracking,'recorded');assert.equal(await start().tracking,'not-awarded');assert.equal(launched,2);
  await as(other);
  // Even with the new account's valid epoch, the captured player ID cannot be
  // silently credited to the newly authenticated account.
  await assert.rejects(sendProgressStart(client,{gameKey,epoch:otherEpoch,expectedUserId:player,signal:new AbortController().signal}),/Participation unavailable/);
  assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,0);
  await as(player);assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,1);
  await db.query('select public.game9k_disable_progress(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))');await db.query("select public.game9k_enable_progress(true,'Player',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  await assert.rejects(sendProgressStart(client,{gameKey,epoch:ownEpoch,expectedUserId:player,signal:new AbortController().signal}),/Participation unavailable/);
 } finally {await db.close();}
});

test('Supabase client builds the expected RPC request against a mocked transport',async()=>{
 const {createClient}=require('@supabase/supabase-js');let captured;
 const client=createClient('https://project.invalid','mock-public-key',{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  accessToken:async()=> 'mock-user-jwt',
  global:{fetch:async(url,options)=>{captured={url:String(url),options};return Response.json(true)}}
 });
 const r=request();assert.equal(await sendProgressStart(client,r),true);
 assert.equal(captured.url,'https://project.invalid/rest/v1/rpc/game9k_record_play_start');
 assert.equal(captured.options.method,'POST');assert.equal(captured.options.signal,r.signal);
 assert.deepEqual(JSON.parse(captured.options.body),{p_game_id:key,p_progress_epoch:epoch,p_expected_user_id:player});
});

test('sender stops waiting on abort and ignores a late success or rejection', {timeout:3000},async()=>{
 for(const late of ['resolve','reject']){
  let settle,dispatched;const begun=new Promise(r=>dispatched=r);const c=new AbortController();let calls=0;
  const client={rpc:()=>({abortSignal:()=>{calls++;dispatched();return new Promise((resolve,reject)=>{settle=late==='resolve'?()=>resolve({data:true}):()=>reject(Error('secret'))})}})};
  const pending=sendProgressStart(client,{...request(),signal:c.signal});await begun;c.abort();await assert.rejects(pending,e=>e.message==='Participation unavailable');assert.equal(calls,1);settle();await new Promise(r=>setImmediate(r));
 }
 await assert.rejects(sendProgressStart({rpc:()=>{}},{...request(),signal:{aborted:false}}),/Participation unavailable/);
});

test('local cancellation can settle before an already-committed start response', {timeout:20000},async()=>{
 const {createClient}=require('@supabase/supabase-js');const {createProgressContext}=require('../lib/progress-context');const db=new PGlite();let store;
 let committed,release;const started=new Promise(r=>committed=r),gate=new Promise(r=>release=r);let calls=0;
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1)',[player]);const url='https://example.invalid/game',gameKey=await progressGameKey(url,webcrypto);await db.query('insert into public.game9k_progress_catalog(game_id) values($1)',[gameKey]);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[player]);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const supabase=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>`mock-${player}`,global:{fetch:async(raw,opts)=>{
   const u=new URL(raw);assert.equal(u.origin,'https://project.invalid');assert.equal(new Headers(opts.headers).get('authorization'),`Bearer mock-${player}`);
   if(u.pathname==='/rest/v1/game9k_progress_profiles')return Response.json((await db.query('select user_id,progress_epoch from public.game9k_progress_profiles where user_id=$1',[player])).rows);
   assert.equal(u.pathname,'/rest/v1/rpc/game9k_record_play_start');calls++;const p=JSON.parse(opts.body);const result=(await db.query('select public.game9k_record_play_start($1,$2,$3) v',[p.p_game_id,p.p_progress_epoch,p.p_expected_user_id])).rows[0].v;
   committed();await gate;return Response.json(result); // ignore abort, after commit
  }}});
  const client={rpc:supabase.rpc.bind(supabase),from:supabase.from.bind(supabase),auth:{getUser:async()=>({data:{user:{id:player}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};
  store=createProgressContext(client);assert.equal(store.start(),true);store.invalidate();assert.equal(await store.refresh(),true);
  const run=startGameAndTrack({launch:()=>true,gameUrl:url,cryptoApi:webcrypto,getContext:store.getContext,subscribe:store.subscribe,send:args=>sendProgressStart(client,args)});
  await started;store.invalidate();assert.equal(await run.tracking,'cancelled');assert.equal(store.getContext(),null);assert.equal(calls,1);
  assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,1);
  release();await new Promise(r=>setImmediate(r));assert.equal(calls,1);
 }finally{release();store?.dispose();await db.close()}
});
