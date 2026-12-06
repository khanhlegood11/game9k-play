const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/whitepaper-architecture-translations.json');
test('architecture and 3K review sections cover 12 languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 15 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('white paper renders architecture, 3K translations and notice for remaining text', () => {
  const text = fs.readFileSync('app/whitepaper/whitepaper-content.js','utf8');
  for (let i=0;i<15;i++) assert.ok(text.includes(`a[${i}]`), `missing ${i}`);
  for (let i=3;i<12;i++) assert.ok(text.includes(`f[${i}]`), `missing value ${i}`);
  assert.match(text, /<VietnameseContentNotice \/>/);
});
