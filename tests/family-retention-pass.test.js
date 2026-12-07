'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const {runFamilyRetentionPass}=require('../lib/family-retention-pass');
const sig=()=>new AbortController().signal;
function mock(results,calls){return {rpc:(name,args)=>({abortSignal:async signal=>{calls.push({name,args,signal});return results.shift()}})}}
test('a finite pass uses a fixed UTC cutoff, bounds work and never treats zero as complete',async()=>{
 const calls=[],client=mock([{data:2},{data:1},{data:0}],calls);
 const r=await runFamilyRetentionPass({client,kind:'history',signal:sig(),batchSize:2,maxBatches:5,now:()=>new Date('2025-03-01T00:30:00+14:00')});
 assert.deepEqual(r,{status:'zero',batches:3,removed:3});assert.deepEqual(calls.map(x=>x.args),Array(3).fill({p_before:'2024-11-30',p_limit:2}));
 assert.ok(calls.every(x=>x.name==='game9k_purge_old_play_starts_batch'));
 const more=[];assert.deepEqual(await runFamilyRetentionPass({client:mock([{data:2},{data:2}],more),kind:'invitations',signal:sig(),batchSize:2,maxBatches:2}),{status:'batch_limit',batches:2,removed:4});assert.equal(more.length,2);assert.deepEqual(more[0].args,{p_limit:2});
});
test('invalid config, missing/aborted signals and malformed outcomes fail closed',async()=>{
 const calls=[],client=mock([{data:3}],calls);
 for(const patch of [{kind:'other'},{batchSize:0},{batchSize:1001},{maxBatches:21},{timeoutMs:49},{signal:null},{now:()=>new Date('invalid')}])await assert.rejects(runFamilyRetentionPass({client,kind:'history',signal:sig(),...patch}),/Retention unavailable/);
 const ctrl=new AbortController();ctrl.abort();assert.deepEqual(await runFamilyRetentionPass({client,kind:'history',signal:ctrl.signal}),{status:'stopped',batches:0,removed:0});assert.equal(calls.length,0);
 assert.deepEqual(await runFamilyRetentionPass({client,kind:'history',signal:sig(),batchSize:2}),{status:'unknown',batches:0,removed:0});assert.equal(calls.length,1);
});
test('failed or aborted batch may have committed, so no automatic retry occurs',async()=>{
 let invoked=0,receivedSignal;const client={rpc:()=>({abortSignal:signal=>{invoked++;receivedSignal=signal;return new Promise(()=>{})}})};
 assert.deepEqual(await runFamilyRetentionPass({client,kind:'invitations',signal:sig(),timeoutMs:50}),{status:'unknown',batches:0,removed:0});assert.equal(invoked,1);assert.equal(receivedSignal.aborted,true);
 const controller=new AbortController();const r=runFamilyRetentionPass({client,kind:'invitations',signal:controller.signal});controller.abort();assert.deepEqual(await r,{status:'unknown',batches:0,removed:0});assert.equal(invoked,2);
 const calls=[];const c=mock([{data:2},{error:{message:'secret'}}],calls);assert.deepEqual(await runFamilyRetentionPass({client:c,kind:'invitations',signal:sig(),batchSize:2}),{status:'unknown',batches:1,removed:2});assert.equal(calls.length,2);
});
test('untrusted or invalid clock cannot start a history purge',async()=>{
 let calls=0;const client={rpc:()=>{calls++;throw Error('should not be called')}};
 await assert.rejects(runFamilyRetentionPass({client,kind:'history',signal:sig(),now:()=>new Date('0001-01-01T00:00:00Z')}),/Retention unavailable/);assert.equal(calls,0);
});
test('real client builder and isolated service-only SQL process history with an ambiguous committed batch',async()=>{
 const {createClient}=require('@supabase/supabase-js'),db=new PGlite();let calls=0;
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));const user='11111111-1111-4111-8111-111111111111';await db.query('insert into auth.users values($1)',[user]);await db.query("insert into public.game9k_progress_profiles(user_id,nickname,participation_points) values($1,'Sample',8)",[user]);
  await db.query("insert into public.game9k_play_starts(user_id,game_id,play_date) select $1,'game'||i,(clock_timestamp() at time zone 'UTC')::date-100-i from generate_series(1,3) i",[user]);await db.exec('set role service_role');
  const client=createClient('https://project.invalid','mock-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,opts)=>{
   calls++;const u=new URL(url);assert.equal(u.origin,'https://project.invalid');assert.equal(u.pathname,'/rest/v1/rpc/game9k_purge_old_play_starts_batch');const p=JSON.parse(opts.body);const n=(await db.query('select public.game9k_purge_old_play_starts_batch($1,$2) n',[p.p_before,p.p_limit])).rows[0].n;
   return calls===1?Response.json({message:'post-commit failure'},{status:503}):Response.json(n);
  }}});
  const r=await runFamilyRetentionPass({client,kind:'history',signal:sig(),batchSize:2,maxBatches:3});assert.deepEqual(r,{status:'unknown',batches:0,removed:0});assert.equal(calls,1);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from public.game9k_play_starts')).rows[0].n,1);assert.equal((await db.query('select participation_points from public.game9k_progress_profiles')).rows[0].participation_points,8);
 }finally{await db.close()}
});
test('browser invocation and synchronous abort fail closed without unhandled rejection',async()=>{
 const saved=global.window;try{global.window={};await assert.rejects(runFamilyRetentionPass({client:{rpc(){}},kind:'invitations',signal:sig()}),/Retention unavailable/)}finally{if(saved===undefined)delete global.window;else global.window=saved}
 const controller=new AbortController();const client={rpc:()=>{controller.abort();return {abortSignal:async()=>({data:1})}}};
 assert.deepEqual(await runFamilyRetentionPass({client,kind:'invitations',signal:controller.signal}),{status:'unknown',batches:0,removed:0});
});

test('unlink challenge pass is bounded and stops on uncertain outcomes',async()=>{
 const calls=[];const client=mock([{data:1},{error:{message:'private'}}],calls);
 const result=await runFamilyRetentionPass({client,kind:'unlink_challenges',signal:sig(),batchSize:1,maxBatches:4});
 assert.deepEqual(result,{status:'unknown',batches:1,removed:1});assert.equal(calls.length,2);
 for(const call of calls){assert.equal(call.name,'game9k_purge_expired_unlink_challenges_batch');assert.deepEqual(call.args,{p_limit:1})}
});
