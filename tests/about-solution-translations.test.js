const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/about-solution-translations.json');
test('about solution and business model cover all 12 languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 25 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('about solution renders each translated field and preserves notices', () => {
  const text = fs.readFileSync('app/about/about-content.js', 'utf8');
  for (let i=0;i<25;i++) assert.ok(text.includes(`sol[${i}]`), `missing ${i}`);
  assert.match(text, /<VietnameseContentNotice \/>/);
});
