const {test}=require('node:test');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {createProgressContext}=require('../lib/progress-context');
const {startGameAndTrack}=require('../lib/progress-play-dispatch');
const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222',epochA='33333333-3333-4333-8333-333333333333',epochB='44444444-4444-4444-8444-444444444444';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function fake(){
 let id=alice,profiles={[alice]:epochA,[bob]:epochB},callback,disposed=0,userCalls=0, profileCalls=0;
 const client={auth:{onAuthStateChange:fn=>{callback=fn;return {data:{subscription:{unsubscribe:()=>{disposed++}}}}},getUser:async()=>{userCalls++;return {data:{user:id?{id}:null},error:null}}},
  from:table=>{assert.equal(table,'game9k_progress_profiles');return {select:fields=>{assert.equal(fields,'user_id,progress_epoch');return {eq:(col,value)=>{assert.equal(col,'user_id');return {maybeSingle:async()=>{profileCalls++;return {data:profiles[value]?{user_id:value,progress_epoch:profiles[value]}:null,error:null}}}}}}}}};
 return {client,setId:value=>{id=value},setProfiles:value=>{profiles=value},emit:()=>callback('SIGNED_IN',{user:{id:'untrusted'}}),get calls(){return {userCalls,profileCalls,disposed}}};
}
test('disabled until verified and opted-in; rejects absent or malformed profiles',async()=>{
 const f=fake(), store=createProgressContext(f.client);assert.equal(store.getContext(),null);assert.equal(store.start(),true);
 try {
  assert.equal(await store.refresh(),true);const first=store.getContext();assert.equal(first.userId,alice);assert.equal(first.epoch,epochA);assert.equal(first.enabled,true);
  first.userId=bob;assert.equal(store.getContext().userId,alice);
  f.setProfiles({});assert.equal(await store.refresh(),false);assert.equal(store.getContext(),null);
  f.setProfiles({[alice]:'not-a-uuid'});assert.equal(await store.refresh(),false);assert.equal(store.getContext(),null);
  f.client.auth.getUser=async()=>({data:{user:{id:alice}},error:{message:'private'}});
  assert.equal(await store.refresh(),false);assert.equal(store.getContext(),null);
 } finally {store.dispose()}
});
test('auth events invalidate synchronously and refresh outside callback',async()=>{
 const f=fake(),store=createProgressContext(f.client);store.start();try {
  await store.refresh();let changes=0;const unsubscribe=store.subscribe(()=>changes++);const before=store.getContext().revision;const calls=f.calls.userCalls;
  f.setId(bob);f.emit();assert.equal(store.getContext(),null);assert.equal(f.calls.userCalls,calls);assert.ok(changes>0);
  assert.equal(await store.refresh(),true);assert.equal(store.getContext().userId,bob);assert.ok(store.getContext().revision>before);
  unsubscribe(); const seen=changes;store.invalidate();assert.equal(changes,seen);
 } finally {store.dispose()}
});
test('late verified-user or profile replies cannot restore an old account',async()=>{
 const f=fake(),store=createProgressContext(f.client);store.start();try {
  const originalGetUser=f.client.auth.getUser;const slow=deferred();f.client.auth.getUser=()=>slow.promise;
  const old=store.refresh();f.setId(bob);f.emit();f.client.auth.getUser=async()=>({data:{user:{id:bob}},error:null});
  assert.equal(await store.refresh(),true);slow.resolve({data:{user:{id:alice}},error:null});assert.equal(await old,false);assert.equal(store.getContext().userId,bob);
  f.client.auth.getUser=originalGetUser;const profile=deferred();const original=f.client.from;f.client.from=()=>({select:()=>({eq:()=>({maybeSingle:()=>profile.promise})})});
  const oldProfile=store.refresh();await new Promise(resolve=>setImmediate(resolve));f.setId(alice);f.emit();f.client.from=original;
  assert.equal(await store.refresh(),true);profile.resolve({data:{user_id:bob,progress_epoch:epochB},error:null});assert.equal(await oldProfile,false);assert.equal(store.getContext().userId,alice);
 } finally {store.dispose()}
});
test('consent mutations pause refreshes including auth events until every mutation settles',async()=>{
 const f=fake(),store=createProgressContext(f.client);store.start();try {
  await store.refresh();const release1=store.beginConsentChange(),release2=store.beginConsentChange();assert.equal(store.getContext(),null);
  const calls=f.calls.userCalls;f.emit();await new Promise(resolve=>setTimeout(resolve,10));assert.equal(f.calls.userCalls,calls);assert.equal(await store.refresh(),false);
  release1();release1();assert.equal(await store.refresh(),false);
  f.setProfiles({});release2();assert.equal(await store.refresh(),false);assert.equal(store.getContext(),null);
 } finally {store.dispose()}
});
test('session events cancel in-flight tracking; disposal cancels and unsubscribes',async()=>{
 const f=fake(),store=createProgressContext(f.client);store.start();await store.refresh();let sent=[];const wait=deferred(),started=deferred();
 const r=startGameAndTrack({launch:()=>true,gameUrl:'https://example.invalid/game',cryptoApi:webcrypto,getContext:store.getContext,subscribe:store.subscribe,send:async payload=>{sent.push(payload);started.resolve();return wait.promise}});
 await started.promise;assert.equal(sent.length,1);f.setId(bob);f.emit();assert.equal(sent[0].signal.aborted,true);wait.resolve(true);assert.equal(await r.tracking,'cancelled');
 await store.refresh();store.dispose();assert.equal(store.getContext(),null);assert.equal(f.calls.disposed,1);assert.equal(await store.refresh(),false);assert.equal(store.start(),false);
});
test('bad subscriptions and errors fail closed',async()=>{
 assert.equal(createProgressContext(null).start(),false);
 const store=createProgressContext({auth:{getUser:async()=>{},onAuthStateChange:()=>({data:{}})},from:()=>{}});
 assert.equal(store.start(),false);assert.equal(store.getContext(),null);assert.throws(()=>store.beginConsentChange());store.dispose();
 const f=fake(),s=createProgressContext(f.client);s.start();f.client.auth.getUser=async()=>{throw Error('private')};assert.equal(await s.refresh(),false);assert.equal(s.getContext(),null);s.dispose();
});

test('context, sender and draft SQL cooperate in an isolated database',async()=>{
 const {PGlite}=require('@electric-sql/pglite');const fs=require('node:fs');const {sendProgressStart}=require('../lib/progress-start-sender');const {progressGameKey}=require('../lib/progress-game-key');
 const db=new PGlite();let id=alice, callback, store;
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values($1),($2)',[alice,bob]);
  const url='https://example.invalid/game',key=await progressGameKey(url,webcrypto);await db.query('insert into public.game9k_progress_catalog(game_id) values($1)',[key]);await db.exec('set role authenticated');
  const as=async user=>{id=user;await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);};
  await as(alice);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");
  await as(bob);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))");await as(alice);
  const client={auth:{onAuthStateChange:fn=>{callback=fn;return {data:{subscription:{unsubscribe(){}}}}},getUser:async()=>({data:{user:{id}},error:null})},
   from:()=>({select:()=>({eq:(_,user)=>({maybeSingle:async()=>{const p=await db.query('select user_id,progress_epoch from public.game9k_progress_profiles where user_id=$1',[user]);return {data:p.rows[0]||null,error:null}}})})}),
   rpc:(_,p)=>({abortSignal:async()=>{try {const result=await db.query('select public.game9k_record_play_start($1,$2,$3) data',[p.p_game_id,p.p_progress_epoch,p.p_expected_user_id]);return {data:result.rows[0].data,error:null}}catch(error){return {data:null,error}}}})};
  store=createProgressContext(client);assert.equal(store.start(),true);assert.equal(await store.refresh(),true);
  const start=()=>startGameAndTrack({launch:()=>true,gameUrl:url,cryptoApi:webcrypto,getContext:store.getContext,subscribe:store.subscribe,send:args=>sendProgressStart(client,args)});
  assert.equal(await start().tracking,'recorded');assert.equal(await start().tracking,'not-awarded');
  const release=store.beginConsentChange();assert.equal(await start().tracking,'skipped');await db.query('select public.game9k_disable_progress(auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))');release();assert.equal(await store.refresh(),false);assert.equal(store.getContext(),null);
  await as(bob);callback('SIGNED_IN');assert.equal(store.getContext(),null);assert.equal(await store.refresh(),true);assert.equal(store.getContext().userId,bob);assert.equal(await start().tracking,'recorded');
  assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,1);
 } finally {store?.dispose();await db.close();}
});

test('invalidation promptly settles a stuck auth wait and ignores a late rejection',async()=>{
 const f=fake(),store=createProgressContext(f.client);store.start();let reject,started;const ready=new Promise(r=>started=r);f.client.auth.getUser=()=>{started();return new Promise((_,r)=>reject=r)};
 try {const old=store.refresh();await ready;store.invalidate();assert.equal(await old,false);assert.equal(store.getContext(),null);reject(Error('private'));await new Promise(r=>setImmediate(r));}finally{store.dispose()}
});
test('profile wait is cancelled by consent pause, disposal, or a newer refresh',async()=>{
 for(const mode of ['pause','dispose','refresh']){
  const f=fake(),store=createProgressContext(f.client);store.start();let resolve,started;const ready=new Promise(r=>started=r);const from=f.client.from;
  f.client.from=()=>({select:()=>({eq:()=>({maybeSingle:()=>{started();return new Promise(r=>resolve=r)}})})});
  try {const old=store.refresh();await ready;let release;
   if(mode==='pause')release=store.beginConsentChange();else if(mode==='dispose')store.dispose();else {f.client.from=from;assert.equal(await store.refresh(),true)}
   assert.equal(await old,false);resolve({data:{user_id:alice,progress_epoch:epochA},error:null});await new Promise(r=>setImmediate(r));
   if(mode==='refresh')assert.equal(store.getContext().userId,alice);else assert.equal(store.getContext(),null);
   if(release)release();
  }finally{store.dispose()}
 }
});
test('reentrant refresh cannot let the outer invalidation overwrite the newer revision',async()=>{
 const f=fake(),store=createProgressContext(f.client);store.start();let inner,once=true;
 const unsub=store.subscribe(()=>{if(once){once=false;inner=store.refresh()}});
 try {const outer=store.refresh();assert.equal(await outer,false);assert.equal(await inner,true);assert.equal(store.getContext().userId,alice);assert.equal(f.calls.userCalls,1)}finally{unsub();store.dispose()}
});
test('a listener can invalidate a newly verified context before refresh returns',async()=>{
 const f=fake(),store=createProgressContext(f.client);store.start();const unsub=store.subscribe(()=>{if(store.getContext())store.invalidate()});
 try{assert.equal(await store.refresh(),false);assert.equal(store.getContext(),null)}finally{unsub();store.dispose()}
});
