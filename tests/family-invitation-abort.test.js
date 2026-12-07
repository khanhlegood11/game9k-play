'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {changeInvitations}=require('../lib/family-invitation-actions');const {previewInvitation,acceptInvitation}=require('../lib/family-accept-actions');
const user='11111111-1111-4111-8111-111111111111',epoch='22222222-2222-4222-8222-222222222222',version='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444',code='a'.repeat(64);
const sig=()=>new AbortController().signal;const view={userId:user,epoch,version},accept={...view,code,role:'parent',nickname:'Sample',nicknameVersion:id};
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j});return {promise,resolve,reject}};

test('aborted creation, cancellation and acceptance return unknown without retry or bearer leakage',{timeout:3000},async()=>{
 for(const action of ['create','cancel','accept']){
  const d=deferred(),c=new AbortController();let calls=0,seen;
  const client={rpc:(name,args)=>({abortSignal:signal=>{calls++;seen={name,args,signal};return d.promise}})};
  const pending=action==='accept'?acceptInvitation(client,accept,true,c.signal):changeInvitations(client,view,action,true,c.signal,'player');c.abort();const result=await pending;
  assert.equal(result.status,'unknown');assert.equal(result.userId,user);assert.equal('code' in result,false);assert.equal('linkId' in result,false);assert.equal(calls,1);assert.equal(seen.signal.aborted,true);
  d.resolve({data:action==='create'?code:action==='accept'?id:null});await new Promise(r=>setImmediate(r));assert.equal(calls,1);
 }
});
test('aborted preview does not expose a late nickname or bearer; late errors are swallowed',{timeout:3000},async()=>{
 const d=deferred(),c=new AbortController();let calls=0;const client={rpc:()=>({abortSignal:()=>{calls++;return d.promise}})};
 const result=previewInvitation(client,{...view,code},c.signal);c.abort();await assert.rejects(result,/Invitation unavailable/);d.reject(Error('private'));await new Promise(r=>setImmediate(r));assert.equal(calls,1);
});
test('aborted fence permits a later fence without accepting the old late reply',{timeout:3000},async()=>{
 for(const type of ['create','accept']){
  const d=deferred();let calls=0;const client={rpc:()=>({abortSignal:()=>{calls++;return calls===1?Promise.resolve({error:{}}):calls===2?d.promise:Promise.resolve({data:1})}})};
  const result=type==='create'?await changeInvitations(client,view,'create',true,sig(),'player'):await acceptInvitation(client,accept,true,sig());
  const c=new AbortController(),first=result.reconcile(c.signal);c.abort();assert.deepEqual(await first,{status:'unknown'});
  const observed=await result.reconcile(sig());assert.deepEqual(observed,type==='create'?{status:'observed',userId:user,pendingCount:1}:{status:'fenced',userId:user});
  d.resolve({data:0});await new Promise(r=>setImmediate(r));assert.deepEqual(await result.reconcile(sig()),{status:'unknown'});assert.equal(calls,3);
 }
});
test('aborts before dispatch and listeners are removed across outcomes',async()=>{
 for(const mode of ['success','failure','abort']){
  const c=new AbortController();let adds=0,removes=0;const s={get aborted(){return c.signal.aborted},addEventListener(...args){adds++;c.signal.addEventListener(...args)},removeEventListener(...args){removes++;c.signal.removeEventListener(...args)}};
  const client={rpc:()=>({abortSignal:()=>mode==='abort'?new Promise(()=>{}):Promise.resolve(mode==='success'?{data:code}:{error:{}})})};
  const pending=changeInvitations(client,view,'create',true,s,'player');if(mode==='abort')c.abort();const value=await pending;assert.equal(value.status,mode==='success'?'created':'unknown');assert.equal(adds,1);assert.equal(removes,1);
 }
 const c=new AbortController();let dispatched=0;const client={rpc:()=>{c.abort();return {abortSignal:()=>{dispatched++;return Promise.resolve({data:code})}}}};
 assert.equal((await changeInvitations(client,view,'create',true,c.signal,'player')).status,'unknown');assert.equal(dispatched,0);
 await assert.rejects(changeInvitations(client,view,'create',true,{aborted:false},'player'),/Invitation unavailable/);
});
