const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/whitepaper-intro-translations.json');
test('White Paper introduction and contents cover all 12 supported languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 27 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('White Paper keeps notice for untranslated sections and localizes content links', () => {
  const text = fs.readFileSync('app/whitepaper/whitepaper-content.js','utf8');
  for (const i of [...Array(11).keys(), ...Array.from({length:7}, (_, n) => n+20)]) assert.ok(text.includes(`w[${i}]`), `missing ${i}`);
  assert.match(text, /w\[11 \+ index\]/);
  assert.match(text, /<VietnameseContentNotice \/>/);
});
