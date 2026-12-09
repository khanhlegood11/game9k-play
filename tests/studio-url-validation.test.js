'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {isSubmissionUrl,isStudioInputUrl}=require('../lib/submission-url');
const labels=require('../data/studio-url-error-translations.json'),languages=require('../data/studio-translations.json');
test('studio checks catalog URL rules and database prefix before dispatch',()=>{
 for(const url of ['https://example.com/game','https://example.com/image.png?x=2','https://例え.テスト/ゲーム'])assert.equal(isStudioInputUrl(url),true,url);
 for(const url of ['http://example.com','https://user:pass@example.com/','https://user@example.com/','https://example.com/a b','https://','javascript:alert(1)','https:example.com',null,'https://example.com/'+ 'x'.repeat(2048)])assert.equal(isStudioInputUrl(url),false,String(url));
 assert.equal(isSubmissionUrl('https:example.com'),true);assert.equal(isStudioInputUrl('https:example.com'),false);
 const code=fs.readFileSync('app/components/studio-client.js','utf8').split('async function submit(e)')[1].split('async function reject')[0];assert.ok(code.indexOf('isStudioInputUrl(form.url)')<code.indexOf('.insert('));assert.match(code,/invalidUrl:true/);assert.match(code,/finally \{ release\(\)/);
});
test('URL guidance is present in all supported languages',()=>{assert.deepEqual(Object.keys(labels).sort(),Object.keys(languages).sort());for(const text of Object.values(labels))assert.ok(text.includes('https://')&&text.trim())});
