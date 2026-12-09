'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('round refresh and stale guidance cover all twelve site languages',()=>{const t=require('../data/funding-round-refresh-translations.json'),f=require('../data/funding-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(f).sort());for(const v of Object.values(t))assert.ok(v.length===2&&v.every(x=>typeof x==='string'&&x.trim()))});
