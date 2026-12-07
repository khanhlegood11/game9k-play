'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');const {readVerifiedProgressCatalogLabels}=require('../lib/progress-catalog-label-server');const {createProgressCatalogLabelManifest}=require('../lib/progress-catalog-label-provenance');const {labelCuratedCatalogPage}=require('../lib/family-curated-catalog-labels');const {progressGameKey}=require('../lib/progress-game-key');const {webcrypto}=require('node:crypto');
const token='mock-secret-not-real',sha='a'.repeat(40),project='prj_hZnPV1tZXSslH47FeBGAiuEqhzdG',team='team_qwBoqvYG76EyIovfuBjjcseT',host='game9k-play.vercel.app',repo='https://api.github.com/repos/khanhlegood2/giochi-playcombo/contents/';
const alias={alias:host,projectId:project,deploymentId:'dpl_123',deployment:{id:'dpl_123'},deletedAt:null};const deployment={id:'dpl_123',projectId:project,ownerId:team,readyState:'READY',readySubstate:'PROMOTED',target:'production',source:'git',deletedAt:null,aliasAssigned:true,aliasError:null,alias:[host],gitSource:{type:'github',ref:'main',repoId:1484901745,sha},meta:{githubHost:'github.com',githubCommitOrg:'khanhlegood2',githubCommitRepo:'giochi-playcombo',githubCommitRepoId:'1484901745',githubCommitRef:'main',githubCommitSha:sha}};
const files={'index.html':fs.readFileSync('index.html'),'scripts/catalog-maintenance.js':fs.readFileSync('scripts/catalog-maintenance.js'),'scripts/prepare-next.js':fs.readFileSync('scripts/prepare-next.js')};
function fixture({alterAlias=x=>x,alterDeployment=x=>x,alterManifest=x=>x,alterSource=(name,data)=>data}={}){let aliases=0;const calls=[];const manifest=createProgressCatalogLabelManifest(require('../data/games.json'),{id:'dpl_123',sha,branch:'main',environment:'production'});
 const fetchImpl=async(url,opts)=>{calls.push({url,opts});assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.ok(opts.signal);assert.ok(!url.includes(token));
  if(url.startsWith('https://api.vercel.com/')){assert.equal(opts.headers.Authorization,`Bearer ${token}`);if(url.includes('/aliases/'))return Response.json(alterAlias({...alias},++aliases));return Response.json(alterDeployment({...deployment}));}
  assert.equal(opts.headers.Authorization,undefined);
  if(url===`https://${host}/api/progress-label-catalog-manifest/`)return alterManifest(manifest);
  assert.ok(url.startsWith(repo));assert.ok(url.endsWith(`?ref=${sha}`));const name=url.slice(repo.length).split('?')[0];assert.ok(Object.hasOwn(files,name));return new Response(alterSource(name,files[name]),{headers:{'content-type':'application/vnd.github.raw+json'}});
 };return {calls,fetchImpl}}
const goodManifest=manifest=>Response.json(manifest);
test('server composition confines credential to Vercel and compares bounded fixed-origin responses',async()=>{
 const f=fixture({alterManifest:goodManifest}),result=await readVerifiedProgressCatalogLabels({token,fetchImpl:f.fetchImpl});assert.equal(result.catalogSha,sha);assert.equal(result.games.length,require('../data/games.json').length);assert.equal(f.calls.length,8);assert.equal(f.calls.filter(c=>c.url.startsWith('https://api.vercel.com/')).length,4);assert.ok(Object.isFrozen(result));const game=result.games[0],key=await progressGameKey(game.url,webcrypto),epoch='11111111-1111-4111-8111-111111111111',revision='22222222-2222-4222-8222-222222222222';const labels=await labelCuratedCatalogPage({page:{status:'ok',items:[{gameId:key,catalogSha:sha,curationEpoch:epoch,reviewRevision:revision}]},...result,cryptoApi:webcrypto});assert.equal(labels[0].title,game.titolo.trim());assert.equal('url' in labels[0],false);
});
test('unpromoted or changed deployment, changed source and unavailable label manifest all fail closed',async()=>{
 const cases=[{alterDeployment:d=>({...d,readySubstate:'STAGED'})},{alterAlias:(a,n)=>n===2?{...a,redirect:'elsewhere.invalid'}:a},{alterSource:(name,data)=>name==='scripts/prepare-next.js'?Buffer.from('changed'):data},{alterManifest:()=>new Response('missing',{status:404})},{alterManifest:()=>Response.redirect('https://other.invalid')},{alterManifest:()=>new Response('{',{headers:{'content-type':'application/json'}})},{alterManifest:m=>{const changed=structuredClone(m);changed.games[0].titolo+='!';return Response.json(changed)}},{alterManifest:()=>new Response('{}',{headers:{'content-type':'application/json','content-length':String(25*1024*1024)}})}];
 for(const configure of cases){const f=fixture({alterManifest:goodManifest,...configure});await assert.rejects(readVerifiedProgressCatalogLabels({token,fetchImpl:f.fetchImpl}),e=>e.message==='Catalog label verification unavailable'&&!e.stack.includes(token));}
});
test('errors and bad credentials do not leak tokens, bodies or network exceptions',async()=>{
 await assert.rejects(readVerifiedProgressCatalogLabels({token:'bad token',fetchImpl:async()=>{throw Error('should not call')}}),/Catalog label verification unavailable/);
 await assert.rejects(readVerifiedProgressCatalogLabels({token,fetchImpl:async()=>{throw Error(`private ${token}`)}}),e=>e.message==='Catalog label verification unavailable'&&!e.stack.includes(token));
});
test('deadline settles a stalled fetch and a late response cannot trigger later phases',{timeout:5000},async()=>{
 let resolve,seenSignal,calls=0,cancelled=false;const fetchImpl=(url,opts)=>{calls++;seenSignal=opts.signal;return new Promise(r=>resolve=r)};
 const pending=readVerifiedProgressCatalogLabels({token,fetchImpl,timeoutMs:40});await new Promise(r=>setImmediate(r));await assert.rejects(pending,/Catalog label verification unavailable/);assert.equal(seenSignal.aborted,true);assert.equal(calls,1);
 const body=new ReadableStream({cancel(){cancelled=true}});resolve(new Response(body,{headers:{'content-type':'application/json'}}));await new Promise(r=>setImmediate(r));assert.equal(cancelled,true);assert.equal(calls,1);
});
test('deadline stops a blocked response body and fences later Vercel requests',{timeout:5000},async()=>{
 let stream,calls=0,seenSignal;const fetchImpl=async(url,opts)=>{calls++;seenSignal=opts.signal;return new Response(new ReadableStream({start(c){stream=c}}),{headers:{'content-type':'application/json'}})};
 const pending=readVerifiedProgressCatalogLabels({token,fetchImpl,timeoutMs:40});await assert.rejects(pending,/Catalog label verification unavailable/);assert.equal(seenSignal.aborted,true);assert.equal(calls,1);stream.enqueue(new TextEncoder().encode(JSON.stringify(alias)));stream.close();await new Promise(r=>setImmediate(r));assert.equal(calls,1);
});
test('caller cancellation is honored and removed listeners do not affect a later independent request',{timeout:5000},async()=>{
 const already=new AbortController();already.abort();let calls=0;await assert.rejects(readVerifiedProgressCatalogLabels({token,signal:already.signal,fetchImpl:()=>{calls++}}),/Catalog label verification unavailable/);assert.equal(calls,0);
 const control=new AbortController();let resolve;const pending=readVerifiedProgressCatalogLabels({token,signal:control.signal,fetchImpl:()=>{calls++;return new Promise(r=>resolve=r)}});await new Promise(r=>setImmediate(r));control.abort();await assert.rejects(pending,/Catalog label verification unavailable/);resolve(Response.json(alias));await new Promise(r=>setImmediate(r));assert.equal(calls,1);
 const f=fixture({alterManifest:goodManifest});assert.equal((await readVerifiedProgressCatalogLabels({token,fetchImpl:f.fetchImpl})).catalogSha,sha);assert.equal(f.calls.length,8);
 for(const timeoutMs of [0,-1,60001,NaN,1.5])await assert.rejects(readVerifiedProgressCatalogLabels({token,fetchImpl:f.fetchImpl,timeoutMs}),/Catalog label verification unavailable/);
});
test('a timed-out manifest cannot start GitHub reads even if its response eventually arrives',{timeout:5000},async()=>{
 const f=fixture({alterManifest:goodManifest});let release,seen;const delayed=(url,opts)=>{if(url===`https://${host}/api/progress-label-catalog-manifest/`){seen=opts.signal;return new Promise(r=>release=()=>r(goodManifest(createProgressCatalogLabelManifest(require('../data/games.json'),{id:'dpl_123',sha,branch:'main',environment:'production'}))))}return f.fetchImpl(url,opts)};
 const pending=readVerifiedProgressCatalogLabels({token,fetchImpl:delayed,timeoutMs:40});await assert.rejects(pending,/Catalog label verification unavailable/);assert.ok(seen.aborted);release();await new Promise(r=>setImmediate(r));assert.equal(f.calls.length,2);assert.ok(f.calls.every(c=>c.url.startsWith('https://api.vercel.com/')));
});
