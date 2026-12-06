const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/funding-translations.json');
test('funding translations cover all supported languages and text keys', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 34 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('funding page uses translated hero, rounds, interest and admin controls', () => {
  assert.match(fs.readFileSync('app/funding/page.js','utf8'), /<FundingHero \/>/);
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  for (let i=2; i<=25; i++) assert.ok(client.includes(`ft[${i}]`), `missing ${i}`);
  for (let i=26; i<=31; i++) assert.ok(client.includes(`key: ${i}`), `missing message ${i}`);
});
