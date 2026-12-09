'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');const {isCanonicalPRUrl}=require('../lib/studio-pr-response');
test('canonical admin PR links and localized invalid-link guidance',()=>{
 assert.equal(isCanonicalPRUrl('https://github.com/khanhlegood2/giochi-playcombo/pull/42'),true);for(const url of [null,'javascript:alert(1)','https://evil.invalid/pull/42','https://github.com/khanhlegood2/giochi-playcombo/pull/042','https://github.com/khanhlegood2/giochi-playcombo/pull/42?x=1'])assert.equal(isCanonicalPRUrl(url),false);
 const copy=require('../data/studio-invalid-link-translations.json'),languages=require('../data/studio-translations.json');assert.deepEqual(Object.keys(copy).sort(),Object.keys(languages).sort());assert.ok(Object.values(copy).every(s=>s.trim()));const ui=fs.readFileSync('app/components/studio-client.js','utf8');assert.doesNotMatch(ui,/href=\{i\.(url|img|pr_url)\}/);assert.match(ui,/isStudioInputUrl\(url\) \? <a/);assert.match(ui,/isCanonicalPRUrl\(url\) \? <a/);
});
