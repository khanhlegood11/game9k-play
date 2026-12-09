'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
test('funding registration refresh and stale warning are translated into twelve languages',()=>{const t=require('../data/funding-registration-refresh-translations.json'),f=require('../data/funding-translations.json');assert.deepEqual(Object.keys(t).sort(),Object.keys(f).sort());for(const v of Object.values(t))assert.ok(v.length===2&&v.every(x=>typeof x==='string'&&x.trim()))});
