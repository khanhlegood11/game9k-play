const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {prepareProgressConsent,changeProgressConsent}=require('../lib/progress-consent-actions');
const user='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',version='33333333-3333-4333-8333-333333333333',epoch='44444444-4444-4444-8444-444444444444';
const signal=()=>new AbortController().signal;
function fakeContext(){let paused=0;return {beginConsentChange(){paused++;let done=false;return ()=>{if(!done){done=true;paused--}}},get paused(){return paused}}}
function mock(results,calls=[]){return {rpc:(name,args)=>({abortSignal:async signal=>{calls.push({name,args,signal});return results.shift()}})}}

test('preparation captures only the verified account and a single valid snapshot',async()=>{
 const calls=[],client=mock([{data:[{consent_version:version,progress_epoch:null}],error:null}],calls);
 const view=await prepareProgressConsent(client,user,signal());assert.deepEqual(view,{userId:user,version,epoch:null});assert.ok(Object.isFrozen(view));
 assert.equal(calls[0].name,'game9k_prepare_progress_consent');assert.deepEqual(calls[0].args,{p_expected_user_id:user});
 for(const data of [null,[],[{consent_version:'bad',progress_epoch:null}],[{consent_version:version,progress_epoch:'bad'}],[{},{}]]) await assert.rejects(prepareProgressConsent(mock([{data,error:null}]),user,signal()),/Consent unavailable/);
});
test('explicit consent pauses, sends captured version and resumes only on a definitive response',async()=>{
 const calls=[],context=fakeContext(),view={userId:user,version,epoch:null};
 const client=mock([{data:null,error:null}],calls);
 await assert.rejects(changeProgressConsent({client,context,view,action:'enable',ageConfirmed:true,confirmed:false,nickname:'Sample',signal:signal()}));assert.equal(context.paused,0);assert.equal(calls.length,0);
 const result=await changeProgressConsent({client,context,view,action:'enable',ageConfirmed:true,confirmed:true,nickname:' Sample ',signal:signal()});
 assert.deepEqual(result,{status:'applied',userId:user,enabled:true});assert.equal(context.paused,0);
 assert.deepEqual(calls[0].args,{p_confirm_13_plus:true,p_nickname:'Sample',p_expected_user_id:user,p_consent_version:version});
 const disableCalls=[];const off=await changeProgressConsent({client:mock([{data:false,error:null}],disableCalls),context,view,action:'disable',confirmed:true,signal:signal()});
 assert.deepEqual(off,{status:'applied',userId:user,enabled:false});assert.deepEqual(disableCalls[0].args,{p_expected_user_id:user,p_progress_epoch:null,p_consent_version:version});
});
test('unknown outcomes stay paused; only successful fence reconciliation resumes',async()=>{
 const context=fakeContext(),view={userId:user,version,epoch};
 const client=mock([{data:null,error:{message:'private'}},{data:null,error:{message:'private'}},{data:[{consent_version:version,progress_epoch:epoch}],error:null}]);
 const result=await changeProgressConsent({client,context,view,action:'disable',confirmed:true,signal:signal()});
 assert.equal(result.status,'unknown');assert.equal(context.paused,1);
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});assert.equal(context.paused,1);
 assert.deepEqual(await result.reconcile(signal()),{status:'observed',userId:user,enabled:true});assert.equal(context.paused,0);
 assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});
});
test('unknown mutation can be fenced and observed against isolated draft SQL',async()=>{
 const db=new PGlite();const context=fakeContext();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));await db.query('insert into auth.users(id) values ($1),($2)',[user,other]);await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
  let loseResponse=true;
  const client={rpc:(name,p)=>({abortSignal:async()=>{try {
   if(name==='game9k_prepare_progress_consent'||name==='game9k_fence_progress_consent') {const r=await db.query(`select * from public.${name}($1)`,[p.p_expected_user_id]);return {data:r.rows,error:null}}
   if(name==='game9k_enable_progress') {await db.query('select public.game9k_enable_progress($1,$2,$3,$4)',[p.p_confirm_13_plus,p.p_nickname,p.p_expected_user_id,p.p_consent_version]);if(loseResponse){loseResponse=false;return {data:null,error:{message:'timeout after commit'}}}return {data:null,error:null}}
   throw Error('unexpected RPC');
  }catch(error){return {data:null,error}}}})};
  const view=await prepareProgressConsent(client,user,signal());
  const result=await changeProgressConsent({client,context,view,action:'enable',ageConfirmed:true,confirmed:true,nickname:'Sample',signal:signal()});
  assert.equal(result.status,'unknown');assert.equal(context.paused,1);
  assert.deepEqual(await result.reconcile(signal()),{status:'observed',userId:user,enabled:true});assert.equal(context.paused,0);
  await assert.rejects(db.query("select public.game9k_enable_progress(true,'Sample',$1,$2)",[user,view.version]),/Consent changed/);
 }finally {await db.close();}
});

test('reconciliation does not overlap or resume after an aborted check',async()=>{
 let resolve;const waiting=new Promise(r=>{resolve=r});let count=0;
 const client={rpc:name=>({abortSignal:async()=>{count++;return name==='game9k_disable_progress'?{data:null,error:{message:'timeout'}}:waiting}})};
 const context=fakeContext();const result=await changeProgressConsent({client,context,view:{userId:user,version,epoch},action:'disable',confirmed:true,signal:signal()});
 const aborted=new AbortController();aborted.abort();assert.deepEqual(await result.reconcile(aborted.signal),{status:'unknown'});assert.equal(count,1);assert.equal(context.paused,1);
 const first=result.reconcile(signal());assert.deepEqual(await result.reconcile(signal()),{status:'unknown'});assert.equal(count,2);assert.equal(context.paused,1);
 resolve({data:[{consent_version:version,progress_epoch:null}],error:null});assert.deepEqual(await first,{status:'observed',userId:user,enabled:false});assert.equal(context.paused,0);
});

test('real Supabase RPC builder uses mocked transport and captured fields',async()=>{
 const {createClient}=require('@supabase/supabase-js');const seen=[];
 const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-user-jwt',global:{fetch:async(url,opts)=>{seen.push({url:String(url),body:JSON.parse(opts.body)});return Response.json([{consent_version:version,progress_epoch:null}])}}});
 const view=await prepareProgressConsent(client,user,signal());assert.equal(view.version,version);
 assert.equal(seen[0].url,'https://project.invalid/rest/v1/rpc/game9k_prepare_progress_consent');assert.deepEqual(seen[0].body,{p_expected_user_id:user});
});

test('aborted non-cooperative mutation stays paused until a successful fence',async()=>{
 let rejectLate;const calls=[];const client={rpc:(name,args)=>({abortSignal:s=>{calls.push({name,args,s});if(name==='game9k_disable_progress')return new Promise((_,reject)=>{rejectLate=reject});return Promise.resolve({data:[{consent_version:version,progress_epoch:null}]})}})};
 const context=fakeContext(),ctrl=new AbortController(),view={userId:user,version,epoch};
 const pending=changeProgressConsent({client,context,view,action:'disable',confirmed:true,signal:ctrl.signal});assert.equal(context.paused,1);ctrl.abort();
 const result=await pending;assert.equal(result.status,'unknown');assert.equal(context.paused,1);assert.equal(calls.length,1);rejectLate(Error('private'));await new Promise(r=>setImmediate(r));
 assert.deepEqual(await result.reconcile(signal()),{status:'observed',userId:user,enabled:false});assert.equal(context.paused,0);assert.equal(calls.length,2);
});
test('stuck or aborted fence leaves progress paused while a later fence may reconcile',async()=>{
 let resolve;const wait=new Promise(r=>resolve=r);let count=0;
 const client={rpc:name=>({abortSignal:()=>{count++;if(name==='game9k_disable_progress')return Promise.resolve({error:{}});return count===2?wait:Promise.resolve({data:[{consent_version:version,progress_epoch:null}]})}})};
 const context=fakeContext(),r=await changeProgressConsent({client,context,view:{userId:user,epoch,version},action:'disable',confirmed:true,signal:signal()});
 const ctrl=new AbortController(),first=r.reconcile(ctrl.signal);ctrl.abort();assert.deepEqual(await first,{status:'unknown'});assert.equal(context.paused,1);
 assert.deepEqual(await r.reconcile(signal()),{status:'observed',userId:user,enabled:false});assert.equal(context.paused,0);resolve({data:[{consent_version:version,progress_epoch:epoch}]});await new Promise(r=>setImmediate(r));assert.equal(context.paused,0);
});
test('mutable views cannot change the captured account or reconciliation target',async()=>{
 let finish;const wait=new Promise(r=>finish=r),calls=[];const client={rpc:(name,args)=>({abortSignal:()=>{calls.push({name,args});return name==='game9k_disable_progress'?wait:Promise.resolve({data:[{consent_version:version,progress_epoch:null}]})}})};
 const context=fakeContext(),view={userId:user,epoch,version};const pending=changeProgressConsent({client,context,view,action:'disable',confirmed:true,signal:signal()});
 view.userId=other;view.epoch=null;view.version=other;finish({error:{}});const result=await pending;assert.equal(result.userId,user);
 assert.deepEqual(calls[0].args,{p_expected_user_id:user,p_progress_epoch:epoch,p_consent_version:version});
 assert.deepEqual(await result.reconcile(signal()),{status:'observed',userId:user,enabled:false});assert.deepEqual(calls[1].args,{p_expected_user_id:user});
});
test('prepare aborts local waiting, handles synchronous abort and removes listeners',async()=>{
 let release;const client={rpc:()=>({abortSignal:()=>new Promise(r=>release=r)})};const ctrl=new AbortController();let added=0,removed=0;
 const sig={get aborted(){return ctrl.signal.aborted},addEventListener(...a){added++;return ctrl.signal.addEventListener(...a)},removeEventListener(...a){removed++;return ctrl.signal.removeEventListener(...a)}};
 const pending=prepareProgressConsent(client,user,sig);ctrl.abort();await assert.rejects(pending,/Consent unavailable/);assert.equal(added,1);assert.equal(removed,1);release({data:[{consent_version:version,progress_epoch:null}]});
 const sync=new AbortController();let sent=0;const weird={rpc:()=>{sync.abort();return {abortSignal:()=>{sent++;return Promise.resolve({data:[]})}}}};
 await assert.rejects(prepareProgressConsent(weird,user,sync.signal),/Consent unavailable/);assert.equal(sent,0);
 await assert.rejects(prepareProgressConsent(client,user,{aborted:false}),/Consent unavailable/);
});

test('aborted enable stays paused and no stale response can report success',async()=>{
 let resolve,seen;const client={rpc:(name,args)=>({abortSignal:s=>{seen={name,args,s};return new Promise(r=>resolve=r)}})};
 const context=fakeContext(),ctrl=new AbortController();const pending=changeProgressConsent({client,context,view:{userId:user,version,epoch:null},action:'enable',ageConfirmed:true,nickname:'Sample',confirmed:true,signal:ctrl.signal});ctrl.abort();
 const result=await pending;assert.equal(result.status,'unknown');assert.equal(context.paused,1);assert.equal(seen.name,'game9k_enable_progress');assert.equal(seen.s.aborted,true);
 resolve({data:null});await new Promise(r=>setImmediate(r));assert.equal(context.paused,1);
});

test('enabling requires both separate explicit consent and age self-declaration',async()=>{
 const view={userId:user,version,epoch:null};
 for(const [confirmed,ageConfirmed] of [[true,undefined],[true,false],[true,'true'],[true,1],[false,true],[undefined,true]]){
  const calls=[],context=fakeContext(),client=mock([{data:null,error:null}],calls);
  await assert.rejects(changeProgressConsent({client,context,view,action:'enable',confirmed,ageConfirmed,nickname:'Sample',signal:signal()}),/Consent unavailable/);
  assert.equal(context.paused,0);assert.equal(calls.length,0);
 }
 const calls=[],context=fakeContext();const result=await changeProgressConsent({client:mock([{data:null,error:null}],calls),context,view,action:'enable',confirmed:true,ageConfirmed:true,nickname:'Sample',signal:signal()});
 assert.equal(result.status,'applied');assert.equal(calls[0].args.p_confirm_13_plus,true);
 const offCalls=[];assert.equal((await changeProgressConsent({client:mock([{data:true,error:null}],offCalls),context,view:{userId:user,version,epoch},action:'disable',confirmed:true,signal:signal()})).enabled,false);assert.equal(Object.hasOwn(offCalls[0].args,'p_confirm_13_plus'),false);
});
