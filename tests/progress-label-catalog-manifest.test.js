'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');const {createProgressCatalogLabelManifest:create}=require('../lib/progress-catalog-label-provenance');const {extractGames}=require('../scripts/catalog-maintenance');const games=require('../data/games.json');
const deployment={id:'dpl_123',sha:'a'.repeat(40),branch:'main',environment:'production',private:'secret'};
test('label manifest contains only public URL and title fields with frozen build metadata',()=>{
 const result=create(games,deployment),source=extractGames(fs.readFileSync('index.html','utf8'));
 assert.deepEqual(Object.keys(result).sort(),['deployment','games']);assert.deepEqual(result.deployment,{id:deployment.id,sha:deployment.sha,branch:'main',environment:'production'});assert.equal(result.games.length,source.length);
 assert.ok(result.games.every(g=>Object.keys(g).sort().join(',')==='titolo,url'));assert.deepEqual(result,create(source,deployment));assert.ok(!JSON.stringify(result).includes('"private"'));
});
test('missing build metadata, invalid titles and incomplete catalog fail closed',()=>{
 for(const d of [null,{...deployment,id:''},{...deployment,id:'../../x'},{...deployment,sha:'A'.repeat(40)},{...deployment,branch:'preview'},{...deployment,environment:'preview'}])assert.throws(()=>create(games,d));
 for(const input of [[],null,Array(10001).fill({url:'https://example.com',titolo:'A'}),[{}],[{url:'http://example.com',titolo:'A'}],[{url:'https://example.com',titolo:'\n'}],[{url:'https://example.com',titolo:'A'},{url:'https://example.com',titolo:'B'}]])assert.throws(()=>create(input,deployment));
});
test('route uses build snapshot, denies caches and hides error details',()=>{
 const source=fs.readFileSync('app/api/progress-label-catalog-manifest/route.js','utf8');assert.match(source,/data\/deployment-info\.json/);assert.match(source,/data\/games\.json/);assert.match(source,/force-dynamic/);assert.match(source,/no-store/);assert.match(source,/nosniff/);assert.match(source,/status:503/);assert.doesNotMatch(source,/process\.env|request\.url|supabase|authorization/i);
});
