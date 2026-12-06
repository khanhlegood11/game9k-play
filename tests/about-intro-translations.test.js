const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const translations = require('../data/about-intro-translations.json');
test('about introduction and opportunity cover the 12 supported languages', () => {
  assert.deepEqual(Object.keys(translations).sort(), ['vi','en','zh','es','hi','ar','fr','pt','ru','ja','ko','it'].sort());
  for (const [lang, values] of Object.entries(translations)) assert.ok(values.length === 17 && values.every(v => typeof v === 'string' && v.trim()), lang);
});
test('about introduction uses each localized field and retains notice for untranslated sections', () => {
  const text = fs.readFileSync('app/about/about-content.js', 'utf8');
  for (let i=0; i<17; i++) assert.ok(text.includes(`t[${i}]`), `missing ${i}`);
  assert.match(text, /<VietnameseContentNotice \/>/);
});
