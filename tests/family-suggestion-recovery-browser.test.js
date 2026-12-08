'use strict';
// Optional real-browser integration; never contacts Supabase or a public host.
// FAMILY_TEST_CHROMIUM must point to a local Chromium executable.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const executable=process.env.FAMILY_TEST_CHROMIUM;
const capture={userId:'11111111-1111-4111-8111-111111111111',epoch:'22222222-2222-4222-8222-222222222222',linkId:'33333333-3333-4333-8333-333333333333',version:'44444444-4444-4444-8444-444444444444'};
function bundle(){
 const modules=['family-suggestion-recovery','family-suggestion-recovery-journal','family-suggestion-version-fence','family-recommendation-rpc','progress-abort-wait'];let s='const modules={},cache={};\n';for(const name of modules){const code=fs.readFileSync(path.join(__dirname,'..','lib',name+'.js'),'utf8');s+=`modules[${JSON.stringify('./'+name)}]=function(module,exports,require){\n${code}\n};\n`}return s+`function req(id){if(!cache[id]){const m={exports:{}};cache[id]=m;modules[id](m,m.exports,req)}return cache[id].exports};window.openJournal=req('./family-suggestion-recovery-journal').openSuggestionRecoveryJournal;window.recover=req('./family-suggestion-recovery').recoverSuggestion;`;
}
test('real Chromium serializes two tab recoveries and preserves same-origin journal across reload', {skip:!executable,timeout:30000},async()=>{
 const {chromium}=require('playwright-core'),script=bundle();const server=http.createServer((request,response)=>{response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});response.end('<!doctype html><meta charset="utf-8"><title>Local recovery test</title><script>'+script+'</script>')});let browser,context,isolated;
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});context=await browser.newContext();isolated=await browser.newContext();const first=await context.newPage(),second=await context.newPage(),third=await isolated.newPage(),url=`http://127.0.0.1:${server.address().port}/`;
  await Promise.all([first.goto(url),second.goto(url),third.goto(url)]);
  const record=await first.evaluate(async c=>{const journal=await openJournal();const r=await journal.reserve(c);journal.close();return r},capture);await first.reload();
  assert.deepEqual(await first.evaluate(async c=>{const j=await openJournal();const r=await j.read(c.userId,c.linkId);j.close();return r},capture),record);
  assert.equal(await third.evaluate(async c=>{const j=await openJournal();const r=await j.read(c.userId,c.linkId);j.close();return r},capture),null);
  await first.evaluate(async c=>{window.j=await openJournal();window.calls=[];window.done=null;window.client={rpc(name,args){calls.push({name,args});return {abortSignal(){return new Promise(r=>window.finishFence=r)}}}};window.pending=recover({locks:navigator.locks,journal:j,client,getVerified:()=>({verified:true,...c}),signal:new AbortController().signal}).then(x=>window.done=x)},capture);
  await first.waitForFunction(()=>typeof window.finishFence==='function');
  await second.evaluate(async c=>{window.j=await openJournal();window.calls=[];window.done=null;window.client={rpc(name,args){calls.push({name,args});return {abortSignal(){return Promise.resolve({data:true})}}}};window.pending=recover({locks:navigator.locks,journal:j,client,getVerified:()=>({verified:true,...c}),signal:new AbortController().signal}).then(x=>window.done=x)},capture);
  await second.waitForFunction(async()=>{const locks=await navigator.locks.query();return locks.pending.some(x=>x.name.startsWith('game9k-suggestion-v1:'))});
  assert.equal(await second.evaluate(()=>window.calls.length),0);await first.evaluate(()=>window.finishFence({data:true}));
  await Promise.all([first.waitForFunction(()=>window.done!==null),second.waitForFunction(()=>window.done!==null)]);
  assert.deepEqual(await first.evaluate(()=>window.done),{status:'fenced',available:true});assert.deepEqual(await second.evaluate(()=>window.done),{status:'missing'});assert.equal(await first.evaluate(()=>window.calls.length),1);assert.equal(await second.evaluate(()=>window.calls.length),0);assert.deepEqual(await first.evaluate(()=>window.calls[0].args),{p_link_id:capture.linkId,p_expected_user_id:capture.userId,p_progress_epoch:capture.epoch,p_suggestion_version:capture.version});
  await Promise.all([first.evaluate(()=>window.j.close()),second.evaluate(()=>window.j.close())]);
 }finally{await isolated?.close();await context?.close();await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
test('real Chromium aborts a queued lock without dispatch and preserves journal', {skip:!executable,timeout:30000},async()=>{
 const {chromium}=require('playwright-core'),script=bundle(),server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Local recovery test</title><script>'+script+'</script>')});let browser,ctx;
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});ctx=await browser.newContext();const a=await ctx.newPage(),b=await ctx.newPage(),url=`http://127.0.0.1:${server.address().port}/`;await Promise.all([a.goto(url),b.goto(url)]);
  await a.evaluate(async c=>{window.j=await openJournal();await j.reserve(c);window.lockDone=navigator.locks.request(`game9k-suggestion-v1:${c.userId}:${c.linkId}`,{mode:'exclusive'},()=>new Promise(r=>window.releaseLock=r))},capture);await a.waitForFunction(()=>typeof window.releaseLock==='function');
  await b.evaluate(async c=>{window.j=await openJournal();window.ctrl=new AbortController();window.calls=0;window.result=null;window.resultPromise=recover({locks:navigator.locks,journal:j,client:{rpc(){window.calls++;throw Error('must not call')}},getVerified:()=>({verified:true,...c}),signal:ctrl.signal}).then(x=>window.result=x)},capture);
  await b.waitForFunction(async()=>{const q=await navigator.locks.query();return q.pending.some(x=>x.name.startsWith('game9k-suggestion-v1:'))});await b.evaluate(()=>window.ctrl.abort());await b.waitForFunction(()=>window.result!==null);assert.deepEqual(await b.evaluate(()=>window.result),{status:'unknown'});assert.equal(await b.evaluate(()=>window.calls),0);assert.ok(await b.evaluate(async c=>await j.read(c.userId,c.linkId),capture));await a.evaluate(()=>window.releaseLock());await a.evaluate(async()=>{await window.lockDone;j.close()});await b.evaluate(()=>j.close());
 }finally{await ctx?.close();await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
test('real Chromium keeps journal after an in-flight abort and late successful reply', {skip:!executable,timeout:30000},async()=>{
 const {chromium}=require('playwright-core'),script=bundle(),server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Local recovery test</title><script>'+script+'</script>')});let browser,ctx;
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});browser=await chromium.launch({executablePath:executable,headless:true,args:['--no-sandbox']});ctx=await browser.newContext();const page=await ctx.newPage(),url=`http://127.0.0.1:${server.address().port}/`;await page.goto(url);
  const saved=await page.evaluate(async c=>{window.j=await openJournal();const r=await j.reserve(c);window.ctrl=new AbortController();window.done=null;window.pending=recover({locks:navigator.locks,journal:j,client:{rpc(){return {abortSignal(){return new Promise(r=>window.finishFence=r)}}}},getVerified:()=>({verified:true,...c}),signal:ctrl.signal}).then(x=>window.done=x);return r},capture);
  await page.waitForFunction(()=>typeof window.finishFence==='function');await page.evaluate(()=>window.ctrl.abort());await page.waitForFunction(()=>window.done!==null);assert.deepEqual(await page.evaluate(()=>window.done),{status:'unknown'});await page.evaluate(()=>window.finishFence({data:true}));await page.reload();assert.deepEqual(await page.evaluate(async c=>{const j=await openJournal();const r=await j.read(c.userId,c.linkId);j.close();return r},capture),saved);
 }finally{await ctx?.close();await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
