const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const games=require('../data/games.json');
const {extractGames}=require('../scripts/catalog-maintenance');
const {createProgressCatalogManifest:create}=require('../lib/progress-catalog-manifest');
const {buildProgressCatalog}=require('../lib/progress-game-key');
const {webcrypto}=require('node:crypto');
const deployment={id:'dpl_123',sha:'a'.repeat(40),branch:'main',environment:'production',private:'not for output'};
test('manifest contains only deduplicated public URLs and constrained build metadata',async()=>{
 const result=create(games,deployment);
 assert.deepEqual(Object.keys(result).sort(),['deployment','games']);
 assert.deepEqual(result.deployment,{id:'dpl_123',sha:'a'.repeat(40),branch:'main',environment:'production'});
 assert.ok(result.games.every(g=>Object.keys(g).join()==='url'));
 assert.equal(result.games.length,new Set(games.map(g=>g.url)).size);
 assert.ok(games.some(g=>!g.id));
 assert.deepEqual(await buildProgressCatalog(result.games,webcrypto),await buildProgressCatalog(extractGames(fs.readFileSync('index.html','utf8')),webcrypto));
});
test('missing or invalid provenance and catalog cannot produce a valid manifest',()=>{
 for(const input of [null,{...deployment,id:''},{...deployment,id:'../bad'},{...deployment,sha:''},{...deployment,sha:'A'.repeat(40)},{...deployment,branch:'preview'},{...deployment,environment:'preview'}]) assert.throws(()=>create(games,input));
 for(const input of [null,[],Array(10001).fill({url:'https://example.invalid/'}),[{}],[{url:'http://example.invalid'}],[{url:'https://user:pw@example.invalid'}]]) assert.throws(()=>create(input,deployment));
});
test('route uses frozen metadata and never caches or emits internal error details',()=>{
 const source=fs.readFileSync('app/api/progress-catalog-manifest/route.js','utf8');
 assert.match(source,/data\/deployment-info\.json/); assert.match(source,/no-store/);
 assert.match(source,/status:503/); assert.doesNotMatch(source,/process\.env|request\.url|supabase/i);
 const build=fs.readFileSync('scripts/prepare-next.js','utf8');
 assert.match(build,/VERCEL_DEPLOYMENT_ID/);
});
