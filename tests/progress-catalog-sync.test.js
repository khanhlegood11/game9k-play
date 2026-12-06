const {test} = require('node:test');
const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const {syncProgressCatalog} = require('../lib/progress-catalog-sync');
const {buildProgressCatalog} = require('../lib/progress-game-key');
const {PGlite} = require('@electric-sql/pglite');
const fs = require('node:fs');

const expected={projectId:'prj_123',alias:'game9k.example.invalid'};
const deployment={id:'dpl_123',projectId:expected.projectId,alias:expected.alias,state:'READY',environment:'production',branch:'main',sha:'a'.repeat(40)};
const games=[{url:'https://example.invalid/a'},{url:'https://example.invalid/b?q=1'},{url:'https://example.invalid/a'}];
function setup() {
 const calls=[]; let received;
 return {
  calls, result:()=>received,
  options:{expected,cryptoApi:webcrypto,now:()=>{calls.push('time');return new Date('2026-01-01T00:00:00Z')},
   resolveDeployment:async()=>{calls.push('deployment');return {...deployment}},
   fetchManifest:async()=>{calls.push('manifest');return {deployment:{...deployment},games}},
   fetchSourceCatalog:async sha=>{calls.push('source');assert.equal(sha,deployment.sha);return games.slice().reverse()},
   applySnapshot:async data=>{calls.push('apply');received=data;return true}}
 };
}
test('draft sync verifies both independent sources and deployment before applying', async()=>{
 const s=setup(); const result=await syncProgressCatalog(s.options);
 assert.deepEqual(s.calls,['time','deployment','manifest','source','deployment','apply']);
 assert.deepEqual(result,{applied:true,sha:deployment.sha,startedAt:'2026-01-01T00:00:00.000Z',count:2});
 assert.deepEqual(s.result(),{keys:(await buildProgressCatalog(games,webcrypto)).map(g=>g.game_id),sha:deployment.sha,startedAt:result.startedAt});
 assert.ok(!JSON.stringify(s.result()).includes('example.invalid'));
});
test('draft sync fails closed on invalid source, provenance, deployments or adapter errors', async()=>{
 const cases=[
  s=>{s.options.expected={...expected,alias:'https://example.invalid/a'}},
  s=>{s.options.now=()=>new Date('invalid')},
  s=>{s.options.resolveDeployment=async()=>({...deployment,environment:'preview'})},
  s=>{s.options.resolveDeployment=async()=>({...deployment,state:'BUILDING'})},
  s=>{s.options.resolveDeployment=async()=>({...deployment,projectId:'prj_wrong'})},
  s=>{s.options.resolveDeployment=async()=>({...deployment,alias:'wrong.invalid'})},
  s=>{s.options.resolveDeployment=async()=>({...deployment,sha:'A'.repeat(40)})},
  s=>{s.options.fetchManifest=async()=>({deployment:{...deployment,id:'dpl_other'},games})},
  s=>{s.options.fetchManifest=async()=>({deployment:{...deployment},games:[]})},
  s=>{s.options.fetchManifest=async()=>({deployment:{...deployment},games:[{url:'http://example.invalid'}]})},
  s=>{s.options.fetchSourceCatalog=async()=>[{url:'https://example.invalid/other'}]},
  s=>{s.options.fetchSourceCatalog=async()=>Array(10001).fill(games[0])},
  s=>{s.options.fetchSourceCatalog=async()=>{throw new Error('source unavailable')}},
  s=>{let n=0;s.options.resolveDeployment=async()=>++n===1?{...deployment}:{...deployment,id:'dpl_other'}},
  s=>{let n=0;s.options.resolveDeployment=async()=>++n===1?{...deployment}:{...deployment,state:'ERROR'}},
 ];
 for(const configure of cases) { const s=setup(); configure(s); await assert.rejects(syncProgressCatalog(s.options)); assert.equal(s.result(),undefined); }
 const s=setup(); s.options.applySnapshot=async()=>undefined;
 await assert.rejects(syncProgressCatalog(s.options),/Invalid sync result/);
});
test('draft sync applies only current verified-shaped snapshots using the isolated database guard', async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  await db.exec(fs.readFileSync('supabase/drafts/family_progress.sql','utf8'));
  await db.exec('set role service_role');
  const s=setup();
  s.options.now=()=>new Date(Date.now()-10000);
  s.options.applySnapshot=async({keys,sha,startedAt})=>(await db.query('select public.game9k_sync_progress_catalog($1::jsonb,$2,$3::timestamptz) applied',[JSON.stringify(keys),sha,startedAt])).rows[0].applied;
  assert.equal((await syncProgressCatalog(s.options)).applied,true);
  s.options.now=()=>new Date(Date.now()-20000);
  const different=[{url:'https://example.invalid/other'}];
  s.options.fetchManifest=async()=>({deployment,games:different}); s.options.fetchSourceCatalog=async()=>different;
  assert.equal((await syncProgressCatalog(s.options)).applied,false);
  await db.exec('reset role');
  const active=(await db.query('select game_id from public.game9k_progress_catalog where active order by game_id')).rows;
  assert.deepEqual(active,await buildProgressCatalog(games,webcrypto));
 } finally {await db.close();}
});


test('complete repository catalog matches an independently extracted source fixture', async()=>{
 const {extractGames}=require('../scripts/catalog-maintenance');
 const source=extractGames(fs.readFileSync('index.html','utf8'));
 const published=require('../data/games.json');
 assert.ok(source.length > 0 && source.some(g=>!g.id));
 const s=setup();
 s.options.fetchManifest=async()=>({deployment,games:published});
 s.options.fetchSourceCatalog=async()=>source;
 const result=await syncProgressCatalog(s.options);
 assert.equal(result.count,new Set(source.map(g=>g.url)).size);
 assert.equal(s.result().keys.length,result.count);
});
