'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');
const {createClient}=require('@supabase/supabase-js');
const {createProgressContext}=require('../lib/progress-context');
const {prepareProgressConsent,changeProgressConsent}=require('../lib/progress-consent-actions');
const {startGameAndTrack}=require('../lib/progress-play-dispatch');
const {sendProgressStart}=require('../lib/progress-start-sender');
const {progressGameKey}=require('../lib/progress-game-key');
const user='11111111-1111-4111-8111-111111111111';
const sig=()=>new AbortController().signal;
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}}

test('isolated consent, play, ambiguous opt-out and re-enable lifecycle through Supabase builders',async()=>{
 const db=new PGlite();let store;const calls=[];const committed=deferred(),deliver=deferred();let delayPlay=false,loseDisable=false,failFence=false,playSignal;
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1)',[user]);
  const url='https://example.invalid/sample',key=await progressGameKey(url,webcrypto);await db.query('insert into public.game9k_progress_catalog(game_id) values($1)',[key]);
  await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  const allowed={game9k_prepare_progress_consent:['p_expected_user_id'],game9k_fence_progress_consent:['p_expected_user_id'],game9k_enable_progress:['p_confirm_13_plus','p_nickname','p_expected_user_id','p_consent_version'],game9k_disable_progress:['p_expected_user_id','p_progress_epoch','p_consent_version'],game9k_record_play_start:['p_game_id','p_progress_epoch','p_expected_user_id']};
  const supabase=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>`mock-${user}`,global:{fetch:async(raw,opts)=>{
   const u=new URL(raw);assert.equal(u.origin,'https://project.invalid');assert.equal(new Headers(opts.headers).get('authorization'),`Bearer mock-${user}`);
   if(u.pathname==='/rest/v1/game9k_progress_profiles'){
    assert.equal(opts.method,'GET');assert.equal(u.searchParams.get('user_id'),`eq.${user}`);assert.equal(u.searchParams.get('select'),'user_id,progress_epoch');
    return Response.json((await db.query('select user_id,progress_epoch from public.game9k_progress_profiles where user_id=$1',[user])).rows);
   }
   const name=u.pathname.split('/').at(-1),keys=allowed[name];assert.ok(keys);assert.equal(u.pathname,`/rest/v1/rpc/${name}`);assert.equal(opts.method,'POST');
   const args=JSON.parse(opts.body);assert.deepEqual(Object.keys(args).sort(),[...keys].sort());calls.push(name);
   if(name==='game9k_fence_progress_consent'&&failFence){failFence=false;return Response.json({message:'unavailable'},{status:503})}
   try{
    const placeholder=keys.map((_,i)=>`$${i+1}`).join(',');const table=name==='game9k_prepare_progress_consent'||name==='game9k_fence_progress_consent';
    const rows=(await db.query(table?`select * from public.${name}(${placeholder})`:`select public.${name}(${placeholder}) value`,keys.map(k=>args[k]))).rows;
    if(name==='game9k_disable_progress'&&loseDisable){loseDisable=false;return Response.json({message:'response lost after commit'},{status:503})}
    if(name==='game9k_record_play_start'&&delayPlay){delayPlay=false;playSignal=opts.signal;committed.resolve();await deliver.promise}
    return name==='game9k_enable_progress'?new Response(null,{status:204}):Response.json(table?rows:rows[0].value);
   }catch{return Response.json({message:'SQL rejected'},{status:400})}
  }}});
  // Only auth is simulated; real request builders and isolated SQL are used.
  const client={rpc:supabase.rpc.bind(supabase),from:supabase.from.bind(supabase),auth:{getUser:async()=>({data:{user:{id:user}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};
  store=createProgressContext(client);assert.equal(store.start(),true);
  const view=await prepareProgressConsent(client,user,sig());assert.equal(view.epoch,null);
  assert.deepEqual(await changeProgressConsent({client,context:store,view,action:'enable',ageConfirmed:true,confirmed:true,nickname:'Sample',signal:sig()}),{status:'applied',userId:user,enabled:true});
  // Cancel the scheduled refresh and explicitly read, avoiding timer races.
  store.invalidate();assert.equal(await store.refresh(),true);const old=store.getContext();
  let launches=0;const start=()=>startGameAndTrack({launch:()=>{launches++;return true},gameUrl:url,cryptoApi:webcrypto,getContext:store.getContext,subscribe:store.subscribe,send:args=>sendProgressStart(client,args)});
  assert.equal(await start().tracking,'recorded');assert.equal(await start().tracking,'not-awarded');
  // A second game proves a response can arrive after opt-out despite an abort.
  const otherUrl='https://example.invalid/second',otherKey=await progressGameKey(otherUrl,webcrypto);await db.exec('reset role');await db.query('insert into public.game9k_progress_catalog(game_id) values($1)',[otherKey]);await db.exec('set role authenticated');
  const offView=await prepareProgressConsent(client,user,sig());delayPlay=true;
  const pending=startGameAndTrack({launch:()=>{launches++;return true},gameUrl:otherUrl,cryptoApi:webcrypto,getContext:store.getContext,subscribe:store.subscribe,send:args=>sendProgressStart(client,args)});
  await committed.promise;loseDisable=true;failFence=true;
  const off=await changeProgressConsent({client,context:store,view:offView,action:'disable',confirmed:true,signal:sig()});assert.equal(off.status,'unknown');assert.equal(store.getContext(),null);assert.equal(playSignal.aborted,true);
  assert.equal(await start().tracking,'skipped');assert.deepEqual(await off.reconcile(sig()),{status:'unknown'});assert.equal(await store.refresh(),false);
  assert.equal(await pending.tracking,'cancelled');deliver.resolve();assert.deepEqual(await off.reconcile(sig()),{status:'observed',userId:user,enabled:false});
  store.invalidate();assert.equal(await store.refresh(),false);assert.equal(store.getContext(),null);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_play_starts where user_id=$1',[user])).rows[0].n,0);assert.equal((await db.query('select count(*)::int n from public.game9k_progress_profiles where user_id=$1',[user])).rows[0].n,0);await db.exec('set role authenticated');
  const next=await prepareProgressConsent(client,user,sig());assert.equal(next.epoch,null);
  assert.equal((await changeProgressConsent({client,context:store,view:next,action:'enable',ageConfirmed:true,confirmed:true,nickname:'Sample',signal:sig()})).status,'applied');
  store.invalidate();assert.equal(await store.refresh(),true);assert.notEqual(store.getContext().epoch,old.epoch);
  await assert.rejects(sendProgressStart(client,{gameKey:otherKey,expectedUserId:user,epoch:old.epoch,signal:sig()}),/Participation unavailable/);
  assert.equal(await start().tracking,'recorded');assert.equal(launches,5);
  assert.equal(calls.filter(x=>x==='game9k_disable_progress').length,1);assert.equal(calls.filter(x=>x==='game9k_fence_progress_consent').length,2);
 }finally{deliver.resolve();store?.dispose();await db.close()}
});

test('aborted opt-out and late fence do not unpause tracking or revive stale consent', {timeout:20000},async()=>{
 const db=new PGlite();let store,editCommitted=deferred(),editReply=deferred(),fenceDispatched=deferred(),fenceReply=deferred(),fenceFinished=deferred(),fenceFirst=true,disables=0;
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users values($1)',[user]);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  const supabase=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>`mock-${user}`,global:{fetch:async(raw,opts)=>{
   const u=new URL(raw);assert.equal(u.origin,'https://project.invalid');assert.equal(new Headers(opts.headers).get('authorization'),`Bearer mock-${user}`);
   if(u.pathname==='/rest/v1/game9k_progress_profiles')return Response.json((await db.query('select user_id,progress_epoch from public.game9k_progress_profiles where user_id=$1',[user])).rows);
   const name=u.pathname.split('/').at(-1),body=JSON.parse(opts.body);assert.equal(u.pathname,`/rest/v1/rpc/${name}`);
   try{
    if(name==='game9k_prepare_progress_consent')return Response.json((await db.query('select * from public.game9k_prepare_progress_consent($1)',[body.p_expected_user_id])).rows);
    if(name==='game9k_disable_progress'){disables++;const v=(await db.query('select public.game9k_disable_progress($1,$2,$3) v',[body.p_expected_user_id,body.p_progress_epoch,body.p_consent_version])).rows[0].v;editCommitted.resolve();await editReply.promise;return Response.json(v)}
    if(name==='game9k_fence_progress_consent'){
     const held=fenceFirst;fenceFirst=false;if(held){fenceDispatched.resolve();await fenceReply.promise}
     const rows=(await db.query('select * from public.game9k_fence_progress_consent($1)',[body.p_expected_user_id])).rows;if(held)fenceFinished.resolve();return Response.json(rows);
    }
    if(name==='game9k_enable_progress'){await db.query('select public.game9k_enable_progress($1,$2,$3,$4)',[body.p_confirm_13_plus,body.p_nickname,body.p_expected_user_id,body.p_consent_version]);return new Response(null,{status:204})}
    throw Error('Unexpected RPC');
   }catch{return Response.json({message:'SQL rejected'},{status:400})}
  }}});
  const client={rpc:supabase.rpc.bind(supabase),from:supabase.from.bind(supabase),auth:{getUser:async()=>({data:{user:{id:user}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};
  store=createProgressContext(client);assert.equal(store.start(),true);store.invalidate();assert.equal(await store.refresh(),true);
  const view=await prepareProgressConsent(client,user,sig()),ctrl=new AbortController();const pending=changeProgressConsent({client,context:store,view,action:'disable',confirmed:true,signal:ctrl.signal});
  await editCommitted.promise;ctrl.abort();const unknown=await pending;assert.equal(unknown.status,'unknown');assert.equal(store.getContext(),null);assert.equal(await store.refresh(),false);
  const game=startGameAndTrack({launch:()=>true,gameUrl:'https://example.invalid/sample',cryptoApi:webcrypto,getContext:store.getContext,subscribe:store.subscribe,send:()=>{throw Error('should not send')}});assert.equal(await game.tracking,'skipped');assert.equal(disables,1);
  const firstCtrl=new AbortController(),first=unknown.reconcile(firstCtrl.signal);await fenceDispatched.promise;firstCtrl.abort();assert.deepEqual(await first,{status:'unknown'});assert.equal(await store.refresh(),false);
  assert.deepEqual(await unknown.reconcile(sig()),{status:'observed',userId:user,enabled:false});store.invalidate();assert.equal(await store.refresh(),false);
  // Prepare an enable, then allow the earlier aborted fence to rotate its version.
  const stale=await prepareProgressConsent(client,user,sig());fenceReply.resolve();await fenceFinished.promise;editReply.resolve();
  const rejected=await changeProgressConsent({client,context:store,view:stale,action:'enable',ageConfirmed:true,confirmed:true,nickname:'Fresh',signal:sig()});assert.equal(rejected.status,'unknown');assert.equal(await store.refresh(),false);
  assert.deepEqual(await rejected.reconcile(sig()),{status:'observed',userId:user,enabled:false});store.invalidate();
  const fresh=await prepareProgressConsent(client,user,sig());assert.equal((await changeProgressConsent({client,context:store,view:fresh,action:'enable',ageConfirmed:true,confirmed:true,nickname:'Fresh',signal:sig()})).status,'applied');store.invalidate();assert.equal(await store.refresh(),true);
  assert.equal((await db.query('select nickname from public.game9k_progress_profiles')).rows[0].nickname,'Fresh');assert.equal(disables,1);
 }finally{editReply.resolve();fenceReply.resolve();store?.dispose();await db.close()}
});
