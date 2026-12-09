const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {readFamilyActivity}=require('../lib/family-activity-reader');
const parent='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',epoch='33333333-3333-4333-8333-333333333333',link='44444444-4444-4444-8444-444444444444',version='55555555-5555-4555-8555-555555555555';
const data={participation_points:'9007199254740993',starts:[{game_id:'game1',play_date:'2026-12-05'}]};
function setup(response={data,error:null}){
 let context={enabled:true,userId:parent,epoch,revision:1},authCallback,linkCallback,authUnsub=0,linkUnsub=0,calls=[];
 const client={rpc:(name,args)=>({abortSignal:async signal=>{calls.push({name,args,signal});return typeof response==='function'?response(signal):response}})};
 const input={client,linkId:link,sharingVersion:version,getContext:()=>context,subscribe:fn=>{authCallback=fn;return ()=>authUnsub++},subscribeLink:fn=>{linkCallback=fn;return ()=>linkUnsub++}};
 return {input,calls,setContext:c=>{context=c},emitAuth:()=>authCallback(),emitLink:()=>linkCallback(),get unsubs(){return [authUnsub,linkUnsub]}};
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};

test('reader returns a bounded immutable result scoped to captured account and link',async()=>{
 const f=setup(),result=await readFamilyActivity(f.input);
 assert.deepEqual(result,{status:'ok',userId:parent,epoch,revision:1,linkId:link,sharingVersion:version,points:'9007199254740993',starts:[{gameId:'game1',playDate:'2026-12-05'}]});
 assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.starts)&&Object.isFrozen(result.starts[0]));assert.deepEqual(f.unsubs,[1,1]);
 assert.equal(f.calls[0].name,'game9k_read_family_activity');assert.deepEqual(f.calls[0].args,{p_link_id:link,p_expected_user_id:parent,p_progress_epoch:epoch,p_sharing_version:version});
});
test('reader requires verified context and both invalidation subscriptions',async()=>{
 const f=setup();f.setContext(null);assert.deepEqual(await readFamilyActivity(f.input),{status:'unavailable'});assert.equal(f.calls.length,0);
 for(const change of [{client:null},{linkId:'bad'},{sharingVersion:'bad'},{subscribe:null},{subscribeLink:null}])assert.deepEqual(await readFamilyActivity({...setup().input,...change}),{status:'unavailable'});
 const g=setup();g.input.subscribeLink=()=>{throw Error('private')};assert.deepEqual(await readFamilyActivity(g.input),{status:'unavailable'});assert.deepEqual(g.unsubs,[1,0]);
});
test('auth and link invalidations suppress late results even when transport ignores abort',async()=>{
 for(const which of ['auth','link','revision']){
  const d=deferred(),f=setup(()=>d.promise),pending=readFamilyActivity(f.input);
  if(which==='auth')f.emitAuth();if(which==='link')f.emitLink();if(which==='revision')f.setContext({enabled:true,userId:parent,epoch,revision:2});
  d.resolve({data,error:null});assert.deepEqual(await pending,{status:'cancelled'});assert.deepEqual(f.unsubs,[1,1]);
 }
});
test('invalid response schemas, unbounded inputs and provider failures fail closed',async()=>{
 const bad=[null,[],{}, {participation_points:'01',starts:[]},{participation_points:'9223372036854775808',starts:[]},{participation_points:1,starts:[]},{...data,email:'private'}, {participation_points:'1',starts:Array(9).fill(data.starts[0])},{participation_points:'1',starts:[{game_id:'game1',play_date:'2026-02-30'}]},{participation_points:'1',starts:[{game_id:'https://invalid',play_date:'2026-01-01'}]},{participation_points:'1',starts:[{...data.starts[0],created_at:'private'}]}];
 for(const value of bad)assert.deepEqual(await readFamilyActivity(setup({data:value,error:null}).input),{status:'unavailable'});
 assert.deepEqual(await readFamilyActivity(setup({data:null,error:{message:'private'}}).input),{status:'unavailable'});
});
test('user-scoped reader respects sharing revocation against isolated draft SQL',async()=>{
 const db=new PGlite();const as=async id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[parent,player]);await db.exec("insert into public.game9k_progress_catalog(game_id) values('game1');set role authenticated");
  for(const id of [parent,player]){await as(id);await db.query("select public.game9k_enable_progress(true,'Sample',auth.uid(),(select consent_version from public.game9k_prepare_progress_consent(auth.uid())))")}
  await as(player);const playerEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  await db.query("select public.game9k_record_play_start('game1',$1,auth.uid())",[playerEpoch]);
  const code=(await db.query("select public.game9k_create_family_invite('player',true,auth.uid(),$1,(select invitation_version from public.game9k_progress_profiles)) code",[playerEpoch])).rows[0].code;
  await as(parent);const parentEpoch=(await db.query('select progress_epoch from public.game9k_progress_profiles')).rows[0].progress_epoch;
  const linkId=(await db.query("select public.game9k_accept_family_invite($1,'player','Sample',true,auth.uid(),$2,(select creator_nickname_version from public.game9k_preview_family_invite($1,auth.uid(),(select progress_epoch from public.game9k_progress_profiles),(select invitation_version from public.game9k_progress_profiles))),(select invitation_version from public.game9k_progress_profiles)) id",[code,parentEpoch])).rows[0].id;
  const share=(await db.query('select activity_sharing_version from public.game9k_family_links where id=$1',[linkId])).rows[0].activity_sharing_version;
  const client={rpc:(_,p)=>({abortSignal:async()=>{try{return {data:(await db.query('select public.game9k_read_family_activity($1,$2,$3,$4) value',[p.p_link_id,p.p_expected_user_id,p.p_progress_epoch,p.p_sharing_version])).rows[0].value,error:null}}catch(error){return {data:null,error}}}})};
  const input={client,linkId,sharingVersion:share,getContext:()=>({enabled:true,userId:parent,epoch:parentEpoch,revision:1}),subscribe:()=>()=>{},subscribeLink:()=>()=>{}};
  assert.equal((await readFamilyActivity(input)).points,'1');
  await as(player);await db.query('select public.game9k_set_family_activity_sharing($1,auth.uid(),$2,$3,false)',[linkId,playerEpoch,share]);
  await as(parent);assert.deepEqual(await readFamilyActivity(input),{status:'unavailable'});
 }finally{await db.close()}
});
test('Supabase RPC builder uses the captured version with mocked HTTP',async()=>{
 const {createClient}=require('@supabase/supabase-js');const seen=[];
 const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-user-jwt',global:{fetch:async(url,opts)=>{seen.push({url:String(url),body:JSON.parse(opts.body)});return Response.json(data)}}});
 const f=setup();f.input.client=client;assert.equal((await readFamilyActivity(f.input)).status,'ok');
 assert.equal(seen[0].url,'https://project.invalid/rest/v1/rpc/game9k_read_family_activity');assert.deepEqual(seen[0].body,{p_link_id:link,p_expected_user_id:parent,p_progress_epoch:epoch,p_sharing_version:version});
});

test('reader stops locally on link invalidation before an abort-ignoring Supabase transport settles',async()=>{
 const {createClient}=require('@supabase/supabase-js');let release,entered;const started=new Promise(r=>entered=r),gate=new Promise(r=>release=r);let requests=0;
 const client=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-user-jwt',global:{fetch:async(url,options)=>{requests++;assert.equal(new URL(url).pathname,'/rest/v1/rpc/game9k_read_family_activity');assert.equal(JSON.parse(options.body).p_link_id,link);entered();await gate;return Response.json(data)}}});
 const f=setup();f.input.client=client;const pending=readFamilyActivity(f.input);
 try{await started;f.emitLink();assert.deepEqual(await pending,{status:'cancelled'});assert.deepEqual(f.unsubs,[1,1]);assert.equal(requests,1)}finally{release()}
 await new Promise(r=>setImmediate(r));assert.equal(requests,1);
});
test('late reader rejection is consumed after local cancellation',async()=>{
 let reject,entered;const started=new Promise(r=>entered=r);const f=setup(()=>{entered();return new Promise((_,r)=>reject=r)});
 const pending=readFamilyActivity(f.input);await started;f.emitAuth();assert.deepEqual(await pending,{status:'cancelled'});assert.deepEqual(f.unsubs,[1,1]);reject(Error('private'));await new Promise(r=>setImmediate(r));
});

test('reader validates the exact captured account and discards changing getters',async()=>{
 const f=setup();let reads=0;f.input.getContext=()=>({enabled:true,get userId(){return ++reads===1?parent:player},epoch,revision:1});
 assert.deepEqual(await readFamilyActivity(f.input),{status:'cancelled'});assert.equal(f.calls.length,0);assert.deepEqual(f.unsubs,[1,1]);
 for(const userId of [{toString:()=>parent},null]){const g=setup();g.setContext({enabled:true,userId,epoch,revision:1});assert.deepEqual(await readFamilyActivity(g.input),{status:'unavailable'});assert.equal(g.calls.length,0)}
 const g=setup();g.input.getContext=()=>({enabled:true,get epoch(){throw Error('private')},userId:parent,revision:1});assert.deepEqual(await readFamilyActivity(g.input),{status:'unavailable'});assert.equal(g.calls.length,0);
});
