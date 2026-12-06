const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
const {readGithubSourceCatalog,readProductionCatalogManifest}=require('../lib/progress-catalog-readers');
const {syncProgressCatalog}=require('../lib/progress-catalog-sync');
const {createProgressCatalogManifest}=require('../lib/progress-catalog-manifest');
const games=require('../data/games.json');
const sha='a'.repeat(40), repo='https://api.github.com/repos/khanhlegood2/giochi-playcombo/contents/';
const files={'index.html':fs.readFileSync('index.html'),'scripts/catalog-maintenance.js':fs.readFileSync('scripts/catalog-maintenance.js'),'scripts/prepare-next.js':fs.readFileSync('scripts/prepare-next.js')};
const deployment={id:'dpl_123',projectId:'prj_123',alias:'game9k-play.vercel.app',state:'READY',environment:'production',branch:'main',sha};
function sourceFetch(transform=(name,bytes)=>bytes) {
 const calls=[];
 const fetch=async(url,opts)=>{
  calls.push({url,opts}); assert.ok(url.startsWith(repo)); assert.match(url,new RegExp(`\\?ref=${sha}$`));
  assert.equal(opts.redirect,'error'); assert.equal(opts.cache,'no-store'); assert.ok(opts.signal); assert.equal(opts.headers.Accept,'application/vnd.github.raw+json');
  const name=url.slice(repo.length).split('?')[0]; assert.ok(Object.hasOwn(files,name));
  return new Response(transform(name,files[name]),{headers:{'content-type':'application/vnd.github.raw+json; charset=utf-8'}});
 };
 return {calls,fetch};
}
test('source reader only requests immutable pinned public paths with vetted parser',async()=>{
 const mock=sourceFetch();const source=await readGithubSourceCatalog(sha,mock.fetch);
 assert.equal(mock.calls.length,3); assert.equal(source.length,games.length);
 assert.deepEqual(source,games.map(g=>({url:g.url})));
 for(const bad of ['main','A'.repeat(40),'../'+sha,'a'.repeat(39),'']) await assert.rejects(readGithubSourceCatalog(bad,mock.fetch));
 assert.equal(mock.calls.length,3);
});
test('source reader fails closed on changed scripts, malformed or oversized files and bad responses',async()=>{
 const cases=[
  sourceFetch((name,data)=>name==='scripts/catalog-maintenance.js'?Buffer.concat([data,Buffer.from(' ') ]):data).fetch,
  sourceFetch((name,data)=>name==='scripts/prepare-next.js'?Buffer.from('changed'):data).fetch,
  sourceFetch((name,data)=>name==='index.html'?Buffer.from('no catalog'):data).fetch,
  sourceFetch((name,data)=>name==='index.html'?Buffer.alloc(4*1024*1024+1,65):data).fetch,
  sourceFetch((name,data)=>name==='index.html'?Buffer.from([0xff]):data).fetch,
  async()=>new Response('bad',{status:403,headers:{'content-type':'application/vnd.github.raw+json'}}),
  async()=>new Response('{}',{headers:{'content-type':'application/json'}}),
  async()=>new Response('bad',{headers:{'content-type':'application/vnd.github.raw+json','content-length':'999999999'}}),
 ];
 for(const fetch of cases) await assert.rejects(readGithubSourceCatalog(sha,fetch));
});
test('manifest reader uses fixed canonical origin and handles errors without redirect or unbounded bodies',async()=>{
 const manifest=createProgressCatalogManifest(games,deployment); let count=0;
 const fetch=async(url,opts)=>{count++; assert.equal(url,'https://game9k-play.vercel.app/api/progress-catalog-manifest/');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.equal(opts.headers.Accept,'application/json');assert.ok(opts.signal);return Response.json(manifest)};
 assert.deepEqual(await readProductionCatalogManifest(fetch),manifest); assert.equal(count,1);
 for(const response of [new Response('oops',{status:503,headers:{'content-type':'application/json'}}),new Response('{',{headers:{'content-type':'application/json'}}),new Response('{}',{headers:{'content-type':'application/json','content-length':String(25*1024*1024)}}),new Response('{}',{headers:{'content-type':'application/json-not-really'}})]) await assert.rejects(readProductionCatalogManifest(async()=>response));
});
test('readers compose with mocked provenance and isolated snapshot writer',async()=>{
 const mock=sourceFetch(), manifest=createProgressCatalogManifest(games,deployment); let applied;
 const result=await syncProgressCatalog({expected:{projectId:deployment.projectId,alias:deployment.alias},cryptoApi:webcrypto,
  now:()=>new Date('2026-01-01T00:00:00Z'),resolveDeployment:async()=>({...deployment}),
  fetchManifest:()=>readProductionCatalogManifest(async()=>Response.json(manifest)),
  fetchSourceCatalog:commit=>readGithubSourceCatalog(commit,mock.fetch),
  applySnapshot:async input=>{applied=input;return true;}});
 assert.equal(result.count,new Set(games.map(g=>g.url)).size);assert.equal(applied.keys.length,result.count);
 assert.equal(applied.sha,sha);assert.ok(applied.keys.every(key=>/^[a-f0-9]{64}$/.test(key)));
});
