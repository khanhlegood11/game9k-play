'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {captureAdminReview,prepareAdminGameReview,decideAdminGameReview}=require('../lib/family-curation-admin-actions');
const userId='11111111-1111-4111-8111-111111111111',gameId='a'.repeat(64),catalogSha='1'.repeat(40),catalogEpoch='22222222-2222-4222-8222-222222222222',intentVersion='33333333-3333-4333-8333-333333333333',revision='44444444-4444-4444-8444-444444444444';
const view={userId,gameId,catalogSha,catalogEpoch,reviewRevision:null,intentVersion};const sig=()=>new AbortController().signal;
test('preparation validates exactly one server snapshot and captures immutable identifiers',async()=>{
 const row={catalog_sha:catalogSha,catalog_epoch:catalogEpoch,review_revision:null,approved:null,intent_version:intentVersion};let calls=0;
 const client={rpc:(name,args)=>({abortSignal:async()=>{calls++;assert.equal(name,'game9k_admin_prepare_family_review');assert.deepEqual(args,{p_game_id:gameId,p_expected_user_id:userId});return {data:[row]}}})};
 const prepared=await prepareAdminGameReview(client,{userId,gameId},sig());assert.ok(Object.isFrozen(prepared));assert.deepEqual(prepared,{...view,approved:null});
 for(const value of [null,[],[row,row],[{...row,intent_version:'bad'}],[{...row,approved:'true'}]]){const c={rpc:()=>({abortSignal:async()=>({data:value})})};await assert.rejects(prepareAdminGameReview(c,{userId,gameId},sig()))}
 assert.equal(calls,1);assert.throws(()=>captureAdminReview({...view,reviewRevision:undefined}));
});
test('decision requires explicit action and fences an uncertain abort without retrying',async()=>{
 let resolve;const calls=[];const client={rpc:(name,args)=>({abortSignal:()=>{calls.push({name,args});return new Promise(r=>resolve=r)}})};
 await assert.rejects(decideAdminGameReview(client,view,true,'review',false,sig()));await assert.rejects(decideAdminGameReview(client,view,true,'  ',true,sig()));assert.equal(calls.length,0);
 const c=new AbortController(),changed={...view};const pending=decideAdminGameReview(client,changed,true,'Reviewed',true,c.signal);changed.userId='55555555-5555-4555-8555-555555555555';c.abort();const r=await pending;assert.equal(r.status,'unknown');assert.equal(r.userId,userId);assert.equal(calls.length,1);resolve({data:revision});await new Promise(r=>setImmediate(r));
 const fence=r.reconcile(sig());assert.deepEqual(await r.reconcile(sig()),{status:'unknown'});assert.equal(calls[1].name,'game9k_admin_fence_family_review');assert.deepEqual(calls[1].args,{p_game_id:gameId,p_expected_user_id:userId});resolve({data:true});assert.deepEqual(await fence,{status:'fenced',userId,gameId,exists:true});assert.deepEqual(await r.reconcile(sig()),{status:'unknown'});assert.equal(calls.length,2);
});
test('aborted fence stays unknown and a late fence response cannot overwrite a newer observation',async()=>{
 let firstReject,secondResolve;let fenceCalls=0;const client={rpc:name=>({abortSignal:()=>{
  if(name==='game9k_admin_decide_family_review')return Promise.reject(Error('private'));
  fenceCalls++;return fenceCalls===1?new Promise((_,reject)=>{firstReject=reject}):new Promise(resolve=>{secondResolve=resolve});
 }})};
 const unknown=await decideAdminGameReview(client,view,false,'Checked',true,sig());assert.equal(unknown.status,'unknown');const c=new AbortController(),first=unknown.reconcile(c.signal);c.abort();assert.deepEqual(await first,{status:'unknown'});
 const second=unknown.reconcile(sig());secondResolve({data:true});assert.equal((await second).status,'fenced');firstReject(Error('late private failure'));await new Promise(r=>setImmediate(r));assert.equal(fenceCalls,2);assert.deepEqual(await unknown.reconcile(sig()),{status:'unknown'});
});
test('installed Supabase builders send only captured review fields over simulated HTTP',async()=>{
 const {createClient}=require('@supabase/supabase-js');const seen=[];const client=createClient('https://project.invalid','mock-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=> 'mock-admin-jwt',global:{fetch:async(url,opts)=>{const name=new URL(url).pathname.split('/').at(-1),body=JSON.parse(opts.body);seen.push({name,body,auth:new Headers(opts.headers).get('authorization')});if(name==='game9k_admin_prepare_family_review')return Response.json([{catalog_sha:catalogSha,catalog_epoch:catalogEpoch,review_revision:null,intent_version:intentVersion,approved:null}]);return Response.json(revision)}}});
 const prepared=await prepareAdminGameReview(client,{userId,gameId},sig());const result=await decideAdminGameReview(client,prepared,true,'Checked',true,sig());assert.deepEqual(result,{status:'confirmed',userId,gameId,revision});
 assert.deepEqual(seen,[{name:'game9k_admin_prepare_family_review',body:{p_game_id:gameId,p_expected_user_id:userId},auth:'Bearer mock-admin-jwt'},{name:'game9k_admin_decide_family_review',body:{p_game_id:gameId,p_expected_user_id:userId,p_catalog_sha:catalogSha,p_catalog_epoch:catalogEpoch,p_previous_revision:null,p_intent_version:intentVersion,p_approved:true,p_note:'Checked'},auth:'Bearer mock-admin-jwt'}]);
});
