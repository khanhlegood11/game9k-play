'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('proposal stale notices and loading states cover twelve languages',()=>{const t=require('../data/funding-proposal-stale-translations.json'),loading=require('../data/list-loading-translations.json'),langs=require('../data/studio-translations.json');for(const copy of [t,loading]){assert.deepEqual(Object.keys(copy).sort(),Object.keys(langs).sort());for(const s of Object.values(copy))assert.ok(typeof s==='string'&&s.trim())}});
