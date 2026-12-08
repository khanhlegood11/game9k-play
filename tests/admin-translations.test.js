const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/admin-translations.json');
test('admin review labels and confirmation warnings cover 12 languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) {
    assert.ok(values.length === 26 && values.every(v => typeof v === 'string' && v.trim()), lang);
    assert.ok(values[22].includes('{game}') && values[23].includes('{game}'), lang);
  }
});
test('admin review uses localized controls and confirmations', () => {
  assert.match(fs.readFileSync('app/admin/review/page.js','utf8'), /<AdminHero \/>/);
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  for (let i=2; i<=25; i++) assert.ok(client.includes(`at[${i}]`), `missing ${i}`);
  assert.match(client, /window\.confirm\(at\[22\]/);
  assert.match(client, /window\.confirm\(at\[23\]/);
});

test('admin operation messages cover all languages and render by key', () => {
  const messages = require('../data/admin-messages.json');
  assert.deepEqual(Object.keys(messages).sort(), Object.keys(translations).sort());
  for (const [lang, values] of Object.entries(messages)) assert.ok(values.length === 12 && values.every(v => typeof v === 'string' && v.trim()), lang);
  const client = fs.readFileSync('app/components/studio-client.js','utf8');
  assert.match(client, /am\[adminMessage.key\]/);
  assert.match(client, /am\[0\]/);
  for (const i of [1,2,3,5]) assert.ok(client.includes(`key: ${i}`), `missing ${i}`);
  assert.match(client, /adminUncertain\[lang\]/);
  assert.match(client, /key: action === 'sync' \? 7/);
});
