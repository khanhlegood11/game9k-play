const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/family-demo-translations.json');
const languages = require('../data/translations.json');

test('family demo copy covers every language without empty strings', () => {
 assert.deepEqual(Object.keys(translations).sort(),Object.keys(languages).sort());
 for(const [language,text] of Object.entries(translations)) assert.ok(text.length === 32 && text.every(value => typeof value === 'string' && value.trim()),language);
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
 assert.match(demo,/suggestion\.style === 'direct'/);
});
