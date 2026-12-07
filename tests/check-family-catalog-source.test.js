'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');const {checkCatalogSource,createGithubCliFetch}=require('../scripts/check-family-catalog-source');
const sha='a'.repeat(40),prefix='/repos/khanhlegood2/giochi-playcombo/contents/';const files=['index.html','scripts/catalog-maintenance.js','scripts/prepare-next.js','app/api/progress-label-catalog-manifest/route.js','lib/progress-catalog-label-provenance.js','lib/progress-game-key.js'];
function runner(transform=(name,buffer)=>buffer.toString('base64')){const calls=[];const run=(command,args,opts,cb)=>{calls.push({command,args,opts});assert.equal(command,'gh');assert.deepEqual(args.slice(2),['--jq','.content']);assert.ok(args[1].startsWith(prefix)&&args[1].endsWith(`?ref=${sha}`));const name=args[1].slice(prefix.length).split('?')[0];assert.ok(files.includes(name));assert.equal(opts.timeout,15000);assert.equal(opts.maxBuffer,6*1024*1024);assert.ok(opts.signal);queueMicrotask(()=>{try{cb(null,transform(name,fs.readFileSync(name))+'\n','')}catch(e){cb(e)}})};return {calls,run}}
test('read-only diagnostic verifies the complete local catalog and six pinned GitHub files',async()=>{
 const f=runner(),games=require('../data/games.json'),result=await checkCatalogSource({sha,games,fetchImpl:createGithubCliFetch(sha,f.run)});assert.deepEqual(result,{sha,count:games.length});assert.equal(f.calls.length,6);assert.deepEqual(f.calls.map(x=>x.args[1].slice(prefix.length).split('?')[0]).sort(),[...files].sort());assert.ok(f.calls.every(x=>!x.args.join(' ').includes('Bearer')));
});
test('base64 byte decoding preserves backslash escapes and rejects invalid text or source edits',async()=>{
 const f=runner(),opts={method:'GET',redirect:'error',headers:{Accept:'application/vnd.github.raw+json'},signal:AbortSignal.timeout(5000)};const url=`https://api.github.com${prefix}lib/progress-catalog-label-provenance.js?ref=${sha}`,body=await (await createGithubCliFetch(sha,f.run)(url,opts)).text();assert.ok(body.includes('\\u0000-\\u001f'));assert.ok(!body.includes('^@-^_'));
 for(const output of ['','%%%%','null\n!','YQ=','YR==']){const bad=runner(()=>output);await assert.rejects(createGithubCliFetch(sha,bad.run)(url,opts))}
 const changed=runner((name,data)=>name==='lib/progress-game-key.js'?Buffer.from('changed').toString('base64'):data.toString('base64'));await assert.rejects(checkCatalogSource({sha,games:require('../data/games.json'),fetchImpl:createGithubCliFetch(sha,changed.run)}));
});
test('fixed paths, full lowercase commit and locally verified catalog are mandatory',async()=>{
 const f=runner(),fetch=createGithubCliFetch(sha,f.run),opts={method:'GET',redirect:'error',headers:{Accept:'application/vnd.github.raw+json'},signal:AbortSignal.timeout(5000)};
 for(const url of ['https://evil.example/','https://api.github.com/repos/other/repo/contents/index.html?ref='+sha,'https://api.github.com'+prefix+'index.html?ref=main','https://api.github.com'+prefix+'secrets?ref='+sha,'https://api.github.com'+prefix+'index.html?ref='+sha+'#fragment'])await assert.rejects(fetch(url,opts));
 assert.equal(f.calls.length,0);assert.throws(()=>createGithubCliFetch('main',f.run));await assert.rejects(checkCatalogSource({sha,games:[{url:'https://example.com/a',titolo:'A'}],fetchImpl:fetch}));
});
test('gh failure and cancellation are generic and do not expose subprocess output',async()=>{
 const opts={method:'GET',redirect:'error',headers:{Accept:'application/vnd.github.raw+json'},signal:AbortSignal.timeout(5000)},url=`https://api.github.com${prefix}index.html?ref=${sha}`;let calls=0;const run=(cmd,args,o,cb)=>{calls++;cb(Error('secret diagnostic'),'private stdout','secret stderr')};await assert.rejects(createGithubCliFetch(sha,run)(url,opts),e=>e.message==='Catalog source check unavailable'&&!e.stack.includes('secret'));
 const control=new AbortController();control.abort();await assert.rejects(createGithubCliFetch(sha,run)(url,{...opts,signal:control.signal}));assert.equal(calls,1);
});
