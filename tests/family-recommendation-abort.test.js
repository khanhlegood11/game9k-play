'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {recommendGame}=require('../lib/family-recommend-actions');const {dismissRecommendation}=require('../lib/family-dismiss-actions');const {restoreSuppressedGame}=require('../lib/family-restore-actions');const {removeRecommendation}=require('../lib/family-remove-actions');
const userId='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',linkId='33333333-3333-4333-8333-333333333333',version='44444444-4444-4444-8444-444444444444',recommendationId='55555555-5555-4555-8555-555555555555';
const cases=[
 [recommendGame,{userId,epoch,linkId,version,gameId:'game1',presentation:'gentle'},'game9k_recommend_game','game9k_fence_family_suggestions'],
 [dismissRecommendation,{userId,epoch,recommendationId,version},'game9k_dismiss_recommendation','game9k_fence_dismiss_recommendation'],
 [restoreSuppressedGame,{userId,epoch,version,gameId:'game1'},'game9k_restore_suppressed_game','game9k_fence_suppressed_game'],
 [removeRecommendation,{userId,epoch,recommendationId,version},'game9k_remove_recommendation','game9k_fence_remove_recommendation'],
];
test('all recommendation mutations and fences stop waiting on abort, without retrying', {timeout:5000},async()=>{
 for(const [action,view,mutation,fence] of cases){
  const pending=[],calls=[];const client={rpc:(name,args)=>({abortSignal:signal=>{calls.push({name,args,signal});return new Promise((resolve,reject)=>pending.push({resolve,reject}))}})};
  const c=new AbortController();const request=action(client,view,true,c.signal);assert.equal(calls[0].name,mutation);c.abort();const uncertain=await request;assert.equal(uncertain.status,'unknown');assert.equal(uncertain.userId,userId);assert.equal(calls.length,1);
  const f=new AbortController();const first=uncertain.reconcile(f.signal);assert.equal(calls[1].name,fence);assert.deepEqual(await uncertain.reconcile(new AbortController().signal),{status:'unknown'});f.abort();assert.deepEqual(await first,{status:'unknown'});
  // Late mutation success and fence failure are ignored. A fence may still have committed.
  pending[0].resolve({data:null});pending[1].reject(Error('private'));await new Promise(r=>setImmediate(r));assert.equal(calls.length,2);
  const next=uncertain.reconcile(new AbortController().signal);assert.equal(calls.length,3);pending[2].resolve({data:true});assert.ok(['fenced','observed'].includes((await next).status));assert.deepEqual(await uncertain.reconcile(new AbortController().signal),{status:'unknown'});
 }
});
test('rejects malformed or pre-aborted signals before dispatch',async()=>{
 for(const [action,view] of cases){let calls=0;const client={rpc(){calls++}};await assert.rejects(action(client,view,true,{aborted:false}));const c=new AbortController();c.abort();await assert.rejects(action(client,view,true,c.signal));assert.equal(calls,0)}
});
test('RPC listener cleanup handles immediate failure, synchronous abort and successful result',async()=>{
 const {recommendationRpc}=require('../lib/family-recommendation-rpc');
 for(const mode of ['throw','abort','success']){const c=new AbortController();let adds=0,removes=0;const signal={get aborted(){return c.signal.aborted},addEventListener(...a){adds++;c.signal.addEventListener(...a)},removeEventListener(...a){removes++;c.signal.removeEventListener(...a)}};
  const client={rpc(){if(mode==='throw')throw Error('private');if(mode==='abort')c.abort();return {abortSignal:()=>Promise.resolve({data:null})}}};
  if(mode==='success')assert.equal(await recommendationRpc(client,'test',{},signal),null);else await assert.rejects(recommendationRpc(client,'test',{},signal),/Recommendation unavailable/);
  assert.equal(adds,1);assert.equal(removes,1);
 }
});
