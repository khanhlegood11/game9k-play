'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const copy=require('../data/family-review-demo-translations.json'),languages=require('../data/translations.json');
const {initialReviewDemoState,reviewDemoReducer:reduce,validReviewNote,SAMPLE_GAMES}=require('../lib/family-review-demo-state');

test('sample review copy covers all supported languages',()=>{
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());for(const [lang,entries] of Object.entries(copy))assert.ok(entries.length===30&&entries.every(x=>typeof x==='string'&&x.trim()),lang);
});
test('review demo is development-only and does not communicate or store decisions',()=>{
 const route=fs.readFileSync('app/family-review-demo/page.js','utf8'),ui=fs.readFileSync('app/family-review-demo/review-demo.js','utf8');
 assert.match(route,/NODE_ENV !== 'development'/);assert.match(route,/VERCEL_ENV === 'production'/);assert.match(route,/FAMILY_PROGRESS_DEMO !== '1'/);assert.match(route,/notFound\(\)/);
 assert.doesNotMatch(ui,/supabase|localStorage|sessionStorage|\bfetch\s*\(|window\.location|<iframe/i);assert.match(ui,/items\.slice\(page\*8,page\*8\+8\)/);assert.match(ui,/aria-live="polite"/);assert.match(ui,/previewHeading\.current\?\.focus\(\)/);
});
test('sample decisions require current captured catalog and game intent',()=>{
 const a={type:'decide',game:'A',approved:true,note:'  Checked sample  ',catalogEpoch:1,intent:0,confirmed:true};const original=initialReviewDemoState;
 for(const bad of [{...a,game:'unknown'},{...a,confirmed:false},{...a,note:'   '},{...a,approved:'yes'},{...a,intent:1}]){const result=reduce(original,bad);assert.deepEqual(result.history,[]);assert.deepEqual(result.reviews,{})}
 let s=reduce(original,a);assert.equal(s.history[0].note,'Checked sample');assert.equal(s.reviews.A.approved,true);assert.equal(s.intent.A,1);assert.deepEqual(initialReviewDemoState.history,[]);
 const stale=reduce(s,a);assert.equal(stale.message,'stale');assert.equal(stale.history.length,1);
 const queued={...a,intent:s.intent.A};s=reduce(s,{type:'catalog-change'});assert.equal(s.catalogEpoch,2);assert.notEqual(s.reviews.A.catalogEpoch,s.catalogEpoch);
 const failed=reduce(s,queued);assert.equal(failed.message,'stale');assert.equal(failed.history.length,1);assert.equal(failed.intent.A,1);
 s=reduce(failed,{...a,catalogEpoch:2,intent:1,approved:false});assert.equal(s.reviews.A.approved,false);assert.equal(s.reviews.A.catalogEpoch,2);assert.equal(s.history.length,2);
 const b=reduce(s,{...a,game:'B',catalogEpoch:2,intent:0});assert.equal(b.intent.A,2);assert.equal(b.intent.B,1);assert.deepEqual(SAMPLE_GAMES,['A','B','C']);
});
test('notes are bounded and history pages contain at most eight separate decisions',()=>{
 for(const bad of ['', '   ','\n','a\u007fb','x'.repeat(501),null])assert.equal(validReviewNote(bad),false);assert.equal(validReviewNote(' 🐱 '),true);assert.equal(validReviewNote('x'.repeat(500)),true);
 let s=initialReviewDemoState;for(let i=0;i<17;i++)s=reduce(s,{type:'decide',game:'A',approved:i%2===0,note:`review ${i}`,catalogEpoch:s.catalogEpoch,intent:s.intent.A,confirmed:true});
 assert.equal(s.history.slice(0,8).length,8);assert.equal(s.history.slice(8,16).length,8);assert.equal(s.history.slice(16,24).length,1);assert.equal(new Set(s.history.map(x=>x.id)).size,17);
});
