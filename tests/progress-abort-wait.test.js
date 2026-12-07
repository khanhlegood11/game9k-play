'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const {waitForAbortable}=require('../lib/progress-abort-wait');
test('local wait cleans up listeners for success, failure and abort',async()=>{
 for(const mode of ['success','failure','abort']){
  const c=new AbortController();let adds=0,removes=0;const s={get aborted(){return c.signal.aborted},addEventListener(...a){adds++;c.signal.addEventListener(...a)},removeEventListener(...a){removes++;c.signal.removeEventListener(...a)}};
  const pending=waitForAbortable(s,()=>mode==='success'?42:mode==='failure'?Promise.reject(Error('private')):new Promise(()=>{}));
  if(mode==='abort')c.abort();if(mode==='success')assert.equal(await pending,42);else await assert.rejects(pending);
  assert.equal(adds,1);assert.equal(removes,1);
 }
});
test('abort before scheduled operation prevents dispatch, and late rejection is consumed',async()=>{
 const a=new AbortController();let calls=0;const pending=waitForAbortable(a.signal,()=>{calls++;return true});a.abort();await assert.rejects(pending);assert.equal(calls,0);
 let reject,started;const waiting=new Promise(r=>started=r),b=new AbortController();const late=waitForAbortable(b.signal,()=>{started();return new Promise((_,r)=>reject=r)});await waiting;b.abort();await assert.rejects(late);reject(Error('private'));await new Promise(r=>setImmediate(r));
});
