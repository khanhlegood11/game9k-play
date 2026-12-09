'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const copy=require('../data/family-invitation-demo-translations.json'),languages=require('../data/translations.json');
test('fictional preview demonstration covers twelve languages and is development-only',()=>{
 assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());for(const [lang,items] of Object.entries(copy))assert.ok(items.length===26&&items.every(item=>typeof item==='string'&&item.trim()),lang);
 const page=fs.readFileSync('app/family-invite-demo/page.js','utf8'),ui=fs.readFileSync('app/family-invite-demo/invite-demo.js','utf8'),mock=fs.readFileSync('lib/family-invitation-demo-mock.js','utf8');
 assert.match(page,/NODE_ENV!=='development'/);assert.match(page,/VERCEL_ENV==='production'/);assert.match(page,/FAMILY_PROGRESS_DEMO!=='1'/);assert.match(page,/notFound\(\)/);
 for(const text of [ui,mock])assert.doesNotMatch(text,/\bfetch\s*\(|localStorage|sessionStorage|createClient|<iframe/);assert.match(ui,/aria-live="polite"/);assert.match(ui,/onClick=\{dismiss\}/);
});
