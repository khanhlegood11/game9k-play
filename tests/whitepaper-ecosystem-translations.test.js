const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/whitepaper-ecosystem-translations.json');
test('White Paper challenge and ecosystem cover 12 languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 16 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('White Paper renders each translated field and retains notice for remaining sections', () => {
  const text = fs.readFileSync('app/whitepaper/whitepaper-content.js','utf8');
  for (let i=0;i<16;i++) assert.ok(text.includes(`e[${i}]`), `missing ${i}`);
  assert.match(text, /<VietnameseContentNotice \/>/);
});
