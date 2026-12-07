'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {captureNicknameEdit,changeProgressNickname}=require('../lib/progress-nickname-actions');
const user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',version='33333333-3333-4333-8333-333333333333',next='44444444-4444-4444-8444-444444444444';
const sig=()=>new AbortController().signal;const view={userId:user,epoch,version};
function mock(results,calls=[]){return {rpc:(name,args)=>({abortSignal:async signal=>{calls.push({name,args,signal});return results.shift()}})}}
test('requires explicit confirmation and a valid captured user epoch and revision',async()=>{
 const captured=captureNicknameEdit(view);assert.deepEqual(captured,view);assert.ok(Object.isFrozen(captured));
 for(const bad of [undefined,{}, {...view,userId:'invalid'},{...view,epoch:null},{...view,version:'bad'}])assert.throws(()=>captureNicknameEdit(bad),/Nickname unavailable/);
 const calls=[],client=mock([{data:null}],calls);
 for(const value of ['', '  ', '\u00a0', 'x'.repeat(41),'bad\nname','bad\u0085name','\ud800'])await assert.rejects(changeProgressNickname(client,captured,value,true,sig()),/Nickname unavailable/);
 await assert.rejects(changeProgressNickname(client,captured,'Valid',false,sig()),/Nickname unavailable/);
 const aborted=new AbortController();aborted.abort();await assert.rejects(changeProgressNickname(client,captured,'Valid',true,aborted.signal),/Nickname unavailable/);assert.equal(calls.length,0);
 assert.deepEqual(await changeProgressNickname(client,captured,'  🐱 Name  ',true,sig()),{status:'confirmed',userId:user});
 assert.deepEqual(calls[0].args,{p_nickname:'🐱 Name',p_expected_user_id:user,p_progress_epoch:epoch,p_nickname_revision:version});assert.equal(calls[0].name,'game9k_set_progress_nickname');
});
test('uncertain response fences instead of automatically retrying; observation is not proof of the cause',async()=>{
 const calls=[],client=mock([{error:{message:'secret'}},{error:{message:'secret'}},{data:[{nickname:'Current',nickname_revision:next}]}],calls);
 const result=await changeProgressNickname(client,view,'Proposed',true,sig());assert.equal(result.status,'unknown');
 assert.deepEqual(await result.reconcile(sig()),{status:'unknown'});
 assert.deepEqual(await result.reconcile(sig()),{status:'observed',userId:user,nickname:'Current',version:next});
 assert.deepEqual(await result.reconcile(sig()),{status:'unknown'});
 assert.deepEqual(calls.map(c=>c.name),['game9k_set_progress_nickname','game9k_fence_progress_nickname','game9k_fence_progress_nickname']);
 assert.deepEqual(calls[1].args,{p_expected_user_id:user,p_progress_epoch:epoch});
});
test('invalid fence results, abort and concurrent reconciliation remain unknown',async()=>{
 for(const rows of [null,[],[{},{}],[{nickname:'',nickname_revision:next}],[{nickname:'bad\n',nickname_revision:next}],[{nickname:'name',nickname_revision:'bad'}]]){
  const c=mock([{data:'wrong'}, {data:rows}]);const r=await changeProgressNickname(c,view,'Test',true,sig());assert.deepEqual(await r.reconcile(sig()),{status:'unknown'});
 }
 let resolve;const waiting=new Promise(r=>{resolve=r});let count=0;const client={rpc:()=>({abortSignal:async()=>{count++;return count===1?{error:{}}:waiting}})};
 const r=await changeProgressNickname(client,view,'Test',true,sig());const controller=new AbortController(),pending=r.reconcile(controller.signal);
 assert.deepEqual(await r.reconcile(sig()),{status:'unknown'});controller.abort();resolve({data:[{nickname:'Test',nickname_revision:next}]});assert.deepEqual(await pending,{status:'unknown'});assert.equal(count,2);
});
