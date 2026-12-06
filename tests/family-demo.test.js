const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/family-demo-translations.json');
const languages = require('../data/translations.json');

test('family demo copy covers every language without empty strings', () => {
 assert.deepEqual(Object.keys(translations).sort(),Object.keys(languages).sort());
 for(const [language,text] of Object.entries(translations)) assert.ok(text.length === 41 && text.every(value => typeof value === 'string' && value.trim()),language);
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
