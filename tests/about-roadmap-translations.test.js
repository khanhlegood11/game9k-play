const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/about-roadmap-translations.json');
test('About roadmap and conclusion cover all supported languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 23 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('About renders all roadmap translations and no obsolete untranslated notice', () => {
  const text = fs.readFileSync('app/about/about-content.js','utf8');
  for (let i=0;i<23;i++) assert.ok(text.includes(`r[${i}]`), `missing ${i}`);
  assert.doesNotMatch(text, /VietnameseContentNotice/);
});
