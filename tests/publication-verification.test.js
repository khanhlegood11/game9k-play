const {test} = require('node:test');
const assert = require('node:assert/strict');
const {verifyPublication, PRODUCTION_ORIGIN} = require('../lib/publication-verification');
const fs = require('node:fs');
const languages = require('../data/studio-translations.json');
const messages = require('../data/publication-translations.json');
const id='11111111-1111-4111-8111-111111111111', merge='a'.repeat(40), deployed='b'.repeat(40);
const submission={id,status:'pr_merged',titolo:'Test',desc:'Description',url:'https://example.com/game',img:'https://example.com/img',categoria:'puzzle'};
const game={...submission,id:`studio-${id}`};
const manifest={deployment:{environment:'production',branch:'main',sha:deployed},game};
const mockManifest = obj => async (url, options) => {assert.equal(url,`${PRODUCTION_ORIGIN}/api/publication-manifest/${id}/`);assert.equal(options.redirect,'error');return {ok:true,json:async()=>obj}};
const getPR=async()=>({status:'pr_merged',mergeCommitSha:merge});
const compare=async(a,b)=>{assert.equal(a,merge);assert.equal(b,deployed);return 'ahead'};

test('only an exact game served by the canonical production alias after merge is confirmed', async()=>{
  const result=await verifyPublication(submission,getPR,compare,mockManifest(manifest));
  assert.equal(result.verified,true); assert.ok(Date.parse(result.checkedAt));
  for(const changed of [
    {deployment:{...manifest.deployment,environment:'preview'}},
    {deployment:{...manifest.deployment,branch:'other'}},
    {deployment:{...manifest.deployment,sha:''}},
    {game:null}, {game:{...game,url:'https://example.com/other'}},
    {game:{...game,desc:'Changed'}}
  ]) assert.equal((await verifyPublication(submission,getPR,compare,mockManifest({...manifest,...changed}))).verified,false);
  assert.equal((await verifyPublication({...submission,status:'pr_open'},getPR,compare,mockManifest(manifest))).verified,false);
  assert.equal((await verifyPublication(submission,async()=>({status:'pr_open',mergeCommitSha:merge}),compare,mockManifest(manifest))).verified,false);
  assert.equal((await verifyPublication(submission,getPR,async()=> 'diverged',mockManifest(manifest))).verified,false);
  assert.equal((await verifyPublication(submission,getPR,async()=> 'behind',mockManifest(manifest))).verified,false);
  await assert.rejects(verifyPublication(submission,getPR,compare,async()=>({ok:false})));
});
test('publication checks are authenticated and translated',()=>{
  assert.deepEqual(Object.keys(messages).sort(),Object.keys(languages).sort());
  for(const values of Object.values(messages)) assert.ok(values.length===6 && values.every(v=>v.trim()));
  const route=fs.readFileSync('app/api/submission/publication/route.js','utf8');
  assert.match(route,/client\.auth\.getUser\(token\)/);assert.match(route,/game9k_submissions/);assert.match(route,/maybeSingle\(\)/);
  const ui=fs.readFileSync('app/components/studio-client.js','utf8');
  assert.match(ui,/i\.status==='pr_merged' && <div className="publication-check"/);
  assert.match(ui,/generation !== loadGeneration\.current/);
});

test('deployment and game must still match after the GitHub ancestry check',async()=>{
  let count=0;const sequence=(first,second)=>async(url,opts)=>{assert.equal(url,`${PRODUCTION_ORIGIN}/api/publication-manifest/${id}/`);assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');return {ok:true,json:async()=>++count===1?first:second}};
  const stable=await verifyPublication(submission,getPR,compare,sequence(manifest,manifest));assert.equal(stable.verified,true);assert.equal(count,2);
  for(const second of [{...manifest,deployment:{...manifest.deployment,sha:'c'.repeat(40)}},{...manifest,deployment:{...manifest.deployment,environment:'preview'}},{...manifest,game:null},{...manifest,game:{...game,desc:'Changed'}},null]){count=0;await assert.rejects(verifyPublication(submission,getPR,compare,sequence(manifest,second)),/changed during verification/);assert.equal(count,2)}
  count=0;const stopped=await verifyPublication(submission,getPR,async()=> 'behind',sequence(manifest,manifest));assert.equal(stopped.verified,false);assert.equal(count,1);
  count=0;await assert.rejects(verifyPublication(submission,getPR,compare,async()=>{count++;return count===1?{ok:true,json:async()=>manifest}:{ok:false}}),/unavailable/);assert.equal(count,2);
});
