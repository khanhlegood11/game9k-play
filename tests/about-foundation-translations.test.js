const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/about-foundation-translations.json');
test('3K values and connection logic cover all supported languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 24 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('about foundation retains 9K names and displays localized meanings', () => {
  const text = fs.readFileSync('app/about/about-content.js','utf8');
  assert.match(text, /f\[3 \+ index \* 3 \+ valueIndex\]/);
  assert.match(text, /f\[19 \+ index \* 2\]/);
  assert.match(text, /<VietnameseContentNotice \/>/);
});
