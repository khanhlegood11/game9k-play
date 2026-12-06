const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/whitepaper-final-translations.json');
test('white paper final sections cover the 12 supported languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 18 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('white paper final sections render all fields and no obsolete untranslated notice', () => {
  const text = fs.readFileSync('app/whitepaper/whitepaper-content.js','utf8');
  for (let i=0;i<18;i++) assert.ok(text.includes(`end[${i}]`), `missing ${i}`);
  assert.doesNotMatch(text, /VietnameseContentNotice/);
});
