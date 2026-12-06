const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/family-demo-translations.json');
const languages = require('../data/translations.json');

test('family demo copy covers every language without empty strings', () => {
 assert.deepEqual(Object.keys(translations).sort(),Object.keys(languages).sort());
 for(const [language,text] of Object.entries(translations)) assert.ok(text.length === 60 && text.every(value => typeof value === 'string' && value.trim()),language);
});
test('family demo is development-only, opt-in, and never uses account or network data', () => {
 const route=fs.readFileSync('app/family-demo/page.js','utf8');
 const demo=fs.readFileSync('app/family-demo/family-demo.js','utf8');
 assert.match(route,/NODE_ENV !== 'development'/);
 assert.match(route,/VERCEL_ENV === 'production'/);
 assert.match(route,/FAMILY_PROGRESS_DEMO !== '1'/);
 assert.match(route,/notFound\(\)/);
 assert.doesNotMatch(demo,/supabase|localStorage|sessionStorage|\bfetch\s*\(|window\.location|<iframe/i);
 assert.match(demo,/role="note"/);
 assert.match(demo,/aria-pressed=\{role === 'player'\}/);
 assert.match(demo,/aria-pressed=\{role === 'parent'\}/);
 assert.match(demo,/item\.style === 'direct'/);
 assert.match(demo,/aria-live="polite"/);
});


test('demo dismissal, blocking, duplicates and restoration remain local and predictable', () => {
 const {initialFamilyDemoState, familyDemoReducer: reduce} = require('../lib/family-demo-state');
 let state=initialFamilyDemoState;
 state=reduce(state,{type:'dismiss',game:'Falling Fruits'});
 assert.deepEqual(state.suggestions,[]); assert.deepEqual(state.dismissed,['Falling Fruits']);
 state=reduce(state,{type:'suggest',game:'Falling Fruits',style:'direct'});
 assert.equal(state.parentMessage,38); assert.deepEqual(state.suggestions,[]);
 state=reduce(state,{type:'restore',game:'Falling Fruits'});
 assert.equal(state.playerMessage,37); assert.deepEqual(state.dismissed,[]); assert.deepEqual(state.suggestions,[]);
 state=reduce(state,{type:'suggest',game:'Falling Fruits',style:'direct'});
 state=reduce(state,{type:'suggest',game:'Falling Fruits',style:'gentle'});
 assert.equal(state.parentMessage,39); assert.deepEqual(state.suggestions,[{game:'Falling Fruits',style:'direct'}]);
 state=reduce(state,{type:'suggest',game:'Merge Royal',style:'gentle'});
 state=reduce(state,{type:'dismiss',game:'Falling Fruits'});
 assert.deepEqual(state.suggestions,[{game:'Merge Royal',style:'gentle'}]);
 assert.deepEqual(initialFamilyDemoState.suggestions,[{game:'Falling Fruits',style:'gentle'}]);
});


test('sample invites require both confirmations, support both orders and revocation', () => {
 const {initialFamilyDemoState, familyDemoReducer:r} = require('../lib/family-demo-state');
 for (const sender of ['parent','player']) {
  const receiver=sender === 'parent' ? 'player' : 'parent';
  let s=r(initialFamilyDemoState,{type:'unlink',role:sender});
  assert.equal(s.linked,false); assert.deepEqual(s.suggestions,[]);
  assert.equal(r(s,{type:'invite',role:sender,confirmed:false}),s);
  s=r(s,{type:'invite',role:sender,confirmed:true});
  assert.equal(r(s,{type:'accept-invite',role:sender,confirmed:true}),s);
  assert.equal(r(s,{type:'accept-invite',role:receiver,confirmed:false}),s);
  assert.equal(r(s,{type:'cancel-invite',role:receiver}),s);
  assert.equal(r(s,{type:'decline-invite',role:sender}),s);
  let accepted=r(s,{type:'accept-invite',role:receiver,confirmed:true});
  assert.equal(accepted.linked,true); assert.equal(accepted.invitation,null);
  assert.equal(accepted.connectionMessage,56);
  let declined=r(s,{type:'decline-invite',role:receiver});
  assert.equal(declined.linked,false); assert.equal(declined.invitation,null);
  assert.equal(r(s,{type:'cancel-invite',role:sender}).invitation,null);
  const expired=r(s,{type:'expire-invite',role:sender});
  assert.equal(expired.connectionMessage,54);assert.equal(expired.invitation,null);
  assert.equal(r(expired,{type:'accept-invite',role:receiver,confirmed:true}),expired);
  assert.equal(r(expired,{type:'suggest',game:'Merge Royal',style:'direct'}),expired);
 }
});
