const {test} = require('node:test');
const assert = require('node:assert/strict');
const {verifyPublication, PRODUCTION_ORIGIN} = require('../lib/publication-verification');
const fs = require('node:fs');
const languages = require('../data/studio-translations.json');
const messages = require('../data/publication-translations.json');
const id='11111111-1111-4111-8111-111111111111', merge='a'.repeat(40), deployed='b'.repeat(40);
const submission={id,status:'pr_merged',titolo:'Test',desc:'Description',url:'https://example.com/game',img:'https://example.com/img',categoria:'puzzle'};
const game={...submission,id:`studio-${id}`};
const manifest={deployment:{id:'dpl_fictional123',environment:'production',branch:'main',sha:deployed},game};
const mockManifest = obj => async (url, options) => {assert.equal(url,`${PRODUCTION_ORIGIN}/api/publication-manifest/${id}/`);assert.equal(options.redirect,'error');return Response.json(obj)};
const getPR=async()=>({status:'pr_merged',mergeCommitSha:merge});
const compare=async(a,b)=>{assert.equal(a,merge);assert.equal(b,deployed);return 'ahead'};

test('only an exact game served by the canonical production alias after merge is confirmed', async()=>{
  const result=await verifyPublication(submission,getPR,compare,mockManifest(manifest));
  assert.equal(result.verified,true); assert.ok(Date.parse(result.checkedAt));
  for(const changed of [
    {deployment:{...manifest.deployment,environment:'preview'}},
    {deployment:{...manifest.deployment,branch:'other'}},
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
  let count=0;const sequence=(first,second)=>async(url,opts)=>{assert.equal(url,`${PRODUCTION_ORIGIN}/api/publication-manifest/${id}/`);assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');return Response.json(++count===1?first:second)};
  const stable=await verifyPublication(submission,getPR,compare,sequence(manifest,manifest));assert.equal(stable.verified,true);assert.equal(count,2);
  for(const second of [{...manifest,deployment:{...manifest.deployment,id:'dpl_another123'}},{...manifest,deployment:{...manifest.deployment,sha:'c'.repeat(40)}},{...manifest,deployment:{...manifest.deployment,environment:'preview'}},{...manifest,game:null},{...manifest,game:{...game,desc:'Changed'}}]){count=0;await assert.rejects(verifyPublication(submission,getPR,compare,sequence(manifest,second)),/changed during verification/);assert.equal(count,2)}
  count=0;const stopped=await verifyPublication(submission,getPR,async()=> 'behind',sequence(manifest,manifest));assert.equal(stopped.verified,false);assert.equal(count,1);
  count=0;await assert.rejects(verifyPublication(submission,getPR,compare,async()=>{count++;return count===1?Response.json(manifest):new Response('',{status:503})}),/unavailable/);assert.equal(count,2);
});

test('production manifest is bounded, JSON only, valid UTF-8 and never followed through redirects',async()=>{
 const run=response=>verifyPublication(submission,getPR,compare,async()=>response);
 for(const response of [
  new Response('x',{headers:{'content-type':'text/html'}}),
  new Response('{}',{headers:{'content-type':'application/json','content-length':'262145'}}),
  new Response('{}',{headers:{'content-type':'application/json','content-length':'invalid'}}),
  new Response('x'.repeat(262145),{headers:{'content-type':'application/json'}}),
  new Response(new Uint8Array([0xff]),{headers:{'content-type':'application/json'}}),
  new Response('not json',{headers:{'content-type':'application/json'}}),
  Response.redirect('https://example.invalid/')
 ]) await assert.rejects(run(response),/Production manifest unavailable/);
 let cancelled=false;
 const stream=new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(200000))},cancel(){cancelled=true}});
 await assert.rejects(run(new Response(stream,{headers:{'content-type':'application/json'}})),/Production manifest unavailable/);assert.equal(cancelled,true);
});


test('malformed manifest and unknown comparison are errors, not negative observations',async()=>{
 const bad=[null,[],{}, {deployment:manifest.deployment}, {deployment:null,game:null},
  {deployment:{...manifest.deployment,id:''},game:null}, {deployment:{...manifest.deployment,id:'bad id'},game:null}, {deployment:{...manifest.deployment,id:null},game:null},
  {deployment:{...manifest.deployment,sha:''},game:null}, {deployment:{...manifest.deployment,branch:null},game:null},
  {deployment:manifest.deployment,game:[]}, {deployment:manifest.deployment,game:{}},
  {deployment:manifest.deployment,game:{...game,desc:null}}];
 for(const body of bad){let calls=0;await assert.rejects(verifyPublication(submission,async()=>{calls++;return getPR()},compare,mockManifest(body)),/manifest unavailable/);assert.equal(calls,0)}
 assert.equal((await verifyPublication(submission,getPR,compare,mockManifest({...manifest,game:null}))).verified,false);
 for(const pr of [null,{}, {status:'unknown'}, {status:'pr_merged',mergeCommitSha:null}])await assert.rejects(verifyPublication(submission,async()=>pr,compare,mockManifest(manifest)),/PR unavailable/);
 for(const status of [null,undefined,'unknown',{}])await assert.rejects(verifyPublication(submission,getPR,async()=>status,mockManifest(manifest)),/comparison unavailable/);
 let calls=0;await assert.rejects(verifyPublication(submission,getPR,compare,async()=>Response.json(++calls===1?manifest:{})),/manifest unavailable/);assert.equal(calls,2);
});
