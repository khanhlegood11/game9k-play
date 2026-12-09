'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('proposal date labels cover twelve languages and specify UTC',()=>{const t=require('../data/funding-proposal-date-translations.json'),langs=require('../data/studio-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(langs).sort());for(const labels of Object.values(t))assert.ok(labels.length===2&&labels.every(s=>typeof s==='string'&&s.includes('UTC')))});
